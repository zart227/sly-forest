import { finishGame, resolveQuartets } from './quartets';
import {
  applyFishOffer,
  applyFishReveal,
  applyPlaySpecial,
  applySlap,
  cardMatches,
  unclaimedSpecial,
} from './specials';
import type {
  AddAction,
  ApplyResult,
  Card,
  ChallengeAction,
  GameAction,
  GameEvent,
  GameState,
  HistoryEvent,
  PilePlay,
  PlayAction,
  RevealedCard,
  RuleErrorCode,
} from './types';

function fail(code: RuleErrorCode): ApplyResult {
  return { ok: false, error: { code } };
}

function withHistory(state: GameState, event: HistoryEvent): GameState {
  return { ...state, history: [...state.history, event] };
}

function replaceHand(state: GameState, playerId: string, hand: readonly Card[]): GameState {
  return {
    ...state,
    players: state.players.map((player) => (player.id === playerId ? { ...player, hand } : player)),
  };
}

type Taken = { ok: true; taken: readonly Card[]; rest: readonly Card[] } | { ok: false; error: RuleErrorCode };

function takeFromHand(hand: readonly Card[], cardIds: readonly string[], state: GameState): Taken {
  const { minCardsPerMove, maxCardsPerMove } = state.rules;
  if (cardIds.length < minCardsPerMove) {
    return { ok: false, error: 'tooFewCards' };
  }
  if (cardIds.length > maxCardsPerMove) {
    return { ok: false, error: 'tooManyCards' };
  }
  const unique = new Set(cardIds);
  if (unique.size !== cardIds.length) {
    return { ok: false, error: 'duplicateCards' };
  }
  const byId = new Map(hand.map((card) => [card.id, card]));
  const taken: Card[] = [];
  for (const id of cardIds) {
    const card = byId.get(id);
    if (!card) {
      return { ok: false, error: 'cardsNotInHand' };
    }
    taken.push(card);
  }
  const blocked = unclaimedSpecial(taken);
  if (blocked) {
    return { ok: false, error: blocked };
  }
  return { ok: true, taken, rest: hand.filter((card) => !unique.has(card.id)) };
}

function advance(state: GameState): GameState {
  return {
    ...state,
    currentPlayerIndex: (state.currentPlayerIndex + 1) % state.players.length,
    turnNumber: state.turnNumber + 1,
  };
}

function contribute(
  state: GameState,
  playerId: string,
  rest: readonly Card[],
  play: PilePlay,
  event: HistoryEvent,
): ApplyResult {
  let next = replaceHand(state, playerId, rest);
  next = { ...next, pile: [...next.pile, play], claim: play.claim };
  next = withHistory(next, event);
  next = advance(next);
  if (rest.length === 0) {
    next = { ...next, pendingEmptyPlayerId: playerId };
  }
  return {
    ok: true,
    state: next,
    events: [
      {
        type: 'CardsPlayed',
        playerId,
        cardIds: play.cards.map((card) => card.id),
        claim: play.claim,
      },
      { type: 'ClaimMade', playerId, animal: play.claim, count: play.cards.length },
    ],
  };
}

function outcomeEvents(before: GameState, after: GameState): GameEvent[] {
  const events: GameEvent[] = after.history.slice(before.history.length).flatMap((event) =>
    event.type === 'quartet'
      ? [{ type: 'QuadDiscarded' as const, playerId: event.playerId, animal: event.animal }]
      : [],
  );
  if (before.phase !== 'finished' && after.phase === 'finished' && after.winnerId && after.loserId) {
    events.push({ type: 'PlayerFinished', playerId: after.winnerId });
    events.push({ type: 'GameEnded', winnerId: after.winnerId, loserId: after.loserId });
  }
  return events;
}

function applyPlay(state: GameState, action: PlayAction): ApplyResult {
  if (state.pendingEmptyPlayerId) {
    return fail('mustResolveEmptyHand');
  }
  if (state.claim !== null) {
    return fail('claimAlreadyActive');
  }
  const player = state.players.find((candidate) => candidate.id === action.playerId);
  if (!player) {
    return fail('unknownPlayer');
  }
  const taken = takeFromHand(player.hand, action.cardIds, state);
  if (!taken.ok) {
    return fail(taken.error);
  }
  return contribute(
    state,
    action.playerId,
    taken.rest,
    { playerId: action.playerId, claim: action.claim, cards: taken.taken },
    { type: 'play', playerId: action.playerId, claim: action.claim, count: taken.taken.length },
  );
}

