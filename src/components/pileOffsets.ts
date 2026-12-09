export type PileOffset = {
  readonly x: number;
  readonly y: number;
  readonly rotateDeg: number;
};

function hashId(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function unit(hash: number): number {
  return (hash % 1000) / 999;
}

/**
 * Смещение карты в стопке. Считается из идентификатора карты: выглядит случайным,
 * но не меняется при перерисовке и не зависит от порядка ходов.
 */
export function pileOffset(cardId: string, shiftPx: number, tiltDeg: number): PileOffset {
  const hash = hashId(cardId);
  const x = round((unit(hash) * 2 - 1) * shiftPx);
  const y = round((unit(hash >>> 10) * 2 - 1) * shiftPx * 0.5);
  const rotateDeg = Math.round((unit(hash >>> 20) * 2 - 1) * tiltDeg * 10) / 10;
  return { x, y, rotateDeg: rotateDeg === 0 ? 0 : rotateDeg };
}

function round(value: number): number {
  const rounded = Math.round(value);
  return rounded === 0 ? 0 : rounded;
}
