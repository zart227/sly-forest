import { applyAction, countCards, createGame, createRng } from '../index';
import { randomLegalAction } from '../randomLegalBot';

function duplicateIds(state: ReturnType<typeof createGame>): string[] {
  const ids = [
    ...state.players.flatMap((player) => player.hand.map((card) => card.id)),
    ...state.pile.flatMap((play) => play.cards.map((card) => card.id)),
    ...state.discards.flatMap((entry) => entry.cards.map((card) => card.id)),
    ...state.burned.map((card) => card.id),
  ];
  const seen = new Set<string>();
  return ids.filter((id) => {
    if (seen.has(id)) {
      return true;
    }
    seen.add(id);
    return false;
  });
}

describe('random legal bot', () => {
  it('finishes 500 games and keeps every card', () => {
    for (let seed = 1; seed <= 500; seed += 1) {
      const playerCount = 2 + (seed % 5);
      let state = createGame({
        seed,
        players: Array.from({ length: playerCount }, (_, index) => ({ id: `p${index}`, name: `P${index}` })),
      });
      const rng = createRng(seed + 1000);
      let steps = 0;
      while (state.phase === 'playing') {
        if (steps >= 4000) {
          throw new Error(`Seed ${seed} did not finish.`);
        }
        const result = applyAction(state, randomLegalAction(state, rng));
        if (!result.ok) {
          throw new Error(`Seed ${seed} rejected ${result.error.code}`);
        }
        state = result.state;
        steps += 1;
      }
      expect(countCards(state)).toBe(state.cardsInPlay);
      expect(state.cardsInPlay).toBe(36);
      expect(duplicateIds(state)).toEqual([]);
      expect(state.winnerId).not.toBeNull();
      const winner = state.players.find((player) => player.id === state.winnerId);
      expect(winner?.hand).toHaveLength(0);
    }
  }, 60000);
});
