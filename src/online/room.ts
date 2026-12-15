import { decide } from '@/bots';
import { applyAction, createGame, createRng, toBotView } from '@/engine';
import type { BotLevel, BotView, GameAction, GameState, Rng } from '@/engine';
import {
  CODE_LENGTH,
  GRACE_MS,
  isFixedDigits,
  LOCK_AFTER,
  LOCK_MS,
  LOBBY_IDLE_MS,
  MAX_SEATS,
  MIN_SEATS,
  NAME_MAX,
  NAME_MIN,
  PASSWORD_LENGTH,
  PBKDF2_ITERATIONS,
  STALE_MS,
} from './constants';
import { deriveKey, hashPassword, openState, sealState, verifyPassword } from './crypto';
import { seatPlayerId, toPrivateView } from './redact';
import type {
  ClientAction,
  OnlineErrorCode,
  RoomFailure,
  RoomOutcome,
  RoomRecord,
  RoomSuccess,
  Seat,
} from './types';

export type CreateRoomInput = {
  readonly id: string;
  readonly code: string;
  readonly actorUserId: string;
  readonly name: string;
  readonly password: string;
  readonly specialCards: boolean;
  readonly now: number;
  readonly iterations?: number;
};

export type JoinInput = {
  readonly actorUserId: string;
  readonly name: string;
  readonly password: string | null;
  readonly now: number;
  readonly iterations?: number;
};

type ActorInput = { readonly actorUserId: string; readonly now: number };

export type AddBotInput = ActorInput & { readonly level: BotLevel };

export type KickSeatInput = ActorInput & { readonly slot: number };

export type RemoveBotInput = ActorInput & { readonly slot: number };

export type StartMatchInput = ActorInput & { readonly key: string; readonly seed: number };

export type HeartbeatInput = { readonly actorUserId: string; readonly key: string; readonly now: number };

export type LeaveInput = HeartbeatInput;

export type ApplyRoomActionInput = {
  readonly actorUserId: string;
  readonly key: string;
  readonly expectedVersion: number;
  readonly action: ClientAction;
  readonly now: number;
};

type DecideFn = (level: BotLevel, view: BotView, rng: Rng) => GameAction;

function fail(error: OnlineErrorCode, room: RoomRecord | null = null): RoomFailure {
  return { ok: false, error, room };
}

function success(
  room: RoomRecord,
  key: string | null,
  actorUserId: string,
  state: Parameters<typeof toPrivateView>[1],
  extra: Partial<Pick<RoomSuccess, 'botPending' | 'deleteRoom' | 'kickedUserId'>> = {},
): RoomSuccess {
  return {
    ok: true,
    room,
    key,
    view: toPrivateView(room, state, actorUserId),
    botPending: extra.botPending ?? false,
    deleteRoom: extra.deleteRoom ?? false,
    kickedUserId: extra.kickedUserId ?? null,
  };
}

function iterationsOf(input: { iterations?: number }): number {
  return input.iterations ?? PBKDF2_ITERATIONS;
}

function validName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < NAME_MIN || trimmed.length > NAME_MAX) {
    return null;
  }
  return trimmed;
}

function validPassword(password: string): boolean {
  return isFixedDigits(password, PASSWORD_LENGTH);
}

export function validRoomCode(code: string): boolean {
  return isFixedDigits(code, CODE_LENGTH);
}

function occupiedSlots(room: RoomRecord): readonly number[] {
  return room.seats.map((seat) => seat.slot);
}

function lowestFreeSlot(room: RoomRecord): number | null {
  const taken = new Set(occupiedSlots(room));
  for (let slot = 0; slot < MAX_SEATS; slot += 1) {
    if (!taken.has(slot)) {
      return slot;
    }
  }
  return null;
}

function isLobbyIdle(room: RoomRecord, now: number): boolean {
  if (room.status !== 'lobby') {
    return false;
  }
  return room.seats.every((seat) => now - seat.lastSeenAt >= LOBBY_IDLE_MS);
}

