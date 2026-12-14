import { applyAction, type GameState } from '../index';
import { animal, handOf, makeState, mustState, play, special } from './helpers';

function challenge(state: GameState, playerId: string, revealCardIds?: readonly string[]): GameState {
  return mustState(
    applyAction(
      state,
      revealCardIds ? { type: 'challenge', playerId, revealCardIds } : { type: 'challenge', playerId },
    ),
  );
}

describe('challenge', () => {
  it('gives the pile to the bluffer when the revealed card does not match', () => {
    let state = play(
      makeState({
        p0: [animal('fox1', 'fox'), animal('b1', 'bear')],
        p1: [animal('h1', 'hare'), animal('h2', 'hare')],
      }),
      'p0',
      'bear',
      ['fox1'],
    );
    state = challenge(state, 'p1', ['fox1']);
    expect(state.lastChallenge?.matched).toBe(false);
    expect(state.lastChallenge?.pileTakerId).toBe('p0');
    expect(state.pile).toHaveLength(0);
    expect(state.claim).toBeNull();
    expect(
      handOf(state, 'p0')
        .map((card) => card.id)
        .sort(),
    ).toEqual(['b1', 'fox1']);
    expect(state.players[state.currentPlayerIndex]?.id).toBe('p0');
  });

  it('gives the pile to the challenger when the revealed card matches', () => {
    let state = play(
      makeState({
        p0: [animal('fox1', 'fox'), animal('b1', 'bear')],
        p1: [animal('h1', 'hare')],
      }),
      'p0',
      'fox',
      ['fox1'],
    );
    state = challenge(state, 'p1', ['fox1']);
    expect(state.lastChallenge?.matched).toBe(true);
    expect(handOf(state, 'p1').map((card) => card.id)).toEqual(['h1', 'fox1']);
    expect(handOf(state, 'p0').map((card) => card.id)).toEqual(['b1']);
    expect(state.players[state.currentPlayerIndex]?.id).toBe('p1');
  });

  it('only allows a reveal from the last play by default', () => {
    let state = play(
      makeState({
        p0: [animal('f1', 'fox'), animal('f2', 'fox')],
        p1: [animal('h1', 'hare'), animal('d1', 'deer')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    state = mustState(applyAction(state, { type: 'add', playerId: 'p1', cardIds: ['h1'] }));
    const early = applyAction(state, { type: 'challenge', playerId: 'p0', revealCardIds: ['f1'] });
    expect(early.ok).toBe(false);
    if (!early.ok) {
      expect(early.error.code).toBe('invalidReveal');
    }
    const last = challenge(state, 'p0', ['h1']);
    expect(last.lastChallenge?.matched).toBe(false);
    expect(last.lastChallenge?.pileTakerId).toBe('p1');
    expect(
      handOf(last, 'p1')
        .map((card) => card.id)
        .sort(),
    ).toEqual(['d1', 'f1', 'h1']);
    expect(handOf(last, 'p0').map((card) => card.id)).toEqual(['f2']);
  });

  it('gives the challenger the whole pile, including earlier plays, when the card matches', () => {
    let state = play(
      makeState({
        p0: [animal('f1', 'fox'), animal('b1', 'bear')],
        p1: [animal('f2', 'fox'), animal('h1', 'hare')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    state = mustState(applyAction(state, { type: 'add', playerId: 'p1', cardIds: ['f2'] }));
    state = challenge(state, 'p0', ['f2']);
    expect(state.lastChallenge?.matched).toBe(true);
    expect(
      handOf(state, 'p0')
        .map((card) => card.id)
        .sort(),
    ).toEqual(['b1', 'f1', 'f2']);
    expect(handOf(state, 'p1').map((card) => card.id)).toEqual(['h1']);
  });

  it('gives the bluffer the whole pile when a mixed play is opened on the wrong animal', () => {
    let state = play(
      makeState({
        p0: [animal('f1', 'fox'), animal('h1', 'hare')],
        p1: [animal('b1', 'bear'), animal('d1', 'deer'), animal('w1', 'wolf')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    state = mustState(applyAction(state, { type: 'add', playerId: 'p1', cardIds: ['b1', 'd1'] }));
    state = challenge(state, 'p0', ['d1']);
    expect(state.lastChallenge?.matched).toBe(false);
    expect(state.lastChallenge?.pileTakerId).toBe('p1');
    expect(
      handOf(state, 'p1')
        .map((card) => card.id)
        .sort(),
    ).toEqual(['b1', 'd1', 'f1', 'w1']);
    expect(handOf(state, 'p0').map((card) => card.id)).toEqual(['h1']);
  });

  it('opens the whole pile when revealMode is all', () => {
    let state = play(
      makeState(
        {
          p0: [animal('f1', 'fox'), animal('f2', 'fox')],
          p1: [animal('h1', 'hare'), animal('d1', 'deer')],
        },
        { rules: { revealMode: 'all' } },
      ),
      'p0',
      'fox',
      ['f1'],
    );
    state = mustState(applyAction(state, { type: 'add', playerId: 'p1', cardIds: ['h1'] }));
    state = challenge(state, 'p0');
    expect(state.lastChallenge?.matched).toBe(false);
    expect(state.lastChallenge?.revealed).toHaveLength(2);
    expect(state.lastChallenge?.pileTakerId).toBe('p1');
  });

  it('treats one mismatch as a lie when every card is revealed', () => {
    const state = play(
      makeState(
        {
          p0: [animal('f1', 'fox'), animal('b1', 'bear'), animal('h1', 'hare')],
          p1: [animal('d1', 'deer')],
        },
        { rules: { revealMode: 'all' } },
      ),
      'p0',
      'fox',
      ['f1', 'b1'],
    );
    const resolved = challenge(state, 'p1');
    expect(resolved.lastChallenge?.matched).toBe(false);
    expect(resolved.lastChallenge?.revealed).toHaveLength(2);
    expect(resolved.lastChallenge?.pileTakerId).toBe('p0');
  });

  it('gives the challenger the pile when every revealed card matches', () => {
    const state = play(
      makeState(
        {
          p0: [animal('f1', 'fox'), animal('f2', 'fox'), animal('h1', 'hare')],
          p1: [animal('d1', 'deer')],
        },
        { rules: { revealMode: 'all' } },
      ),
      'p0',
      'fox',
      ['f1', 'f2'],
    );
    const resolved = challenge(state, 'p1');
    expect(resolved.lastChallenge?.matched).toBe(true);
    expect(
      handOf(resolved, 'p1')
        .map((card) => card.id)
        .sort(),
    ).toEqual(['d1', 'f1', 'f2']);
  });

  it('does not treat a special card as the claimed animal', () => {
    const state = play(
      makeState(
        {
          p0: [special('w1', 'chameleon'), animal('b1', 'bear')],
          p1: [animal('h1', 'hare')],
        },
        { rules: { specialCardsEnabled: true } },
      ),
      'p0',
      'deer',
      ['w1'],
    );
    const resolved = challenge(state, 'p1', ['w1']);
    expect(resolved.lastChallenge?.matched).toBe(false);
    expect(handOf(resolved, 'p0').map((card) => card.id)).toEqual(['b1', 'w1']);
    expect(handOf(resolved, 'p1').map((card) => card.id)).toEqual(['h1']);
  });

  it('removes an honest pile from the game when the rules say to discard it', () => {
    const state = play(
      makeState(
        {
          p0: [animal('fox1', 'fox'), animal('b1', 'bear')],
          p1: [animal('h1', 'hare')],
        },
        { rules: { honestPileGoesTo: 'discard' } },
      ),
      'p0',
      'fox',
      ['fox1'],
    );
    const resolved = challenge(state, 'p1', ['fox1']);
    expect(resolved.lastChallenge?.matched).toBe(true);
    expect(resolved.burned.map((card) => card.id)).toEqual(['fox1']);
    expect(handOf(resolved, 'p1').map((card) => card.id)).toEqual(['h1']);
    expect(resolved.players[resolved.currentPlayerIndex]?.id).toBe('p1');
  });

  it('passes the turn to the player after the one who took the pile', () => {
    const state = play(
      makeState(
        {
          p0: [animal('f1', 'fox')],
          p1: [animal('h1', 'hare')],
          p2: [animal('d1', 'deer')],
        },
        { rules: { nextTurnAfterReveal: 'next' } },
      ),
      'p0',
      'bear',
      ['f1'],
    );
    const resolved = challenge(state, 'p1', ['f1']);
    expect(resolved.lastChallenge?.pileTakerId).toBe('p0');
    expect(resolved.players[resolved.currentPlayerIndex]?.id).toBe('p1');
  });
});
