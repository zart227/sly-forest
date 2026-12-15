import {
  createClient,
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { HEARTBEAT_MS } from '@/online/constants';
import type { PrivateView, PublicSeat, RoomStatus } from '@/online/types';
import { clearLobbyPassword } from '@/services/onlineLobbyMemory';
import { readSecure, removeSecure, writeSecure } from '@/services/secureStorage';
import { readValue, removeValue, storageKeys, writeValue } from '@/services/storage';

export type RoomOp =
  | 'create'
  | 'join'
  | 'kick'
  | 'addBot'
  | 'removeBot'
  | 'setBotLevel'
  | 'setSpecials'
  | 'start'
  | 'heartbeat'
  | 'leave'
  | 'action'
  | 'view';

export type RoomCallResult =
  | { readonly ok: true; readonly view: PrivateView; readonly botPending: boolean; readonly key?: string }
  | { readonly ok: false; readonly error: string; readonly view?: PrivateView };

const KEY_OPS: readonly RoomOp[] = ['heartbeat', 'leave', 'action', 'start', 'view'];
const ROOM_STATUSES: readonly RoomStatus[] = ['lobby', 'playing', 'finished', 'abandoned', 'closed'];
const FATAL_ROOM_ERRORS = new Set(['room.kicked', 'room.closed', 'room.seatGone']);

let client: SupabaseClient | null = null;
let sessionPromise: Promise<void> | null = null;
let latestView: PrivateView | null = null;

function readPublicEnv(name: 'EXPO_PUBLIC_SUPABASE_URL' | 'EXPO_PUBLIC_SUPABASE_KEY'): string | null {
  const value =
    name === 'EXPO_PUBLIC_SUPABASE_URL'
      ? process.env.EXPO_PUBLIC_SUPABASE_URL
      : process.env.EXPO_PUBLIC_SUPABASE_KEY;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPrivateView(value: unknown): value is PrivateView {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.roomId === 'string' &&
    typeof value.code === 'string' &&
    typeof value.status === 'string' &&
    ROOM_STATUSES.includes(value.status as RoomStatus) &&
    typeof value.version === 'number' &&
    typeof value.youAreHost === 'boolean' &&
    typeof value.lastPlayCount === 'number' &&
    Array.isArray(value.yourHand) &&
    Array.isArray(value.seats)
  );
}

function completeView(view: PrivateView): PrivateView {
  return {
    ...view,
    specialCards: view.specialCards === true,
    seats: view.seats.map((seat) => ({ ...seat, botLevel: seat.botLevel ?? null })),
  };
}

function parseBody(value: unknown): RoomCallResult | null {
  if (!isRecord(value) || typeof value.ok !== 'boolean') {
    return null;
  }
  if (value.ok) {
    if (!isPrivateView(value.view)) {
      return { ok: false, error: 'room.badRequest' };
    }
    const key = typeof value.key === 'string' ? value.key : undefined;
    return {
      ok: true,
      view: completeView(value.view),
      botPending: value.botPending === true,
      ...(key ? { key } : {}),
    };
  }
  if (typeof value.error !== 'string') {
    return { ok: false, error: 'room.badRequest' };
  }
  return isPrivateView(value.view)
    ? { ok: false, error: value.error, view: completeView(value.view) }
    : { ok: false, error: value.error };
}

async function readErrorBody(error: unknown): Promise<unknown> {
  if (!(error instanceof FunctionsHttpError) && !(error instanceof FunctionsRelayError)) {
    return null;
  }
  const context: unknown = error.context;
  if (typeof Response !== 'undefined' && context instanceof Response) {
    try {
      return await context.json();
    } catch {
      return null;
    }
  }
  return context ?? null;
}

export function mapInvokeError(error: unknown): string {
  if (error instanceof FunctionsFetchError) {
    return 'room.offline';
  }
  if (error instanceof TypeError) {
    return 'room.offline';
  }
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (
      message.includes('network') ||
      message.includes('fetch') ||
      message.includes('offline') ||
      message.includes('internet')
    ) {
      return 'room.offline';
    }
  }
  return 'room.badRequest';
}