function liveCodes(rooms: readonly RoomRecord[], closeIds: ReadonlySet<string>): ReadonlySet<string> {
  const codes = new Set<string>();
  for (const room of rooms) {
    if (closeIds.has(room.id)) {
      continue;
    }
    if (room.status === 'lobby' || room.status === 'playing') {
      codes.add(room.code);
    }
  }
  return codes;
}

function hostOnly(room: RoomRecord, actorUserId: string): RoomFailure | null {
  if (room.hostUserId !== actorUserId) {
    return fail('room.notHost');
  }
  return null;
}

function lobbyOnly(room: RoomRecord): RoomFailure | null {
  if (room.status !== 'lobby') {
    return fail('room.notLobby');
  }
  return null;
}

export async function createRoom(input: CreateRoomInput): Promise<RoomOutcome> {
  const name = validName(input.name);
  if (!name || !validPassword(input.password)) {
    return fail('room.badRequest');
  }
  const iterations = iterationsOf(input);
  const passwordHash = await hashPassword(input.password, iterations);
  const key = await deriveKey(input.password, input.id, iterations);
  const hostSeat: Seat = {
    slot: 0,
    userId: input.actorUserId,
    name,
    isBot: false,
    botLevel: null,
    presence: 'online',
    replaced: false,
    lastSeenAt: input.now,
    reconnectUntil: null,
  };
  const room: RoomRecord = {
    id: input.id,
    code: input.code,
    passwordHash,
    status: 'lobby',
    hostUserId: input.actorUserId,
    specialCards: input.specialCards,
    failedAttempts: 0,
    lockedUntil: null,
    version: 0,
    sealed: null,
    seats: [hostSeat],
    createdAt: input.now,
    finishedAt: null,
    botStepAt: null,
  };
  return success(room, key, input.actorUserId, null);
}

function unlockIfExpired(room: RoomRecord, now: number): RoomRecord {
  if (room.lockedUntil !== null && now >= room.lockedUntil) {
    return { ...room, failedAttempts: 0, lockedUntil: null };
  }
  return room;
}

