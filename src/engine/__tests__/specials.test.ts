import { applyAction, countCards, getLegalActions } from '../index';
import { animal, handOf, makeState, mustState, play, special } from './helpers';

function ids(state: ReturnType<typeof makeState>, playerId: string): string[] {
  return handOf(state, playerId)
    .map((card) => card.id)
    .sort();
}

describe('special cards', () => {
  it('rejects a dormouse or raven inside an ordinary claim', () => {
    const state = makeState({
      p0: [special('d', 'dormouse'), animal('b1', 'bear')],
      p1: [animal('h1', 'hare')],
    });
    const played = applyAction(state, { type: 'play', playerId: 'p0', claim: 'bear', cardIds: ['d'] });
    expect(played.ok).toBe(false);
    if (!played.ok) {
      expect(played.error.code).toBe('specialNotInClaim');
    }
  });

  it('gives the pile to the last slap and burns the dormouse', () => {
    const state = play(
      makeState({
        p0: [animal('b1', 'bear'), animal('b2', 'bear')],
        p1: [special('d', 'dormouse'), animal('h1', 'hare')],
        p2: [animal('f1', 'fox')],
      }),
      'p0',
      'bear',
      ['b1'],
    );
    const started = mustState(applyAction(state, { type: 'playSpecial', playerId: 'p1', cardId: 'd' }));
    expect(started.pendingSpecial).toMatchObject({ kind: 'slap', playerId: 'p1' });
    expect(started.burned.map((card) => card.id)).toEqual(['d']);
    const first = mustState(applyAction(started, { type: 'slap', playerId: 'p1' }));
    const second = mustState(applyAction(first, { type: 'slap', playerId: 'p0' }));
    const resolved = mustState(applyAction(second, { type: 'slap', playerId: 'p2' }));
    expect(resolved.pendingSpecial).toBeNull();
    expect(resolved.claim).toBeNull();
    expect(ids(resolved, 'p2')).toEqual(['b1', 'f1']);
    expect(ids(resolved, 'p0')).toEqual(['b2']);
    expect(ids(resolved, 'p1')).toEqual(['h1']);
    expect(resolved.players[resolved.currentPlayerIndex]?.id).toBe('p2');
    expect(countCards(resolved)).toBe(countCards(state));
  });

  it('passes the turn when a dormouse is played onto an empty table', () => {
    const state = makeState({
      p0: [special('d', 'dormouse'), animal('b1', 'bear')],
      p1: [animal('h1', 'hare')],
    });
    const started = mustState(applyAction(state, { type: 'playSpecial', playerId: 'p0', cardId: 'd' }));
    const slapped = mustState(applyAction(started, { type: 'slap', playerId: 'p1' }));
    const resolved = mustState(applyAction(slapped, { type: 'slap', playerId: 'p0' }));
    expect(resolved.pile).toEqual([]);
    expect(ids(resolved, 'p0')).toEqual(['b1']);
    expect(ids(resolved, 'p1')).toEqual(['h1']);
    expect(resolved.players[resolved.currentPlayerIndex]?.id).toBe('p1');
    expect(resolved.burned.map((card) => card.id)).toEqual(['d']);
  });

  it('lets a player win by shedding a last dormouse when someone else slaps last', () => {
    const state = play(
      makeState({
        p0: [animal('b1', 'bear'), animal('f1', 'fox')],
        p1: [special('d', 'dormouse')],
      }),
      'p0',
      'bear',
      ['b1'],
    );
    const started = mustState(applyAction(state, { type: 'playSpecial', playerId: 'p1', cardId: 'd' }));
    const first = mustState(applyAction(started, { type: 'slap', playerId: 'p1' }));
    const resolved = mustState(applyAction(first, { type: 'slap', playerId: 'p0' }));
    expect(resolved.phase).toBe('finished');
    expect(resolved.winnerId).toBe('p1');
    expect(ids(resolved, 'p0')).toEqual(['b1', 'f1']);
  });

  it('gives the central pile to the liar when the opened fishing card does not match', () => {
    const state = play(
      makeState({
        p0: [animal('b1', 'bear'), animal('f1', 'fox')],
        p1: [special('r', 'raven'), animal('h1', 'hare')],
        p2: [animal('d1', 'deer'), animal('o1', 'owl')],
      }),
      'p0',
      'bear',
      ['b1'],
    );
    const started = mustState(applyAction(state, { type: 'playSpecial', playerId: 'p1', cardId: 'r' }));
    expect(started.pendingSpecial).toMatchObject({ kind: 'fish', waitingFor: ['p2', 'p0'] });
    const offered = mustState(applyAction(started, { type: 'fishOffer', playerId: 'p2', cardId: 'o1' }));
    const ready = mustState(applyAction(offered, { type: 'fishOffer', playerId: 'p0', cardId: 'f1' }));
    const resolved = mustState(
      applyAction(ready, { type: 'fishReveal', playerId: 'p1', targetPlayerId: 'p0' }),
    );
    expect(resolved.lastChallenge?.matched).toBe(false);
    expect(resolved.lastChallenge?.pileTakerId).toBe('p0');
    expect(ids(resolved, 'p0')).toEqual(['b1', 'f1']);
    expect(ids(resolved, 'p2')).toEqual(['d1', 'o1']);
    expect(ids(resolved, 'p1')).toEqual(['h1']);
    expect(resolved.burned.map((card) => card.id)).toEqual(['r']);
    expect(resolved.players[resolved.currentPlayerIndex]?.id).toBe('p0');
    expect(countCards(resolved)).toBe(countCards(state));
  });

  it('gives the central pile to the raven player when the opened card is honest', () => {
    const state = play(
      makeState({
        p0: [animal('b1', 'bear'), animal('f1', 'fox')],
        p1: [special('r', 'raven'), animal('h1', 'hare')],
        p2: [animal('b2', 'bear')],
      }),
      'p0',
      'bear',
      ['b1'],
    );
    const started = mustState(applyAction(state, { type: 'playSpecial', playerId: 'p1', cardId: 'r' }));
    const offered = mustState(applyAction(started, { type: 'fishOffer', playerId: 'p2', cardId: 'b2' }));
    const ready = mustState(applyAction(offered, { type: 'fishOffer', playerId: 'p0', cardId: 'f1' }));
    expect(countCards(ready)).toBe(countCards(state));
    const resolved = mustState(
      applyAction(ready, { type: 'fishReveal', playerId: 'p1', targetPlayerId: 'p2' }),
    );
    expect(resolved.lastChallenge?.matched).toBe(true);
    expect(ids(resolved, 'p1')).toEqual(['b1', 'h1']);
    expect(ids(resolved, 'p2')).toEqual(['b2']);
    expect(ids(resolved, 'p0')).toEqual(['f1']);
    expect(resolved.players[resolved.currentPlayerIndex]?.id).toBe('p1');
  });

  it('burns a lone raven when nobody has named an animal', () => {
    const state = makeState({
      p0: [special('r', 'raven')],
      p1: [animal('h1', 'hare')],
    });
    const resolved = mustState(applyAction(state, { type: 'playSpecial', playerId: 'p0', cardId: 'r' }));
    expect(resolved.phase).toBe('finished');
    expect(resolved.winnerId).toBe('p0');
    expect(resolved.burned.map((card) => card.id)).toEqual(['r']);
  });

  it('keeps a raven in hand when a normal card can still be played', () => {
    const state = makeState({
      p0: [special('r', 'raven'), animal('b1', 'bear')],
      p1: [animal('h1', 'hare')],
    });
    expect(getLegalActions(state, 'p0').some((action) => action.type === 'playSpecial')).toBe(false);
    const rejected = applyAction(state, { type: 'playSpecial', playerId: 'p0', cardId: 'r' });
    expect(rejected.ok).toBe(false);
  });
});
