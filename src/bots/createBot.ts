import type { BotLevel, BotView, GameAction } from '../engine';
import type { Rng } from '../engine/rng';
import { createEasyBot, type Bot } from './easy';
import { createHardBot } from './hard';
import { createMediumBot } from './medium';

export type { Bot } from './easy';

export function createBot(level: BotLevel, rng: Rng): Bot {
  switch (level) {
    case 'easy':
      return createEasyBot(rng);
    case 'medium':
      return createMediumBot(rng);
    case 'hard':
      return createHardBot(rng);
    default: {
      const unreachable: never = level;
      return unreachable;
    }
  }
}

export function decide(level: BotLevel, view: BotView, rng: Rng): GameAction {
  return createBot(level, rng).decide(view);
}
