import { ANIMALS, type Animal } from '../../../src/engine/index.ts';
// Deno resolves this specifier from supabase/functions/room/deno.json.
// eslint-disable-next-line import/no-unresolved
import { createClient } from '@supabase/supabase-js';
import {
  BOT_DELAY_MS,
  RESULT_RETAIN_MS,
  addBot,
  applyRoomAction,
  canStartBotLoop,
  nextBotStepAt,
  createRoom,
  heartbeat,
  joinRoom,
  kickSeat,
  leaveRoom,
  openState,
  removeBot,
  runBotStep,
  setBotLevel,
  setSpecialCards,
  settleRoom,
  startMatch,
  takeCode,
  toPrivateView,
  validRoomCode,
  type ClientAction,
  type OnlineErrorCode,
  type PrivateView,
  type RoomOutcome,
  type RoomRecord,
  type RoomSuccess,
} from '../../../src/online/index.ts';
import { RoomStore, type LockedRoom, type WriteResult } from './store.ts';

type BotLevelName = 'easy' | 'medium' | 'hard';

type Operation =
  | {
      readonly op: 'create';
      readonly name: string;
      readonly password: string;
      readonly specialCards: boolean;
    }
  | { readonly op: 'join'; readonly code: string; readonly name: string; readonly password: string | null }
  | { readonly op: 'kick'; readonly roomId: string; readonly slot: number }
  | { readonly op: 'addBot'; readonly roomId: string; readonly level: BotLevelName }
  | { readonly op: 'removeBot'; readonly roomId: string; readonly slot: number }
  | { readonly op: 'setBotLevel'; readonly roomId: string; readonly slot: number; readonly level: BotLevelName }
  | { readonly op: 'setSpecials'; readonly roomId: string; readonly specialCards: boolean }
  | { readonly op: 'start'; readonly roomId: string; readonly key: string }
  | { readonly op: 'heartbeat'; readonly roomId: string; readonly key: string }
  | { readonly op: 'leave'; readonly roomId: string; readonly key: string }
  | {
      readonly op: 'action';
      readonly roomId: string;
      readonly key: string;
      readonly expectedVersion: number;
      readonly action: ClientAction;
    }
  | { readonly op: 'view'; readonly roomId: string; readonly key: string | null };

type OkBody = { ok: true; view: PrivateView; botPending: boolean; key?: string };
type ErrBody = { ok: false; error: OnlineErrorCode; view?: PrivateView };

type DenoGlobal = {
  serve: (handler: (request: Request) => Response | Promise<Response>) => void;
  env: { get: (key: string) => string | undefined };
};

const MAX_BOT_STEPS = 200;
const CREATE_ATTEMPTS = 5;

let storeSingleton: RoomStore | null = null;

function denoGlobal(): DenoGlobal {
  const runtime = (globalThis as { Deno?: DenoGlobal }).Deno;
  if (!runtime) {
    const missing = new Error('DenoMissing');
    missing.name = 'DenoMissing';
    throw missing;
  }
  return runtime;
}

function store(): RoomStore {
  if (!storeSingleton) {
    storeSingleton = RoomStore.fromEnv();
  }
  return storeSingleton;
}

function errorName(error: unknown): string {
  return error instanceof Error && error.name.length > 0 ? error.name : 'Error';
}

