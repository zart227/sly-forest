type LobbyMemory = {
  roomId: string;
  password: string;
};

let memory: LobbyMemory | null = null;

export function setLobbyPassword(roomId: string, password: string): void {
  memory = { roomId, password };
}

export function getLobbyPassword(roomId: string | null): string | null {
  if (!roomId || !memory || memory.roomId !== roomId) {
    return null;
  }
  return memory.password;
}

export function clearLobbyPassword(): void {
  memory = null;
}
