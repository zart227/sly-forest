import { applyAction } from '../index';
import { resolveQuartets } from '../quartets';
import { animal, handOf, makeState, mustState } from './helpers';

describe('quartets', () => {
  it('drops four of a kind face up when a challenge returns the fourth card', () => {
    let state = makeState(
      {
        p0: [animal('b1', 'bear'), animal('b2', 'bear'), animal('b3', 'bear')],
        p1: [animal('b4', 'bear'), animal('f1', 'fox'), animal('f2', 'fox')],
      },
      { currentPlayerIndex: 1 },
    );
    state = mustState(applyAction(state, { type: 'play', playerId: 'p1', claim: 'bear', cardIds: ['b4'] }));
    state = mustState(applyAction(state, { type: 'challenge', playerId: 'p0', revealCardIds: ['b4'] }));
    expect(state.discards).toEqual([
      expect.objectContaining({ playerId: 'p0', animal: 'bear' }),
    ]);
    expect(state.discards[0]?.cards).toHaveLength(4);
    expect(handOf(state, 'p0')).toHaveLength(0);
    expect(state.phase).toBe('finished');
    expect(state.winnerId).toBe('p0');
    expect(state.history.some((event) => event.type === 'quartet' && event.animal === 'bear')).toBe(true);
  });

  it('discards a quartet without ending the turn when the player still has cards', () => {
    let state = makeState(
      {
        p0: [animal('b1', 'bear'), animal('b2', 'bear'), animal('b3', 'bear'), animal('f0', 'fox')],
        p1: [animal('b4', 'bear'), animal('h1', 'hare')],
      },
      { currentPlayerIndex: 1 },
    );
    state = mustState(applyAction(state, { type: 'play', playerId: 'p1', claim: 'bear', cardIds: ['b4'] }));
    state = mustState(applyAction(state, { type: 'challenge', playerId: 'p0', revealCardIds: ['b4'] }));
    expect(handOf(state, 'p0').map((card) => card.id)).toEqual(['f0']);
    expect(state.phase).toBe('playing');
    expect(state.players[state.currentPlayerIndex]?.id).toBe('p0');
    expect(state.turnNumber).toBeGreaterThan(1);
  });

  it('ends the game when the opening deal sheds a player down to nothing', () => {
    const state = resolveQuartets(
      makeState({
        p0: [animal('b1', 'bear'), animal('b2', 'bear'), animal('b3', 'bear'), animal('b4', 'bear')],
        p1: [animal('f1', 'fox')],
      }),
    );
    expect(state.phase).toBe('finished');
    expect(state.winnerId).toBe('p0');
    expect(state.loserId).toBe('p1');
    expect(handOf(state, 'p0')).toHaveLength(0);
  });
});