function logError(error: unknown): void {
  console.error(errorName(error));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

function json(body: OkBody | ErrBody, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

function denied(): Response {
  return json({ ok: false, error: 'room.denied' }, 401);
}

function failure(error: OnlineErrorCode, view?: PrivateView): Response {
  return json(view ? { ok: false, error, view } : { ok: false, error });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function rollDigit(): number {
  const bytes = new Uint8Array(1);
  crypto.getRandomValues(bytes);
  return (bytes[0] ?? 0) % 10;
}

function randomSeed(): number {
  const words = new Uint32Array(1);
  crypto.getRandomValues(words);
  return words[0] ?? 0;
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? request.headers.get('authorization');
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  const token = match?.[1];
  return token && token.length > 0 ? token : null;
}

function publishableKey(): string | null {
  const anon = denoGlobal().env.get('SUPABASE_ANON_KEY');
  if (anon) {
    return anon;
  }
  const single = denoGlobal().env.get('SUPABASE_PUBLISHABLE_KEY');
  if (single) {
    return single;
  }
  const raw = denoGlobal().env.get('SUPABASE_PUBLISHABLE_KEYS');
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.default !== 'string' || parsed.default.length === 0) {
      return null;
    }
    return parsed.default;
  } catch (error) {
    logError(error);
    return null;
  }
}

async function actorId(request: Request): Promise<string | null> {
  const token = bearerToken(request);
  if (!token) {
    return null;
  }
  const url = denoGlobal().env.get('SUPABASE_URL');
  const key = publishableKey();
  if (!url || !key) {
    const missing = new Error('MissingEnv');
    missing.name = 'MissingEnv';
    throw missing;
  }
  try {
    const auth = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await auth.auth.getUser(token);
    if (error) {
      logError(error);
    }
    return data.user?.id ?? null;
  } catch (error) {
    logError(error);
    return null;
  }
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isAnimal(value: unknown): value is Animal {
  return typeof value === 'string' && (ANIMALS as readonly string[]).includes(value);
}

function readAction(value: unknown): ClientAction | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value.type === 'play' && isStringArray(value.cardIds) && isAnimal(value.claim)) {
    return { type: 'play', cardIds: value.cardIds, claim: value.claim };
  }
  if (value.type === 'add' && isStringArray(value.cardIds)) {
    return { type: 'add', cardIds: value.cardIds };
  }
  if (value.type === 'accept') {
    return { type: 'accept' };
  }
  if (value.type === 'playSpecial' && typeof value.cardId === 'string') {
    return { type: 'playSpecial', cardId: value.cardId };
  }
  if (value.type === 'slap') {
    return { type: 'slap' };
  }
  if (value.type === 'fishOffer' && typeof value.cardId === 'string') {
    return { type: 'fishOffer', cardId: value.cardId };
  }
  if (value.type === 'fishReveal' && typeof value.targetSlot === 'number' && Number.isInteger(value.targetSlot)) {
    return { type: 'fishReveal', targetSlot: value.targetSlot };
  }
  if (value.type === 'challenge') {
    const revealIndex =
      typeof value.revealIndex === 'number' && Number.isInteger(value.revealIndex)
        ? value.revealIndex
        : undefined;
    if (value.revealCardIds === undefined) {
      return revealIndex === undefined ? { type: 'challenge' } : { type: 'challenge', revealIndex };
    }
    if (isStringArray(value.revealCardIds)) {
      return revealIndex === undefined
        ? { type: 'challenge', revealCardIds: value.revealCardIds }
        : { type: 'challenge', revealCardIds: value.revealCardIds, revealIndex };
    }
  }
  return null;
}

function readSlot(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return null;
  }
  return value;
}

