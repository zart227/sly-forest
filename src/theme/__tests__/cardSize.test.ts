import { cardSize } from '@/theme';

describe('card size', () => {
  it('matches a phone and stops growing on a wide window', () => {
    expect(cardSize(390)).toEqual({ width: 62, height: 93 });

    const wide = cardSize(1400);
    expect(wide).toEqual(cardSize(900));
    expect(wide.width).toBeGreaterThan(cardSize(390).width);
    expect(wide.width).toBeLessThanOrEqual(84);
    expect(wide.height).toBe(Math.round((wide.width * 3) / 2));
  });
});
