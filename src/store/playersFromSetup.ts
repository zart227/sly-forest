import type { BotLevel } from '@/engine';

import type { Setup } from '@/store/types';

export type SetupPlayer = {
  readonly id: string;
  readonly name: string;
  readonly isBot: boolean;
  readonly botLevel?: BotLevel;
};

export function playersFromSetup(setup: Setup): SetupPlayer[] {
  return Array.from({ length: setup.playerCount }, (_, index) => {
    const isBot = setup.mode === 'bots' && index > 0;
    return {
      id: `p${index}`,
      name: setup.names[index]?.trim() || `P${index + 1}`,
      isBot,
      ...(isBot ? { botLevel: setup.botLevels?.[index - 1] ?? setup.botLevel } : {}),
    };
  });
}
