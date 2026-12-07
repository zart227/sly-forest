import type { RulesConfig } from './types';

export const DEFAULT_RULES: RulesConfig = {
  minPlayers: 2,
  maxPlayers: 6,
  minCardsPerMove: 1,
  maxCardsPerMove: 5,
  revealMode: 'one',
  allowBelieveOnLastCard: true,
  specialCardsEnabled: false,
  nextTurnAfterReveal: 'taker',
  honestPileGoesTo: 'doubter',
};

export function resolveRules(partial?: Partial<RulesConfig>): RulesConfig {
  return { ...DEFAULT_RULES, ...partial };
}
