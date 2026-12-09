import { addBot, createRoom, joinRoom, kickSeat, removeBot, startMatch, takeCode } from '../room';
import type { RoomRecord } from '../types';

const now = 1_000_000;
const fast = { iterations: 1_000 };

async function hostRoom(): Promise<RoomRecord> {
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
  if (!created.ok) {
    throw new Error(created.error);
  }
  return created.room;
}

describe('lobby', () => {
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
      password: 'forest',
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

  it('rejects a join password outside 4 to 32 characters before counting a failure', async () => {
    const room = await hostRoom();
    const short = await joinRoom(room, { actorUserId: 'guest', name: 'Bo', password: 'abc', now, ...fast });
    const long = await joinRoom(room, {
      actorUserId: 'guest',
      name: 'Bo',
      password: 'a'.repeat(33),
      now,
      ...fast,
    });
    expect(short.ok).toBe(false);
    expect(long.ok).toBe(false);
    if (!short.ok && !long.ok) {
      expect(short.error).toBe('room.badRequest');
      expect(long.error).toBe('room.badRequest');
      expect(short.room?.failedAttempts ?? room.failedAttempts).toBe(0);
      expect(long.room?.failedAttempts ?? room.failedAttempts).toBe(0);
    }
  });

  it('locks the code after five failures and accepts the password after the minute', async () => {
    let room = await hostRoom();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failed = await joinRoom(room, {
        actorUserId: 'guest',
        name: 'Bo',
        password: 'nope',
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
      password: 'forest',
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
      password: 'forest',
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
      password: 'forest',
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
      password: 'forest',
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
      password: 'forest',
      now,
      ...fast,
    });
    expect(late.ok).toBe(false);
    if (!late.ok) {
      expect(late.error).toBe('room.notLobby');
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
