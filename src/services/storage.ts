import { Platform } from 'react-native';

import { bindSessionStore, browserSessionStore } from '@/services/webSession';

type Bucket = {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): void;
};

const memory = new Map<string, string>();

const memoryBucket: Bucket = {
  getString: (key) => memory.get(key),
  set: (key, value) => {
    memory.set(key, value);
  },
  remove: (key) => {
    memory.delete(key);
  },
};

function webBucket(): Bucket | null {
  if (Platform.OS !== 'web') {
    return null;
  }
  const storage = browserSessionStore();
  if (!storage) {
    return null;
  }
  return bindSessionStore(storage, 'sly:');
}

function nativeBucket(): Bucket | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    // MMKV needs a native binary. Fall back to memory in Jest and web.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createMMKV } = require('react-native-mmkv') as {
      createMMKV: (options: { id: string }) => Bucket;
    };
    return createMMKV({ id: 'sly-forest' });
  } catch {
    return null;
  }
}

let bucket: Bucket | null = null;

function store(): Bucket {
  if (!bucket) {
    bucket = webBucket() ?? nativeBucket() ?? memoryBucket;
  }
  return bucket;
}

export const storageKeys = {
  match: 'match',
  settings: 'settings',
  stats: 'stats',
  roomKey: 'online-room-key',
  roomId: 'online-room-id',
  replacedSeen: 'online-replaced-seen',
  recordedRooms: 'online-recorded-rooms',
} as const;

export function readValue(key: string): string | undefined {
  try {
    return store().getString(key);
  } catch {
    return undefined;
  }
}

export function writeValue(key: string, value: string): void {
  try {
    store().set(key, value);
  } catch {
    memoryBucket.set(key, value);
  }
}

export function removeValue(key: string): void {
  try {
    store().remove(key);
  } catch {
    memoryBucket.remove(key);
  }
}
