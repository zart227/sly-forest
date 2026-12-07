import { randomInt, type Rng } from '../engine/rng';
import { ANIMALS, type Animal, type BotView, type Card, type GameAction } from '../engine';

export function assertBotTurn(view: BotView): void {
  if (view.phase !== 'playing') {
    throw new Error('Bot was asked to move after the game ended.');
  }
  if (view.currentPlayerId !== view.selfId) {
    throw new Error('Bot was asked to move out of turn.');
  }
}

export function cardsOfAnimal(hand: readonly Card[], animal: Animal): readonly Card[] {
  return hand.filter((card) => card.kind === 'animal' && card.animal === animal);
}

export function pickCards(hand: readonly Card[], count: number, rng: Rng): readonly Card[] {
  const pool = [...hand];
  const chosen: Card[] = [];
  const amount = Math.min(count, pool.length);
  for (let index = 0; index < amount; index += 1) {
    const pick = pool.splice(randomInt(rng, pool.length), 1)[0];
    if (pick) {
      chosen.push(pick);
    }
  }
  return chosen;
}

export function challengeAction(view: BotView, rng: Rng): GameAction {
  if (view.rules.revealMode === 'all') {
    return { type: 'challenge', playerId: view.selfId };
  }
  if (view.revealOptionIds.length === 0) {
    throw new Error('Challenge has no card to reveal.');
  }
  const id = view.revealOptionIds[randomInt(rng, view.revealOptionIds.length)];
  if (!id) {
    throw new Error('Challenge has no card to reveal.');
  }
  return { type: 'challenge', playerId: view.selfId, revealCardIds: [id] };
}

export function playClaim(view: BotView, claim: Animal, cards: readonly Card[]): GameAction {
  return {
    type: 'play',
    playerId: view.selfId,
    claim,
    cardIds: cards.map((card) => card.id),
  };
}

export function addCards(view: BotView, cards: readonly Card[]): GameAction {
  return {
    type: 'add',
    playerId: view.selfId,
    cardIds: cards.map((card) => card.id),
  };
}

export function countInRange(rng: Rng, available: number, min: number, max: number): number {
  const upper = Math.min(available, max);
  if (upper < min) {
    return 0;
  }
  return min + randomInt(rng, upper - min + 1);
}

export function largestAnimal(hand: readonly Card[]): { animal: Animal; cards: readonly Card[] } | null {
  let best: { animal: Animal; cards: readonly Card[] } | null = null;
  for (const animal of ANIMALS) {
    const cards = cardsOfAnimal(hand, animal);
    if (cards.length === 0) {
      continue;
    }
    if (!best || cards.length > best.cards.length) {
      best = { animal, cards };
    }
  }
  return best;
}
