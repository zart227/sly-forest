import { openState } from '../crypto';
import { applyRoomAction, createRoom, joinRoom, startMatch } from '../room';
import type { RoomRecord } from '../types';

const now = 1_700_000_000_000;
const fast = { iterations: 1_000 };

async function startedRoom(): Promise<{ room: RoomRecord; key: string }> {
  const created = await createRoom({
    id: 'room-1',
    code: '000111',
    actorUserId: 'host',
    name: 'Ann',
    password: 'forest',
    specialCards: false,
    now,
    ...fast,
  });
  if (!created.ok || !created.key) {
    throw new Error('create');
  }
  const joined = await joinRoom(created.room, {
    actorUserId: 'guest',
    name: 'Bo',
    password: 'forest',
    now,
    ...fast,
  });
  if (!joined.ok) {
    throw new Error(joined.error);
  }
  const started = await startMatch(joined.room, { actorUserId: 'host', key: created.key, seed: 11, now });
  if (!started.ok) {
    throw new Error('start');
  }
  return { room: started.room, key: created.key };
}

describe('applyRoomAction', () => {
  it('keeps the seal when the card, seat, or version is wrong, then plays for the seated host', async () => {
    const { room, key } = await startedRoom();
    if (!room.sealed) {
      throw new Error('sealed');
    }
    const state = await openState(room.sealed, key, room.id, room.version);
    if (!state) {
      throw new Error('open');
    }
    const ownId = state.players.find((player) => player.id === 's0')?.hand[0]?.id;
    const foreignId = state.players.find((player) => player.id === 's1')?.hand[0]?.id;
    if (!ownId || !foreignId) {
      throw new Error('hand');
    }

    const stolen = await applyRoomAction(room, {
      actorUserId: 'host',
      key,
      expectedVersion: room.version,
      action: { type: 'play', cardIds: [foreignId], claim: 'fox' },
      now,
    });
    expect(stolen.ok).toBe(false);
    if (!stolen.ok) {
      expect(stolen.error).toBe('cardsNotInHand');
      expect(stolen.room).toBe(room);
      expect(stolen.room?.sealed).toBe(room.sealed);
    }

    const early = await applyRoomAction(room, {
      actorUserId: 'guest',
      key,
      expectedVersion: room.version,
      action: { type: 'play', cardIds: [ownId], claim: 'fox' },
      now,
    });
    expect(early.ok).toBe(false);
    if (!early.ok) {
      expect(early.error).toBe('outOfTurn');
      expect(early.room).toBe(room);
      expect(early.room?.sealed).toBe(room.sealed);
    }

    const staleVersion = room.version >= 1 ? room.version - 1 : 999;
    const stale = await applyRoomAction(room, {
      actorUserId: 'host',
      key,
      expectedVersion: staleVersion,
      action: { type: 'play', cardIds: [ownId], claim: 'fox' },
      now,
    });
    expect(stale.ok).toBe(false);
    if (!stale.ok) {
      expect(stale.error).toBe('room.conflict');
      expect(stale.room).toBe(room);
      expect(stale.room?.sealed).toBe(room.sealed);
    }

    const played = await applyRoomAction(room, {
      actorUserId: 'host',
      key,
      expectedVersion: room.version,
      action: { type: 'play', cardIds: [ownId], claim: 'fox' },
      now,
    });
    expect(played.ok).toBe(true);
    if (played.ok) {
      expect(played.room.version).toBeGreaterThan(room.version);
    }
  });
});
