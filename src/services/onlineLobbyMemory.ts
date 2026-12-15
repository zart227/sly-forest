import { readSecure, removeSecure, writeSecure } from '@/services/secureStorage';

const LOBBY_PASSWORD_KEY = 'online-lobby-password';

type LobbyMemory = {
  roomId: string;
  password: string;
};

let memory: LobbyMemory | null = null;

function isLobbyMemory(value: unknown): value is LobbyMemory {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as { roomId?: unknown; password?: unknown };
  return typeof record.roomId === 'string' && typeof record.password === 'string';
}

export async function setLobbyPassword(roomId: string, password: string): Promise<void> {
  memory = { roomId, password };
  await writeSecure(LOBBY_PASSWORD_KEY, JSON.stringify(memory));
}

export function getLobbyPassword(roomId: string | null): string | null {
  if (!roomId || !memory || memory.roomId !== roomId) {
    return null;
  }
  return memory.password;
}

export async function restoreLobbyPassword(roomId: string | null): Promise<string | null> {
  const cached = getLobbyPassword(roomId);
  if (cached || !roomId) {
    return cached;
  }
  const raw = await readSecure(LOBBY_PASSWORD_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isLobbyMemory(parsed) || parsed.roomId !== roomId) {
      return null;
    }
    memory = parsed;
    return parsed.password;
  } catch {
    return null;
  }
}

export function clearLobbyPassword(): void {
  memory = null;
  void removeSecure(LOBBY_PASSWORD_KEY).catch(() => undefined);
}

/** Drops the in-memory copy without touching secure storage. */
export function dropLobbyMemoryForTests(): void {
  memory = null;
}
