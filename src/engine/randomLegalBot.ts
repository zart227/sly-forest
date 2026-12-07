import type { Animal, Card, GameAction, GameState, Player } from './types';
import { randomInt, type Rng } from './rng';

function oneCard(hand: readonly Card[], rng: Rng): Card {
  const card = hand[randomInt(rng, hand.length)];
  if (!card) {
    throw new Error('Random bot was asked to play from an empty hand.');
  }
  return card;
}

function claimFor(card: Card): Animal {
  return card.kind === 'animal' ? card.animal : 'fox';
}

function challenge(state: GameState, playerId: string, rng: Rng): GameAction {
  if (state.rules.revealMode === 'all') {
    return { type: 'challenge', playerId };
  }
  const last = state.pile[state.pile.length - 1];
  const cards = last?.cards ?? [];
  const card = cards[randomInt(rng, cards.length)];
  if (!card) {
    throw new Error('Random bot was asked to challenge an empty pile.');
  }
  return { type: 'challenge', playerId, revealCardIds: [card.id] };
}

function playOne(player: Player, rng: Rng): GameAction {
  const card = oneCard(player.hand, rng);
  return { type: 'play', playerId: player.id, claim: claimFor(card), cardIds: [card.id] };
}

/** Picks one legal action. Used to prove a game of random moves always ends. */
export function randomLegalAction(state: GameState, rng: Rng): GameAction {
  const player = state.players[state.currentPlayerIndex];
  if (!player) {
    throw new Error('Current player is missing.');
  }
  if (state.pendingEmptyPlayerId) {
    if (state.rules.allowBelieveOnLastCard && rng.next() < 0.5) {
      return { type: 'accept', playerId: player.id };
    }
    return challenge(state, player.id, rng);
  }
  if (state.claim === null) {
    return playOne(player, rng);
  }
  if (state.rules.allowBelieveOnLastCard && player.hand.length > 0 && rng.next() < 0.7) {
    const card = oneCard(player.hand, rng);
    return { type: 'add', playerId: player.id, cardIds: [card.id] };
  }
  return challenge(state, player.id, rng);
}