function getClient(): SupabaseClient | null {
  if (client) {
    return client;
  }
  const url = readPublicEnv('EXPO_PUBLIC_SUPABASE_URL');
  const key = readPublicEnv('EXPO_PUBLIC_SUPABASE_KEY');
  if (!url || !key) {
    return null;
  }
  client = createClient(url, key, {
    auth: {
      storage: {
        getItem: async (storageKey) => (await readRoomSecret(storageKey)) ?? null,
        setItem: async (storageKey, value) => {
          await writeSecure(storageKey, value);
          removeValue(storageKey);
        },
        removeItem: async (storageKey) => {
          await removeSecure(storageKey);
          removeValue(storageKey);
        },
      },
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  return client;
}

/** Prefer SecureStore; one-shot move from legacy MMKV when present. */
export async function readRoomSecret(key: string): Promise<string | undefined> {
  const secure = await readSecure(key);
  if (secure !== undefined) {
    return secure;
  }
  const legacy = readValue(key);
  if (legacy === undefined) {
    return undefined;
  }
  await writeSecure(key, legacy);
  removeValue(key);
  return legacy;
}

function ensureSession(supabase: SupabaseClient): Promise<void> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const existing = await supabase.auth.getSession();
      if (existing.error) {
        throw existing.error;
      }
      if (!existing.data.session) {
        const signed = await supabase.auth.signInAnonymously();
        if (signed.error) {
          throw signed.error;
        }
      }
    })().catch((error: unknown) => {
      sessionPromise = null;
      throw error;
    });
  }
  return sessionPromise;
}

async function remember(result: RoomCallResult): Promise<RoomCallResult> {
  if (result.ok) {
    latestView = result.view;
    writeValue(storageKeys.roomId, result.view.roomId);
    if (result.key) {
      await writeSecure(storageKeys.roomKey, result.key);
      removeValue(storageKeys.roomKey);
    }
    return result;
  }
  if (result.view) {
    latestView = result.view;
  }
  return result;
}

export function peekView(): PrivateView | null {
  return latestView;
}

export function clearRoomSession(): void {
  latestView = null;
  clearLobbyPassword();
  removeValue(storageKeys.roomId);
  removeValue(storageKeys.roomKey);
  void removeSecure(storageKeys.roomKey);
}

export function isFatalRoomError(error: string, status?: RoomStatus | null): boolean {
  if (error === 'room.seatGone' && status === 'playing') {
    return false;
  }
  return FATAL_ROOM_ERRORS.has(error);
}

/**
 * Original bots are translated on the phone (`botName`), including when the stored name is empty.
 * A replaced human keeps their name. Both get a permanent `(botMark)`.
 */
export function seatTitle(seat: PublicSeat, botName: string, botMark: string): string {
  if (seat.replaced) {
    return `${seat.name} (${botMark})`;
  }
  if (seat.isBot) {
    return `${botName} (${botMark})`;
  }
  return seat.name;
}