function readText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function readOperation(value: unknown): Operation | null {
  if (!isRecord(value) || typeof value.op !== 'string') {
    return null;
  }
  const roomId = readText(value.roomId);
  const key = readText(value.key);
  const slot = readSlot(value.slot);
  switch (value.op) {
    case 'create':
      if (
        typeof value.name !== 'string' ||
        typeof value.password !== 'string' ||
        typeof value.specialCards !== 'boolean'
      ) {
        return null;
      }
      return { op: 'create', name: value.name, password: value.password, specialCards: value.specialCards };
    case 'join':
      if (typeof value.code !== 'string' || typeof value.name !== 'string') {
        return null;
      }
      if (value.password !== null && typeof value.password !== 'string') {
        return null;
      }
      return { op: 'join', code: value.code, name: value.name, password: value.password };
    case 'kick':
      if (!roomId || slot === null) {
        return null;
      }
      return { op: 'kick', roomId, slot };
    case 'addBot':
      if (!roomId || (value.level !== 'easy' && value.level !== 'medium' && value.level !== 'hard')) {
        return null;
      }
      return { op: 'addBot', roomId, level: value.level };
    case 'removeBot':
      if (!roomId || slot === null) {
        return null;
      }
      return { op: 'removeBot', roomId, slot };
    case 'setBotLevel':
      if (!roomId || slot === null || (value.level !== 'easy' && value.level !== 'medium' && value.level !== 'hard')) {
        return null;
      }
      return { op: 'setBotLevel', roomId, slot, level: value.level };
    case 'setSpecials':
      if (!roomId || typeof value.specialCards !== 'boolean') {
        return null;
      }
      return { op: 'setSpecials', roomId, specialCards: value.specialCards };
    case 'start':
      if (!roomId || !key) {
        return null;
      }
      return { op: 'start', roomId, key };
    case 'heartbeat':
      if (!roomId || !key) {
        return null;
      }
      return { op: 'heartbeat', roomId, key };
    case 'leave':
      if (!roomId || !key) {
        return null;
      }
      return { op: 'leave', roomId, key };
    case 'action': {
      const action = readAction(value.action);
      const expectedVersion = readSlot(value.expectedVersion);
      if (!roomId || !key || expectedVersion === null || expectedVersion < 0 || !action) {
        return null;
      }
      return { op: 'action', roomId, key, expectedVersion, action };
    }
    case 'view':
      if (!roomId) {
        return null;
      }
      if (value.key !== undefined && value.key !== null && typeof value.key !== 'string') {
        return null;
      }
      return { op: 'view', roomId, key: typeof value.key === 'string' ? value.key : null };
    default:
      return null;
  }
}

function member(room: RoomRecord, actorUserId: string): boolean {
  return room.seats.some((seat) => seat.userId === actorUserId && !seat.isBot);
}

function seatChanged(before: RoomRecord['seats'][number], after: RoomRecord['seats'][number]): boolean {
  return (
    before.slot !== after.slot ||
    before.userId !== after.userId ||
    before.name !== after.name ||
    before.isBot !== after.isBot ||
    before.botLevel !== after.botLevel ||
    before.presence !== after.presence ||
    before.replaced !== after.replaced ||
    before.lastSeenAt !== after.lastSeenAt ||
    before.reconnectUntil !== after.reconnectUntil
  );
}

function roomChanged(before: RoomRecord, after: RoomRecord): boolean {
  if (
    before.code !== after.code ||
    before.passwordHash !== after.passwordHash ||
    before.status !== after.status ||
    before.hostUserId !== after.hostUserId ||
    before.specialCards !== after.specialCards ||
    before.failedAttempts !== after.failedAttempts ||
    before.lockedUntil !== after.lockedUntil ||
    before.version !== after.version ||
    before.sealed !== after.sealed ||
    before.finishedAt !== after.finishedAt ||
    before.seats.length !== after.seats.length
  ) {
    return true;
  }
  const afterBySlot = new Map(after.seats.map((seat) => [seat.slot, seat]));
  return before.seats.some((seat) => {
    const next = afterBySlot.get(seat.slot);
    return next === undefined || seatChanged(seat, next);
  });
}

function lockLost(): never {
  const error = new Error('LockLost');
  error.name = 'LockLost';
  throw error;
}

async function persistInLock(ctx: LockedRoom, basis: RoomRecord, outcome: RoomOutcome): Promise<WriteResult> {
  if (!outcome.ok) {
    if (!outcome.room) {
      return 'unchanged';
    }
    if (!roomChanged(basis, outcome.room)) {
      return 'unchanged';
    }
    return ctx.write(basis, outcome.room);
  }
  if (outcome.deleteRoom) {
    await ctx.remove();
    return 'saved';
  }
  if (!roomChanged(basis, outcome.room)) {
    return 'unchanged';
  }
  return ctx.write(basis, outcome.room);
}

