import type { BotView, GameAction } from '../engine';
import type { Rng } from '../engine/rng';
import { challengeThreshold } from './eval';
import type { Bot } from './easy';
import { decideCounted } from './medium';

export function createHardBot(rng: Rng): Bot {
  return {
    level: 'hard',
    decide(view: BotView): GameAction {
      return decideCounted(view, rng, challengeThreshold(view));
    },
  };
}
