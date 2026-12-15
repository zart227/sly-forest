import { openState } from '../crypto';
import { GRACE_MS, STALE_MS } from '../constants';
import {
  addBot,
  createRoom,
  heartbeat,
  joinRoom,
  kickSeat,
  leaveRoom,
  removeBot,
  setBotLevel,
  setSpecialCards,
  startMatch,
  takeCode,
  validRoomCode,
} from '../room';
import type { RoomRecord } from '../types';

const now = 1_000_000;
const fast = { iterations: 1_000 };

async function hostRoom(): Promise<RoomRecord> {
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
  if (!created.ok) {
    throw new Error(created.error);
  }
  return created.room;
}

describe('lobby', () => {
  it('requires a 6-digit room code before a lobby lookup', () => {
    expect(validRoomCode('012345')).toBe(true);
    expect(validRoomCode('12345')).toBe(false);
    expect(validRoomCode('1234567')).toBe(false);
    expect(validRoomCode('12ab56')).toBe(false);
    expect(validRoomCode('123 56')).toBe(false);
  });

  it('rejects a short password and a blank name', async () => {
    const badPassword = await createRoom({
      id: 'r',
      code: '000001',
      actorUserId: 'h',
      name: 'Ann',
      password: 'no',
      specialCards: false,
      now,
    });
    const badName = await createRoom({
      id: 'r',
      code: '000001',
      actorUserId: 'h',
      name: '  ',
      password: '123456',
      specialCards: false,
      now,
    });
    expect(badPassword.ok).toBe(false);
    expect(badName.ok).toBe(false);
    if (!badPassword.ok && !badName.ok) {
      expect(badPassword.error).toBe('room.badRequest');
      expect(badName.error).toBe('room.badRequest');
    }
  });

  it('rejects a join password that is not 6 digits before counting a failure', async () => {
    const room = await hostRoom();
    const short = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: '12345', now, ...fast });
    const letters = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: 'abcdef', now, ...fast });
    const long = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: '1234567', now, ...fast });
    expect(short.ok).toBe(false);
    expect(letters.ok).toBe(false);
    expect(long.ok).toBe(false);
    if (!short.ok && !letters.ok && !long.ok) {
      expect(short.error).toBe('room.badRequest');
      expect(letters.error).toBe('room.badRequest');
      expect(long.error).toBe('room.badRequest');
      expect(short.room?.failedAttempts ?? room.failedAttempts).toBe(0);
      expect(letters.room?.failedAttempts ?? room.failedAttempts).toBe(0);
      expect(long.room?.failedAttempts ?? room.failedAttempts).toBe(0);
    }
  });

  it('locks the code after five failures and accepts the password after the minute', async () => {
    let room = await hostRoom();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failed = await joinRoom(room, {
        actorUserId: 'guest',
        name: 'Bo',
        password: '000000',
        now: now + attempt,
        ...fast,
      });
      expect(failed.ok).toBe(false);
      if (!failed.ok && failed.room) {
        room = failed.room;
      }
    }
    const locked = await joinRoom(room, {
      actorUserId: 'guest',
      name: 'Bo',
      password: '123456',
      now: now + 5,
      ...fast,
    });
    expect(locked.ok).toBe(false);
    if (!locked.ok) {
      expect(locked.error).toBe('room.locked');
    }
    const again = await joinRoom(room, {
      actorUserId: 'guest',
      name: 'Bo',
      password: '123456',
      now: now + 5 + 60_000,
      ...fast,
    });
    expect(again.ok).toBe(true);
  });

  it('keeps failed attempts when the room is full', async () => {
    let room = await hostRoom();
    for (let bot = 0; bot < 5; bot += 1) {
      const added = await addBot(room, { actorUserId: 'host', level: 'easy', now });
      expect(added.ok).toBe(true);
      if (added.ok) {
        room = added.room;
      }
    }
    room = { ...room, failedAttempts: 4 };
    const full = await joinRoom(room, {
      actorUserId: 'newbie',
      name: 'Cy',
      password: '123456',
      now,
      ...fast,
    });
    expect(full.ok).toBe(false);
    if (!full.ok) {
      expect(full.error).toBe('room.full');
      expect(full.room?.failedAttempts).toBe(4);
    }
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
      actorUserId: 'new',
      name: 'Cy',
      password: '123456',
      now,
      ...fast,
    });
    expect(late.ok).toBe(false);
    if (!late.ok) {
      expect(late.error).toBe('room.notLobby');
    }
  });
});