function applyAdd(state: GameState, action: AddAction): ApplyResult {
  if (state.pendingEmptyPlayerId) {
    return fail('mustResolveEmptyHand');
  }
  if (state.claim === null) {
    return fail('noActiveClaim');
  }
  const player = state.players.find((candidate) => candidate.id === action.playerId);
  if (!player) {
    return fail('unknownPlayer');
  }
  const taken = takeFromHand(player.hand, action.cardIds, state);
  if (!taken.ok) {
    return fail(taken.error);
  }
  const claim = state.claim;
  return contribute(
    state,
    action.playerId,
    taken.rest,
    { playerId: action.playerId, claim, cards: taken.taken },
    { type: 'add', playerId: action.playerId, claim, count: taken.taken.length },
  );
}

type OwnedCard = { readonly card: Card; readonly ownerId: string };

function revealPool(state: GameState): readonly OwnedCard[] {
  if (state.rules.revealMode === 'all') {
    return state.pile.flatMap((play) => play.cards.map((card) => ({ card, ownerId: play.playerId })));
  }
  const last = state.pile[state.pile.length - 1];
  if (!last) {
    return [];
  }
  return last.cards.map((card) => ({ card, ownerId: last.playerId }));
}

function toRevealed(item: OwnedCard): RevealedCard {
  if (item.card.kind === 'animal') {
    return {
      id: item.card.id,
      ownerId: item.ownerId,
      kind: 'animal',
      animal: item.card.animal,
      special: null,
    };
  }
  return {
    id: item.card.id,
    ownerId: item.ownerId,
    kind: 'special',
    animal: null,
    special: item.card.special,
  };
}

function selectRevealed(
  pool: readonly OwnedCard[],
  action: ChallengeAction,
  state: GameState,
): { ok: true; revealed: readonly OwnedCard[] } | { ok: false; error: RuleErrorCode } {
  if (state.rules.revealMode === 'all') {
    const requested = action.revealCardIds;
    if (requested && requested.length > 0) {
      if (requested.length !== pool.length) {
        return { ok: false, error: 'revealCountMismatch' };
      }
      const expected = new Set(pool.map((item) => item.card.id));
      for (const id of requested) {
        if (!expected.has(id)) {
          return { ok: false, error: 'invalidReveal' };
        }
      }
    }
    return { ok: true, revealed: pool };
  }

  const requested = action.revealCardIds ?? [];
  if (requested.length !== 1) {
    return { ok: false, error: 'revealCountMismatch' };
  }
  const id = requested[0];
  const found = pool.find((item) => item.card.id === id);
  if (!id || !found) {
    return { ok: false, error: 'invalidReveal' };
  }
  return { ok: true, revealed: [found] };
}

function pileCardList(state: GameState): readonly Card[] {
  return state.pile.flatMap((play) => play.cards);
}

function clearPile(state: GameState): GameState {
  return { ...state, pile: [], claim: null, pendingEmptyPlayerId: null };
}

function givePile(state: GameState, takerId: string): GameState {
  const cards = pileCardList(state);
  return {
    ...clearPile(state),
    players: state.players.map((player) =>
      player.id === takerId ? { ...player, hand: [...player.hand, ...cards] } : player,
    ),
  };
}

function burnPile(state: GameState): GameState {
  return { ...clearPile(state), burned: [...state.burned, ...pileCardList(state)] };
}

function setTurnAfterReveal(state: GameState, actorId: string): GameState {
  const actorIndex = state.players.findIndex((player) => player.id === actorId);
  if (actorIndex < 0) {
    throw new Error(`Next player ${actorId} is not in the game.`);
  }
  const currentPlayerIndex =
    state.rules.nextTurnAfterReveal === 'next' ? (actorIndex + 1) % state.players.length : actorIndex;
  return { ...state, currentPlayerIndex, turnNumber: state.turnNumber + 1 };
}

