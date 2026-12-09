import { GRACE_MS, LOCK_AFTER, PASSWORD_LENGTH, PBKDF2_ITERATIONS, STALE_MS, isFixedDigits } from '../constants';

describe('online constants', () => {
  it('matches the spec numbers', () => {
    expect(PASSWORD_LENGTH).toBe(6);
    expect(isFixedDigits('012345', 6)).toBe(true);
    expect(isFixedDigits('12345', 6)).toBe(false);
    expect(PBKDF2_ITERATIONS).toBe(100_000);
    expect(STALE_MS).toBe(15_000);
    expect(GRACE_MS).toBe(60_000);
    expect(LOCK_AFTER).toBe(5);
  });
});