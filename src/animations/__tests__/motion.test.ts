import { overlaySize, scaleDuration } from '@/animations/motion';

describe('motion helpers', () => {
  it('keeps durations unchanged at scale 1', () => {
    expect(scaleDuration(600, 1)).toBe(600);
    expect(scaleDuration(120, 1)).toBe(120);
  });

  it('shortens durations to 0.3 by default policy', () => {
    expect(scaleDuration(600, 0.3)).toBe(180);
    expect(scaleDuration(400, 0.3)).toBe(120);
  });

  it('never returns a duration below one millisecond', () => {
    expect(scaleDuration(1, 0.3)).toBe(1);
    expect(scaleDuration(0, 0.3)).toBe(1);
  });

  it('sizes the card overlay so the sheet frame matches the card', () => {
    expect(overlaySize(398)).toBe(512);
    expect(overlaySize(159)).toBe(205);
    expect(overlaySize(0)).toBe(1);
  });
});
