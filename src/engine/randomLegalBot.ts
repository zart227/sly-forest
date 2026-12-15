import type { Animal, Card, GameAction, GameState, Player } from './types';
import { randomInt, type Rng } from './rng';

function claimable(hand: readonly Card[]): Card[] {
  return hand.filter((card) => card.kind !== 'special' || card.special === 'chameleon');
}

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
  const pool = claimable(player.hand);
  if (pool.length === 0) {
    const card = player.hand.find((item) => item.kind === 'special' && item.special !== 'chameleon');
    if (!card) {
      throw new Error('Random bot was asked to play from an empty hand.');
    }
    return { type: 'playSpecial', playerId: player.id, cardId: card.id };
  }
  const card = oneCard(pool, rng);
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
  if (state.pendingSpecial) {
    throw new Error('Random bot was asked to move during a special-card response.');
  }
  if (state.claim === null) {
    return playOne(player, rng);
  }
  const pool = claimable(player.hand);
  if (pool.length > 0 && rng.next() < 0.7) {
    const card = oneCard(pool, rng);
    return { type: 'add', playerId: player.id, cardIds: [card.id] };
  }
  if (pool.length === 0 && player.hand.length > 0) {
    return playOne(player, rng);
  }
  return challenge(state, player.id, rng);
}
