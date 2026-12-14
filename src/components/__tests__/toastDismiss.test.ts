import { shouldDismissToast } from '@/components/toastDismiss';

describe('shouldDismissToast', () => {
  it('keeps a small movement', () => {
    expect(shouldDismissToast(10, -12, 0, 0)).toBe(false);
  });

  it('dismisses a swipe in any direction', () => {
    expect(shouldDismissToast(0, -60, 0, 0)).toBe(true);
    expect(shouldDismissToast(70, 0, 0, 0)).toBe(true);
    expect(shouldDismissToast(0, 60, 0, 0)).toBe(true);
  });

  it('dismisses a fast flick even when the finger did not travel far', () => {
    expect(shouldDismissToast(8, -8, 0, -900)).toBe(true);
  });
});
