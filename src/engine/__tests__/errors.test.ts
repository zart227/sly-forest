import { applyAction } from '../index';
import { animal, makeState, mustState, play } from './helpers';

describe('rule errors', () => {
  it('rejects a move out of turn without changing the state', () => {
    const state = makeState({
      p0: [animal('f1', 'fox'), animal('f2', 'fox')],
      p1: [animal('h1', 'hare')],
    });
    const hand = state.players[0]?.hand;
    const result = applyAction(state, { type: 'play', playerId: 'p1', claim: 'hare', cardIds: ['h1'] });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('outOfTurn');
    }
    expect(state.players[0]?.hand).toBe(hand);
  });

  it('rejects more than five cards and an empty selection', () => {
    const cards = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, index) =>
      animal(id, index % 2 === 0 ? 'wolf' : 'deer'),
    );
    const state = makeState({ p0: cards, p1: [animal('h1', 'hare')] });
    const tooMany = applyAction(state, {
      type: 'play',
      playerId: 'p0',
      claim: 'wolf',
      cardIds: cards.map((card) => card.id),
    });
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) {
      expect(tooMany.error.code).toBe('tooManyCards');
    }
    const tooFew = applyAction(state, { type: 'play', playerId: 'p0', claim: 'wolf', cardIds: [] });
    expect(tooFew.ok).toBe(false);
    if (!tooFew.ok) {
      expect(tooFew.error.code).toBe('tooFewCards');
    }
  });

  it('rejects cards that are not in the hand and duplicate ids', () => {
    const state = makeState({
      p0: [animal('f1', 'fox'), animal('f2', 'fox')],
      p1: [animal('h1', 'hare')],
    });
    const missing = applyAction(state, { type: 'play', playerId: 'p0', claim: 'fox', cardIds: ['nope'] });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.code).toBe('cardsNotInHand');
    }
    const duplicate = applyAction(state, { type: 'play', playerId: 'p0', claim: 'fox', cardIds: ['f1', 'f1'] });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.error.code).toBe('duplicateCards');
    }
  });

  it('rejects a challenge with no pile, a wrong card, and the wrong reveal count', () => {
    const state = makeState({
      p0: [animal('f1', 'fox')],
      p1: [animal('h1', 'hare')],
    });
    const empty = applyAction(state, { type: 'challenge', playerId: 'p0', revealCardIds: ['f1'] });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.error.code).toBe('emptyPile');
    }
    const started = play(state, 'p0', 'fox', ['f1']);
    const wrong = applyAction(started, { type: 'challenge', playerId: 'p1', revealCardIds: ['missing'] });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) {
      expect(wrong.error.code).toBe('invalidReveal');
    }
    const count = applyAction(started, { type: 'challenge', playerId: 'p1', revealCardIds: ['f1', 'f1'] });
    expect(count.ok).toBe(false);
    if (!count.ok) {
      expect(count.error.code).toBe('revealCountMismatch');
    }
  });

  it('rejects an unknown player and a move after the game is over', () => {
    const state = makeState({
      p0: [animal('f1', 'fox')],
      p1: [animal('h1', 'hare')],
    });
    const unknown = applyAction(state, { type: 'play', playerId: 'ghost', claim: 'fox', cardIds: ['f1'] });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.error.code).toBe('unknownPlayer');
    }
    const finished = mustState(
      applyAction(play(state, 'p0', 'fox', ['f1']), { type: 'accept', playerId: 'p1' }),
    );
    const late = applyAction(finished, { type: 'play', playerId: 'p1', claim: 'hare', cardIds: ['h1'] });
    expect(late.ok).toBe(false);
    if (!late.ok) {
      expect(late.error.code).toBe('gameOver');
    }
  });

  it('rejects adding when the rules forbid it and when an empty hand is waiting', () => {
    const blocked = makeState(
      {
        p0: [animal('f1', 'fox'), animal('f2', 'fox')],
        p1: [animal('h1', 'hare'), animal('h2', 'hare')],
      },
      { rules: { allowBelieveOnLastCard: false } },
    );
    const started = play(blocked, 'p0', 'fox', ['f1']);
    const added = applyAction(started, { type: 'add', playerId: 'p1', cardIds: ['h1'] });
    expect(added.ok).toBe(false);
    if (!added.ok) {
      expect(added.error.code).toBe('cannotBelieve');
    }

    const pending = play(
      makeState({
        p0: [animal('f1', 'fox')],
        p1: [animal('h1', 'hare'), animal('h2', 'hare')],
      }),
      'p0',
      'fox',
      ['f1'],
    );
    const follow = applyAction(pending, { type: 'add', playerId: 'p1', cardIds: ['h1'] });
    expect(follow.ok).toBe(false);
    if (!follow.ok) {
      expect(follow.error.code).toBe('mustResolveEmptyHand');
    }
    const forced = applyAction(
      play(
        makeState(
          { p0: [animal('f3', 'fox')], p1: [animal('h3', 'hare')] },
          { rules: { allowBelieveOnLastCard: false } },
        ),
        'p0',
        'fox',
        ['f3'],
      ),
      { type: 'accept', playerId: 'p1' },
    );
    expect(forced.ok).toBe(false);
    if (!forced.ok) {
      expect(forced.error.code).toBe('cannotBelieve');
    }
    const idle = applyAction(makeState({ p0: [animal('f1', 'fox')], p1: [animal('h1', 'hare')] }), {
      type: 'accept',
      playerId: 'p0',
    });
    expect(idle.ok).toBe(false);
    if (!idle.ok) {
      expect(idle.error.code).toBe('nothingToAccept');
    }
  });
});
