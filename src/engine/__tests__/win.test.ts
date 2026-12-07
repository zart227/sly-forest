import { applyAction } from '../index';
import { animal, handOf, makeState, mustState, play } from './helpers';

describe('win and loss', () => {
  it('makes the player who emptied their hand the winner when the next player accepts', () => {
    let state = play(
      makeState({
        p0: [animal('f1', 'fox')],
        p1: [animal('h1', 'hare')],
        p2: [animal('d1', 'deer'), animal('d2', 'deer'), animal('o1', 'owl'), animal('w1', 'wolf')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    expect(state.pendingEmptyPlayerId).toBe('p0');
    state = mustState(applyAction(state, { type: 'accept', playerId: 'p1' }));
    expect(state.phase).toBe('finished');
    expect(state.winnerId).toBe('p0');
    expect(state.loserId).toBe('p2');
    expect(handOf(state, 'p0')).toHaveLength(0);
  });

  it('cancels an empty hand when the last play was a lie', () => {
    let state = play(
      makeState({
        p0: [animal('f1', 'fox')],
        p1: [animal('h1', 'hare'), animal('h2', 'hare')],
      }),
      'p0',
      'bear',
      ['f1'],
    );
    state = mustState(applyAction(state, { type: 'challenge', playerId: 'p1', revealCardIds: ['f1'] }));
    expect(state.phase).toBe('playing');
    expect(state.winnerId).toBeNull();
    expect(state.pendingEmptyPlayerId).toBeNull();
    expect(handOf(state, 'p0').map((card) => card.id)).toEqual(['f1']);
    expect(state.players[state.currentPlayerIndex]?.id).toBe('p0');
  });

  it('confirms the win when the emptying play was true', () => {
    let state = play(
      makeState({
        p0: [animal('f1', 'fox')],
        p1: [animal('h1', 'hare')],
        p2: [animal('d1', 'deer'), animal('d2', 'deer'), animal('d3', 'deer')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    state = mustState(applyAction(state, { type: 'challenge', playerId: 'p1', revealCardIds: ['f1'] }));
    expect(state.phase).toBe('finished');
    expect(state.winnerId).toBe('p0');
    expect(state.loserId).toBe('p2');
    expect(handOf(state, 'p1').map((card) => card.id)).toEqual(['h1', 'f1']);
  });

  it('breaks a loser tie by the earliest seat', () => {
    let state = play(
      makeState({
        p0: [animal('f1', 'fox')],
        p1: [animal('h1', 'hare'), animal('h2', 'hare')],
        p2: [animal('d1', 'deer'), animal('d2', 'deer')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    state = mustState(applyAction(state, { type: 'accept', playerId: 'p1' }));
    expect(state.loserId).toBe('p1');
  });
});
