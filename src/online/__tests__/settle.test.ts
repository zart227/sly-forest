import type { BotLevel, BotView, GameAction, Rng } from '@/engine';
import { openState, sealState } from '../crypto';
import { GRACE_MS, STALE_MS } from '../constants';
import { createRoom, heartbeat, joinRoom, leaveRoom, runBotStep, settleRoom, startMatch } from '../room';
import type { RoomRecord } from '../types';

const now = 1_700_000_000_000;
const fast = { iterations: 1_000 };

async function openedHand(room: RoomRecord, key: string, playerId: string) {
  if (!room.sealed) {
    return undefined;
  }
  const state = await openState(room.sealed, key, room.id, room.version);
  return state?.players.find((player) => player.id === playerId)?.hand;
}

async function botAboutToAccept(source: RoomRecord, key: string): Promise<RoomRecord> {
  const gone = await leaveRoom(source, { actorUserId: 'guest', key, now });
  if (!gone.ok || !gone.room.sealed) {
    throw new Error('sealed');
  }
  const opened = await openState(gone.room.sealed, key, gone.room.id, gone.room.version);
  if (!opened) {
    throw new Error('open');
  }
  const index = opened.players.findIndex((player) => player.id === 's1');
  const sealed = await sealState(
    { ...opened, currentPlayerIndex: index, pendingEmptyPlayerId: 's0' },
    key,
    gone.room.id,
    gone.room.version,
  );
  return { ...gone.room, sealed };
}

