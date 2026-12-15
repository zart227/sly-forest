import { useMemorySecureStoreForTests } from '@/services/secureStorage';

import {
  clearLobbyPassword,
  dropLobbyMemoryForTests,
  getLobbyPassword,
  restoreLobbyPassword,
  setLobbyPassword,
} from '../onlineLobbyMemory';

describe('onlineLobbyMemory', () => {
  beforeEach(() => {
    useMemorySecureStoreForTests();
  });

  afterEach(() => {
    clearLobbyPassword();
  });

  it('keeps the password only for the matching room id', async () => {
    await setLobbyPassword('room-1', 'forest');
    expect(getLobbyPassword('room-1')).toBe('forest');
    expect(getLobbyPassword('room-2')).toBeNull();
    clearLobbyPassword();
    expect(getLobbyPassword('room-1')).toBeNull();
  });

  it('restores the host password after the page memory is gone', async () => {
    await setLobbyPassword('room-1', '123456');
    dropLobbyMemoryForTests();
    expect(getLobbyPassword('room-1')).toBeNull();
    expect(await restoreLobbyPassword('room-1')).toBe('123456');
    expect(getLobbyPassword('room-1')).toBe('123456');
    expect(await restoreLobbyPassword('room-2')).toBeNull();
  });
});