function applyChallenge(state: GameState, action: ChallengeAction): ApplyResult {
  if (state.pile.length === 0 || state.claim === null) {
    return fail('emptyPile');
  }
  const claim = state.claim;
  const selected = selectRevealed(revealPool(state), action, state);
  if (!selected.ok) {
    return fail(selected.error);
  }
  const revealed = selected.revealed;
  const mismatch = revealed.find((item) => !cardMatches(item.card, claim));
  const matched = mismatch === undefined;
  const giveToDoubter = matched && state.rules.honestPileGoesTo === 'doubter';
  const takerId = matched ? action.playerId : mismatch.ownerId;
  const pendingEmptyPlayerId = state.pendingEmptyPlayerId;
  const revealedPublic = revealed.map(toRevealed);

  let next = matched && !giveToDoubter ? burnPile(state) : givePile(state, takerId);
  next = withHistory(next, {
    type: 'challenge',
    challengerId: action.playerId,
    claim,
    matched,
    pileTakerId: takerId,
    revealed: revealedPublic,
  });
  next = {
    ...next,
    lastChallenge: {
      challengerId: action.playerId,
      claim,
      matched,
      pileTakerId: takerId,
      revealed: revealedPublic,
    },
  };

  const challengeEvents: GameEvent[] = [
    { type: 'BluffCalled', playerId: action.playerId, claim },
    ...revealed.map((item) => ({
      type: 'CardRevealed' as const,
      cardId: item.card.id,
      ownerId: item.ownerId,
      matched: cardMatches(item.card, claim),
    })),
    {
      type: 'PileTaken' as const,
      playerId: takerId,
      count: pileCardList(state).length,
      burned: matched && !giveToDoubter,
    },
  ];

  if (pendingEmptyPlayerId && pendingEmptyPlayerId !== takerId) {
    const stillEmpty = next.players.some((player) => player.id === pendingEmptyPlayerId && player.hand.length === 0);
    if (stillEmpty) {
      const finished = finishGame(next, pendingEmptyPlayerId);
      return { ok: true, state: finished, events: [...challengeEvents, ...outcomeEvents(next, finished)] };
    }
  }

  const resolved = resolveQuartets(next);
  const events = [...challengeEvents, ...outcomeEvents(next, resolved)];
  if (resolved.phase === 'finished') {
    return { ok: true, state: resolved, events };
  }
  return { ok: true, state: setTurnAfterReveal(resolved, takerId), events };
}

function applyAccept(state: GameState, playerId: string): ApplyResult {
  if (!state.rules.allowBelieveOnLastCard) {
    return fail('cannotBelieve');
  }
  const winnerId = state.pendingEmptyPlayerId;
  if (!winnerId) {
    return fail('nothingToAccept');
  }
  const next = withHistory(state, { type: 'accept', playerId, winnerId });
  const finished = finishGame(next, winnerId);
  return { ok: true, state: finished, events: outcomeEvents(next, finished) };
}

export function applyAction(state: GameState, action: GameAction): ApplyResult {
  if (state.phase === 'finished') {
    return fail('gameOver');
  }
  const playerIndex = state.players.findIndex((player) => player.id === action.playerId);
  if (playerIndex < 0) {
    return fail('unknownPlayer');
  }
  if (state.pendingSpecial) {
    switch (action.type) {
      case 'slap':
        return applySlap(state, action);
      case 'fishOffer':
        return applyFishOffer(state, action);
      case 'fishReveal':
        return applyFishReveal(state, action);
      default:
        return fail('mustResolveSpecial');
    }
  }
  if (playerIndex !== state.currentPlayerIndex) {
    return fail('outOfTurn');
  }

  switch (action.type) {
    case 'play':
      return applyPlay(state, action);
    case 'add':
      return applyAdd(state, action);
    case 'challenge':
      return applyChallenge(state, action);
    case 'accept':
      return applyAccept(state, action.playerId);
    case 'playSpecial':
      return applyPlaySpecial(state, action);
    case 'slap':
      return applySlap(state, action);
    case 'fishOffer':
      return applyFishOffer(state, action);
    case 'fishReveal':
      return applyFishReveal(state, action);
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}