async function startedRoom(): Promise<{ room: RoomRecord; key: string }> {
  const created = await createRoom({
    id: 'room-1',
    code: '000111',
    actorUserId: 'host',
    name: 'Ann',
    password: '123456',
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
    password: '123456',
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

describe('settle', () => {
  let room: RoomRecord;
  let key: string;

  beforeEach(async () => {
    const started = await startedRoom();
    room = started.room;
    key = started.key;
  });

  it('waits until the deadline and then seats a medium bot on the same cards', async () => {
    const before = await openedHand(room, key, 's1');
    const waiting = await heartbeat(room, {
      actorUserId: 'host',
      key,
      now: room.seats[1]!.lastSeenAt + 15_000,
    });
    expect(waiting.ok && waiting.room.seats[1]?.presence).toBe('reconnecting');
    expect(waiting.ok && waiting.room.seats[1]?.reconnectUntil).toBe(
      room.seats[1]!.lastSeenAt + STALE_MS + GRACE_MS,
    );
    expect(await openedHand(waiting.ok ? waiting.room : room, key, 's1')).toEqual(before);
    const due = waiting.ok ? (waiting.room.seats[1]?.reconnectUntil ?? 0) : 0;
    const replaced = await heartbeat(waiting.ok ? waiting.room : room, {
      actorUserId: 'host',
      key,
      now: due,
    });
    expect(replaced.ok).toBe(true);
    if (replaced.ok) {
      expect(replaced.room.seats[1]).toMatchObject({
        isBot: true,
        botLevel: 'medium',
        replaced: true,
        name: 'Bo',
        userId: null,
        presence: 'replaced',
      });
      expect(await openedHand(replaced.room, key, 's1')).toEqual(before);
    }
  });

  it('rejects another phone and leaves the cards sealed', async () => {
    const before = await openedHand(room, key, 's1');
    const gone = await leaveRoom(room, { actorUserId: 'guest', key, now });
    const thief = await joinRoom(gone.ok ? gone.room : room, {
      actorUserId: 'thief',
      name: 'Cy',
      password: '123456',
      now,
      iterations: 1_000,
    });
    expect(thief.ok).toBe(false);
    if (!thief.ok) {
      expect(thief.error).toBe('room.seatGone');
      expect(thief.room).toBeNull();
    }
    expect(await openedHand(gone.ok ? gone.room : room, key, 's1')).toEqual(before);
  });

  it('abandons a match when the last human leaves', async () => {
    const first = await leaveRoom(room, { actorUserId: 'guest', key, now });
    const mid = first.ok ? first.room : room;
    const hand = await openedHand(mid, key, 's1');
    const second = await leaveRoom(mid, { actorUserId: 'host', key, now });
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.room.status).toBe('abandoned');
      expect(second.view.winnerSlot).toBeNull();
      expect(second.botPending).toBe(false);
      expect(await openedHand(second.room, key, 's1')).toEqual(hand);
    }
  });

  it('returns room.badKey and the original room when the seal does not open', async () => {
    const bad = await settleRoom(room, 'not-the-key', now);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.error).toBe('room.badKey');
      expect(bad.room).toEqual(room);
    }
  });

  it('closes the lobby when the host leaves', async () => {
    const created = await createRoom({
      id: 'room-2',
      code: '000222',
      actorUserId: 'host',
      name: 'Ann',
      password: '123456',
      specialCards: false,
      now,
      ...fast,
    });
    if (!created.ok || !created.key) {
      throw new Error('create');
    }
    const left = await leaveRoom(created.room, { actorUserId: 'host', key: created.key, now });
    expect(left.ok).toBe(true);
    if (left.ok) {
      expect(left.room.status).toBe('closed');
      expect(left.deleteRoom).toBe(true);
    }
  });

  it('refreshes lobby presence without a sealed match', async () => {
    const created = await createRoom({
      id: 'room-3',
      code: '000333',
      actorUserId: 'host',
      name: 'Ann',
      password: '123456',
      specialCards: false,
      now,
      ...fast,
    });
    if (!created.ok) {
      throw new Error('create');
    }
    const beat = await heartbeat(created.room, { actorUserId: 'host', key: 'dummy', now: now + 1_000 });
    expect(beat.ok).toBe(true);
    if (beat.ok) {
      expect(beat.room.seats[0]?.presence).toBe('online');
      expect(beat.room.seats[0]?.lastSeenAt).toBeGreaterThan(created.room.seats[0]!.lastSeenAt);
    }
  });

  it('plays one s1 action from a hand-only bot view', async () => {
    const idle = await runBotStep(room, key, now, () => {
      throw new Error('human turn');
    });
    expect(idle.ok).toBe(true);
    if (idle.ok) {
      expect(idle.botPending).toBe(false);
      expect(idle.room).toEqual(room);
    }

    const gone = await leaveRoom(room, { actorUserId: 'guest', key, now });
    if (!gone.ok || !gone.room.sealed) {
      throw new Error('sealed');
    }
    const opened = await openState(gone.room.sealed, key, gone.room.id, gone.room.version);
    if (!opened) {
      throw new Error('open');
    }
    const index = opened.players.findIndex((player) => player.id === 's1');
    const sealed = await sealState(
      { ...opened, currentPlayerIndex: index },
      key,
      gone.room.id,
      gone.room.version,
    );
    const turned: RoomRecord = { ...gone.room, sealed };
    const before = await openedHand(turned, key, 's1');

    const seen: { view: BotView | null; action: GameAction | null } = { view: null, action: null };
    const decideFn = (level: BotLevel, next: BotView, _rng: Rng): GameAction => {
      seen.view = next;
      const card = next.hand[0];
      if (level !== 'medium' || !card || card.kind !== 'animal') {
        throw new Error('expected a medium bot and an animal card');
      }
      const play: GameAction = { type: 'play', playerId: 's1', cardIds: [card.id], claim: card.animal };
      seen.action = play;
      return play;
    };

    const stepped = await runBotStep(turned, key, now, decideFn);
    expect(seen.action?.playerId).toBe('s1');
    expect(seen.view?.hand).toEqual(before);
    expect(
      seen.view?.players.every((player) => typeof player.cardCount === 'number' && !('hand' in player)),
    ).toBe(true);
    expect(stepped.ok).toBe(true);
    if (stepped.ok && stepped.room.sealed) {
      expect(stepped.room.version).toBe(turned.version + 1);
      const after = await openState(stepped.room.sealed, key, stepped.room.id, stepped.room.version);
      expect(after?.history[after.history.length - 1]).toMatchObject({ type: 'play', playerId: 's1' });
      expect(stepped.botPending).toBe(false);
    }
  });

  it('bumps the version when the next player is still a bot', async () => {
    const gone = await leaveRoom(room, { actorUserId: 'guest', key, now });
    if (!gone.ok || !gone.room.sealed) {
      throw new Error('sealed');
    }
    const opened = await openState(gone.room.sealed, key, gone.room.id, gone.room.version);
    if (!opened) {
      throw new Error('open');
    }
    const index = opened.players.findIndex((player) => player.id === 's1');
    const sealed = await sealState(
      {
        ...opened,
        currentPlayerIndex: index,
        players: opened.players.map((player) => ({ ...player, isBot: true, botLevel: 'medium' as const })),
      },
      key,
      gone.room.id,
      gone.room.version,
    );
    const turned: RoomRecord = { ...gone.room, sealed };
    const stepped = await runBotStep(turned, key, now, (_level, next) => {
      const card = next.hand[0];
      if (!card || card.kind !== 'animal') {
        throw new Error('card');
      }
      return { type: 'play', playerId: 's1', cardIds: [card.id], claim: card.animal };
    });
    expect(stepped.ok).toBe(true);
    if (stepped.ok) {
      expect(stepped.botPending).toBe(true);
      expect(stepped.room.version).toBe(turned.version + 1);
    }
  });

  it('marks a bot move that ends the match finished without a later human action', async () => {
    const ready = await botAboutToAccept(room, key);
    const finishedAt = now + 4_000;
    const finishing = await runBotStep(ready, key, finishedAt, () => ({
      type: 'accept',
      playerId: 's1',
    }));
    expect(finishing.ok).toBe(true);
    if (finishing.ok) {
      expect(finishing.room.status).toBe('finished');
      expect(finishing.room.finishedAt).toBe(finishedAt);
      expect(finishing.view.status).toBe('finished');
      expect(finishing.view.winnerSlot).toBe(0);
      expect(finishing.botPending).toBe(false);
    }
  });

  it('closes the lobby after the host grace deadline and ignores a fresh guest heartbeat', async () => {
    const created = await createRoom({
      id: 'room-host-grace',
      code: '000444',
      actorUserId: 'host',
      name: 'Ann',
      password: '123456',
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
      password: '123456',
      now,
      ...fast,
    });
    if (!joined.ok) {
      throw new Error('join');
    }
    const marked = await heartbeat(joined.room, {
      actorUserId: 'guest',
      key: created.key,
      now: now + STALE_MS,
    });
    expect(marked.ok).toBe(true);
    if (!marked.ok) {
      return;
    }
    expect(marked.room.status).toBe('lobby');
    expect(marked.room.seats.find((seat) => seat.userId === 'host')).toMatchObject({
      presence: 'reconnecting',
      reconnectUntil: now + STALE_MS + GRACE_MS,
    });
    const back = await heartbeat(marked.room, {
      actorUserId: 'host',
      key: created.key,
      now: now + STALE_MS + 1_000,
    });
    expect(back.ok).toBe(true);
    if (back.ok) {
      expect(back.room.status).toBe('lobby');
      expect(back.room.seats[0]).toMatchObject({ presence: 'online', reconnectUntil: null });
    }

    const waited = await heartbeat(joined.room, {
      actorUserId: 'guest',
      key: created.key,
      now: now + STALE_MS,
    });
    if (!waited.ok) {
      throw new Error('wait');
    }
    const deadline = now + STALE_MS + GRACE_MS;
    const closed = await heartbeat(waited.room, {
      actorUserId: 'guest',
      key: created.key,
      now: deadline,
    });
    expect(closed.ok).toBe(false);
    if (!closed.ok) {
      expect(closed.error).toBe('room.closed');
      expect(closed.room?.status).toBe('closed');
    }
    const guestStillFresh = closed.ok ? null : closed.room?.seats.find((seat) => seat.slot === 1);
    expect(guestStillFresh?.lastSeenAt).toBe(now + STALE_MS);

    const jumped = await heartbeat(joined.room, {
      actorUserId: 'guest',
      key: created.key,
      now: deadline,
    });
    expect(jumped.ok).toBe(false);
    if (!jumped.ok) {
      expect(jumped.error).toBe('room.closed');
    }
  });

  it('does not close a lobby when only a guest has gone quiet', async () => {
    const created = await createRoom({
      id: 'room-guest-stale',
      code: '000555',
      actorUserId: 'host',
      name: 'Ann',
      password: '123456',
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
      password: '123456',
      now: now - STALE_MS - GRACE_MS,
      ...fast,
    });
    if (!joined.ok) {
      throw new Error('join');
    }
    const beat = await heartbeat(joined.room, { actorUserId: 'host', key: created.key, now });
    expect(beat.ok).toBe(true);
    if (beat.ok) {
      expect(beat.room.status).toBe('lobby');
      expect(beat.room.seats.some((seat) => seat.userId === 'guest')).toBe(true);
    }
  });

  it('does not seat the same player again after the grace deadline', async () => {
    const guest = room.seats.find((seat) => seat.userId === 'guest');
    if (!guest) {
      throw new Error('guest');
    }
    const expired: RoomRecord = {
      ...room,
      seats: room.seats.map((seat) =>
        seat.userId === 'guest'
          ? { ...seat, lastSeenAt: now - STALE_MS - GRACE_MS, reconnectUntil: now }
          : seat,
      ),
    };
    const again = await joinRoom(expired, {
      actorUserId: 'guest',
      name: 'Bo',
      password: '123456',
      now,
      ...fast,
    });
    expect(again.ok).toBe(false);
    if (!again.ok) {
      expect(again.error).toBe('room.seatGone');
      expect(again.room?.seats.find((seat) => seat.slot === guest.slot)).toMatchObject({
        isBot: true,
        botLevel: 'medium',
        userId: null,
        replaced: true,
        presence: 'replaced',
      });
      expect(again.room?.seats.some((seat) => seat.userId === 'guest')).toBe(false);
      expect(again.room?.status).toBe('playing');
    }
  });

  it('returns the abandoned table to a member whose heartbeat replaces the last human', async () => {
    const due = now + STALE_MS + GRACE_MS;
    const quiet: RoomRecord = {
      ...room,
      seats: room.seats.map((seat) => ({ ...seat, reconnectUntil: due })),
    };
    const beat = await heartbeat(quiet, { actorUserId: 'host', key, now: due });
    expect(beat.ok).toBe(true);
    if (!beat.ok) {
      return;
    }
    expect(beat.room.status).toBe('abandoned');
    expect(beat.room.finishedAt).toBe(due);
    expect(beat.view.status).toBe('abandoned');
    expect(beat.view.winnerSlot).toBeNull();
    const later = await heartbeat(beat.room, { actorUserId: 'host', key, now: due + 1_000 });
    expect(later.ok).toBe(true);
    if (later.ok) {
      expect(later.view.status).toBe('abandoned');
      expect(later.room.status).toBe('abandoned');
    }
  });

  it('closes a lobby join after the host grace deadline instead of sitting the host back down', async () => {
    const created = await createRoom({
      id: 'room-host-rejoin',
      code: '000666',
      actorUserId: 'host',
      name: 'Ann',
      password: '123456',
      specialCards: false,
      now,
      ...fast,
    });
    if (!created.ok) {
      throw new Error('create');
    }
    const quiet: RoomRecord = {
      ...created.room,
      seats: created.room.seats.map((seat) =>
        seat.userId === 'host'
          ? { ...seat, lastSeenAt: now - STALE_MS - GRACE_MS, reconnectUntil: now }
          : seat,
      ),
    };
    const again = await joinRoom(quiet, {
      actorUserId: 'host',
      name: 'Ann',
      password: '123456',
      now,
      ...fast,
    });
    expect(again.ok).toBe(false);
    if (!again.ok) {
      expect(again.error).toBe('room.closed');
      expect(again.room?.status).toBe('closed');
    }
  });
});
