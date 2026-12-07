import { applyAction, createGame } from '@/engine';
import { openState, sealState } from '../crypto';
import { applyRoomAction, createRoom, joinRoom, startMatch } from '../room';
import type { RoomRecord, Seat } from '../types';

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

  it('maps a challenge index to one card in the last play and leaves the seal on a bad index', async () => {
    const { room, key } = await startedRoom();
    if (!room.sealed) {
      throw new Error('sealed');
    }
    const state = await openState(room.sealed, key, room.id, room.version);
    const hand = state?.players.find((player) => player.id === 's0')?.hand ?? [];
    const first = hand[0];
    const second = hand[1];
    if (!first || !second) {
      throw new Error('hand');
    }

    const played = await applyRoomAction(room, {
      actorUserId: 'host',
      key,
      expectedVersion: room.version,
      action: { type: 'play', cardIds: [first.id, second.id], claim: 'fox' },
      now,
    });
    expect(played.ok).toBe(true);
    if (!played.ok) {
      return;
    }

    const challenged = await applyRoomAction(played.room, {
      actorUserId: 'guest',
      key,
      expectedVersion: played.room.version,
      action: { type: 'challenge', revealIndex: 1 },
      now,
    });
    expect(challenged.ok).toBe(true);
    if (challenged.ok) {
      expect(challenged.view.revealed.map((card) => card.cardId)).toEqual([second.id]);
    }

    const missed = await applyRoomAction(played.room, {
      actorUserId: 'guest',
      key,
      expectedVersion: played.room.version,
      action: { type: 'challenge', revealIndex: 9 },
      now,
    });
    expect(missed.ok).toBe(false);
    if (!missed.ok) {
      expect(missed.error === 'invalidReveal' || missed.error === 'revealCountMismatch').toBe(true);
      expect(missed.room?.sealed).toBe(played.room.sealed);
    }
  });

  it('still challenges every card in reveal-all mode when no index is sent', async () => {
    const created = await createRoom({
      id: 'room-all',
      code: '000222',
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
    const dealt = createGame({
      seed: 3,
      players: [
        { id: 's0', name: 'Ann' },
        { id: 's1', name: 'Bo' },
      ],
      rules: { revealMode: 'all' },
    });
    const hostHand = dealt.players[0]?.hand ?? [];
    const first = hostHand[0];
    const second = hostHand[1];
    if (!first || !second) {
      throw new Error('hand');
    }
    const played = applyAction(dealt, {
      type: 'play',
      playerId: 's0',
      cardIds: [first.id, second.id],
      claim: 'fox',
    });
    if (!played.ok) {
      throw new Error(played.error.code);
    }
    const sealed = await sealState(played.state, created.key, created.room.id, 1);
    const guest: Seat = {
      slot: 1,
      userId: 'guest',
      name: 'Bo',
      isBot: false,
      botLevel: null,
      presence: 'online',
      replaced: false,
      lastSeenAt: now,
      reconnectUntil: null,
    };
    const host = created.room.seats[0];
    if (!host) {
      throw new Error('host');
    }
    const room: RoomRecord = {
      ...created.room,
      status: 'playing',
      version: 1,
      sealed,
      seats: [host, guest],
    };
    const challenged = await applyRoomAction(room, {
      actorUserId: 'guest',
      key: created.key,
      expectedVersion: room.version,
      action: { type: 'challenge' },
      now,
    });
    expect(challenged.ok).toBe(true);
    if (challenged.ok) {
      expect(challenged.view.revealed.map((card) => card.cardId).sort()).toEqual(
        [first.id, second.id].sort(),
      );
    }
  });
});
