import { applyAction } from '../index';
import { animal, handOf, makeState, mustState, play } from './helpers';

describe('play and add', () => {
  const fox = animal('f1', 'fox');
  const bears = [animal('b1', 'bear'), animal('b2', 'bear'), animal('b3', 'bear')];

  it('starts a claim and gives the turn to the next player', () => {
    const state = play(
      makeState({
        p0: [fox, ...bears],
        p1: [animal('h1', 'hare')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    expect(state.claim).toBe('fox');
    expect(state.pile).toHaveLength(1);
    expect(state.pile[0]?.cards.map((card) => card.id)).toEqual(['f1']);
    expect(handOf(state, 'p0').map((card) => card.id)).toEqual(['b1', 'b2', 'b3']);
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.history.some((event) => event.type === 'play' && event.count === 1 && event.claim === 'fox')).toBe(
      true,
    );
  });

  it('allows five cards in one play', () => {
    const cards = [
      animal('c1', 'owl'),
      animal('c2', 'owl'),
      animal('c3', 'wolf'),
      animal('c4', 'deer'),
      animal('c5', 'hare'),
    ];
    const state = play(makeState({ p0: cards, p1: [animal('x', 'fox')] }), 'p0', 'owl', cards.map((card) => card.id));
    expect(state.pile[0]?.cards).toHaveLength(5);
    expect(handOf(state, 'p0')).toHaveLength(0);
    expect(state.pendingEmptyPlayerId).toBe('p0');
  });

  it('adds cards under the same claim', () => {
    let state = play(
      makeState({
        p0: [fox, animal('f2', 'fox')],
        p1: [animal('f3', 'fox'), animal('h1', 'hare')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    state = mustState(applyAction(state, { type: 'add', playerId: 'p1', cardIds: ['f3'] }));
    expect(state.claim).toBe('fox');
    expect(state.pile).toHaveLength(2);
    expect(state.pile.reduce((sum, entry) => sum + entry.cards.length, 0)).toBe(2);
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.history.some((event) => event.type === 'add' && event.playerId === 'p1')).toBe(true);
  });

  it('rejects a new claim while a pile is open and an add before any claim', () => {
    const started = play(
      makeState({
        p0: [fox, animal('f2', 'fox')],
        p1: [animal('h1', 'hare'), animal('h2', 'hare')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    const secondClaim = applyAction(started, {
      type: 'play',
      playerId: 'p1',
      claim: 'hare',
      cardIds: ['h1'],
    });
    expect(secondClaim.ok).toBe(false);
    if (!secondClaim.ok) {
      expect(secondClaim.error.code).toBe('claimAlreadyActive');
    }
    const earlyAdd = applyAction(makeState({ p0: [fox], p1: [animal('h1', 'hare')] }), {
      type: 'add',
      playerId: 'p0',
      cardIds: ['f1'],
    });
    expect(earlyAdd.ok).toBe(false);
    if (!earlyAdd.ok) {
      expect(earlyAdd.error.code).toBe('noActiveClaim');
    }
  });
});
