import { createGame, createRng, toBotView } from '../../engine';
import { createBot } from '../createBot';
import { simulateGame } from '../simulate';

describe('hard versus easy', () => {
  it('decides under 50 ms without artificial delay', () => {
    const state = createGame({
      seed: 11,
      players: [
        { id: 'a', name: 'A', isBot: true, botLevel: 'hard' },
        { id: 'b', name: 'B', isBot: true, botLevel: 'easy' },
      ],
    });
    const bot = createBot('hard', createRng(3));
    const started = Date.now();
    bot.decide(toBotView(state, 'a'));
    expect(Date.now() - started).toBeLessThan(50);
  });

  it('lets hard win more than half of matches against easy', () => {
    let hardWins = 0;
    const games = 120;
    for (let seed = 1; seed <= games; seed += 1) {
      const result = simulateGame({
        seed,
        players: [
          { id: 'hard', name: 'Hard', level: 'hard' },
          { id: 'easy', name: 'Easy', level: 'easy' },
        ],
      });
      if (result.state.winnerId === 'hard') {
        hardWins += 1;
      }
    }
    expect(hardWins).toBeGreaterThan(games / 2);
    expect(hardWins).toBeLessThan(games);
  }, 60000);
});
