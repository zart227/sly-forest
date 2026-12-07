import type { GameState } from '@/engine';
import type { Setup } from '@/store/types';

export type SavedMatch = {
  readonly setup: Setup;
  readonly state: GameState;
};

export type Stats = {
  readonly games: number;
  readonly wins: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function serializeMatch(match: SavedMatch): string {
  return JSON.stringify(match);
}

export function parseMatch(raw: string): SavedMatch | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || !isRecord(value.setup) || !isRecord(value.state)) {
      return null;
    }
    const mode = value.setup.mode;
    const phase = value.state.phase;
    if ((mode !== 'bots' && mode !== 'pass') || (phase !== 'playing' && phase !== 'finished')) {
      return null;
    }
    if (!Array.isArray(value.state.players) || typeof value.setup.playerCount !== 'number') {
      return null;
    }
    return value as SavedMatch;
  } catch {
    return null;
  }
}

export function sameMatch(left: SavedMatch, right: SavedMatch): boolean {
  return serializeMatch(left) === serializeMatch(right);
}