function visibleStamp(room: RoomRecord): string {
  return JSON.stringify({
    status: room.status,
    version: room.version,
    specialCards: room.specialCards,
    seats: room.seats.map((seat) => ({
      slot: seat.slot,
      userId: seat.userId,
      name: seat.name,
      isBot: seat.isBot,
      presence: seat.presence,
      replaced: seat.replaced,
    })),
  });
}

function expired(room: RoomRecord, now: number): boolean {
  if (room.status !== 'finished' && room.status !== 'abandoned') {
    return false;
  }
  if (room.finishedAt === null) {
    return false;
  }
  return now - room.finishedAt >= RESULT_RETAIN_MS;
}

async function personalView(
  room: RoomRecord,
  actorUserId: string,
  key: string | null,
): Promise<PrivateView | null> {
  if (!room.sealed) {
    return toPrivateView(room, null, actorUserId);
  }
  if (!key) {
    return null;
  }
  const state = await openState(room.sealed, key, room.id, room.version);
  if (!state) {
    return null;
  }
  return toPrivateView(room, state, actorUserId);
}

function successBody(outcome: RoomSuccess, view: PrivateView): OkBody {
  const body: OkBody = { ok: true, view, botPending: outcome.botPending };
  if (outcome.key !== null) {
    body.key = outcome.key;
  }
  return body;
}

type EdgeWait = { waitUntil: (promise: Promise<unknown>) => void };

function defer(work: Promise<void>): void {
  const runtime = (globalThis as { EdgeRuntime?: EdgeWait }).EdgeRuntime;
  if (runtime) {
    runtime.waitUntil(work);
    return;
  }
  void work.catch(logError);
}

async function releaseBotStep(ctx: LockedRoom): Promise<void> {
  if (ctx.fresh.botStepAt !== null) {
    await ctx.touchBotStep(null);
  }
}

async function releaseBotStepById(roomId: string): Promise<void> {
  await store().withLock(roomId, async (ctx) => {
    await releaseBotStep(ctx);
  });
}

async function runBots(roomId: string, key: string): Promise<void> {
  try {
    for (let step = 0; step < MAX_BOT_STEPS; step += 1) {
      await sleep(BOT_DELAY_MS);
      const judged = await store().withLock(roomId, async (ctx) => {
        if (ctx.fresh.status !== 'playing') {
          await releaseBotStep(ctx);
          return { stop: true as const, room: { ...ctx.fresh, botStepAt: null } };
        }
        const stepNow = Date.now();
        const played = await runBotStep(ctx.fresh, key, stepNow);
        const outcome: RoomOutcome = played.ok
          ? { ...played, room: { ...played.room, botStepAt: nextBotStepAt(played.botPending, stepNow) } }
          : played;
        const written = await persistInLock(ctx, ctx.fresh, outcome);
        if (written === 'conflict') {
          lockLost();
        }
        if (written === 'blocked') {
          await releaseBotStep(ctx);
          return { stop: true as const, room: { ...ctx.fresh, botStepAt: null } };
        }
        const chainContinues = outcome.ok && outcome.botPending;
        if (!chainContinues && !(outcome.ok && written === 'saved')) {
          await releaseBotStep(ctx);
        }
        return { stop: false as const, outcome, version: outcome.room?.version ?? ctx.fresh.version };
      });
      if (!judged.found) {
        return;
      }
      if (judged.value.stop) {
        await store().broadcast(judged.value.room.id, judged.value.room.version);
        return;
      }
      const outcome = judged.value.outcome;
      if (!outcome.ok) {
        await store().broadcast(roomId, judged.value.version);
        return;
      }
      // Broadcast this persisted step before the next bot sleep, even if another bot is pending.
      await store().broadcast(outcome.room.id, outcome.room.version);
      if (!outcome.botPending) {
        return;
      }
    }
    console.error('BotLoopLimit');
    await releaseBotStepById(roomId);
    const latest = await store().loadById(roomId);
    if (latest) {
      await store().broadcast(latest.id, latest.version);
    }
  } catch (error) {
    logError(error);
    try {
      await releaseBotStepById(roomId);
      const latest = await store().loadById(roomId);
      if (latest) {
        await store().broadcast(latest.id, latest.version);
      }
    } catch (inner) {
      logError(inner);
    }
  }
}

