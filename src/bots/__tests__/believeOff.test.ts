import { createRng, randomLegalAction } from '../../engine';
import { animal, makeState, play } from '../../engine/__tests__/helpers';
import { simulateGame } from '../simulate';

describe('bots when believe-on-last-card is off', () => {
  it('finishes the match and still adds cards', () => {
    const result = simulateGame({
      seed: 4,
      rules: { allowBelieveOnLastCard: false },
      players: [
        { id: 'p0', name: 'Easy', level: 'easy' },
        { id: 'p1', name: 'Medium', level: 'medium' },
        { id: 'p2', name: 'Hard', level: 'hard' },
      ],
    });

    expect(result.state.phase).toBe('finished');
    expect(result.state.history.some((event) => event.type === 'add')).toBe(true);
    expect(result.state.history.some((event) => event.type === 'accept')).toBe(false);
  });

  it('lets the random bot add onto an open claim when belief is off', () => {
    const state = play(
      makeState(
        {
          p0: [animal('f1', 'fox'), animal('f2', 'fox')],
          p1: [animal('h1', 'hare'), animal('h2', 'hare')],
        },
        { rules: { allowBelieveOnLastCard: false } },
      ),
      'p0',
      'fox',
      ['f1'],
    );
    const kinds = Array.from({ length: 20 }, (_, seed) => randomLegalAction(state, createRng(seed)).type);
    expect(kinds).toContain('add');
  });
});
