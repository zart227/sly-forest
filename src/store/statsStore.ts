import { create } from 'zustand';

import type { GameState } from '@/engine';
import { readValue, storageKeys, writeValue } from '@/services/storage';
import type { Stats } from '@/services/save';

type StatsStore = Stats & {
  record: (state: GameState) => void;
};

function readStats(): Stats {
  const raw = readValue(storageKeys.stats);
  if (!raw) {
    return { games: 0, wins: 0 };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { games: 0, wins: 0 };
    }
    const record = parsed as Partial<Stats>;
    return {
      games: typeof record.games === 'number' ? record.games : 0,
      wins: typeof record.wins === 'number' ? record.wins : 0,
    };
  } catch {
    return { games: 0, wins: 0 };
  }
}

export const useStats = create<StatsStore>((set, get) => ({
  ...readStats(),
  record: (state) => {
    const next = {
      games: get().games + 1,
      wins: get().wins + (state.winnerId === 'p0' ? 1 : 0),
    };
    writeValue(storageKeys.stats, JSON.stringify(next));
    set(next);
  },
}));

function readIdList(key: string): Set<string> {
  const raw = readValue(key);
  if (!raw) {
    return new Set();
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

/** One finished online room, once. A win is decided by the caller, not by a local player id. */
export function recordOnlineFinish(roomId: string, won: boolean): void {
  const recorded = readIdList(storageKeys.recordedRooms);
  if (recorded.has(roomId)) {
    return;
  }
  recorded.add(roomId);
  writeValue(storageKeys.recordedRooms, JSON.stringify([...recorded]));
  const current = useStats.getState();
  const next = { games: current.games + 1, wins: current.wins + (won ? 1 : 0) };
  writeValue(storageKeys.stats, JSON.stringify(next));
  useStats.setState(next);
}
