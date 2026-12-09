import { clearLobbyPassword, getLobbyPassword, setLobbyPassword } from '@/services/onlineLobbyMemory';

describe('onlineLobbyMemory', () => {
  afterEach(() => {
    clearLobbyPassword();
  });

  it('keeps the password only for the matching room id', () => {
    setLobbyPassword('room-1', 'forest');
    expect(getLobbyPassword('room-1')).toBe('forest');
    expect(getLobbyPassword('room-2')).toBeNull();
    clearLobbyPassword();
    expect(getLobbyPassword('room-1')).toBeNull();
  });
});
