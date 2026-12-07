import { ANIMALS, type Card, type GameAction, type GameState } from './types';

function combinations<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) {
    return [[]];
  }
  if (size > items.length) {
    return [];
  }
  const head = items[0];
  if (head === undefined) {
    return [];
  }
  const tail = items.slice(1);
  return [
    ...combinations(tail, size - 1).map((rest) => [head, ...rest]),
    ...combinations(tail, size),
  ];
}

function subsets(hand: readonly Card[], min: number, max: number): Card[][] {
  const groups: Card[][] = [];
  const upper = Math.min(max, hand.length);
  for (let size = min; size <= upper; size += 1) {
    groups.push(...combinations(hand, size));
  }
  return groups;
}

function challengeActions(state: GameState, playerId: string): GameAction[] {
  if (state.pile.length === 0 || state.claim === null) {
    return [];
  }
  if (state.rules.revealMode === 'all') {
    return [{ type: 'challenge', playerId }];
  }
  const last = state.pile[state.pile.length - 1];
  return (last?.cards ?? []).map((card) => ({ type: 'challenge', playerId, revealCardIds: [card.id] }));
}

function playActions(state: GameState, playerId: string, hand: readonly Card[]): GameAction[] {
  const actions: GameAction[] = [];
  for (const cards of subsets(hand, state.rules.minCardsPerMove, state.rules.maxCardsPerMove)) {
    for (const claim of ANIMALS) {
      actions.push({ type: 'play', playerId, claim, cardIds: cards.map((card) => card.id) });
    }
  }
  return actions;
}

function addActions(state: GameState, playerId: string, hand: readonly Card[]): GameAction[] {
  if (state.claim === null || !state.rules.allowBelieveOnLastCard) {
    return [];
  }
  return subsets(hand, state.rules.minCardsPerMove, state.rules.maxCardsPerMove).map((cards) => ({
    type: 'add',
    playerId,
    cardIds: cards.map((card) => card.id),
  }));
}

/** Every action the rules accept from this player on this state. */
export function getLegalActions(state: GameState, playerId: string): GameAction[] {
  if (state.phase !== 'playing') {
    return [];
  }
  const playerIndex = state.players.findIndex((player) => player.id === playerId);
  const player = state.players[playerIndex];
  if (!player || playerIndex !== state.currentPlayerIndex) {
    return [];
  }
  if (state.pendingEmptyPlayerId) {
    const actions = challengeActions(state, playerId);
    if (state.rules.allowBelieveOnLastCard) {
      actions.push({ type: 'accept', playerId });
    }
    return actions;
  }
  if (state.claim === null) {
    return playActions(state, playerId, player.hand);
  }
  return [...addActions(state, playerId, player.hand), ...challengeActions(state, playerId)];
}