async function scheduleBots(room: RoomRecord, key: string | null, botPending: boolean): Promise<void> {
  if (!botPending || !key) {
    return;
  }
  try {
    const now = Date.now();
    const judged = await store().withLock(room.id, async (ctx) => {
      if (!canStartBotLoop(ctx.fresh.botStepAt, now, BOT_DELAY_MS)) {
        return false;
      }
      await ctx.touchBotStep(now);
      return true;
    });
    if (!judged.found || !judged.value) {
      return;
    }
    defer(runBots(room.id, key));
  } catch (error) {
    logError(error);
  }
}

async function broadcastIfChanged(before: RoomRecord, after: RoomRecord): Promise<void> {
  if (visibleStamp(before) !== visibleStamp(after)) {
    await store().broadcast(after.id, after.version);
  }
}

async function loadRoom(id: string, now: number): Promise<RoomRecord | 'missing' | 'expired'> {
  const room = await store().loadById(id);
  if (!room) {
    return 'missing';
  }
  if (expired(room, now)) {
    await store().deleteRoom(room.id);
    return 'expired';
  }
  return room;
}

async function finish(
  outcome: RoomOutcome,
  before: RoomRecord,
  actorUserId: string,
  requestKey: string | null,
): Promise<Response> {
  if (!outcome.ok) {
    if (outcome.error === 'room.conflict' && outcome.room) {
      const view = await personalView(outcome.room, actorUserId, requestKey);
      return failure(outcome.error, view ?? undefined);
    }
    return failure(outcome.error);
  }

  const loopKey = outcome.key ?? requestKey;
  if (outcome.deleteRoom) {
    await store().broadcast(outcome.room.id, outcome.room.version);
    const view = (await personalView(outcome.room, actorUserId, loopKey)) ?? outcome.view;
    return json(successBody(outcome, view));
  }

  const view = (await personalView(outcome.room, actorUserId, loopKey)) ?? outcome.view;
  // Broadcast the kept write before scheduling bots. A pending bot must not skip it.
  await broadcastIfChanged(before, outcome.room);
  if (outcome.botPending && loopKey) {
    await scheduleBots(outcome.room, loopKey, true);
  }
  return json(successBody(outcome, view));
}

async function conflictFromWinner(roomId: string, actorUserId: string, key: string): Promise<Response> {
  const latest = await store().loadById(roomId);
  if (!latest) {
    return failure('room.closed');
  }
  const view = await personalView(latest, actorUserId, key);
  return failure('room.conflict', view ?? undefined);
}

async function mergeRoom(
  roomId: string,
  actorUserId: string,
  requestKey: string | null,
  now: number,
  run: (fresh: RoomRecord) => Promise<RoomOutcome>,
  missing: OnlineErrorCode = 'room.denied',
): Promise<Response> {
  const judged = await store().withLock(roomId, async (ctx) => {
    if (ctx.fresh.status === 'closed') {
      const closed: RoomOutcome = { ok: false, error: 'room.closed', room: null };
      return { fresh: ctx.fresh, outcome: closed };
    }
    if (expired(ctx.fresh, now)) {
      await ctx.remove();
      const closed: RoomOutcome = { ok: false, error: 'room.closed', room: null };
      return { fresh: ctx.fresh, outcome: closed };
    }
    const outcome = await run(ctx.fresh);
    const written = await persistInLock(ctx, ctx.fresh, outcome);
    if (written === 'conflict') {
      lockLost();
    }
    if (written === 'blocked') {
      const closed: RoomOutcome = { ok: false, error: 'room.closed', room: null };
      return { fresh: ctx.fresh, outcome: closed };
    }
    return { fresh: ctx.fresh, outcome };
  });
  if (!judged.found) {
    return failure(missing);
  }
  return finish(judged.value.outcome, judged.value.fresh, actorUserId, requestKey);
}

