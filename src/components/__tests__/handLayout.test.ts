import { layoutHand } from '../handLayout';
import { cardSize } from '@/theme';

const phoneWidth = 390;
const availableWidth = phoneWidth - 24;
const cardWidth = cardSize(phoneWidth).width;

describe('hand layout', () => {
  it('fits eighteen cards on the screen without scrolling', () => {
    const layout = layoutHand({
      cardCount: 18,
      cardWidth,
      availableWidth,
      fanStepDeg: 5,
      maxFanDeg: 20,
    });

    expect(layout.scroll).toBe(false);
    expect(layout.contentWidth).toBeLessThanOrEqual(availableWidth);
    expect(layout.angles).toHaveLength(18);
    expect(Math.max(...layout.angles.map((angle) => Math.abs(angle)))).toBeLessThanOrEqual(20);
    expect(layout.angles[0]).toBeCloseTo(-(layout.angles[17] ?? 0));
    const lastRight = layout.inset + 17 * layout.step + cardWidth;
    expect(lastRight).toBeLessThanOrEqual(availableWidth + 0.5);
    expect(lastRight).toBeLessThanOrEqual(layout.contentWidth + 0.5);
    expect(layout.step).toBeGreaterThan(0);
    expect(layout.inset).toBeGreaterThanOrEqual(8);
  });

  it('fits a hand of more than twelve cards without scrolling', () => {
    const layout = layoutHand({
      cardCount: 13,
      cardWidth,
      availableWidth,
      fanStepDeg: 5,
      maxFanDeg: 20,
    });

    expect(layout.scroll).toBe(false);
    expect(layout.contentWidth).toBeLessThanOrEqual(availableWidth);
    const lastRight = layout.inset + 12 * layout.step + cardWidth;
    expect(lastRight).toBeLessThanOrEqual(availableWidth + 0.5);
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
    expect(layout.step).toBeLessThan(60 * 0.55);
  });

  it('keeps the same visible fraction when the cards are wider', () => {
    const fan = { fanStepDeg: 5, maxFanDeg: 20 } as const;
    const phone = layoutHand({ cardCount: 8, cardWidth: 62, availableWidth: 1200, ...fan });
    const wide = layoutHand({ cardCount: 8, cardWidth: 84, availableWidth: 1200, ...fan });

    expect(phone.step / 62).toBeCloseTo(0.55, 2);
    expect(wide.step / 84).toBeCloseTo(phone.step / 62, 2);
    expect(wide.step).toBeGreaterThan(phone.step);
  });

  it('lays out one card without a fan and keeps a screen gutter', () => {
    const layout = layoutHand({
      cardCount: 1,
      cardWidth,
      availableWidth,
      fanStepDeg: 5,
      maxFanDeg: 20,
    });

    expect(layout.step).toBe(0);
    expect(layout.scroll).toBe(false);
    expect(layout.angles).toEqual([0]);
    expect(layout.inset).toBe(8);
    expect(layout.topInset).toBe(4);
    expect(layout.contentWidth).toBe(cardWidth + layout.inset * 2);
  });
});
