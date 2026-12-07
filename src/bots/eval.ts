import { COPIES_PER_ANIMAL, type Animal, type BotView, type HistoryEvent } from '../engine';

export function availableMatches(view: BotView, animal: Animal): number {
  const inHand = view.hand.filter((card) => card.kind === 'animal' && card.animal === animal).length;
  const discarded = view.discards.some((entry) => entry.animal === animal) ? COPIES_PER_ANIMAL : 0;
  return Math.max(0, COPIES_PER_ANIMAL - inHand - discarded);
}

/** 1 means the last play cannot be entirely true. */
export function suspicion(view: BotView): number {
  if (!view.claim || view.lastPlayCount === 0) {
    return 0;
  }
  const available = availableMatches(view, view.claim);
  if (view.lastPlayCount > available) {
    return 1;
  }
  const ratio = view.lastPlayCount / (available + 0.5);
  const pileBoost = view.pileCount >= 8 ? 0.15 : 0;
  return Math.min(1, ratio * 0.65 + pileBoost);
}

export function claimIsImpossible(view: BotView): boolean {
  return suspicion(view) === 1;
}

export type PlayerProfile = {
  readonly caught: number;
  readonly cleared: number;
};

function bump(map: Map<string, { caught: number; cleared: number }>, playerId: string, field: 'caught' | 'cleared'): void {
  const current = map.get(playerId) ?? { caught: 0, cleared: 0 };
  map.set(playerId, { ...current, [field]: current[field] + 1 });
}

export function profilesFromHistory(history: readonly HistoryEvent[]): Map<string, PlayerProfile> {
  const map = new Map<string, { caught: number; cleared: number }>();
  for (const event of history) {
    if (event.type !== 'challenge') {
      continue;
    }
    for (const card of event.revealed) {
      const matches = card.kind === 'animal' && card.animal === event.claim;
      bump(map, card.ownerId, matches ? 'cleared' : 'caught');
    }
  }
  return map;
}

export function challengeThreshold(view: BotView): number {
  const lastId = view.lastPlayerId;
  if (!lastId) {
    return 0.58;
  }
  const profile = profilesFromHistory(view.history).get(lastId);
  const samples = profile ? profile.caught + profile.cleared : 0;
  const caughtRate = samples >= 2 && profile ? profile.caught / samples : 0.3;
  let threshold = 0.58 - (caughtRate - 0.3) * 0.45;
  const cardCount = view.players.find((player) => player.id === lastId)?.cardCount ?? 10;
  if (cardCount <= 2) {
    threshold -= 0.12;
  }
  return Math.min(0.9, Math.max(0.35, threshold));
}