async function handleCreate(
  actorUserId: string,
  operation: Extract<Operation, { op: 'create' }>,
  now: number,
): Promise<Response> {
  await store().deleteExpired(now);
  for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt += 1) {
    const live = await store().listLive();
    const drawn = takeCode(live, now, rollDigit);
    const created = await createRoom({
      id: crypto.randomUUID(),
      code: drawn.code,
      actorUserId,
      name: operation.name,
      password: operation.password,
      specialCards: operation.specialCards,
      now,
    });
    if (!created.ok) {
      return failure(created.error);
    }
    try {
      await store().createAndClose(drawn.closeIds, created.room);
    } catch (error) {
      if (error instanceof Error && error.name === 'UniqueViolation') {
        continue;
      }
      throw error;
    }
    return json(successBody(created, created.view));
  }
  return failure('room.badRequest');
}

async function handleJoin(
  actorUserId: string,
  operation: Extract<Operation, { op: 'join' }>,
  now: number,
): Promise<Response> {
  const code = operation.code.trim();
  if (!validRoomCode(code)) {
    return failure('room.badRequest');
  }
  const room = await store().loadByCode(code);
  if (!room) {
    const ended = await store().loadInactiveByCode(code);
    if (!ended) {
      return failure('room.denied');
    }
    if (expired(ended, now)) {
      await store().deleteRoom(ended.id);
    }
    return failure('room.closed');
  }
  return mergeRoom(room.id, actorUserId, null, now, (fresh) =>
    joinRoom(fresh, {
      actorUserId,
      name: operation.name,
      password: operation.password,
      now,
    }),
  );
}

async function handleAction(
  actorUserId: string,
  operation: Extract<Operation, { op: 'action' }>,
  now: number,
): Promise<Response> {
  const judged = await store().withLock(operation.roomId, async (ctx) => {
    if (ctx.fresh.status === 'closed') {
      return { kind: 'expired' as const };
    }
    if (expired(ctx.fresh, now)) {
      await ctx.remove();
      return { kind: 'expired' as const };
    }
    const settled = await settleRoom(ctx.fresh, operation.key, now);
    if (!settled.ok) {
      const failed = await persistInLock(ctx, ctx.fresh, settled);
      if (failed === 'conflict') {
        return { kind: 'lost' as const };
      }
      return { kind: 'done' as const, fresh: ctx.fresh, outcome: settled };
    }
    const written = await persistInLock(ctx, ctx.fresh, settled);
    if (written === 'conflict') {
      return { kind: 'lost' as const };
    }
    if (written === 'blocked') {
      return { kind: 'expired' as const };
    }
    if (!member(settled.room, actorUserId)) {
      return { kind: 'seatGone' as const, fresh: ctx.fresh, outcome: settled };
    }
    if (settled.room.version !== ctx.fresh.version) {
      return { kind: 'stale' as const, fresh: ctx.fresh, outcome: settled };
    }
    const applied = await applyRoomAction(settled.room, {
      actorUserId,
      key: operation.key,
      expectedVersion: operation.expectedVersion,
      action: operation.action,
      now,
    });
    const appliedWrite = await persistInLock(ctx, settled.room, applied);
    if (appliedWrite === 'conflict') {
      return { kind: 'lost' as const };
    }
    if (appliedWrite === 'blocked') {
      return { kind: 'expired' as const };
    }
    return { kind: 'done' as const, fresh: ctx.fresh, outcome: applied };
  });
  if (!judged.found) {
    return failure('room.denied');
  }
  const step = judged.value;
  if (step.kind === 'expired') {
    return failure('room.closed');
  }
  if (step.kind === 'lost') {
    return conflictFromWinner(operation.roomId, actorUserId, operation.key);
  }
  if (step.kind === 'seatGone') {
    await broadcastIfChanged(step.fresh, step.outcome.room);
    await scheduleBots(step.outcome.room, operation.key, step.outcome.botPending);
    return failure('room.seatGone');
  }
  if (step.kind === 'stale') {
    await broadcastIfChanged(step.fresh, step.outcome.room);
    await scheduleBots(step.outcome.room, operation.key, step.outcome.botPending);
    const view = await personalView(step.outcome.room, actorUserId, operation.key);
    return failure('room.conflict', view ?? undefined);
  }
  return finish(step.outcome, step.fresh, actorUserId, operation.key);
}

