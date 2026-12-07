import type { BotView, GameAction } from '../engine';
import type { Rng } from '../engine/rng';
import { ANIMALS } from '../engine';
import {
  addCards,
  assertBotTurn,
  challengeAction,
  countInRange,
  largestAnimal,
  pickCards,
  playClaim,
} from './common';

export type Bot = {
  readonly level: 'easy' | 'medium' | 'hard';
  decide(view: BotView): GameAction;
};

function opening(view: BotView, rng: Rng): GameAction {
  const truthful = rng.next() > 0.2;
  const best = largestAnimal(view.hand);
  if (truthful && best) {
    const count = countInRange(rng, best.cards.length, view.rules.minCardsPerMove, view.rules.maxCardsPerMove);
    return playClaim(view, best.animal, best.cards.slice(0, count));
  }
  const claim = ANIMALS[Math.floor(rng.next() * ANIMALS.length)] ?? 'bear';
  const count = countInRange(rng, view.hand.length, view.rules.minCardsPerMove, view.rules.maxCardsPerMove);
  return playClaim(view, claim, pickCards(view.hand, count, rng));
}

function tryAdd(view: BotView, rng: Rng): GameAction | null {
  if (!view.claim || !view.rules.allowBelieveOnLastCard || view.hand.length < view.rules.minCardsPerMove) {
    return null;
  }
  const matching = view.hand.filter(
    (card) => card.kind === 'animal' && card.animal === view.claim,
  );
  const truthful = rng.next() > 0.3 && matching.length >= view.rules.minCardsPerMove;
  const source = truthful ? matching : view.hand;
  const count = countInRange(rng, source.length, view.rules.minCardsPerMove, view.rules.maxCardsPerMove);
  if (count === 0) {
    return null;
  }
  const cards = truthful ? source.slice(0, count) : pickCards(source, count, rng);
  return addCards(view, cards);
}

export function createEasyBot(rng: Rng): Bot {
  return {
    level: 'easy',
    decide(view: BotView): GameAction {
      assertBotTurn(view);
      if (view.mustResolveEmptyHand) {
        if (view.rules.allowBelieveOnLastCard && rng.next() < 0.65) {
          return { type: 'accept', playerId: view.selfId };
        }
        return challengeAction(view, rng);
      }
      if (view.claim === null) {
        return opening(view, rng);
      }
      if (rng.next() < 0.8) {
        const added = tryAdd(view, rng);
        if (added) {
          return added;
        }
      }
      return challengeAction(view, rng);
    },
  };
}
