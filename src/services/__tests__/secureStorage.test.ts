import { readRoomSecret } from '@/services/onlineApi';
import { readSecure, useMemorySecureStoreForTests, writeSecure } from '@/services/secureStorage';
import { readValue, removeValue, storageKeys, writeValue } from '@/services/storage';

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    throw new Error('no native mmkv');
  },
}));

describe('secureStorage', () => {
  beforeEach(() => {
    useMemorySecureStoreForTests();
    removeValue(storageKeys.roomKey);
  });

  it('stores the room key in secure storage, not plain MMKV', async () => {
    await writeSecure(storageKeys.roomKey, 'secret-key');
    expect(await readSecure(storageKeys.roomKey)).toBe('secret-key');
    expect(readValue(storageKeys.roomKey)).toBeUndefined();
  });

  it('moves a legacy MMKV room key into secure storage on read', async () => {
    writeValue(storageKeys.roomKey, 'legacy-key');
    expect(await readRoomSecret(storageKeys.roomKey)).toBe('legacy-key');
    expect(await readSecure(storageKeys.roomKey)).toBe('legacy-key');
    expect(readValue(storageKeys.roomKey)).toBeUndefined();
  });
});
