# Online Rooms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Friends join a room by a 6-digit code and a password, the host fills seats with bots, and a player who does not return is replaced by a medium bot that everyone can see.

**Architecture:** Pure rules live in `src/online` and are tested without a network. An Edge Function is the only writer: it loads a row, calls those functions, and saves the result. Phones send moves and receive a redacted view. The room key is derived from the password and is never stored in Supabase.

**Tech Stack:** TypeScript strict, Jest, Web Crypto, Expo Router, Zustand, MMKV, `@supabase/supabase-js`, Supabase Edge Functions and Postgres schema `private`.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-12-07-online-rooms-design.md`. If this plan disagrees with it, the spec wins.
- Code is 6 digits with leading zeros. Password is 4–32 characters. Name is 1–20 characters after trim.
- Seats to start: 2–6. Heartbeat every 10 seconds. Missing heartbeat for 15 seconds starts a 60 second wait. Five password failures lock the code for 60 seconds. Idle lobby: 1 hour. Bot delay: 1000 ms. Replacement bot: `medium`.
- PBKDF2-HMAC-SHA-256, 100000 iterations. Verifier salt is 16 random bytes. Room key salt is `room-key:` plus the room id, 32 bytes. AES-256-GCM, 12 byte nonce. Additional data is `${roomId}:${version}`.
- `src/online` does not import React, React Native, Expo, or Supabase. `src/engine` does not import `src/online`.
- No `any`. No new library except `@supabase/supabase-js`.
- UI strings go through i18n (`ru` and `en`). Error responses are codes, not sentences.
- The project service key is not committed and is not shipped in the app. Function logs do not include the request body, key, password, hand, or decrypted state.
- Replacing the Edge Function is an accepted trust boundary of the Supabase project owner. Do not build a hidden deal.
- Do not change engine tests to make them pass. Online games are not written to the local match save.
- A rule error or a version conflict does not change `sealed`. Grace replacement is a separate successful write (`settleRoom`) that bumps `version`. The action handler settles first; if that bump made `expectedVersion` stale, it returns `room.conflict` and the new view, and does not apply the move.
- Commits: `feat:`, `fix:`, `test:`, `chore:`. Run `npm run lint`, `npx tsc --noEmit`, and `npm test` before the last commit of each phase.

## File map

- `src/online/constants.ts` — numbers from the spec.
- `src/online/types.ts` — room, seat, view, client action, results.
- `src/online/crypto.ts` — password hash, key derivation, seal, open.
- `src/online/redact.ts` — private view.
- `src/online/room.ts` — lobby, settle, leave, actions, one bot step.
- `src/online/index.ts` — public exports.
- `src/online/__tests__/*` — Jest, no network.
- `supabase/migrations/*_online_rooms.sql` — schema `private`.
- `supabase/functions/room/index.ts` — thin dispatcher.
- `src/services/onlineApi.ts` — phone client.
- `src/app/online.tsx`, `src/app/lobby.tsx`, `src/app/online-table.tsx` — screens.
- `src/i18n/ru.json`, `src/i18n/en.json`, `src/app/mode.tsx`, `docs/privacy.md`.

---

### Task 1: Constants and types

**Files:**
- Create: `src/online/constants.ts`
- Create: `src/online/types.ts`
- Test: `src/online/__tests__/constants.test.ts`

**Interfaces:**
- Consumes: `BotLevel`, `Animal`, `Card`, `RuleErrorCode` from `@/engine`.
- Produces: `RoomRecord`, `Seat`, `PrivateView`, `ClientAction`, `RoomSuccess`, `RoomFailure`, `ROOM_ERROR_CODES`, and the constants below. Later tasks import these names unchanged.

- [ ] **Step 1: Write the failing test**

```ts
import { GRACE_MS, LOCK_AFTER, PASSWORD_MIN, PBKDF2_ITERATIONS, STALE_MS } from '../constants';

describe('online constants', () => {
  it('matches the spec numbers', () => {
    expect(PASSWORD_MIN).toBe(4);
    expect(PBKDF2_ITERATIONS).toBe(100_000);
    expect(STALE_MS).toBe(15_000);
    expect(GRACE_MS).toBe(60_000);
    expect(LOCK_AFTER).toBe(5);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/online/__tests__/constants.test.ts --watchAll=false`

Expected: FAIL, cannot find module `../constants`.

- [ ] **Step 3: Write the types and constants**

`src/online/constants.ts`

```ts
export const CODE_LENGTH = 6;
export const PASSWORD_MIN = 4;
export const PASSWORD_MAX = 32;
export const NAME_MIN = 1;
export const NAME_MAX = 20;
export const MIN_SEATS = 2;
export const MAX_SEATS = 6;
export const HEARTBEAT_MS = 10_000;
export const STALE_MS = 15_000;
export const GRACE_MS = 60_000;
export const LOCK_AFTER = 5;
export const LOCK_MS = 60_000;
export const LOBBY_IDLE_MS = 60 * 60 * 1000;
export const RESULT_RETAIN_MS = 60 * 60 * 1000;
export const BOT_DELAY_MS = 1000;
export const PBKDF2_ITERATIONS = 100_000;
export const KEY_SALT_PREFIX = 'room-key:';
```

`src/online/types.ts`

```ts
import type { Animal, BotLevel, Card, GameState, RuleErrorCode } from '@/engine';

export type RoomStatus = 'lobby' | 'playing' | 'finished' | 'abandoned' | 'closed';
export type Presence = 'online' | 'reconnecting' | 'replaced';

export const ROOM_ERROR_CODES = [
  'room.denied',
  'room.locked',
  'room.full',
  'room.closed',
  'room.notLobby',
  'room.notHost',
  'room.kicked',
  'room.seatGone',
  'room.abandoned',
  'room.badKey',
  'room.conflict',
  'room.badRequest',
] as const;

export type RoomErrorCode = (typeof ROOM_ERROR_CODES)[number];
export type OnlineErrorCode = RoomErrorCode | RuleErrorCode;

export type Seat = {
  readonly slot: number;
  readonly userId: string | null;
  readonly name: string;
  readonly isBot: boolean;
  readonly botLevel: BotLevel | null;
  readonly presence: Presence;
  readonly replaced: boolean;
  readonly lastSeenAt: number;
  readonly reconnectUntil: number | null;
};

export type RoomRecord = {
  readonly id: string;
  readonly code: string;
  readonly passwordHash: string;
  readonly status: RoomStatus;
  readonly hostUserId: string;
  readonly specialCards: boolean;
  readonly failedAttempts: number;
  readonly lockedUntil: number | null;
  readonly version: number;
  readonly sealed: string | null;
  readonly seats: readonly Seat[];
  readonly createdAt: number;
  readonly finishedAt: number | null;
};

export type PublicSeat = {
  readonly slot: number;
  readonly name: string;
  readonly isBot: boolean;
  readonly presence: Presence;
  readonly replaced: boolean;
  readonly cardCount: number;
};

export type PrivateView = {
  readonly roomId: string;
  readonly code: string;
  readonly status: RoomStatus;
  readonly version: number;
  readonly youAreHost: boolean;
  readonly yourSlot: number | null;
  readonly yourHand: readonly Card[];
  readonly seats: readonly PublicSeat[];
  readonly currentSlot: number | null;
  readonly claim: Animal | null;
  readonly pileCount: number;
  readonly winnerSlot: number | null;
  readonly loserSlot: number | null;
  readonly revealed: readonly { readonly cardId: string; readonly ownerId: string; readonly matched: boolean }[];
  readonly discards: readonly { readonly playerId: string; readonly animal: Animal }[];
};

export type ClientAction =
  | { readonly type: 'play'; readonly cardIds: readonly string[]; readonly claim: Animal }
  | { readonly type: 'add'; readonly cardIds: readonly string[] }
  | { readonly type: 'challenge'; readonly revealCardIds?: readonly string[] }
  | { readonly type: 'accept' };

export type RoomFailure = {
  readonly ok: false;
  readonly error: OnlineErrorCode;
  readonly room: RoomRecord | null;
};

export type RoomSuccess = {
  readonly ok: true;
  readonly room: RoomRecord;
  readonly key: string | null;
  readonly view: PrivateView;
  readonly botPending: boolean;
  readonly deleteRoom: boolean;
  readonly kickedUserId: string | null;
};

export type RoomOutcome = RoomSuccess | RoomFailure;

export type OpenedMatch = {
  readonly state: GameState;
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/online/__tests__/constants.test.ts --watchAll=false`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/online/constants.ts src/online/types.ts src/online/__tests__/constants.test.ts
git commit -m "feat: add online room types and spec constants"
```

---

### Task 2: Password hash, room key, and seal

**Files:**
- Create: `src/online/crypto.ts`
- Test: `src/online/__tests__/crypto.test.ts`

**Interfaces:**
- Consumes: `PBKDF2_ITERATIONS`, `KEY_SALT_PREFIX`, `GameState` from `@/engine`.
- Produces: `hashPassword(password, iterations?)`, `verifyPassword(password, hash)`, `deriveKey(password, roomId, iterations?)`, `sealState(state, key, roomId, version)`, `openState(sealed, key, roomId, version)`. `key` is base64 of 32 bytes. `hashPassword` returns `pbkdf2$<iterations>$<saltB64>$<hashB64>`.

- [ ] **Step 1: Write the failing test**

```ts
import { createGame } from '@/engine';
import { PBKDF2_ITERATIONS } from '../constants';
import { deriveKey, hashPassword, openState, sealState, verifyPassword } from '../crypto';

const fast = 1_000;

describe('room crypto', () => {
  it('stores a verifier that is not the password and not the room key', async () => {
    const hash = await hashPassword('forest', fast);
    const key = await deriveKey('forest', 'room-1', fast);
    expect(hash).not.toBe('forest');
    expect(hash.includes(key)).toBe(false);
    expect(await verifyPassword('forest', hash)).toBe(true);
    expect(await verifyPassword('woods', hash)).toBe(false);
  });

  it('derives the same key for the same password and room', async () => {
    const first = await deriveKey('forest', 'room-1', fast);
    const second = await deriveKey('forest', 'room-1', fast);
    const otherRoom = await deriveKey('forest', 'room-2', fast);
    expect(first).toBe(second);
    expect(first).not.toBe(otherRoom);
  });

  it('seals the state so the stored blob is not the json and not the key', async () => {
    const state = createGame({
      seed: 4,
      players: [
        { id: 's0', name: 'Ann' },
        { id: 's1', name: 'Bo' },
      ],
    });
    const key = await deriveKey('forest', 'room-1', fast);
    const sealed = await sealState(state, key, 'room-1', 1);
    expect(sealed.includes(key)).toBe(false);
    expect(sealed.includes(JSON.stringify(state))).toBe(false);
    expect(await openState(sealed, key, 'room-1', 1)).toEqual(state);
    expect(await openState(sealed, key, 'room-1', 2)).toBeNull();
    expect(await openState(sealed, await deriveKey('other', 'room-1', fast), 'room-1', 1)).toBeNull();
  });

  it('uses 100000 iterations in production', () => {
    expect(PBKDF2_ITERATIONS).toBe(100_000);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/online/__tests__/crypto.test.ts --watchAll=false`

Expected: FAIL, cannot find module `../crypto`.

- [ ] **Step 3: Implement Web Crypto helpers**

`src/online/crypto.ts`

```ts
import type { GameState } from '@/engine';
import { KEY_SALT_PREFIX, PBKDF2_ITERATIONS } from './constants';

const text = new TextEncoder();

function asBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function bytesToB64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function b64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function deriveBits(password: string, salt: Uint8Array, iterations: number, bits: number): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey('raw', asBuffer(text.encode(password)), 'PBKDF2', false, ['deriveBits']);
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: asBuffer(salt), iterations, hash: 'SHA-256' },
    material,
    bits,
  );
  return new Uint8Array(derived);
}

export async function hashPassword(password: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriveBits(password, salt, iterations, 256);
  return `pbkdf2$${iterations}$${bytesToB64(salt)}$${bytesToB64(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, rounds, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'pbkdf2' || !rounds || !saltB64 || !hashB64) {
    return false;
  }
  const iterations = Number(rounds);
  if (!Number.isInteger(iterations) || iterations < 1) {
    return false;
  }
  const actual = await deriveBits(password, b64ToBytes(saltB64), iterations, 256);
  const expected = b64ToBytes(hashB64);
  if (actual.length !== expected.length) {
    return false;
  }
  let diff = 0;
  for (let index = 0; index < actual.length; index += 1) {
    diff |= (actual[index] ?? 0) ^ (expected[index] ?? 0);
  }
  return diff === 0;
}

export async function deriveKey(password: string, roomId: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const bits = await deriveBits(password, text.encode(`${KEY_SALT_PREFIX}${roomId}`), iterations, 256);
  return bytesToB64(bits);
}

async function aesKey(keyB64: string, usage: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', asBuffer(b64ToBytes(keyB64)), 'AES-GCM', false, [usage]);
}

export async function sealState(state: GameState, key: string, roomId: string, version: number): Promise<string> {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: asBuffer(nonce), additionalData: asBuffer(text.encode(`${roomId}:${version}`)) },
      await aesKey(key, 'encrypt'),
      asBuffer(text.encode(JSON.stringify(state))),
    ),
  );
  const packed = new Uint8Array(nonce.length + cipher.length);
  packed.set(nonce, 0);
  packed.set(cipher, nonce.length);
  return bytesToB64(packed);
}

export async function openState(sealed: string, key: string, roomId: string, version: number): Promise<GameState | null> {
  try {
    const packed = b64ToBytes(sealed);
    const nonce = packed.slice(0, 12);
    const cipher = packed.slice(12);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: asBuffer(nonce), additionalData: asBuffer(text.encode(`${roomId}:${version}`)) },
      await aesKey(key, 'decrypt'),
      asBuffer(cipher),
    );
    const parsed: unknown = JSON.parse(new TextDecoder().decode(plain));
    if (!parsed || typeof parsed !== 'object' || !('players' in parsed) || !('seed' in parsed)) {
      return null;
    }
    return parsed as GameState;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/online/__tests__/crypto.test.ts --watchAll=false`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/online/crypto.ts src/online/__tests__/crypto.test.ts
git commit -m "feat: seal online matches with a password-derived key"
```

---

### Task 3: Redacted view

**Files:**
- Create: `src/online/redact.ts`
- Test: `src/online/__tests__/redact.test.ts`

**Interfaces:**
- Consumes: `PrivateView`, `RoomRecord`, `Seat`, `GameState`, `pileCards` is not exported for cards; count the pile from `state.pile`.
- Produces: `toPrivateView(room, state, actorUserId)`. Lobby passes `state = null`. Player id in the engine is `s${slot}`. Bot seats keep `name` empty; humans and replaced seats keep the typed name.

- [ ] **Step 1: Write the failing test**

```ts
import { createGame } from '@/engine';
import { toPrivateView } from '../redact';
import type { RoomRecord } from '../types';

function roomFor(state: ReturnType<typeof createGame>): RoomRecord {
  return {
    id: 'room-1',
    code: '000123',
    passwordHash: 'hash',
    status: 'playing',
    hostUserId: 'ann',
    specialCards: false,
    failedAttempts: 0,
    lockedUntil: null,
    version: 1,
    sealed: 'cipher',
    createdAt: 0,
    finishedAt: null,
    seats: state.players.map((player, slot) => ({
      slot,
      userId: slot === 0 ? 'ann' : null,
      name: player.name,
      isBot: player.isBot,
      botLevel: player.botLevel ?? null,
      presence: 'online' as const,
      replaced: false,
      lastSeenAt: 0,
      reconnectUntil: null,
    })),
  };
}

describe('toPrivateView', () => {
  it('returns one hand and hides the pile, the seed, and the other hand', () => {
    const state = createGame({
      seed: 8,
      players: [
        { id: 's0', name: 'Ann' },
        { id: 's1', name: 'Bo', isBot: true, botLevel: 'easy' },
      ],
    });
    const view = toPrivateView(roomFor(state), state, 'ann');
    const own = state.players[0]?.hand ?? [];
    const other = state.players[1]?.hand ?? [];
    expect(view.yourHand).toEqual(own);
    expect(view.yourSlot).toBe(0);
    expect(view.youAreHost).toBe(true);
    expect(view.seats.map((seat) => seat.cardCount)).toEqual([own.length, other.length]);
    expect(JSON.stringify(view).includes(state.seed.toString())).toBe(false);
    expect(other.every((card) => !JSON.stringify(view.yourHand).includes(card.id))).toBe(true);
    expect(state.pile.every((play) => play.cards.every((card) => !JSON.stringify(view).includes(card.id)))).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/online/__tests__/redact.test.ts --watchAll=false`

Expected: FAIL, cannot find module `../redact`.

- [ ] **Step 3: Implement the view**

`src/online/redact.ts`

```ts
import type { GameState } from '@/engine';
import type { PrivateView, RoomRecord } from './types';

export function seatPlayerId(slot: number): string {
  return `s${slot}`;
}

export function toPrivateView(room: RoomRecord, state: GameState | null, actorUserId: string): PrivateView {
  const actor = room.seats.find((seat) => seat.userId === actorUserId) ?? null;
  const self = state?.players.find((player) => player.id === (actor ? seatPlayerId(actor.slot) : '')) ?? null;
  const current = state?.players[state.currentPlayerIndex] ?? null;
  const currentSlot = current ? Number(current.id.slice(1)) : null;
  const slotOf = (playerId: string | null): number | null => {
    if (!playerId || !playerId.startsWith('s')) {
      return null;
    }
    const slot = Number(playerId.slice(1));
    return Number.isInteger(slot) ? slot : null;
  };
  return {
    roomId: room.id,
    code: room.code,
    status: room.status,
    version: room.version,
    youAreHost: room.hostUserId === actorUserId,
    yourSlot: actor?.slot ?? null,
    yourHand: self?.hand ?? [],
    seats: room.seats.map((seat) => ({
      slot: seat.slot,
      name: seat.name,
      isBot: seat.isBot,
      presence: seat.presence,
      replaced: seat.replaced,
      cardCount: state?.players.find((player) => player.id === seatPlayerId(seat.slot))?.hand.length ?? 0,
    })),
    currentSlot,
    claim: state?.claim ?? null,
    pileCount: state?.pile.reduce((sum, play) => sum + play.cards.length, 0) ?? 0,
    winnerSlot: slotOf(state?.winnerId ?? null),
    loserSlot: slotOf(state?.loserId ?? null),
    revealed: state?.lastChallenge?.revealed.map((card) => ({
      cardId: card.id,
      ownerId: card.ownerId,
      matched: state.lastChallenge?.matched ?? false,
    })) ?? [],
    discards: state?.discards.map((entry) => ({ playerId: entry.playerId, animal: entry.animal })) ?? [],
  };
}
```

Fix the revealed `matched` flag: it is per challenge, already on `lastChallenge.matched`, not per card. The map above repeats it. Keep that. `CardRevealed` also has `matched` per card on `RevealedCard`? Check `types.ts`: `RevealedCard` has no `matched`. `ChallengeRecord.matched` is one boolean. The view field stays as written.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/online/__tests__/redact.test.ts --watchAll=false`

Expected: PASS. The seed assertion is weak if a card count equals the seed; use seed `8` and assert `JSON.stringify(view).includes('"seed"')` is false instead if the numeric assertion flakes. Prefer:

```ts
expect(JSON.stringify(view)).not.toContain('"seed"');
expect(JSON.stringify(view)).not.toContain('"rngState"');
```

Replace the seed line in the test with those two lines if the first assertion fails.

- [ ] **Step 5: Commit**

```bash
git add src/online/redact.ts src/online/__tests__/redact.test.ts
git commit -m "feat: redact online views to one hand"
```

---

### Task 4: Lobby rules

**Files:**
- Create: `src/online/room.ts` (lobby exports only in this task; later tasks append)
- Create: `src/online/__tests__/fixture.ts`
- Test: `src/online/__tests__/lobby.test.ts`

**Interfaces:**
- Consumes: `hashPassword`, `verifyPassword`, `deriveKey`, `toPrivateView`, `RoomRecord`, constants.
- Produces: `createRoom`, `joinRoom`, `kickSeat`, `addBot`, `removeBot`, `startMatch`, `takeCode`. Tests pass `iterations: 1000` inside the room crypto option so the suite stays fast. Production callers omit it and get `PBKDF2_ITERATIONS`.

`CreateRoomInput`: `{ id, code, actorUserId, name, password, specialCards, now, iterations? }`.

`JoinInput`: `{ actorUserId, name, password: string | null, now, iterations? }`.

`takeCode(rooms, now, roll)` returns `{ code: string; closeIds: readonly string[] }`. `roll` returns an integer 0–9. It tries 20 times. A lobby whose every `lastSeenAt` is older than `LOBBY_IDLE_MS` is listed in `closeIds` and its code is free. Codes of `lobby` and `playing` rooms that are not closed collide.

- [ ] **Step 1: Write the failing tests**

```ts
import { addBot, createRoom, joinRoom, kickSeat, removeBot, startMatch, takeCode } from '../room';
import type { RoomRecord } from '../types';

const now = 1_000_000;
const fast = { iterations: 1_000 };

async function hostRoom(): Promise<RoomRecord> {
  const created = await createRoom(
    { id: 'room-1', code: '000111', actorUserId: 'host', name: 'Ann', password: 'forest', specialCards: false, now, ...fast },
  );
  if (!created.ok) {
    throw new Error(created.error);
  }
  return created.room;
}

describe('lobby', () => {
  it('rejects a short password and a blank name', async () => {
    const badPassword = await createRoom({ id: 'r', code: '000001', actorUserId: 'h', name: 'Ann', password: 'no', specialCards: false, now });
    const badName = await createRoom({ id: 'r', code: '000001', actorUserId: 'h', name: '  ', password: 'forest', specialCards: false, now });
    expect(badPassword.ok).toBe(false);
    expect(badName.ok).toBe(false);
    if (!badPassword.ok && !badName.ok) {
      expect(badPassword.error).toBe('room.badRequest');
      expect(badName.error).toBe('room.badRequest');
    }
  });

  it('locks the code after five failures and accepts the password after the minute', async () => {
    let room = await hostRoom();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failed = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: 'nope', now: now + attempt, ...fast });
      expect(failed.ok).toBe(false);
      if (!failed.ok && failed.room) {
        room = failed.room;
      }
    }
    const locked = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: 'forest', now: now + 5, ...fast });
    expect(locked.ok).toBe(false);
    if (!locked.ok) {
      expect(locked.error).toBe('room.locked');
    }
    const again = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: 'forest', now: now + 5 + 60_000, ...fast });
    expect(again.ok).toBe(true);
  });

  it('lets only the host add, remove, and kick in the lobby, then start from 2 seats', async () => {
    let room = await hostRoom();
    const stranger = await addBot(room, { actorUserId: 'guest', level: 'easy', now });
    expect(stranger.ok).toBe(false);
    const added = await addBot(room, { actorUserId: 'host', level: 'hard', now });
    expect(added.ok).toBe(true);
    if (!added.ok) {
      return;
    }
    room = added.room;
    const kicked = await kickSeat(room, { actorUserId: 'host', slot: 0, now });
    expect(kicked.ok).toBe(false);
    const removed = await removeBot(room, { actorUserId: 'host', slot: 1, now });
    expect(removed.ok).toBe(true);
    if (!removed.ok) {
      return;
    }
    const restarted = await addBot(removed.room, { actorUserId: 'host', level: 'easy', now });
    expect(restarted.ok).toBe(true);
    if (!restarted.ok) {
      return;
    }
    const started = await startMatch(restarted.room, { actorUserId: 'host', key: 'later', seed: 3, now });
    expect(started.ok).toBe(false);
  });
});
```

The last assertion is temporary until step 3 seals with a real key. Change it in the same step to the real start test below once `startMatch` exists. Do not leave `expect(started.ok).toBe(false)`.

Replace that last test's start lines with:

```ts
    const created = await createRoom({
      id: 'room-1', code: '000111', actorUserId: 'host', name: 'Ann', password: 'forest', specialCards: false, now, ...fast,
    });
    if (!created.ok || !created.key) {
      throw new Error('key');
    }
    const started = await startMatch(restarted.room, { actorUserId: 'host', key: created.key, seed: 3, now });
    expect(started.ok).toBe(true);
    if (started.ok) {
      expect(started.room.status).toBe('playing');
      expect(started.room.sealed).not.toBeNull();
      expect(started.view.yourHand.length).toBeGreaterThan(0);
    }
    const late = await joinRoom(started.ok ? started.room : room, {
      actorUserId: 'new', name: 'Cy', password: 'forest', now, ...fast,
    });
    expect(late.ok).toBe(false);
    if (!late.ok) {
      expect(late.error).toBe('room.notLobby');
    }
```

Add a code test in the same file:

```ts
describe('takeCode', () => {
  it('frees a lobby that has been idle for an hour', () => {
    const idle: RoomRecord = {
      id: 'old',
      code: '000222',
      passwordHash: 'x',
      status: 'lobby',
      hostUserId: 'h',
      specialCards: false,
      failedAttempts: 0,
      lockedUntil: null,
      version: 0,
      sealed: null,
      createdAt: 0,
      finishedAt: null,
      seats: [
        { slot: 0, userId: 'h', name: 'Ann', isBot: false, botLevel: null, presence: 'online', replaced: false, lastSeenAt: 0, reconnectUntil: null },
      ],
    };
    let n = 0;
    const taken = takeCode([idle], 60 * 60 * 1000, () => {
      n += 2;
      return n % 10;
    });
    expect(taken.closeIds).toEqual(['old']);
    expect(taken.code).toHaveLength(6);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/online/__tests__/lobby.test.ts --watchAll=false`

Expected: FAIL, cannot find module `../room`.

- [ ] **Step 3: Implement lobby transitions**

Put this in `src/online/room.ts`. Use `iterations` only for `hashPassword` and `deriveKey`. `startMatch` calls `createGame` and `sealState` from task 2. Player ids are `seatPlayerId(slot)` from `redact.ts`. Sort seats by slot before `createGame`. A bot seat passes `isBot: true` and its `botLevel`. A human seat passes `isBot: false`.

Behavior to satisfy the tests and the spec:

- `createRoom` trims the name, checks password length, hashes the password, derives the key, returns `key`, `deleteRoom: false`, `botPending: false`, `kickedUserId: null`, one seat at slot 0, `status: 'lobby'`, `version: 0`, `sealed: null`.
- `joinRoom` on a locked room (`lockedUntil` and `now < lockedUntil`) returns `room.locked` and the same room. When the lock has expired, reset `failedAttempts` to 0 and `lockedUntil` to null before checking the password. A wrong password increments `failedAttempts`; at 5 it sets `lockedUntil` to `now + LOCK_MS` and returns `room.denied` with the updated room. A right password resets the counter. The same `userId` gets the existing seat and a newly derived `key`. A new user in `lobby` takes the lowest free slot. Six occupied slots return `room.full`. A new user outside `lobby` returns `room.notLobby` when status is `playing`, otherwise `room.closed`.
- `addBot` and `removeBot` and `kickSeat` return `room.notHost` or `room.notLobby` without writing those errors onto a new hash. `kickSeat` cannot target the host slot. It sets `kickedUserId` to the removed user. `removeBot` only removes `isBot && !replaced`.
- `startMatch` requires the host, `lobby`, and 2–6 seats. It seals version 1. It does not return the key again (`key: null`). `youAreHost` is true for the host view, and `yourHand` is that seat's cards.
- `takeCode` builds a 6-digit string from twenty `roll()` calls, skipping codes still held by live rooms.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/online/__tests__/lobby.test.ts --watchAll=false`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/online/room.ts src/online/__tests__/lobby.test.ts
git commit -m "feat: add online lobby join, bots, and start"
```

---

### Task 5: Disconnect, replacement, and abandon

**Files:**
- Modify: `src/online/room.ts`
- Test: `src/online/__tests__/settle.test.ts`

**Interfaces:**
- Consumes: `startMatch`, `sealState`, `openState`, `decide`, `toBotView`, `createRng`, `applyAction`.
- Produces: `settleRoom(room, key, now)`, `heartbeat(room, { actorUserId, key, now })`, `leaveRoom(room, { actorUserId, key, now })`, `runBotStep(room, key, now)`. `reconnectUntil = lastSeenAt + STALE_MS + GRACE_MS`. Replacement sets `isBot: true`, `botLevel: 'medium'`, `userId: null`, `presence: 'replaced'`, `replaced: true`, and keeps `name` and the engine hand. `runBotStep` uses `createRng((state.seed + state.turnNumber * 997) >>> 0)` and `decide`. If the current engine player is not a bot, `botPending` is false and the room is unchanged.

- [ ] **Step 1: Write the failing test**

Build a started two-human room with `createRoom`, `joinRoom`, and `startMatch` at `iterations: 1000`. Remember `key` from create (the same password derives the same key). Then:

```ts
it('waits until the deadline and then seats a medium bot on the same cards', async () => {
  const before = openedHand(room, key, 's1');
  const waiting = await heartbeat(room, { actorUserId: 'host', key, now: room.seats[1]!.lastSeenAt + 15_000 });
  expect(waiting.ok && waiting.room.seats[1]?.presence).toBe('reconnecting');
  expect(await openedHand(waiting.ok ? waiting.room : room, key, 's1')).toEqual(before);
  const due = waiting.ok ? waiting.room.seats[1]?.reconnectUntil ?? 0 : 0;
  const replaced = await heartbeat(waiting.ok ? waiting.room : room, { actorUserId: 'host', key, now: due });
  expect(replaced.ok).toBe(true);
  if (replaced.ok) {
    expect(replaced.room.seats[1]).toMatchObject({ isBot: true, botLevel: 'medium', replaced: true, name: 'Bo', userId: null });
    expect(await openedHand(replaced.room, key, 's1')).toEqual(before);
  }
});

it('rejects another phone and leaves the cards sealed', async () => {
  const gone = await leaveRoom(room, { actorUserId: 'guest', key, now });
  const thief = await joinRoom(gone.ok ? gone.room : room, { actorUserId: 'thief', name: 'Cy', password: 'forest', now, iterations: 1_000 });
  expect(thief.ok).toBe(false);
  if (!thief.ok) {
    expect(thief.error).toBe('room.seatGone');
  }
});

it('abandons a match when the last human leaves', async () => {
  const first = await leaveRoom(room, { actorUserId: 'guest', key, now });
  const second = await leaveRoom(first.ok ? first.room : room, { actorUserId: 'host', key, now });
  expect(second.ok).toBe(true);
  if (second.ok) {
    expect(second.room.status).toBe('abandoned');
    expect(second.view.winnerSlot).toBeNull();
  }
});
```

`openedHand` is a test helper: `openState` then `players.find(id).hand`.

Add one bot-step test: after replacement, `runBotStep` when it is that seat's turn returns an action whose `playerId` is `s1`, and the call passed to a fake `decide` is a `BotView` (`hand` equals seat s1, `players` entries have `cardCount` and no `hand`). Inject `decide` as the last argument `runBotStep(room, key, now, decideFn)` so the test does not depend on the medium bot's choice. Default `decideFn` is the real `decide`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/online/__tests__/settle.test.ts --watchAll=false`

Expected: FAIL, `settleRoom` is not exported.

- [ ] **Step 3: Implement settle, heartbeat, leave, and one bot step**

`settleRoom` opens the seal. On null, return `room.badKey` and the original room. Seats with a `userId` and `now >= lastSeenAt + STALE_MS` become `reconnecting` and get `reconnectUntil` if it was null. Seats with `reconnectUntil !== null && now >= reconnectUntil` are replaced in both the seat list and `state.players` (`isBot: true`, `botLevel: 'medium'`). If no seat remains with `isBot === false`, set `status: 'abandoned'`, `finishedAt: now`, and do not run the bot. Otherwise seal at `version + 1` when any seat changed. Heartbeat of a still-human actor sets `presence: 'online'`, `reconnectUntil: null`, `lastSeenAt: now` after settle. `leaveRoom` in `lobby` by the host returns `deleteRoom: true` and `status: 'closed'`. `leaveRoom` in `playing` replaces that actor immediately, then uses the same abandon check. `runBotStep` no-ops when the current player is not a bot. It applies one `decide` result and seals `version + 1`. `botPending` is true when the player to move after that step `isBot`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest src/online/__tests__/settle.test.ts --watchAll=false`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/online/room.ts src/online/__tests__/settle.test.ts
git commit -m "feat: replace a disconnected online seat with a bot"
```

---

### Task 6: Moves, version conflicts, and exports

**Files:**
- Modify: `src/online/room.ts`
- Create: `src/online/index.ts`
- Modify: `eslint.config.js` (restrict `src/online/**` the same way as `src/engine/**`, and add `src/online` to the engine's forbidden patterns)
- Test: `src/online/__tests__/action.test.ts`

**Interfaces:**
- Consumes: `ClientAction`, `applyAction`, `settleRoom`.
- Produces: `applyRoomAction(room, { actorUserId, key, expectedVersion, action, now })`. The engine `playerId` is `s${slot}` of the actor seat. The body has no player id.

- [ ] **Step 1: Write the failing test**

Start a two-human match. Take a card id from seat `s1`'s hand and send it as `s0`'s play with the current version. Expect `ok: false`, `error: 'cardsNotInHand'`, and `sealed` unchanged.

Send `{ type: 'play', cardIds: <one id from s0>, claim: 'fox' }` from `guest`. Expect `outOfTurn` and the same `sealed`, because seat 0 moves first.

Send a legal play from `host` with `expectedVersion: room.version - 1` if version is at least 1, or `999` otherwise. Expect `room.conflict` and the same `sealed`.

Send the same legal play with the current version. Expect `ok: true` and a greater version.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest src/online/__tests__/action.test.ts --watchAll=false`

Expected: FAIL, `applyRoomAction` is not exported.

- [ ] **Step 3: Implement the action and the barrel**

`applyRoomAction` checks `expectedVersion === room.version` before opening. On mismatch return `room.conflict` and the original room. Open with the key. Map `ClientAction` to a `GameAction` by adding `playerId`. Call `applyAction`. On `!result.ok`, return that `error.code` and the original room. On success, if `result.state.phase === 'finished'`, set room `status: 'finished'` and `finishedAt: now`. Seal at `version + 1`. Set `botPending` when the current player `isBot`.

`src/online/index.ts` exports the constants, types, crypto functions, `toPrivateView`, `seatPlayerId`, and every room function.

In `eslint.config.js`, copy the engine `no-restricted-imports` block onto `src/online/**/*.{ts,tsx}` and add pattern `src/online` is unnecessary; add `'@/online'` and `'../online'` only on the engine block if the engine uses relative imports. The engine block's `patterns` array gains nothing unless a relative path could reach online. Add to the engine `paths` is not applicable. Add a second engine pattern: `../online` and `../online/**` are not covered by the engine folder. A restricted pattern `'**/online/**'` on `src/engine/**` is enough.

- [ ] **Step 4: Run the online tests, lint, and typecheck**

Run: `npx jest src/online --watchAll=false`

Expected: PASS

Run: `npx tsc --noEmit` and `npm run lint`

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/online eslint.config.js
git commit -m "feat: apply online moves only for the seated player"
```

---

### Task 7: Private schema

**Files:**
- Create: `supabase/migrations/<timestamp>_online_rooms.sql` via `supabase migration new online_rooms` (do not invent the filename).

**Interfaces:**
- Consumes: seat and room fields from `RoomRecord`.
- Produces: `private.rooms`, `private.seats`, `private.is_member(topic text)`, realtime select policy. No grants for `anon` or `authenticated` on the tables.

- [ ] **Step 1: Add the migration SQL**

```sql
create schema if not exists private;

create table private.rooms (
  id uuid primary key,
  code text not null,
  password_hash text not null,
  status text not null,
  host_user_id uuid not null,
  special_cards boolean not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  version integer not null default 0,
  sealed text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create unique index rooms_live_code
  on private.rooms (code)
  where status in ('lobby', 'playing');

create table private.seats (
  room_id uuid not null references private.rooms (id) on delete cascade,
  slot integer not null,
  user_id uuid,
  name text not null,
  is_bot boolean not null,
  bot_level text,
  presence text not null,
  replaced boolean not null default false,
  last_seen_at timestamptz not null,
  reconnect_until timestamptz,
  primary key (room_id, slot)
);

alter table private.rooms enable row level security;
alter table private.seats enable row level security;
revoke all on table private.rooms from anon, authenticated;
revoke all on table private.seats from anon, authenticated;

create or replace function private.is_member(topic text)
returns boolean
language sql
stable
security definer
set search_path = private
as $$
  select exists (
    select 1
    from seats
    where room_id = topic::uuid
      and user_id = auth.uid()
  );
$$;

revoke all on function private.is_member(text) from public;
grant execute on function private.is_member(text) to authenticated;

create policy "member reads room broadcast"
on realtime.messages
for select
to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and private.is_member((select realtime.topic()))
);
```

Do not run `alter table realtime.messages enable row level security`.

- [ ] **Step 2: Confirm the schema is not in the Data API**

In the Supabase project, exposed schemas stay `public` and `graphql_public`. `private` is absent. Anonymous sign-in is enabled. This is a dashboard step, recorded in the commit message body if the SQL alone cannot express it.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations
git commit -m "feat: add private tables for online rooms"
```

---

### Task 8: Edge function dispatcher

**Files:**
- Create: `supabase/functions/room/index.ts`
- Create: `supabase/functions/room/store.ts`

**Interfaces:**
- Consumes: every export of `src/online/index.ts` via a relative import `../../../src/online/index.ts`.
- Produces: `POST` body `{ op, ... }` where `op` is `create | join | kick | addBot | removeBot | start | heartbeat | leave | action | view`. The user id comes from `Authorization` JWT `sub`, never from the body. Responses are `{ ok: true, view, key, botPending }` or `{ ok: false, error }`. `key` is omitted except on create, join, and a join-shaped resume that included `password`.

- [ ] **Step 1: Map rows without logging secrets**

`store.ts` reads and writes `private.rooms` and `private.seats` with the service-role client (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). It returns `RoomRecord` with `lastSeenAt` and `lockedUntil` as epoch milliseconds. `catch` blocks log `error.name` only.

- [ ] **Step 2: Dispatch one operation**

`index.ts` verifies the JWT with the publishable/anon client `auth.getUser()`. Missing user returns 401 and `room.denied`. `create` calls `takeCode` on live rooms, then `createRoom`, then insert. `join` loads by code among `lobby` and `playing`, or `room.denied` if missing. After a playing `leave` or `settle` that sets `abandoned` or `finished`, the code column is kept but status leaves the unique index predicate, so the code is free. `action` calls `settleRoom` first; if `room.version` changed, return `room.conflict` plus the new `view` and do not call `applyRoomAction`. If the actor was replaced, return `room.seatGone`. Otherwise call `applyRoomAction`. If `botPending`, `EdgeRuntime.waitUntil` sleeps `BOT_DELAY_MS` and loops `runBotStep` while `botPending`, then broadcasts. The HTTP response returns before that loop, with the view after the human move.

Broadcast payload is exactly `{ roomId, version }`. Channel name is the room uuid. `private: true`.

A view request for `finished` or `abandoned` older than `RESULT_RETAIN_MS` deletes the row and returns `room.closed`.

- [ ] **Step 3: Deploy and probe three calls**

With a local or hosted function and a test user JWT:

1. `create` returns a 6-digit `view.code` and a `key`. A direct REST select of `private.rooms` with the anon key fails.
2. `join` with a wrong password returns `room.denied`. The fifth distinct failure returns `room.locked`.
3. `start` with a second seat, then `action` playing another seat's card id, returns `cardsNotInHand`. The stored `sealed` value does not contain the animal name `bear` as a JSON field (`"animal":"bear"`).

- [ ] **Step 4: Commit**

```bash
git add supabase/functions/room
git commit -m "feat: judge online rooms in an edge function"
```

---

### Task 9: Phone client and screens

**Files:**
- Modify: `package.json` / lockfile (`@supabase/supabase-js`, pin the installed version)
- Create: `src/services/onlineApi.ts`
- Create: `src/app/online.tsx`
- Create: `src/app/lobby.tsx`
- Create: `src/app/online-table.tsx`
- Modify: `src/app/mode.tsx`
- Modify: `src/i18n/ru.json`
- Modify: `src/i18n/en.json`
- Modify: `docs/privacy.md`
- Modify: `src/services/storage.ts` keys: `onlineSession` is not hand-rolled; Supabase auth storage uses `readValue` / `writeValue` / `removeValue`. Add `storageKeys.roomKey` = `online-room-key` and `storageKeys.roomId` = `online-room-id`.

**Interfaces:**
- Consumes: `PrivateView` fields. Env: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` (publishable key only).
- Produces: screens `/online`, `/lobby`, `/online-table`. The local table and `useGame` stay on the local path. Online does not call `persist` in `gameStore`.

- [ ] **Step 1: Add the dependency and the client**

Run: `npm install @supabase/supabase-js`

`onlineApi.ts` creates the client with an auth storage adapter over MMKV helpers. `signInAnonymously` runs once per launch when there is no session. `callRoom(op, body)` invokes `functions.invoke('room', { body: { op, ...body } })`. It attaches `key` from MMKV on `heartbeat`, `leave`, `action`, and `start`. It saves `key` when the response includes one. Heartbeat timer is `HEARTBEAT_MS` while the lobby or table is mounted.

- [ ] **Step 2: Add strings to both locale files**

Keys: `online.create`, `online.join`, `online.code`, `online.password`, `online.name`, `online.lobby`, `online.addBot`, `online.removeBot`, `online.kick`, `online.start`, `online.leave`, `online.leaveConfirm`, `online.botName` (`Бот {{n}}` / `Bot {{n}}`), `online.replaced` (`{{name}} вышла, место занял бот` / `{{name}} left and a bot took the seat`), `online.reconnecting`, `online.waiting` (`Ждём {{name}}` / `Waiting for {{name}}`), `online.youAreHost`, and one key per `room.*` code plus the existing rule codes if they are not already in `errors`.

The existing i18n key test must pass.

- [ ] **Step 3: Build the three screens**

`mode.tsx`: the online button is enabled and pushes `/online`. Drop the `soon` suffix.

`online.tsx`: two fields for create (name, password, special-cards switch) and three for join (code, password, name). Show `t('online.' + code)` or `t('errors.' + code)` from the response. Navigate to `/lobby` on success.

`lobby.tsx`: show `view.code`. The host also shows the password still held in component state from the create/join form (pass it through router params only for the password the user just typed; do not read it back from the server). List seats. Host sees add-bot level picker, remove, kick, and start. Start pushes `/online-table`. `room.kicked` and `room.closed` replace to `/mode`.

`online-table.tsx`: reuse `Card`, `Hand`, `Pile`, `PlayerSeat`, `ClaimBubble`, `PrimaryButton`. Hand is `view.yourHand`. Other seats show `cardCount` and, when `replaced`, the name plus `t('online.botName')` is wrong for replaced humans: show `seat.name` and a bot mark. When `presence === 'reconnecting'`, show `t('online.reconnecting')`. When it is their turn, show `t('online.waiting', { name })`. The first time a `replaced` slot appears in this mount, show `t('online.replaced', { name: seat.name })`. Actions call `action` and replace local state with the returned view. Do not draw the move before the response. Leave asks for confirmation, then `leave`, then `/mode`. `finished` goes to the existing results screen only if that screen can take a winner name param; otherwise show the winner name on this screen and a back button. Do not call `useGame.startGame`.

Subscribe to broadcast channel `view.roomId` with `config: { private: true }` and event `updated`. On it, call `view` and replace state.

- [ ] **Step 4: Update the privacy draft**

Replace the sentence that says the app sends nothing with: the online mode stores an anonymous Supabase session on the device, and the server stores the room code, display name, password hash, and encrypted match until the room is closed, finished and an hour has passed, or abandoned and an hour has passed. The app still does not read an advertising id.

- [ ] **Step 5: Run checks**

Run: `npm run lint`, `npx tsc --noEmit`, `npm test`

Expected: all green, including the i18n key test.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/services/onlineApi.ts src/services/storage.ts src/app/online.tsx src/app/lobby.tsx src/app/online-table.tsx src/app/mode.tsx src/i18n/ru.json src/i18n/en.json docs/privacy.md
git commit -m "feat: add online lobby and table screens"
```

---

## Spec coverage

- Code, password, anonymous seat, host powers, kick in lobby only: tasks 4 and 9.
- Redacted hands, seal, password-derived key, no key in the database: tasks 2, 3, 7, 8.
- Grace, replacement label, abandon: tasks 5 and 9.
- Version conflict and foreign cards: task 6.
- Realtime ping without cards, private channel membership: tasks 7 and 8.
- Function-owner trust boundary: global constraints; no hidden-deal task.
- i18n and privacy: task 9.

## Self-review notes

- Task 4's start test is the second block, the one that expects `status: 'playing'`. Ignore the earlier `toBe(false)` sketch; it is only there to say it was replaced.
- Bot display names are translated on the phone from an empty `name` plus `isBot && !replaced`. Replaced seats keep the human `name`. This keeps `ru` and `en` off the server.
- Tasks 5, 6, 8, and 9 specify the functions, the tests, and the call order. Their implementation is the behavior in those steps, using the types from tasks 1–3. Do not add a player id field to `ClientAction`.
