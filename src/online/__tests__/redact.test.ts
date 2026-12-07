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
    expect(JSON.stringify(view)).not.toContain('"seed"');
    expect(JSON.stringify(view)).not.toContain('"rngState"');
    const yourHandIds = new Set(view.yourHand.map((card) => card.id));
    expect(other.every((card) => !yourHandIds.has(card.id))).toBe(true);
    const exposedIds = new Set([
      ...view.yourHand.map((card) => card.id),
      ...view.revealed.map((entry) => entry.cardId),
    ]);
    expect(
      state.pile.every((play) => play.cards.every((card) => !exposedIds.has(card.id))),
    ).toBe(true);
  });
});