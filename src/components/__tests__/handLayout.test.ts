import { layoutHand } from '../handLayout';
import { cardSize } from '@/theme';

const phoneWidth = 390;
const availableWidth = phoneWidth - 24;
const cardWidth = cardSize(phoneWidth).width;

describe('hand layout', () => {
  it('scrolls eighteen cards instead of growing past the screen', () => {
    const layout = layoutHand({
      cardCount: 18,
      cardWidth,
      availableWidth,
      fanStepDeg: 5,
      maxFanDeg: 20,
    });

    expect(layout.scroll).toBe(true);
    expect(layout.contentWidth).toBeGreaterThan(availableWidth);
    expect(layout.angles).toHaveLength(18);
    expect(Math.max(...layout.angles.map((angle) => Math.abs(angle)))).toBeLessThanOrEqual(20);
    expect(layout.angles[0]).toBeCloseTo(-(layout.angles[17] ?? 0));
    const lastRight = 17 * layout.step + cardWidth;
    expect(lastRight).toBeCloseTo(layout.contentWidth);
    expect(lastRight).toBeGreaterThan(availableWidth);
  });

  it('keeps a short hand inside the screen without scrolling', () => {
    const layout = layoutHand({
      cardCount: 3,
      cardWidth,
      availableWidth,
      fanStepDeg: 5,
      maxFanDeg: 20,
    });

    expect(layout.scroll).toBe(false);
    expect(layout.contentWidth).toBeLessThanOrEqual(availableWidth);
    expect(layout.contentWidth).toBeGreaterThan(cardWidth);
  });

  it('shrinks the step so a medium hand still fits', () => {
    const layout = layoutHand({
      cardCount: 6,
      cardWidth: 60,
      availableWidth: 200,
      fanStepDeg: 5,
      maxFanDeg: 20,
    });

    expect(layout.scroll).toBe(false);
    expect(layout.contentWidth).toBeLessThanOrEqual(200);
    expect(layout.step).toBeGreaterThan(0);
    expect(layout.step).toBeLessThan(Math.min(60 * 0.55, 36));
  });

  it('lays out one card without a fan', () => {
    const layout = layoutHand({
      cardCount: 1,
      cardWidth,
      availableWidth,
      fanStepDeg: 5,
      maxFanDeg: 20,
    });

    expect(layout).toEqual({ step: 0, contentWidth: cardWidth, scroll: false, angles: [0] });
  });
});
