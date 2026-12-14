import { Platform } from 'react-native';

import { bindSessionStore, browserSessionStore } from '@/services/webSession';

type SecureApi = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

const memory = new Map<string, string>();

const memoryApi: SecureApi = {
  getItemAsync: async (key) => memory.get(key) ?? null,
  setItemAsync: async (key, value) => {
    memory.set(key, value);
  },
  deleteItemAsync: async (key) => {
    memory.delete(key);
  },
};

function webApi(): SecureApi | null {
  if (Platform.OS !== 'web') {
    return null;
  }
  const storage = browserSessionStore();
  if (!storage) {
    return null;
  }
  const bucket = bindSessionStore(storage, 'sly-secure:');
  return {
    getItemAsync: async (key) => bucket.getString(key) ?? null,
    setItemAsync: async (key, value) => {
      bucket.set(key, value);
    },
    deleteItemAsync: async (key) => {
      bucket.remove(key);
    },
  };
}

function nativeApi(): SecureApi | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SecureStore = require('expo-secure-store') as SecureApi;
    if (
      typeof SecureStore.getItemAsync !== 'function' ||
      typeof SecureStore.setItemAsync !== 'function' ||
      typeof SecureStore.deleteItemAsync !== 'function'
    ) {
      return null;
    }
    return SecureStore;
  } catch {
    return null;
  }
}

let api: SecureApi | null = null;

function store(): SecureApi {
  if (!api) {
    api = webApi() ?? nativeApi() ?? memoryApi;
  }
  return api;
}

/** Test helper: force the in-memory backend. */
export function useMemorySecureStoreForTests(): void {
  memory.clear();
  api = memoryApi;
}

export async function readSecure(key: string): Promise<string | undefined> {
  const value = await store().getItemAsync(key);
  return value === null ? undefined : value;
}

export async function writeSecure(key: string, value: string): Promise<void> {
  await store().setItemAsync(key, value);
}

export async function removeSecure(key: string): Promise<void> {
  await store().deleteItemAsync(key);
}
