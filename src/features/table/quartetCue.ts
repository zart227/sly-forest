import type { Animal } from '@/engine';

export type QuartetFace = {
  readonly id: string;
  readonly kind: 'animal';
  readonly animal: Animal;
};

/** Four face-up copies of the discarded animal, for the announcement only. */
export function quartetFaces(animal: Animal): readonly QuartetFace[] {
  return [0, 1, 2, 3].map((index) => ({
    id: `quartet-${animal}-${index}`,
    kind: 'animal',
    animal,
  }));
}

/**
 * Index of the next quartet to announce.
 * A shorter list than `shown` (a new deal) starts again from the beginning.
 */
export function nextQuartetIndex(shown: number, total: number): number | null {
  if (!Number.isInteger(shown) || !Number.isInteger(total) || total <= 0) {
    return null;
  }
  if (shown < 0 || shown > total) {
    return 0;
  }
  return shown < total ? shown : null;
}
