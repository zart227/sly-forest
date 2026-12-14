export type StringStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type SessionBucket = {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): void;
};

/** One browser window. sessionStorage is not shared with another window of the same site. */
export function bindSessionStore(storage: StringStore, prefix: string): SessionBucket {
  return {
    getString(key) {
      const value = storage.getItem(prefix + key);
      return value === null ? undefined : value;
    },
    set(key, value) {
      storage.setItem(prefix + key, value);
    },
    remove(key) {
      storage.removeItem(prefix + key);
    },
  };
}

export function browserSessionStore(): StringStore | null {
  if (typeof sessionStorage === 'undefined') {
    return null;
  }
  return sessionStorage;
}