function seatPersistedChange(before: Seat, after: Seat): boolean {
  return (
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

function lobbyPersistedChange(before: RoomRecord, after: RoomRecord): boolean {
  if (before === after) {
    return false;
  }
  if (
    before.code !== after.code ||
    before.passwordHash !== after.passwordHash ||
    before.status !== after.status ||
    before.hostUserId !== after.hostUserId ||
    before.specialCards !== after.specialCards ||
    before.failedAttempts !== after.failedAttempts ||
    before.lockedUntil !== after.lockedUntil ||
    before.sealed !== after.sealed ||
    before.finishedAt !== after.finishedAt ||
    before.botStepAt !== after.botStepAt ||
    before.seats.length !== after.seats.length
  ) {
    return true;
  }
  const afterBySlot = new Map(after.seats.map((seat) => [seat.slot, seat]));
  return before.seats.some((seat) => {
    const next = afterBySlot.get(seat.slot);
    return next === undefined || seatPersistedChange(seat, next);
  });
}

function bumpLobby(basis: RoomRecord, next: RoomRecord): RoomRecord {
  if (next.sealed !== null || !lobbyPersistedChange(basis, next)) {
    return next;
  }
  return { ...next, version: basis.version + 1 };
}

export async function joinRoom(room: RoomRecord, input: JoinInput): Promise<RoomOutcome> {
  if (input.password !== null && !validPassword(input.password)) {
    return fail('room.badRequest');
  }
  const iterations = iterationsOf(input);
  let working = unlockIfExpired(room, input.now);

  if (working.lockedUntil !== null && input.now < working.lockedUntil) {
    return fail('room.locked', bumpLobby(room, working));
  }

  const name = validName(input.name);
  if (!name) {
    return fail('room.badRequest');
  }

  const password = input.password;
  if (password === null || !(await verifyPassword(password, working.passwordHash))) {
    const failedAttempts = working.failedAttempts + 1;
    const lockedUntil = failedAttempts >= LOCK_AFTER ? input.now + LOCK_MS : working.lockedUntil;
    working = { ...working, failedAttempts, lockedUntil };
    return fail('room.denied', bumpLobby(room, working));
  }

  const key = await deriveKey(password, working.id, iterations);
  if (working.status === 'lobby') {
    working = settleLobby(working, input.now);
    if (working.status === 'closed') {
      return fail('room.closed', bumpLobby(room, working));
    }
  } else if (working.status === 'playing') {
    const settled = await openAndSettle(working, key, input.now);
    if (!settled.ok) {
      return settled;
    }
    working = settled.room;
  }

  const existing = working.seats.find((seat) => seat.userId === input.actorUserId) ?? null;
  if (!existing && working.status !== 'lobby') {
    const carried = working === room ? null : working;
    if (working.status === 'playing') {
      if (working.seats.some((seat) => seat.replaced)) {
        return fail('room.seatGone', carried);
      }
      return fail('room.notLobby', carried);
    }
    return fail('room.closed', carried);
  }

  if (existing) {
    const seats = working.seats.map((seat) =>
      seat.userId === input.actorUserId
        ? { ...seat, name, lastSeenAt: input.now, presence: 'online' as const, reconnectUntil: null }
        : seat,
    );
    working = { ...working, seats, failedAttempts: 0, lockedUntil: null };
    return success(bumpLobby(room, working), key, input.actorUserId, null);
  }

  const slot = lowestFreeSlot(working);
  if (slot === null) {
    return fail('room.full', bumpLobby(room, working));
  }

  const guestSeat: Seat = {
    slot,
    userId: input.actorUserId,
    name,
    isBot: false,
    botLevel: null,
    presence: 'online',
    replaced: false,
    lastSeenAt: input.now,
    reconnectUntil: null,
  };
  working = { ...working, seats: [...working.seats, guestSeat], failedAttempts: 0, lockedUntil: null };
  return success(bumpLobby(room, working), key, input.actorUserId, null);
}

export async function setSpecialCards(
  room: RoomRecord,
  input: { readonly actorUserId: string; readonly specialCards: boolean },
): Promise<RoomOutcome> {
  const hostErr = hostOnly(room, input.actorUserId);
  if (hostErr) {
    return hostErr;
  }
  const lobbyErr = lobbyOnly(room);
  if (lobbyErr) {
    return lobbyErr;
  }
  const next = bumpLobby(room, { ...room, specialCards: input.specialCards });
  return success(next, null, input.actorUserId, null);
}

export async function addBot(room: RoomRecord, input: AddBotInput): Promise<RoomOutcome> {
  const hostErr = hostOnly(room, input.actorUserId);
  if (hostErr) {
    return hostErr;
  }
  const lobbyErr = lobbyOnly(room);
  if (lobbyErr) {
    return lobbyErr;
  }

  const slot = lowestFreeSlot(room);
  if (slot === null) {
    return fail('room.full');
  }

  const botSeat: Seat = {
    slot,
    userId: null,
    name: `Bot ${slot}`,
    isBot: true,
    botLevel: input.level,
    presence: 'online',
    replaced: false,
    lastSeenAt: input.now,
    reconnectUntil: null,
  };
  const next = bumpLobby(room, { ...room, seats: [...room.seats, botSeat] });
  return success(next, null, input.actorUserId, null);
}

export async function kickSeat(room: RoomRecord, input: KickSeatInput): Promise<RoomOutcome> {
  const hostErr = hostOnly(room, input.actorUserId);
  if (hostErr) {
    return hostErr;
  }
  const lobbyErr = lobbyOnly(room);
  if (lobbyErr) {
    return lobbyErr;
  }

  const target = room.seats.find((seat) => seat.slot === input.slot);
  if (!target || target.userId === room.hostUserId) {
    return fail('room.badRequest');
  }

  const kickedUserId = target.userId;
  const seats = room.seats.filter((seat) => seat.slot !== input.slot);
  const next = bumpLobby(room, { ...room, seats });
  return success(next, null, input.actorUserId, null, { kickedUserId });
}

export async function setBotLevel(
  room: RoomRecord,
  input: { readonly actorUserId: string; readonly slot: number; readonly level: BotLevel },
): Promise<RoomOutcome> {
  const hostErr = hostOnly(room, input.actorUserId);
  if (hostErr) {
    return hostErr;
  }
  const lobbyErr = lobbyOnly(room);
  if (lobbyErr) {
    return lobbyErr;
  }
  const target = room.seats.find((seat) => seat.slot === input.slot);
  if (!target || !target.isBot || target.replaced) {
    return fail('room.seatGone');
  }
  const seats = room.seats.map((seat) => (seat.slot === input.slot ? { ...seat, botLevel: input.level } : seat));
  const next = bumpLobby(room, { ...room, seats });
  return success(next, null, input.actorUserId, null);
}

export async function removeBot(room: RoomRecord, input: RemoveBotInput): Promise<RoomOutcome> {
  const hostErr = hostOnly(room, input.actorUserId);
  if (hostErr) {
    return hostErr;
  }
  const lobbyErr = lobbyOnly(room);
  if (lobbyErr) {
    return lobbyErr;
  }

  const target = room.seats.find((seat) => seat.slot === input.slot);
  if (!target || !target.isBot || target.replaced) {
    return fail('room.seatGone');
  }

  const seats = room.seats.filter((seat) => seat.slot !== input.slot);
  const next = bumpLobby(room, { ...room, seats });
  return success(next, null, input.actorUserId, null);
}

export async function startMatch(room: RoomRecord, input: StartMatchInput): Promise<RoomOutcome> {
  const hostErr = hostOnly(room, input.actorUserId);
  if (hostErr) {
    return hostErr;
  }
  const lobbyErr = lobbyOnly(room);
  if (lobbyErr) {
    return lobbyErr;
  }

  const seatCount = room.seats.length;
  if (seatCount < MIN_SEATS || seatCount > MAX_SEATS) {
    return fail('room.badRequest');
  }

  const sorted = [...room.seats].sort((a, b) => a.slot - b.slot);
  const state = createGame({
    seed: input.seed,
    players: sorted.map((seat) => ({
      id: seatPlayerId(seat.slot),
      name: seat.name,
      isBot: seat.isBot,
      ...(seat.isBot && seat.botLevel ? { botLevel: seat.botLevel } : {}),
    })),
    rules: { specialCardsEnabled: room.specialCards },
  });

  const version = room.version + 1;
  const sealed = await sealState(state, input.key, room.id, version);
  const next: RoomRecord = {
    ...room,
    status: 'playing',
    version,
    sealed,
  };
  return success(next, null, input.actorUserId, state);
}

type Settled =
  | { readonly ok: true; readonly room: RoomRecord; readonly state: GameState; readonly botPending: boolean }
  | RoomFailure;

function viewActor(room: RoomRecord): string {
  return room.seats.find((seat) => seat.userId !== null)?.userId ?? room.hostUserId;
}

function humansRemain(seats: readonly Seat[]): boolean {
  return seats.some((seat) => seat.isBot === false);
}

function currentIsBot(state: GameState): boolean {
  if (state.phase !== 'playing') {
    return false;
  }
  const pending = state.pendingSpecial;
  if (pending?.kind === 'slap') {
    return state.players.some((player) => player.isBot && !pending.slapped.includes(player.id));
  }
  if (pending?.kind === 'fish') {
    if (pending.waitingFor.some((id) => state.players.find((player) => player.id === id)?.isBot)) {
      return true;
    }
    return (
      pending.waitingFor.length === 0 &&
      state.players.find((player) => player.id === pending.playerId)?.isBot === true
    );
  }
  return state.players[state.currentPlayerIndex]?.isBot === true;
}

function pendingBotAction(state: GameState, rng: Rng, decideFn: DecideFn): GameAction | null {
  const pending = state.pendingSpecial;
  if (!pending) {
    return null;
  }
  if (pending.kind === 'slap') {
    const bot = state.players.find((player) => player.isBot && player.botLevel && !pending.slapped.includes(player.id));
    return bot?.botLevel ? decideFn(bot.botLevel, toBotView(state, bot.id), rng) : null;
  }
  const waiter = pending.waitingFor
    .map((id) => state.players.find((player) => player.id === id))
    .find((player) => player?.isBot && player.botLevel);
  if (waiter?.botLevel) {
    return decideFn(waiter.botLevel, toBotView(state, waiter.id), rng);
  }
  if (pending.waitingFor.length === 0) {
    const actor = state.players.find((player) => player.id === pending.playerId);
    if (actor?.isBot && actor.botLevel) {
      return decideFn(actor.botLevel, toBotView(state, actor.id), rng);
    }
  }
  return null;
}

function markReconnecting(seat: Seat, at: number): Seat {
  if (seat.userId === null || seat.isBot || at < seat.lastSeenAt + STALE_MS) {
    return seat;
  }
  if (seat.presence === 'reconnecting' && seat.reconnectUntil !== null) {
    return seat;
  }
  return {
    ...seat,
    presence: 'reconnecting',
    reconnectUntil: seat.reconnectUntil ?? seat.lastSeenAt + STALE_MS + GRACE_MS,
  };
}

function asReplacedSeat(seat: Seat): Seat {
  return {
    ...seat,
    userId: null,
    isBot: true,
    botLevel: 'medium',
    presence: 'replaced',
    replaced: true,
    reconnectUntil: null,
  };
}

function replacePlayers(state: GameState, slots: ReadonlySet<number>): GameState {
  if (slots.size === 0) {
    return state;
  }
  const ids = new Set(Array.from(slots, (slot) => seatPlayerId(slot)));
  return {
    ...state,
    players: state.players.map((player) =>
      ids.has(player.id) ? { ...player, isBot: true, botLevel: 'medium' } : player,
    ),
  };
}

async function openAndSettle(room: RoomRecord, key: string, at: number): Promise<Settled> {
  if (!room.sealed) {
    return fail('room.badKey', room);
  }
  const state = await openState(room.sealed, key, room.id, room.version);
  if (!state) {
    return fail('room.badKey', room);
  }
  if (room.status !== 'playing') {
    return { ok: true, room, state, botPending: false };
  }

  let changed = false;
  const marked = room.seats.map((seat) => {
    const next = markReconnecting(seat, at);
    if (next !== seat) {
      changed = true;
    }
    return next;
  });

  const replaced = new Set<number>();
  const seats = marked.map((seat) => {
    if (seat.isBot || seat.replaced || seat.reconnectUntil === null || at < seat.reconnectUntil) {
      return seat;
    }
    replaced.add(seat.slot);
    changed = true;
    return asReplacedSeat(seat);
  });

  const nextState = replacePlayers(state, replaced);
  const abandoning = !humansRemain(seats);
  if (!changed && !abandoning) {
    return { ok: true, room, state: nextState, botPending: currentIsBot(nextState) };
  }

  const status = abandoning ? 'abandoned' : room.status;
  const finishedAt = abandoning ? at : room.finishedAt;
  let nextRoom: RoomRecord = { ...room, seats, status, finishedAt };
  if (changed) {
    const version = room.version + 1;
    nextRoom = { ...nextRoom, version, sealed: await sealState(nextState, key, room.id, version) };
  }
  return { ok: true, room: nextRoom, state: nextState, botPending: !abandoning && currentIsBot(nextState) };
}

function settleLobby(room: RoomRecord, at: number): RoomRecord {
  if (room.status !== 'lobby') {
    return room;
  }
  const host = room.seats.find((seat) => seat.userId === room.hostUserId && !seat.isBot);
  if (!host) {
    return { ...room, status: 'closed' };
  }
  const marked = markReconnecting(host, at);
  const seats =
    marked === host ? room.seats : room.seats.map((seat) => (seat.slot === host.slot ? marked : seat));
  if (marked.reconnectUntil !== null && at >= marked.reconnectUntil) {
    return { ...room, seats, status: 'closed' };
  }
  if (marked === host) {
    return room;
  }
  return { ...room, seats };
}

function touchHuman(room: RoomRecord, actorUserId: string, at: number): RoomRecord | null {
  const actor = room.seats.find((seat) => seat.userId === actorUserId && !seat.isBot);
  if (!actor) {
    return null;
  }
  return {
    ...room,
    seats: room.seats.map((seat) =>
      seat.slot === actor.slot ? { ...seat, presence: 'online', reconnectUntil: null, lastSeenAt: at } : seat,
    ),
  };
}

export async function settleRoom(room: RoomRecord, key: string, now: number): Promise<RoomOutcome> {
  const settled = await openAndSettle(room, key, now);
  if (!settled.ok) {
    return settled;
  }
  return success(settled.room, null, viewActor(settled.room), settled.state, {
    botPending: settled.botPending,
  });
}

export async function heartbeat(room: RoomRecord, input: HeartbeatInput): Promise<RoomOutcome> {
  if (room.status === 'lobby') {
    const settled = settleLobby(room, input.now);
    if (settled.status === 'closed') {
      return fail('room.closed', bumpLobby(room, settled));
    }
    const touched = touchHuman(settled, input.actorUserId, input.now);
    if (!touched) {
      return fail('room.seatGone', bumpLobby(room, settled));
    }
    return success(bumpLobby(room, touched), null, input.actorUserId, null);
  }
  const wasMember = room.seats.some((seat) => seat.userId === input.actorUserId && !seat.isBot);
  const settled = await openAndSettle(room, input.key, input.now);
  if (!settled.ok) {
    return settled;
  }
  if (settled.room.status === 'abandoned' && (wasMember || room.status === 'abandoned')) {
    return success(settled.room, null, input.actorUserId, settled.state, { botPending: false });
  }
  const touched = touchHuman(settled.room, input.actorUserId, input.now);
  if (!touched) {
    return fail('room.seatGone', settled.room);
  }
  return success(touched, null, input.actorUserId, settled.state, { botPending: settled.botPending });
}

export async function leaveRoom(room: RoomRecord, input: LeaveInput): Promise<RoomOutcome> {
  if (room.status === 'lobby') {
    if (room.hostUserId === input.actorUserId) {
      return success(bumpLobby(room, { ...room, status: 'closed' }), null, input.actorUserId, null, {
        deleteRoom: true,
      });
    }
    const seats = room.seats.filter((seat) => seat.userId !== input.actorUserId);
    if (seats.length === room.seats.length) {
      return fail('room.seatGone', room);
    }
    return success(bumpLobby(room, { ...room, seats }), null, input.actorUserId, null);
  }

  if (room.status !== 'playing') {
    return fail('room.closed', room);
  }

  if (!room.sealed) {
    return fail('room.badKey', room);
  }
  const state = await openState(room.sealed, input.key, room.id, room.version);
  if (!state) {
    return fail('room.badKey', room);
  }

  const actor = room.seats.find((seat) => seat.userId === input.actorUserId && !seat.isBot);
  if (!actor) {
    return fail('room.seatGone', room);
  }

  const seats = room.seats.map((seat) => (seat.slot === actor.slot ? asReplacedSeat(seat) : seat));
  const nextState = replacePlayers(state, new Set([actor.slot]));
  const abandoning = !humansRemain(seats);
  const version = room.version + 1;
  const next: RoomRecord = {
    ...room,
    seats,
    version,
    sealed: await sealState(nextState, input.key, room.id, version),
    status: abandoning ? 'abandoned' : room.status,
    finishedAt: abandoning ? input.now : room.finishedAt,
  };
  return success(next, null, input.actorUserId, nextState, {
    botPending: !abandoning && currentIsBot(nextState),
  });
}

export async function runBotStep(
  room: RoomRecord,
  key: string,
  now: number,
  decideFn: DecideFn = decide,
): Promise<RoomOutcome> {
  if (!room.sealed) {
    return fail('room.badKey', room);
  }
  const state = await openState(room.sealed, key, room.id, room.version);
  if (!state) {
    return fail('room.badKey', room);
  }

  if (room.status !== 'playing' || !currentIsBot(state)) {
    return success(room, null, viewActor(room), state, { botPending: false });
  }

  const rng = createRng((state.seed + state.turnNumber * 997) >>> 0);
  const current = state.players[state.currentPlayerIndex];
  const action =
    pendingBotAction(state, rng, decideFn) ??
    (current?.isBot
      ? decideFn(current.botLevel ?? 'medium', toBotView(state, current.id), rng)
      : null);
  if (!action) {
    return success(room, null, viewActor(room), state, { botPending: false });
  }
  const applied = applyAction(state, action);
  if (!applied.ok) {
    return fail(applied.error.code, room);
  }

  const version = room.version + 1;
  const finished = applied.state.phase === 'finished';
  const nextPlayer = applied.state.players[applied.state.currentPlayerIndex];
  const next: RoomRecord = {
    ...room,
    version,
    sealed: await sealState(applied.state, key, room.id, version),
    status: finished ? 'finished' : room.status,
    finishedAt: finished ? now : room.finishedAt,
  };
  const botPending = applied.state.phase === 'playing' && nextPlayer?.isBot === true;
  return success(next, null, viewActor(next), applied.state, { botPending });
}

function challengeFromIndex(state: GameState, action: ClientAction): ClientAction {
  if (action.type !== 'challenge' || action.revealCardIds !== undefined) {
    return action;
  }
  const index = action.revealIndex;
  if (index === undefined || !Number.isInteger(index) || index < 0) {
    return action;
  }
  const card = state.pile[state.pile.length - 1]?.cards[index];
  if (!card) {
    return action;
  }
  return { type: 'challenge', revealIndex: index, revealCardIds: [card.id] };
}

function toGameAction(playerId: string, action: ClientAction): GameAction {
  switch (action.type) {
    case 'play':
      return { type: 'play', playerId, cardIds: action.cardIds, claim: action.claim };
    case 'add':
      return { type: 'add', playerId, cardIds: action.cardIds };
    case 'challenge':
      return action.revealCardIds === undefined
        ? { type: 'challenge', playerId }
        : { type: 'challenge', playerId, revealCardIds: action.revealCardIds };
    case 'accept':
      return { type: 'accept', playerId };
    case 'playSpecial':
      return { type: 'playSpecial', playerId, cardId: action.cardId };
    case 'slap':
      return { type: 'slap', playerId };
    case 'fishOffer':
      return { type: 'fishOffer', playerId, cardId: action.cardId };
    case 'fishReveal':
      return { type: 'fishReveal', playerId, targetPlayerId: seatPlayerId(action.targetSlot) };
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}

export async function applyRoomAction(room: RoomRecord, input: ApplyRoomActionInput): Promise<RoomOutcome> {
  if (input.expectedVersion !== room.version) {
    return fail('room.conflict', room);
  }
  if (!room.sealed) {
    return fail('room.badKey', room);
  }
  const state = await openState(room.sealed, input.key, room.id, room.version);
  if (!state) {
    return fail('room.badKey', room);
  }

  const actor = room.seats.find((seat) => seat.userId === input.actorUserId && !seat.isBot);
  if (!actor) {
    return fail('room.seatGone', room);
  }

  const applied = applyAction(
    state,
    toGameAction(seatPlayerId(actor.slot), challengeFromIndex(state, input.action)),
  );
  if (!applied.ok) {
    return fail(applied.error.code, room);
  }

  const version = room.version + 1;
  const finished = applied.state.phase === 'finished';
  const next: RoomRecord = {
    ...room,
    version,
    sealed: await sealState(applied.state, input.key, room.id, version),
    status: finished ? 'finished' : room.status,
    finishedAt: finished ? input.now : room.finishedAt,
  };
  return success(next, null, input.actorUserId, applied.state, { botPending: currentIsBot(applied.state) });
}

export function takeCode(
  rooms: readonly RoomRecord[],
  now: number,
  roll: () => number,
): { code: string; closeIds: readonly string[] } {
  const closeIds = rooms.filter((room) => isLobbyIdle(room, now)).map((room) => room.id);
  const closed = new Set(closeIds);
  const taken = liveCodes(rooms, closed);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    let code = '';
    for (let digit = 0; digit < CODE_LENGTH; digit += 1) {
      code += String(roll());
    }
    if (!taken.has(code)) {
      return { code, closeIds };
    }
  }

  let fallback = '';
  for (let digit = 0; digit < CODE_LENGTH; digit += 1) {
    fallback += String(roll());
  }
  return { code: fallback, closeIds };
}
