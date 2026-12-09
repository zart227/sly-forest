import { countCards, type BotLevel } from '../../engine';
import { simulateGame } from '../simulate';

const TABLES: readonly (readonly BotLevel[])[] = [
  ['easy', 'easy'],
  ['easy', 'easy', 'medium'],
  ['easy', 'medium', 'hard'],
  ['medium', 'medium', 'hard', 'easy'],
  ['hard', 'hard', 'medium', 'easy', 'easy'],
  ['easy', 'easy', 'medium', 'medium', 'hard', 'hard'],
];

describe('bot simulation', () => {
  it('finishes 1000 games without hanging or losing cards', () => {
    for (let seed = 1; seed <= 1000; seed += 1) {
      const levels = TABLES[(seed - 1) % TABLES.length] ?? ['easy', 'easy'];
      const result = simulateGame({
        seed,
        players: levels.map((level, index) => ({
          id: `p${index}`,
          name: `Bot ${index}`,
          level,
        })),
        ...(seed % 7 === 0 ? { rules: { specialCardsEnabled: true } } : {}),
      });
      expect(result.state.phase).toBe('finished');
      expect(result.steps).toBeGreaterThan(0);
      expect(result.steps).toBeLessThan(4000);
      const winner = result.state.players.find((player) => player.id === result.state.winnerId);
      expect(winner?.hand).toHaveLength(0);
      expect(result.state.loserId).not.toBe(result.state.winnerId);
      expect(countCards(result.state)).toBe(result.state.cardsInPlay);
    }
  }, 180000);
});
