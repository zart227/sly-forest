export const CODE_LENGTH = 6;
export const PASSWORD_LENGTH = 6;

export function isFixedDigits(value: string, length: number): boolean {
  if (value.length !== length) {
    return false;
  }
  for (const char of value) {
    if (char < '0' || char > '9') {
      return false;
    }
  }
  return true;
}
export const NAME_MIN = 1;
export const NAME_MAX = 20;
export const MIN_SEATS = 2;
export const MAX_SEATS = 6;
export const HEARTBEAT_MS = 10_000;
export const STALE_MS = 15_000;
export const GRACE_MS = 60_000;
export const LOCK_AFTER = 5;
export const LOCK_MS = 60_000;
export const LOBBY_IDLE_MS = 60 * 60 * 1000;
export const RESULT_RETAIN_MS = 60 * 60 * 1000;
export const BOT_DELAY_MS = 1000;
export const PBKDF2_ITERATIONS = 100_000;
export const KEY_SALT_PREFIX = 'room-key:';