async function handleView(
  actorUserId: string,
  operation: Extract<Operation, { op: 'view' }>,
  now: number,
): Promise<Response> {
  const loaded = await loadRoom(operation.roomId, now);
  if (loaded === 'missing' || loaded === 'expired') {
    return failure('room.closed');
  }
  if (loaded.status === 'closed') {
    return failure('room.closed');
  }
  const showResult = loaded.status === 'abandoned' || loaded.status === 'finished';
  if (!member(loaded, actorUserId) && !showResult) {
    return failure(loaded.status === 'playing' ? 'room.seatGone' : 'room.denied');
  }
  if (loaded.status === 'lobby') {
    return json({ ok: true, view: toPrivateView(loaded, null, actorUserId), botPending: false });
  }
  const key = operation.key;
  if (!key) {
    return failure('room.badKey');
  }
  if (loaded.status !== 'playing') {
    const view = await personalView(loaded, actorUserId, key);
    if (!view) {
      return failure('room.badKey');
    }
    return json({ ok: true, view, botPending: false });
  }

  const judged = await store().withLock(operation.roomId, async (ctx) => {
    if (ctx.fresh.status === 'closed' || expired(ctx.fresh, now)) {
      if (expired(ctx.fresh, now)) {
        await ctx.remove();
      }
      return { kind: 'closed' as const };
    }
    if (!member(ctx.fresh, actorUserId)) {
      return { kind: 'absent' as const, status: ctx.fresh.status };
    }
    if (ctx.fresh.status !== 'playing') {
      return { kind: 'static' as const, room: ctx.fresh };
    }
    const settled = await settleRoom(ctx.fresh, key, now);
    if (!settled.ok) {
      const failed = await persistInLock(ctx, ctx.fresh, settled);
      if (failed === 'conflict') {
        return { kind: 'lost' as const };
      }
      return { kind: 'done' as const, fresh: ctx.fresh, outcome: settled };
    }
    const written = await persistInLock(ctx, ctx.fresh, settled);
    if (written === 'conflict') {
      return { kind: 'lost' as const };
    }
    if (written === 'blocked') {
      return { kind: 'closed' as const };
    }
    if (!member(settled.room, actorUserId)) {
      return { kind: 'seatGone' as const, fresh: ctx.fresh, outcome: settled };
    }
    return { kind: 'ready' as const, fresh: ctx.fresh, outcome: settled };
  });
  if (!judged.found || judged.value.kind === 'closed') {
    return failure('room.closed');
  }
  if (judged.value.kind === 'absent') {
    return failure(judged.value.status === 'playing' ? 'room.seatGone' : 'room.denied');
  }
  if (judged.value.kind === 'lost') {
    return conflictFromWinner(operation.roomId, actorUserId, key);
  }
  if (judged.value.kind === 'static') {
    const view = await personalView(judged.value.room, actorUserId, key);
    if (!view) {
      return failure('room.badKey');
    }
    return json({ ok: true, view, botPending: false });
  }
  if (judged.value.kind === 'seatGone') {
    const settled = judged.value.outcome;
    if (settled.ok && settled.room.status === 'abandoned') {
      const view = (await personalView(settled.room, actorUserId, key)) ?? settled.view;
      await broadcastIfChanged(judged.value.fresh, settled.room);
      return json({ ok: true, view, botPending: false });
    }
    if (settled.ok) {
      await broadcastIfChanged(judged.value.fresh, settled.room);
      await scheduleBots(settled.room, key, settled.botPending);
    }
    return failure('room.seatGone');
  }
  if (!judged.value.outcome.ok) {
    return finish(judged.value.outcome, judged.value.fresh, actorUserId, key);
  }
  const view = await personalView(judged.value.outcome.room, actorUserId, key);
  if (!view) {
    return failure('room.badKey');
  }
  const body: OkBody = { ok: true, view, botPending: judged.value.outcome.botPending };
  await broadcastIfChanged(judged.value.fresh, judged.value.outcome.room);
  if (judged.value.outcome.botPending) {
    await scheduleBots(judged.value.outcome.room, key, true);
  }
  return json(body);
}

