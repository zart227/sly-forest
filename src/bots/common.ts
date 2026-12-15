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

export function claimableCards(hand: readonly Card[]): readonly Card[] {
  return hand.filter((card) => card.kind !== 'special' || card.special === 'chameleon');
}

export function responseAction(view: BotView, rng: Rng): GameAction | null {
  if (view.response === 'slap') {
    return { type: 'slap', playerId: view.selfId };
  }
  if (view.response === 'fish-offer') {
    const honest = view.hand.find(
      (card) =>
        (card.kind === 'animal' && card.animal === view.claim) ||
        (card.kind === 'special' && card.special === 'chameleon'),
    );
    const card = rng.next() < 0.7 && honest ? honest : view.hand[randomInt(rng, view.hand.length)];
    if (!card) {
      throw new Error('Fish offer was asked from an empty hand.');
    }
    return { type: 'fishOffer', playerId: view.selfId, cardId: card.id };
  }
  if (view.response === 'fish-reveal') {
    const target = view.fishTargets[randomInt(rng, view.fishTargets.length)];
    if (!target) {
      throw new Error('Fish reveal has no opponent card.');
    }
    return { type: 'fishReveal', playerId: view.selfId, targetPlayerId: target };
  }
  return null;
}

export function maybePlaySpecial(view: BotView, rng: Rng): GameAction | null {
  const dormouse = view.hand.find((card) => card.kind === 'special' && card.special === 'dormouse');
  const raven = view.hand.find((card) => card.kind === 'special' && card.special === 'raven');
  const pool = claimableCards(view.hand);
  if (dormouse && (pool.length === 0 || rng.next() < 0.2)) {
    return { type: 'playSpecial', playerId: view.selfId, cardId: dormouse.id };
  }
  const canFish = view.claim !== null && view.players.some((player) => !player.isSelf && player.cardCount > 0);
  if (raven && canFish && (pool.length === 0 || rng.next() < 0.25)) {
    return { type: 'playSpecial', playerId: view.selfId, cardId: raven.id };
  }
  if (raven && pool.length === 0) {
    return { type: 'playSpecial', playerId: view.selfId, cardId: raven.id };
  }
  return null;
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
