export interface Rng {
  next(): number;
  getState(): number;
}

/** Mulberry32. `next()` returns a float in [0, 1). */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  if (state === 0) {
    state = 0x6d2b79f5;
  }

  return {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    getState(): number {
      return state;
    },
  };
}

export function shuffleInPlace<T>(items: T[], rng: Rng): void {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng.next() * (index + 1));
    const current = items[index];
    items[index] = items[swapIndex] as T;
    items[swapIndex] = current as T;
  }
}

export function randomInt(rng: Rng, maxExclusive: number): number {
  if (maxExclusive <= 0) {
    throw new Error('randomInt requires a positive upper bound.');
  }
  return Math.floor(rng.next() * maxExclusive);
}
