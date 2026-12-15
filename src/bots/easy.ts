import type { BotView, GameAction } from '../engine';
import type { Rng } from '../engine/rng';
import { ANIMALS } from '../engine';
import {
  addCards,
  assertBotTurn,
  challengeAction,
  claimableCards,
  countInRange,
  largestAnimal,
  maybePlaySpecial,
  pickCards,
  playClaim,
  responseAction,
} from './common';

export type Bot = {
  readonly level: 'easy' | 'medium' | 'hard';
  decide(view: BotView): GameAction;
};

function opening(view: BotView, rng: Rng): GameAction {
  const pool = claimableCards(view.hand);
  const truthful = rng.next() > 0.2;
  const best = largestAnimal(pool);
  if (truthful && best) {
    const stack = [...best.cards, ...pool.filter((card) => card.kind === 'special')];
    const count = countInRange(rng, stack.length, view.rules.minCardsPerMove, view.rules.maxCardsPerMove);
    return playClaim(view, best.animal, stack.slice(0, count));
  }
  const claim = ANIMALS[Math.floor(rng.next() * ANIMALS.length)] ?? 'bear';
  const count = countInRange(rng, pool.length, view.rules.minCardsPerMove, view.rules.maxCardsPerMove);
  return playClaim(view, claim, pickCards(pool, count, rng));
}

function tryAdd(view: BotView, rng: Rng): GameAction | null {
  const pool = claimableCards(view.hand);
  if (!view.claim || pool.length < view.rules.minCardsPerMove) {
    return null;
  }
  const matching = pool.filter(
    (card) =>
      (card.kind === 'animal' && card.animal === view.claim) ||
      (card.kind === 'special' && card.special === 'chameleon'),
  );
  const truthful = rng.next() > 0.3 && matching.length >= view.rules.minCardsPerMove;
  const source = truthful ? matching : pool;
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
      const response = responseAction(view, rng);
      if (response) {
        return response;
      }
      assertBotTurn(view);
      if (view.mustResolveEmptyHand) {
        if (view.rules.allowBelieveOnLastCard && rng.next() < 0.65) {
          return { type: 'accept', playerId: view.selfId };
        }
        return challengeAction(view, rng);
      }
      const special = maybePlaySpecial(view, rng);
      if (special) {
        return special;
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
