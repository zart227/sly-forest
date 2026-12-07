import { applyAction, getLegalActions } from '../index';
import { animal, makeState, mustState, play } from './helpers';

function openClaim(allowBelieveOnLastCard: boolean) {
  return play(
    makeState(
      {
        p0: [animal('f1', 'fox'), animal('f2', 'fox')],
        p1: [animal('h1', 'hare'), animal('h2', 'hare')],
      },
      { rules: { allowBelieveOnLastCard } },
    ),
    'p0',
    'fox',
    ['f1'],
  );
}

function emptiedHand(allowBelieveOnLastCard: boolean) {
  return play(
    makeState(
      {
        p0: [animal('f1', 'fox')],
        p1: [animal('h1', 'hare'), animal('h2', 'hare')],
        p2: [animal('d1', 'deer'), animal('d2', 'deer')],
      },
      { rules: { allowBelieveOnLastCard } },
    ),
    'p0',
    'fox',
    ['f1'],
  );
}

describe('allowBelieveOnLastCard', () => {
  it.each([false, true])('allows an add onto an open claim when the setting is %s', (allowBelieveOnLastCard) => {
    const state = openClaim(allowBelieveOnLastCard);
    const added = applyAction(state, { type: 'add', playerId: 'p1', cardIds: ['h1'] });
    expect(added.ok).toBe(true);
    if (added.ok) {
      expect(added.state.claim).toBe('fox');
      expect(added.state.pile).toHaveLength(2);
      expect(added.state.pendingEmptyPlayerId).toBeNull();
    }
    const adds = getLegalActions(state, 'p1').filter((action) => action.type === 'add');
    expect(adds.some((action) => action.type === 'add' && action.cardIds.includes('h1'))).toBe(true);
  });

  it.each([false, true])(
    'rejects an add while an empty hand is waiting when the setting is %s',
    (allowBelieveOnLastCard) => {
      const state = emptiedHand(allowBelieveOnLastCard);
      expect(state.pendingEmptyPlayerId).toBe('p0');
      const added = applyAction(state, { type: 'add', playerId: 'p1', cardIds: ['h1'] });
      expect(added.ok).toBe(false);
      if (!added.ok) {
        expect(added.error.code).toBe('mustResolveEmptyHand');
      }
      expect(getLegalActions(state, 'p1').some((action) => action.type === 'add')).toBe(false);
    },
  );

  it('accepts an emptied hand only when the setting allows it', () => {
    const blocked = applyAction(emptiedHand(false), { type: 'accept', playerId: 'p1' });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error.code).toBe('cannotBelieve');
    }
    expect(getLegalActions(emptiedHand(false), 'p1').some((action) => action.type === 'accept')).toBe(false);

    const accepted = mustState(applyAction(emptiedHand(true), { type: 'accept', playerId: 'p1' }));
    expect(accepted.phase).toBe('finished');
    expect(accepted.winnerId).toBe('p0');
    expect(getLegalActions(emptiedHand(true), 'p1').some((action) => action.type === 'accept')).toBe(true);
  });
});