async function dispatch(actorUserId: string, operation: Operation, now: number): Promise<Response> {
  switch (operation.op) {
    case 'create':
      return handleCreate(actorUserId, operation, now);
    case 'join':
      return handleJoin(actorUserId, operation, now);
    case 'action':
      return handleAction(actorUserId, operation, now);
    case 'view':
      return handleView(actorUserId, operation, now);
    case 'kick':
    case 'addBot':
    case 'removeBot':
    case 'setBotLevel':
    case 'setSpecials':
    case 'start':
    case 'heartbeat':
    case 'leave': {
      const loaded = await loadRoom(operation.roomId, now);
      const gone =
        operation.op === 'heartbeat' ||
        operation.op === 'leave' ||
        operation.op === 'start' ||
        operation.op === 'kick'
          ? 'room.closed'
          : 'room.denied';
      if (loaded === 'missing') {
        return failure(gone);
      }
      if (loaded === 'expired') {
        return failure('room.closed');
      }
      const requestKey =
        operation.op === 'start' || operation.op === 'heartbeat' || operation.op === 'leave'
          ? operation.key
          : null;
      return mergeRoom(
        operation.roomId,
        actorUserId,
        requestKey,
        now,
        (fresh) => callRoom(operation, fresh, actorUserId, now),
        gone,
      );
    }
    default: {
      const unreachable: never = operation;
      return unreachable;
    }
  }
}

function callRoom(
  operation: Exclude<Operation, { op: 'create' | 'join' | 'action' | 'view' }>,
  room: RoomRecord,
  actorUserId: string,
  now: number,
): Promise<RoomOutcome> {
  switch (operation.op) {
    case 'kick':
      return kickSeat(room, { actorUserId, now, slot: operation.slot });
    case 'addBot':
      return addBot(room, { actorUserId, now, level: operation.level });
    case 'removeBot':
      return removeBot(room, { actorUserId, now, slot: operation.slot });
    case 'setBotLevel':
      return setBotLevel(room, { actorUserId, slot: operation.slot, level: operation.level });
    case 'setSpecials':
      return setSpecialCards(room, { actorUserId, specialCards: operation.specialCards });
    case 'start':
      return startMatch(room, { actorUserId, now, key: operation.key, seed: randomSeed() });
    case 'heartbeat':
      return heartbeat(room, { actorUserId, key: operation.key, now });
    case 'leave':
      return leaveRoom(room, { actorUserId, key: operation.key, now });
    default: {
      const unreachable: never = operation;
      return unreachable;
    }
  }
}

async function handleRequest(request: Request): Promise<Response> {
  try {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== 'POST') {
      return failure('room.badRequest');
    }
    const actorUserId = await actorId(request);
    if (!actorUserId) {
      return denied();
    }
    let payload: unknown;
    try {
      payload = await request.json();
    } catch (error) {
      logError(error);
      return failure('room.badRequest');
    }
    const operation = readOperation(payload);
    if (!operation) {
      return failure('room.badRequest');
    }
    return await dispatch(actorUserId, operation, Date.now());
  } catch (error) {
    logError(error);
    return json({ ok: false, error: 'room.badRequest' }, 500);
  }
}

denoGlobal().serve((request) => handleRequest(request));
