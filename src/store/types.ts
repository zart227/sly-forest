import type { BotLevel } from '@/engine';

export type MatchMode = 'bots' | 'pass';

export type Setup = {
  readonly mode: MatchMode;
  readonly playerCount: number;
  readonly botLevel: BotLevel;
  readonly names: readonly string[];
  readonly specialCardsEnabled: boolean;
};

export type Settings = {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  language: 'system' | 'ru' | 'en';
  reduceMotion: boolean;
};

export const defaultSettings: Settings = {
  sound: true,
  music: false,
  haptics: true,
  language: 'system',
  reduceMotion: false,
};
