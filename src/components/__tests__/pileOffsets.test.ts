import { pileOffset } from '@/components/pileOffsets';

describe('pile offsets', () => {
  it('returns the same offset for the same card', () => {
    expect(pileOffset('animal:fox:1', 8, 10)).toEqual(pileOffset('animal:fox:1', 8, 10));
  });

  it('keeps offsets inside the configured bounds', () => {
    for (let index = 0; index < 50; index += 1) {
      const offset = pileOffset(`card-${index}`, 8, 10);
      expect(Math.abs(offset.x)).toBeLessThanOrEqual(8);
      expect(Math.abs(offset.y)).toBeLessThanOrEqual(4);
      expect(Math.abs(offset.rotateDeg)).toBeLessThanOrEqual(10);
    }
  });

  it('spreads different cards across the stack', () => {
    const rotations = new Set(
      Array.from({ length: 20 }, (_, index) => pileOffset(`card-${index}`, 8, 10).rotateDeg),
    );
    expect(rotations.size).toBeGreaterThan(10);
  });

  it('returns zero offsets when the shift is zero', () => {
    expect(pileOffset('animal:fox:1', 0, 0)).toEqual({ x: 0, y: 0, rotateDeg: 0 });
  });
});
