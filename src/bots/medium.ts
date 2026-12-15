import type { Animal, BotView, Card, GameAction } from '../engine';
import type { Rng } from '../engine/rng';
import { randomInt } from '../engine/rng';
import { ANIMALS } from '../engine';
import {
  addCards,
  assertBotTurn,
  cardsOfAnimal,
  challengeAction,
  claimableCards,
  largestAnimal,
  maybePlaySpecial,
  playClaim,
  responseAction,
} from './common';
import { claimIsImpossible, suspicion } from './eval';
import type { Bot } from './easy';

function matchingCards(view: BotView, animal: Animal): readonly Card[] {
  return view.hand.filter(
    (card) =>
      (card.kind === 'animal' && card.animal === animal) ||
      (card.kind === 'special' && card.special === 'chameleon'),
  );
}

function opening(view: BotView, rng: Rng): GameAction {
  const best = largestAnimal(view.hand);
  const wilds = view.hand.filter((card) => card.kind === 'special' && card.special === 'chameleon');
  if (!best) {
    const claim = ANIMALS[randomInt(rng, ANIMALS.length)] ?? 'fox';
    const count = Math.min(wilds.length, view.rules.maxCardsPerMove);
    return playClaim(view, claim, wilds.slice(0, Math.max(count, view.rules.minCardsPerMove)));
  }
  const count = Math.min(best.cards.length, view.rules.maxCardsPerMove);
  const shouldBluff = best.cards.length === 1 && rng.next() < 0.2;
  if (!shouldBluff) {
    return playClaim(view, best.animal, best.cards.slice(0, count));
  }
  const absent = ANIMALS.find((animal) => cardsOfAnimal(view.hand, animal).length === 0) ?? best.animal;
  return playClaim(view, absent, best.cards.slice(0, 1));
}

function truthfulAdd(view: BotView): GameAction | null {
  if (!view.claim) {
    return null;
  }
  const cards = matchingCards(view, view.claim);
  if (cards.length < view.rules.minCardsPerMove) {
    return null;
  }
  const count = Math.min(cards.length, view.rules.maxCardsPerMove);
  return addCards(view, cards.slice(0, count));
}

function bluffAdd(view: BotView): GameAction | null {
  const pool = claimableCards(view.hand);
  if (!view.claim || pool.length < view.rules.minCardsPerMove) {
    return null;
  }
  return addCards(view, pool.slice(0, view.rules.minCardsPerMove));
}

export function decideCounted(view: BotView, rng: Rng, threshold: number): GameAction {
  const response = responseAction(view, rng);
  if (response) {
    return response;
  }
  assertBotTurn(view);
  if (view.mustResolveEmptyHand) {
    const doubtful = !view.rules.allowBelieveOnLastCard || claimIsImpossible(view) || suspicion(view) >= Math.min(threshold, 0.55);
    if (doubtful) {
      return challengeAction(view, rng);
    }
    return { type: 'accept', playerId: view.selfId };
  }
  const special = maybePlaySpecial(view, rng);
  if (special) {
    return special;
  }
  if (view.claim === null) {
    return opening(view, rng);
  }
  const doubt = claimIsImpossible(view) || suspicion(view) >= threshold;
  if (doubt) {
    return challengeAction(view, rng);
  }
  return truthfulAdd(view) ?? (suspicion(view) < threshold * 0.6 ? bluffAdd(view) : null) ?? challengeAction(view, rng);
}

export function createMediumBot(rng: Rng): Bot {
  return {
    level: 'medium',
    decide(view: BotView): GameAction {
      return decideCounted(view, rng, 0.72);
    },
  };
}
