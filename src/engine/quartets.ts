import { ANIMALS, type Animal, type Card, type GameState, type HistoryEvent } from './types';

const QUARTET_SIZE = 4;

export function pickLoserId(state: GameState, winnerId: string): string {
  let bestIndex = -1;
  let bestCount = -1;
  state.players.forEach((player, index) => {
    if (player.id === winnerId) {
      return;
    }
    if (player.hand.length > bestCount) {
      bestCount = player.hand.length;
      bestIndex = index;
    }
  });
  const loser = state.players[bestIndex];
  if (!loser) {
    throw new Error('Cannot choose a loser without opponents.');
  }
  return loser.id;
}

export function finishGame(state: GameState, winnerId: string): GameState {
  return {
    ...state,
    phase: 'finished',
    winnerId,
    loserId: pickLoserId(state, winnerId),
    pendingEmptyPlayerId: null,
  };
}

function withHand(state: GameState, playerIndex: number, hand: readonly Card[]): GameState {
  return {
    ...state,
    players: state.players.map((player, index) => (index === playerIndex ? { ...player, hand } : player)),
  };
}

function withHistory(state: GameState, event: HistoryEvent): GameState {
  return { ...state, history: [...state.history, event] };
}

function quartetCards(hand: readonly Card[], animal: Animal): readonly Card[] | null {
  const matches = hand.filter((card) => card.kind === 'animal' && card.animal === animal);
  if (matches.length < QUARTET_SIZE) {
    return null;
  }
  return matches.slice(0, QUARTET_SIZE);
}

/** Drops sets of four identical animals. Empties the hand of the first player who sheds everything. */
export function resolveQuartets(state: GameState): GameState {
  if (state.phase === 'finished') {
    return state;
  }

  let current = state;
  for (let guard = 0; guard < state.players.length * ANIMALS.length; guard += 1) {
    let discarded = false;
    for (let playerIndex = 0; playerIndex < current.players.length; playerIndex += 1) {
      const player = current.players[playerIndex];
      if (!player) {
        continue;
      }
      for (const animal of ANIMALS) {
        const drop = quartetCards(player.hand, animal);
        if (!drop) {
          continue;
        }
        const dropIds = new Set(drop.map((card) => card.id));
        const nextHand = player.hand.filter((card) => !dropIds.has(card.id));
        current = withHand(current, playerIndex, nextHand);
        current = {
          ...current,
          discards: [...current.discards, { playerId: player.id, animal, cards: drop }],
        };
        current = withHistory(current, { type: 'quartet', playerId: player.id, animal });
        if (nextHand.length === 0) {
          return finishGame(current, player.id);
        }
        discarded = true;
        break;
      }
      if (discarded) {
        break;
      }
    }
    if (!discarded) {
      return current;
    }
  }
  return current;
}
