import { createGame } from '@/engine';
import type { BotLevel } from '@/engine';
import {
  CODE_LENGTH,
  LOCK_AFTER,
  LOCK_MS,
  LOBBY_IDLE_MS,
  MAX_SEATS,
  MIN_SEATS,
  NAME_MAX,
  NAME_MIN,
  PASSWORD_MAX,
  PASSWORD_MIN,
  PBKDF2_ITERATIONS,
} from './constants';
import { deriveKey, hashPassword, sealState, verifyPassword } from './crypto';
import { seatPlayerId, toPrivateView } from './redact';
import type { OnlineErrorCode, RoomFailure, RoomOutcome, RoomRecord, RoomSuccess, Seat } from './types';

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
  return password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX;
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
  };
  return success(room, key, input.actorUserId, null);
}

function unlockIfExpired(room: RoomRecord, now: number): RoomRecord {
  if (room.lockedUntil !== null && now >= room.lockedUntil) {
    return { ...room, failedAttempts: 0, lockedUntil: null };
  }
  return room;
}

export async function joinRoom(room: RoomRecord, input: JoinInput): Promise<RoomOutcome> {
  const iterations = iterationsOf(input);
  let working = unlockIfExpired(room, input.now);

  if (working.lockedUntil !== null && input.now < working.lockedUntil) {
    return fail('room.locked', working);
  }

  const existing = working.seats.find((seat) => seat.userId === input.actorUserId) ?? null;
  if (!existing && working.status !== 'lobby') {
    if (working.status === 'playing') {
      return fail('room.notLobby');
    }
    return fail('room.closed');
  }

  const name = validName(input.name);
  if (!name) {
    return fail('room.badRequest');
  }

  const passwordOk =
    input.password !== null && (await verifyPassword(input.password, working.passwordHash));
  if (!passwordOk) {
    const failedAttempts = working.failedAttempts + 1;
    const lockedUntil = failedAttempts >= LOCK_AFTER ? input.now + LOCK_MS : working.lockedUntil;
    working = { ...working, failedAttempts, lockedUntil };
    return fail('room.denied', working);
  }

  if (existing) {
    const seats = working.seats.map((seat) =>
      seat.userId === input.actorUserId
        ? { ...seat, name, lastSeenAt: input.now, presence: 'online' as const }
        : seat,
    );
    working = { ...working, seats, failedAttempts: 0, lockedUntil: null };
    const key = await deriveKey(input.password!, working.id, iterations);
    return success(working, key, input.actorUserId, null);
  }

  const slot = lowestFreeSlot(working);
  if (slot === null) {
    return fail('room.full', working);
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
  const key = await deriveKey(input.password!, working.id, iterations);
  return success(working, key, input.actorUserId, null);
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
  const next: RoomRecord = { ...room, seats: [...room.seats, botSeat] };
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
  const next: RoomRecord = { ...room, seats };
  return success(next, null, input.actorUserId, null, { kickedUserId });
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
  const next: RoomRecord = { ...room, seats };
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

  const sealed = await sealState(state, input.key, room.id, 1);
  const next: RoomRecord = {
    ...room,
    status: 'playing',
    version: 1,
    sealed,
  };
  return success(next, null, input.actorUserId, state);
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