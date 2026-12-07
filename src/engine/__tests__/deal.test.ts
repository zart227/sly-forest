import { countCards, createGame } from '../index';
import { animal, makeState } from './helpers';
import { resolveQuartets } from '../quartets';

function named(count: number) {
  return Array.from({ length: count }, (_, index) => ({ id: `p${index}`, name: `Player ${index}` }));
}

function cardsOwned(state: ReturnType<typeof createGame>, playerId: string): number {
  const hand = state.players.find((player) => player.id === playerId)?.hand.length ?? 0;
  const dropped = state.discards
    .filter((entry) => entry.playerId === playerId)
    .reduce((sum, entry) => sum + entry.cards.length, 0);
  return hand + dropped;
}

describe('deal', () => {
  it('deals 36 cards equally to 2, 3, 4 and 6 players', () => {
    for (const count of [2, 3, 4, 6]) {
      const state = createGame({ seed: 11, players: named(count) });
      const handSize = 36 / count;
      expect(state.cardsInPlay).toBe(36);
      expect(countCards(state)).toBe(36);
      expect(state.history[0]).toEqual({ type: 'deal', leftover: 0 });
      for (const player of state.players) {
        expect(cardsOwned(state, player.id)).toBe(handSize);
      }
      expect(state.players.every((player) => player.hand.every((card) => card.kind === 'animal'))).toBe(true);
    }
  });

  it('gives the extra cards to the earliest seats when the deck does not divide evenly', () => {
    const state = createGame({ seed: 11, players: named(5) });
    expect(state.cardsInPlay).toBe(36);
    expect(countCards(state)).toBe(36);
    expect(state.history[0]).toEqual({ type: 'deal', leftover: 0 });
    const owned = state.players.map((player) => cardsOwned(state, player.id)).sort((left, right) => left - right);
    expect(owned).toEqual([7, 7, 7, 7, 8]);
    expect(Math.max(...owned) - Math.min(...owned)).toBeLessThanOrEqual(1);
  });

  it('adds the three special cards when they are enabled, without an invented effect', () => {
    const state = createGame({
      seed: 4,
      rules: { specialCardsEnabled: true },
      players: named(4),
    });
    expect(state.cardsInPlay).toBe(39);
    expect(countCards(state)).toBe(39);
    const specials = state.players
      .flatMap((player) => player.hand)
      .filter((card) => card.kind === 'special')
      .map((card) => card.special)
      .sort();
    expect(specials).toEqual(['chameleon', 'dormouse', 'raven']);
    const owned = state.players.map((player) => cardsOwned(state, player.id)).sort((left, right) => left - right);
    expect(owned).toEqual([9, 10, 10, 10]);
  });

  it('repeats the same hands for the same seed and changes them for another seed', () => {
    const first = createGame({ seed: 21, players: named(4) });
    const second = createGame({ seed: 21, players: named(4) });
    const other = createGame({ seed: 22, players: named(4) });
    expect(first.players.map((player) => player.hand)).toEqual(second.players.map((player) => player.hand));
    expect(first.players.map((player) => player.hand)).not.toEqual(other.players.map((player) => player.hand));
  });

  it('rejects a player count outside 2..6', () => {
    expect(() => createGame({ seed: 1, players: named(1) })).toThrow(/Player count/);
    expect(() => createGame({ seed: 1, players: named(7) })).toThrow(/Player count/);
  });

  it('discards a quartet dealt at the start', () => {
    let found = false;
    for (let seed = 1; seed < 500; seed += 1) {
      const state = createGame({ seed, players: named(2) });
      if (state.discards.length === 0) {
        continue;
      }
      found = true;
      const discarded = new Set(state.discards.flatMap((entry) => entry.cards.map((card) => card.id)));
      for (const player of state.players) {
        for (const card of player.hand) {
          expect(discarded.has(card.id)).toBe(false);
        }
      }
      expect(state.history.some((event) => event.type === 'quartet')).toBe(true);
      expect(countCards(state)).toBe(state.cardsInPlay);
      break;
    }
    expect(found).toBe(true);
  });

  it('does not treat four wild cards as a quartet', () => {
    const state = resolveQuartets(
      makeState({
        p0: [animal('w1', 'fox'), wildCard('s1'), wildCard('s2'), wildCard('s3')],
        p1: [animal('f2', 'hare')],
      }),
    );
    expect(state.discards).toHaveLength(0);
    expect(state.phase).toBe('playing');
  });
});

function wildCard(id: string) {
  return { id, kind: 'special' as const, special: 'chameleon' as const };
}