describe('lobby version', () => {
  it('stays at 0 when the room is created', async () => {
    const room = await hostRoom();
    expect(room.version).toBe(0);
  });

  it('increments version when a guest joins the lobby', async () => {
    const room = await hostRoom();
    const joined = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: '123456', now, ...fast });
    expect(joined.ok).toBe(true);
    if (joined.ok) {
      expect(joined.room.version).toBe(room.version + 1);
      expect(joined.view.version).toBe(room.version + 1);
    }
  });

  it('increments version when a wrong password is persisted', async () => {
    const room = await hostRoom();
    const failed = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: '000000', now, ...fast });
    expect(failed.ok).toBe(false);
    if (!failed.ok && failed.room) {
      expect(failed.room.failedAttempts).toBe(1);
      expect(failed.room.version).toBe(room.version + 1);
    }
  });

  it('increments version when the host adds a bot', async () => {
    const room = await hostRoom();
    const added = await addBot(room, { actorUserId: 'host', level: 'easy', now });
    expect(added.ok).toBe(true);
    if (added.ok) {
      expect(added.room.version).toBe(room.version + 1);
    }
  });

  it('increments version when the host removes a bot', async () => {
    const room = await hostRoom();
    const added = await addBot(room, { actorUserId: 'host', level: 'easy', now });
    if (!added.ok) {
      throw new Error('bot');
    }
    const removed = await removeBot(added.room, { actorUserId: 'host', slot: 1, now });
    expect(removed.ok).toBe(true);
    if (removed.ok) {
      expect(removed.room.version).toBe(added.room.version + 1);
    }
  });

  it('increments version when the host kicks a guest', async () => {
    const room = await hostRoom();
    const joined = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: '123456', now, ...fast });
    if (!joined.ok) {
      throw new Error('join');
    }
    const kicked = await kickSeat(joined.room, { actorUserId: 'host', slot: 1, now });
    expect(kicked.ok).toBe(true);
    if (kicked.ok) {
      expect(kicked.room.version).toBe(joined.room.version + 1);
    }
  });

  it('increments version when a lobby heartbeat touches a seat', async () => {
    const room = await hostRoom();
    const beat = await heartbeat(room, { actorUserId: 'host', key: 'dummy', now: now + 1_000 });
    expect(beat.ok).toBe(true);
    if (beat.ok) {
      expect(beat.room.seats[0]?.lastSeenAt).toBe(now + 1_000);
      expect(beat.room.version).toBe(room.version + 1);
    }
  });

  it('increments version when the host grace deadline closes the lobby', async () => {
    const room = await hostRoom();
    const closed = await heartbeat(room, {
      actorUserId: 'host',
      key: 'dummy',
      now: now + STALE_MS + GRACE_MS,
    });
    expect(closed.ok).toBe(false);
    if (!closed.ok) {
      expect(closed.error).toBe('room.closed');
      expect(closed.room?.status).toBe('closed');
      expect(closed.room?.version).toBe(room.version + 1);
    }
  });

  it('increments version when a guest leaves the lobby', async () => {
    const room = await hostRoom();
    const joined = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: '123456', now, ...fast });
    if (!joined.ok) {
      throw new Error('join');
    }
    const left = await leaveRoom(joined.room, { actorUserId: 'guest', key: 'dummy', now });
    expect(left.ok).toBe(true);
    if (left.ok) {
      expect(left.room.seats).toHaveLength(1);
      expect(left.room.version).toBe(joined.room.version + 1);
    }
  });

  it('increments version when the host leaves and closes the lobby', async () => {
    const room = await hostRoom();
    const left = await leaveRoom(room, { actorUserId: 'host', key: 'dummy', now });
    expect(left.ok).toBe(true);
    if (left.ok) {
      expect(left.room.status).toBe('closed');
      expect(left.deleteRoom).toBe(true);
      expect(left.room.version).toBe(room.version + 1);
    }
  });

  it('increments version when the host starts the match', async () => {
    const room = await hostRoom();
    const added = await addBot(room, { actorUserId: 'host', level: 'easy', now });
    if (!added.ok) {
      throw new Error('bot');
    }
    const basis: RoomRecord = { ...added.room, version: added.room.version + 3 };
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
      throw new Error('key');
    }
    const started = await startMatch(basis, { actorUserId: 'host', key: created.key, seed: 3, now });
    expect(started.ok).toBe(true);
    if (started.ok && started.room.sealed) {
      expect(started.room.version).toBe(basis.version + 1);
      const opened = await openState(started.room.sealed, created.key, started.room.id, started.room.version);
      expect(opened).not.toBeNull();
    }
  });

  it('does not bump version on a lobby heartbeat that changes nothing', async () => {
    const room = await hostRoom();
    const beat = await heartbeat(room, { actorUserId: 'host', key: 'dummy', now });
    expect(beat.ok).toBe(true);
    if (beat.ok) {
      expect(beat.room.version).toBe(room.version);
      expect(beat.room.seats[0]?.lastSeenAt).toBe(now);
    }
  });

  it('does not bump version when a locked lobby rejects the password', async () => {
    let room = await hostRoom();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failed = await joinRoom(room, {
        actorUserId: 'guest',
        name: 'Bo',
        password: '000000',
        now: now + attempt,
        ...fast,
      });
      expect(failed.ok).toBe(false);
      if (!failed.ok && failed.room) {
        room = failed.room;
      }
    }
    const locked = await joinRoom(room, {
      actorUserId: 'guest',
      name: 'Bo',
      password: '123456',
      now: now + 5,
      ...fast,
    });
    expect(locked.ok).toBe(false);
    if (!locked.ok) {
      expect(locked.error).toBe('room.locked');
      expect(locked.room?.version).toBe(room.version);
    }
  });

  it('does not bump version when the same guest rejoins without a lobby change', async () => {
    const room = await hostRoom();
    const joined = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: '123456', now, ...fast });
    if (!joined.ok) {
      throw new Error('join');
    }
    const again = await joinRoom(joined.room, {
      actorUserId: 'guest',
      name: 'Bo',
      password: '123456',
      now,
      ...fast,
    });
    expect(again.ok).toBe(true);
    if (again.ok) {
      expect(again.room.version).toBe(joined.room.version);
    }
  });

  it('lets the host turn special cards on in the lobby and rejects everyone else', async () => {
    const room = await hostRoom();
    const guest = await setSpecialCards(room, { actorUserId: 'guest', specialCards: true });
    expect(guest.ok).toBe(false);
    const changed = await setSpecialCards(room, { actorUserId: 'host', specialCards: true });
    expect(changed.ok).toBe(true);
    if (!changed.ok) {
      return;
    }
    expect(changed.room.specialCards).toBe(true);
    expect(changed.view.specialCards).toBe(true);
    expect(changed.room.version).toBe(room.version + 1);
    const same = await setSpecialCards(changed.room, { actorUserId: 'host', specialCards: true });
    expect(same.ok).toBe(true);
    if (same.ok) {
      expect(same.room.version).toBe(changed.room.version);
    }
    const withBot = await addBot(changed.room, { actorUserId: 'host', level: 'easy', now });
    if (!withBot.ok) {
      throw new Error('bot');
    }
    const created = await createRoom({
      id: 'room-key',
      code: '000333',
      actorUserId: 'host',
      name: 'Ann',
      password: '123456',
      specialCards: false,
      now,
      ...fast,
    });
    if (!created.ok || !created.key) {
      throw new Error('key');
    }
    const started = await startMatch(withBot.room, { actorUserId: 'host', key: created.key, seed: 1, now });
    if (!started.ok) {
      throw new Error('start');
    }
    const late = await setSpecialCards(started.room, { actorUserId: 'host', specialCards: false });
    expect(late.ok).toBe(false);
    if (!late.ok) {
      expect(late.error).toBe('room.notLobby');
    }
  });

  it('lets the host change a lobby bot from easy to hard', async () => {
    const room = await hostRoom();
    const added = await addBot(room, { actorUserId: 'host', level: 'easy', now });
    if (!added.ok) {
      throw new Error('bot');
    }
    const guest = await setBotLevel(added.room, { actorUserId: 'guest', slot: 1, level: 'hard' });
    expect(guest.ok).toBe(false);
    const changed = await setBotLevel(added.room, { actorUserId: 'host', slot: 1, level: 'hard' });
    expect(changed.ok).toBe(true);
    if (changed.ok) {
      expect(changed.room.seats.find((seat) => seat.slot === 1)?.botLevel).toBe('hard');
      expect(changed.view.seats.find((seat) => seat.slot === 1)?.botLevel).toBe('hard');
    }
    const missing = await setBotLevel(added.room, { actorUserId: 'host', slot: 4, level: 'medium' });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error).toBe('room.seatGone');
    }
  });
});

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
      botStepAt: null,
      seats: [
        {
          slot: 0,
          userId: 'h',
          name: 'Ann',
          isBot: false,
          botLevel: null,
          presence: 'online',
          replaced: false,
          lastSeenAt: 0,
          reconnectUntil: null,
        },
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
