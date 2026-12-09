import { GRACE_MS, LOCK_AFTER, PASSWORD_MIN, PBKDF2_ITERATIONS, STALE_MS } from '../constants';

describe('online constants', () => {
  it('matches the spec numbers', () => {
    expect(PASSWORD_MIN).toBe(4);
    expect(PBKDF2_ITERATIONS).toBe(100_000);
    expect(STALE_MS).toBe(15_000);
    expect(GRACE_MS).toBe(60_000);
    expect(LOCK_AFTER).toBe(5);
  });
});