/** Remaining time until replacement, as `m:ss`. Null when the seat has no deadline. */
export function formatReconnectCountdown(reconnectUntil: number | null, now: number): string | null {
  if (typeof reconnectUntil !== 'number') {
    return null;
  }
  const secondsLeft = Math.max(0, Math.ceil((reconnectUntil - now) / 1000));
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function reconnectSeatLabel(
  seat: PublicSeat,
  title: string,
  reconnecting: string,
  now: number,
): string {
  if (seat.presence !== 'reconnecting') {
    return title;
  }
  const countdown = formatReconnectCountdown(seat.reconnectUntil, now);
  return countdown === null ? `${title} · ${reconnecting}` : `${title} · ${reconnecting} ${countdown}`;
}

/** Ticks once a second while a seat is reconnecting so the countdown moves without a new server view. */
export function useNowWhile(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function readIdList(key: string): Set<string> {
  const raw = readValue(key);
  if (!raw) {
    return new Set();
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function replacedSeenId(roomId: string, slot: number): string {
  return `${roomId}:${slot}`;
}

export function readReplacedSeen(): ReadonlySet<string> {
  return readIdList(storageKeys.replacedSeen);
}

export function rememberReplaced(roomId: string, slot: number): void {
  const seen = readIdList(storageKeys.replacedSeen);
  seen.add(replacedSeenId(roomId, slot));
  writeValue(storageKeys.replacedSeen, JSON.stringify([...seen]));
}

export function unseenReplacedSeats(
  roomId: string,
  seats: readonly PublicSeat[],
  seen: ReadonlySet<string>,
): readonly PublicSeat[] {
  return seats.filter((seat) => seat.replaced && !seen.has(replacedSeenId(roomId, seat.slot)));
}

export function adoptView(current: PrivateView | null, next: PrivateView): PrivateView {
  if (current && current.roomId === next.roomId && next.version < current.version) {
    return current;
  }
  return next;
}

export async function callRoom(op: RoomOp, body: Readonly<Record<string, unknown>>): Promise<RoomCallResult> {
  const supabase = getClient();
  if (!supabase) {
    return { ok: false, error: 'room.badRequest' };
  }
  try {
    await ensureSession(supabase);
    const payload: Record<string, unknown> = { op, ...body };
    if (KEY_OPS.includes(op)) {
      const key = await readRoomSecret(storageKeys.roomKey);
      if (key) {
        payload.key = key;
      }
    }
    const invoked = await supabase.functions.invoke<unknown>('room', { body: payload });
    if (invoked.error && !invoked.data) {
      const fromBody = parseBody(await readErrorBody(invoked.error));
      if (fromBody) {
        return remember(fromBody);
      }
      return remember({ ok: false, error: mapInvokeError(invoked.error) });
    }
    const parsed = parseBody(invoked.data) ?? parseBody(await readErrorBody(invoked.error));
    return remember(parsed ?? { ok: false, error: 'room.badRequest' });
  } catch (error) {
    return { ok: false, error: mapInvokeError(error) };
  }
}

export function subscribeRoom(roomId: string, onUpdated: () => void): () => void {
  const supabase = getClient();
  if (!supabase) {
    return () => undefined;
  }
  const state: { stopped: boolean; channel: ReturnType<SupabaseClient['channel']> | null } = {
    stopped: false,
    channel: null,
  };
  void (async () => {
    try {
      await ensureSession(supabase);
      await supabase.realtime.setAuth();
    } catch {
      return;
    }
    if (state.stopped) {
      return;
    }
    const channel = supabase.channel(roomId, { config: { private: true } });
    state.channel = channel;
    channel.on('broadcast', { event: 'updated' }, () => {
      onUpdated();
    });
    channel.subscribe();
    if (state.stopped) {
      void supabase.removeChannel(channel);
    }
  })();
  return () => {
    state.stopped = true;
    if (state.channel) {
      void supabase.removeChannel(state.channel);
    }
  };
}

export function useRoomConnection(
  roomId: string | null,
  onView: (view: PrivateView) => void,
  onError: (error: string) => void,
): void {
  const onViewRef = useRef(onView);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onViewRef.current = onView;
    onErrorRef.current = onError;
  }, [onView, onError]);

  useEffect(() => {
    if (!roomId) {
      return undefined;
    }
    let stopped = false;
    const apply = (result: RoomCallResult) => {
      if (stopped) {
        return;
      }
      if (result.ok) {
        onViewRef.current(result.view);
        return;
      }
      if (result.view) {
        onViewRef.current(result.view);
      }
      onErrorRef.current(result.error);
    };
    const beat = () => {
      void callRoom('heartbeat', { roomId }).then(apply);
    };
    beat();
    const timer = setInterval(beat, HEARTBEAT_MS);
    const stopChannel = subscribeRoom(roomId, () => {
      void callRoom('view', { roomId }).then(apply);
    });
    const onAppState = (state: AppStateStatus) => {
      if (state === 'active') {
        void callRoom('view', { roomId }).then(apply);
        beat();
      }
    };
    const appSub = AppState.addEventListener('change', onAppState);
    return () => {
      stopped = true;
      clearInterval(timer);
      stopChannel();
      appSub.remove();
    };
  }, [roomId]);
}
