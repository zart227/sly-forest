import type { BotLevel } from '@/engine';

export type MatchMode = 'bots' | 'pass';

export type Setup = {
  readonly mode: MatchMode;
  readonly playerCount: number;
  /** Used when `botLevels` does not list that bot. */
  readonly botLevel: BotLevel;
  /** One level per bot, in seat order after the human. */
  readonly botLevels?: readonly BotLevel[];
  readonly names: readonly string[];
  readonly specialCardsEnabled: boolean;
};

export type Settings = {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  language: 'system' | 'ru' | 'en';
  reduceMotion: boolean;
  name: string;
};

export const defaultSettings: Settings = {
  sound: true,
  music: false,
  haptics: true,
  language: 'system',
  reduceMotion: false,
  name: '',
};
