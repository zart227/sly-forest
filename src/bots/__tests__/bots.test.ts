import { createRng, toBotView, type BotView, type HistoryEvent } from '../../engine';
import { applyAction } from '../../engine';
import { createBot } from '../createBot';
import { animal, makeState, mustState } from '../../engine/__tests__/helpers';

function viewWith(history: readonly HistoryEvent[], lastCardCount: number): BotView {
  return {
    selfId: 'p0',
    hand: [animal('b1', 'bear'), animal('b2', 'bear'), animal('f1', 'fox')],
    players: [
      { id: 'p0', cardCount: 3, isSelf: true },
      { id: 'p1', cardCount: lastCardCount, isSelf: false },
    ],
    pileCount: 2,
    claim: 'bear',
    lastPlayCount: 2,
    lastPlayerId: 'p1',
    currentPlayerId: 'p0',
    history,
    discards: [],
    rules: {
      minCardsPerMove: 1,
      maxCardsPerMove: 5,
      revealMode: 'one',
      allowBelieveOnLastCard: true,
      specialCardsEnabled: false,
    },
    phase: 'playing',
    mustResolveEmptyHand: false,
    response: null,
    fishTargets: [],
    revealOptionIds: ['x1', 'x2'],
    ownCardsInPile: [],
  };
}

function challenges(caught: boolean): HistoryEvent[] {
  const card = {
    id: 'r1',
    ownerId: 'p1',
    kind: 'animal' as const,
    animal: caught ? ('fox' as const) : ('bear' as const),
    special: null,
  };
  const event: HistoryEvent = {
    type: 'challenge',
    challengerId: 'p0',
    claim: 'bear',
    matched: !caught,
    pileTakerId: caught ? 'p1' : 'p0',
    revealed: [card],
  };
  return [event, { ...event, revealed: [{ ...card, id: 'r2' }] }];
}

describe('bots', () => {
  it('lets an easy bot play a legal opening move', () => {
    const state = makeState({
      p0: [animal('b1', 'bear'), animal('b2', 'bear'), animal('f1', 'fox')],
      p1: [animal('h1', 'hare'), animal('h2', 'hare')],
    });
    const action = createBot('easy', createRng(3)).decide(toBotView(state, 'p0'));
    expect(applyAction(state, action).ok).toBe(true);
  });

  it('makes the medium bot challenge a claim that cannot be true', () => {
    let state = makeState(
      {
        p0: [animal('b1', 'bear'), animal('b2', 'bear'), animal('b3', 'bear')],
        p1: [animal('f1', 'fox'), animal('f2', 'fox'), animal('h1', 'hare')],
      },
      { currentPlayerIndex: 1 },
    );
    state = mustState(
      applyAction(state, { type: 'play', playerId: 'p1', claim: 'bear', cardIds: ['f1', 'f2'] }),
    );
    const action = createBot('medium', createRng(1)).decide(toBotView(state, 'p0'));
    expect(action.type).toBe('challenge');
  });

  it('makes the hard bot challenge a known bluffer and trust a truthful player', () => {
    const rng = createRng(8);
    const bluffer = createBot('hard', rng).decide(viewWith(challenges(true), 5));
    const honest = createBot('hard', createRng(8)).decide(viewWith(challenges(false), 5));
    expect(bluffer.type).toBe('challenge');
    expect(honest.type).toBe('add');
  });
});
