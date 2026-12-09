import type { ChallengeAction } from '@/engine';

type Input = {
  readonly playerId: string;
  readonly revealMode: 'one' | 'all';
  readonly lastPlayCardIds: readonly string[];
  readonly selectedId: string | null;
};

/** Builds the human challenge. In one-card mode the player must tap a back from the last play. */
export function humanChallenge(input: Input): ChallengeAction | null {
  if (input.revealMode === 'all') {
    return { type: 'challenge', playerId: input.playerId };
  }
  if (!input.selectedId || !input.lastPlayCardIds.includes(input.selectedId)) {
    return null;
  }
  return { type: 'challenge', playerId: input.playerId, revealCardIds: [input.selectedId] };
}
