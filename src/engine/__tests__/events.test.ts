import { applyAction, createGame, getLegalActions } from '../index';
import { animal, makeState, mustState } from './helpers';

describe('engine events and legal actions', () => {
  it('emits a claim when cards are played', () => {
    const state = makeState({
      p0: [animal('f1', 'fox'), animal('f2', 'fox')],
      p1: [animal('h1', 'hare')],
    });
    const result = applyAction(state, { type: 'play', playerId: 'p0', claim: 'fox', cardIds: ['f1'] });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.events.map((event) => event.type)).toEqual(['CardsPlayed', 'ClaimMade']);
  });

  it('emits a reveal and a taken pile when a bluff is called', () => {
    const played = mustState(
      applyAction(
        makeState({
          p0: [animal('f1', 'fox'), animal('b1', 'bear')],
          p1: [animal('h1', 'hare')],
        }),
        { type: 'play', playerId: 'p0', claim: 'hare', cardIds: ['f1'] },
      ),
    );
    const result = applyAction(played, { type: 'challenge', playerId: 'p1', revealCardIds: ['f1'] });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.events.map((event) => event.type)).toEqual(['BluffCalled', 'CardRevealed', 'PileTaken']);
    const taken = result.events.find((event) => event.type === 'PileTaken');
    expect(taken).toMatchObject({ playerId: 'p0', burned: false });
  });

  it('lists only in-turn moves of one to five cards', () => {
    const state = makeState({
      p0: [
        animal('a', 'fox'),
        animal('b', 'fox'),
        animal('c', 'fox'),
        animal('d', 'fox'),
        animal('e', 'fox'),
        animal('f', 'hare'),
      ],
      p1: [animal('h', 'hare')],
    });
    const legal = getLegalActions(state, 'p0');
    expect(getLegalActions(state, 'p1')).toEqual([]);
    expect(legal.every((action) => action.type === 'play' && action.cardIds.length >= 1 && action.cardIds.length <= 5)).toBe(
      true,
    );
    expect(legal.some((action) => action.type === 'play' && action.cardIds.length === 6)).toBe(false);
  });

  it('deals thirty-six cards and keeps hands within one card', () => {
    for (const count of [2, 3, 4, 5, 6]) {
      const state = createGame({
        seed: count,
        players: Array.from({ length: count }, (_, index) => ({ id: `p${index}`, name: `P${index}` })),
      });
      const dealt = state.players.map((player) => {
        const dropped = state.discards
          .filter((entry) => entry.playerId === player.id)
          .reduce((sum, entry) => sum + entry.cards.length, 0);
        return player.hand.length + dropped;
      });
      expect(dealt.reduce((sum, size) => sum + size, 0) + state.burned.length).toBe(36);
      expect(Math.max(...dealt) - Math.min(...dealt)).toBeLessThanOrEqual(1);
    }
  });
});
