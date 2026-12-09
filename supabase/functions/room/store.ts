// Deno resolves these specifiers from supabase/functions/room/deno.json.
// eslint-disable-next-line import/no-unresolved
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
// eslint-disable-next-line import/no-unresolved
import postgres from 'postgres';
import { RESULT_RETAIN_MS, type RoomRecord, type RoomStatus, type Seat } from '../../../src/online/index.ts';

type Sql = postgres.Sql;

const LOCK_ATTEMPTS = 5;

export type WriteResult = 'saved' | 'unchanged' | 'blocked' | 'conflict';

export type LockedRoom = {
  readonly fresh: RoomRecord;
  write(basis: RoomRecord, next: RoomRecord): Promise<WriteResult>;
  remove(): Promise<void>;
  touchBotStep(at: number | null): Promise<void>;
};

function denoEnv(name: string): string | undefined {
  const runtime = (globalThis as { Deno?: { env: { get: (key: string) => string | undefined } } }).Deno;
  return runtime?.env.get(name);
}

function errorName(error: unknown): string {
  if (error instanceof Error && error.name.length > 0) {
    return error.name;
  }
  if (typeof error === 'object' && error !== null && 'name' in error) {
    const name = (error as { name?: unknown }).name;
    if (typeof name === 'string' && name.length > 0) {
      return name;
    }
  }
  return 'PostgresError';
}

function isRetryableLock(error: unknown): boolean {
  if (error instanceof Error && error.name === 'LockLost') {
    return true;
  }
  const code = postgresCode(error);
  return code === '40P01' || code === '40001';
}

function postgresCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

function namedError(error: unknown): Error {
  const named = new Error('QueryError');
  named.name = postgresCode(error) === '23505' ? 'UniqueViolation' : errorName(error);
  return named;
}

function logError(error: unknown): void {
  console.error(error instanceof Error ? error.name : errorName(error));
}

function rowShape(): never {
  const error = new Error('RowShape');
  error.name = 'RowShape';
  throw error;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== 'string') {
    rowShape();
  }
  return value;
}

function readBoolean(row: Record<string, unknown>, key: string): boolean {
  const value = row[key];
  if (typeof value !== 'boolean') {
    rowShape();
  }
  return value;
}

function readInt(row: Record<string, unknown>, key: string): number {
  const value = row[key];
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    rowShape();
  }
  return value;
}

function readStatus(value: unknown): RoomStatus {
  if (
    value === 'lobby' ||
    value === 'playing' ||
    value === 'finished' ||
    value === 'abandoned' ||
    value === 'closed'
  ) {
    return value;
  }
  rowShape();
}

function readPresence(value: unknown): Seat['presence'] {
  if (value === 'online' || value === 'reconnecting' || value === 'replaced') {
    return value;
  }
  rowShape();
}

function readBotLevel(value: unknown): Seat['botLevel'] {
  if (value === null) {
    return null;
  }
  if (value === 'easy' || value === 'medium' || value === 'hard') {
    return value;
  }
  rowShape();
}

function readNullableString(value: unknown): string | null {
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    rowShape();
  }
  return value;
}

function readMillis(value: unknown): number {
  if (value instanceof Date) {
    const millis = value.getTime();
    if (Number.isNaN(millis)) {
      rowShape();
    }
    return millis;
  }
  if (typeof value !== 'string') {
    rowShape();
  }
  const millis = Date.parse(value);
  if (Number.isNaN(millis)) {
    rowShape();
  }
  return millis;
}

function readNullableMillis(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  return readMillis(value);
}

function toDate(millis: number): Date {
  return new Date(millis);
}

function toNullableDate(millis: number | null): Date | null {
  return millis === null ? null : toDate(millis);
}

function sortedSeats(seats: readonly Seat[]): Seat[] {
  return [...seats].sort((left, right) => left.slot - right.slot);
}

function mapSeat(value: unknown): Seat {
  if (!isRecord(value)) {
    rowShape();
  }
  return {
    slot: readInt(value, 'slot'),
    userId: readNullableString(value.user_id),
    name: readString(value, 'name'),
    isBot: readBoolean(value, 'is_bot'),
    botLevel: readBotLevel(value.bot_level),
    presence: readPresence(value.presence),
    replaced: readBoolean(value, 'replaced'),
    lastSeenAt: readMillis(value.last_seen_at),
    reconnectUntil: readNullableMillis(value.reconnect_until),
  };
}

function readSeats(value: unknown): Seat[] {
  let parsed = value;
  if (typeof value === 'string') {
    parsed = JSON.parse(value) as unknown;
  }
  if (!Array.isArray(parsed)) {
    rowShape();
  }
  return sortedSeats(parsed.map(mapSeat));
}

function mapRoom(value: unknown): RoomRecord {
  if (!isRecord(value)) {
    rowShape();
  }
  return {
    id: readString(value, 'id'),
    code: readString(value, 'code'),
    passwordHash: readString(value, 'password_hash'),
    status: readStatus(value.status),
    hostUserId: readString(value, 'host_user_id'),
    specialCards: readBoolean(value, 'special_cards'),
    failedAttempts: readInt(value, 'failed_attempts'),
    lockedUntil: readNullableMillis(value.locked_until),
    version: readInt(value, 'version'),
    sealed: readNullableString(value.sealed),
    seats: readSeats(value.seats),
    createdAt: readMillis(value.created_at),
    finishedAt: readNullableMillis(value.finished_at),
    botStepAt: readNullableMillis(value.bot_step_at),
  };
}

function serviceRoleKey(): string | null {
  const legacy = denoEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) {
    return legacy;
  }
  const raw = denoEnv('SUPABASE_SECRET_KEYS');
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.default !== 'string' || parsed.default.length === 0) {
      return null;
    }
    return parsed.default;
  } catch (error) {
    logError(error);
    return null;
  }
}

function createRealtimeClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function insertRoomRow(db: postgres.TransactionSql, room: RoomRecord): Promise<void> {
  await db`
    insert into private.rooms (
      id, code, password_hash, status, host_user_id, special_cards,
      failed_attempts, locked_until, version, sealed, created_at, finished_at, bot_step_at
    ) values (
      ${room.id},
      ${room.code},
      ${room.passwordHash},
      ${room.status},
      ${room.hostUserId},
      ${room.specialCards},
      ${room.failedAttempts},
      ${toNullableDate(room.lockedUntil)},
      ${room.version},
      ${room.sealed},
      ${toDate(room.createdAt)},
      ${toNullableDate(room.finishedAt)},
      ${toNullableDate(room.botStepAt)}
    )
  `;
}

async function replaceSeats(db: postgres.TransactionSql, room: RoomRecord): Promise<void> {
  await db`delete from private.seats where room_id = ${room.id}`;
  for (const seat of sortedSeats(room.seats)) {
    await db`
      insert into private.seats (
        room_id, slot, user_id, name, is_bot, bot_level, presence, replaced, last_seen_at, reconnect_until
      ) values (
        ${room.id},
        ${seat.slot},
        ${seat.userId},
        ${seat.name},
        ${seat.isBot},
        ${seat.botLevel},
        ${seat.presence},
        ${seat.replaced},
        ${toDate(seat.lastSeenAt)},
        ${toNullableDate(seat.reconnectUntil)}
      )
    `;
  }
}

export class RoomStore {
  private constructor(
    private readonly sql: Sql,
    private readonly realtime: SupabaseClient,
  ) {}

  static fromEnv(): RoomStore {
    const url = denoEnv('SUPABASE_URL');
    const databaseUrl = denoEnv('ROOM_DATABASE_URL');
    const key = serviceRoleKey();
    if (!url || !databaseUrl || !key) {
      const missing = new Error('MissingEnv');
      missing.name = 'MissingEnv';
      throw missing;
    }
    // Data API returns PGRST106 for schema private, so rows go through ROOM_DATABASE_URL.
    const sql = postgres(databaseUrl, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10 });
    return new RoomStore(sql, createRealtimeClient(url, key));
  }

  async listLive(): Promise<RoomRecord[]> {
    try {
      const rows = await this.selectRooms(this.sql`r.status in ('lobby', 'playing')`);
      return rows.map(mapRoom);
    } catch (error) {
      throw this.fail(error);
    }
  }

  async loadById(id: string): Promise<RoomRecord | null> {
    try {
      const rows = await this.selectRooms(this.sql`r.id = ${id}`);
      if (rows.length === 0) {
        return null;
      }
      return mapRoom(rows[0]);
    } catch (error) {
      throw this.fail(error);
    }
  }

  async loadByCode(code: string): Promise<RoomRecord | null> {
    try {
      const rows = await this.selectRooms(this.sql`r.code = ${code} and r.status in ('lobby', 'playing')`);
      if (rows.length === 0) {
        return null;
      }
      if (rows.length > 1) {
        rowShape();
      }
      return mapRoom(rows[0]);
    } catch (error) {
      throw this.fail(error);
    }
  }

  async loadInactiveByCode(code: string): Promise<RoomRecord | null> {
    try {
      const rows = await this.selectRooms(
        this.sql`r.code = ${code} and r.status in ('finished', 'abandoned', 'closed')`,
      );
      if (rows.length === 0) {
        return null;
      }
      return mapRoom(rows[0]);
    } catch (error) {
      throw this.fail(error);
    }
  }

  async createAndClose(closeIds: readonly string[], room: RoomRecord): Promise<void> {
    const ids = [...new Set(closeIds)].sort();
    let last: unknown;
    for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt += 1) {
      try {
        await this.sql.begin(async (tx) => {
          if (ids.length > 0) {
            await tx`
              select id from private.rooms
              where status = 'lobby' and id in ${tx(ids)}
              order by id
              for update
            `;
            await tx`
              update private.rooms
              set status = 'closed'
              where status = 'lobby' and id in ${tx(ids)}
            `;
          }
          await insertRoomRow(tx, room);
          await replaceSeats(tx, room);
        });
        return;
      } catch (error) {
        last = error;
        if (postgresCode(error) === '23505') {
          const unique = new Error('UniqueViolation');
          unique.name = 'UniqueViolation';
          throw unique;
        }
        if (attempt + 1 < LOCK_ATTEMPTS && isRetryableLock(error)) {
          continue;
        }
        throw error;
      }
    }
    throw last instanceof Error ? last : new Error('LockLost');
  }

  async withLock<T>(
    roomId: string,
    run: (locked: LockedRoom) => Promise<T>,
  ): Promise<{ readonly found: false } | { readonly found: true; readonly value: T }> {
    let last: unknown;
    for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt += 1) {
      try {
        const value = await this.sql.begin(async (tx) => {
          const fresh = await this.lockById(tx, roomId);
          if (!fresh) {
            return { found: false as const };
          }
          const locked: LockedRoom = {
            fresh,
            write: (basis, next) => this.writeLocked(tx, basis, next),
            remove: () => this.deleteLocked(tx, fresh.id),
            touchBotStep: (at) => this.touchBotStepLocked(tx, fresh.id, at),
          };
          const result = await run(locked);
          return { found: true as const, value: result };
        });
        return value;
      } catch (error) {
        last = error;
        if (attempt + 1 < LOCK_ATTEMPTS && isRetryableLock(error)) {
          continue;
        }
        throw this.fail(error);
      }
    }
    throw this.fail(last);
  }

  async deleteRoom(id: string): Promise<void> {
    try {
      await this.sql`delete from private.rooms where id = ${id}`;
    } catch (error) {
      throw this.fail(error);
    }
  }

  async deleteExpired(now: number): Promise<void> {
    try {
      const cutoff = new Date(now - RESULT_RETAIN_MS);
      await this.sql`
        delete from private.rooms
        where status in ('finished', 'abandoned')
          and finished_at is not null
          and finished_at <= ${cutoff}
      `;
    } catch (error) {
      throw this.fail(error);
    }
  }

  private async lockById(tx: postgres.TransactionSql, id: string): Promise<RoomRecord | null> {
    const locked = await tx`select id from private.rooms where id = ${id} for update`;
    if (locked.length === 0) {
      return null;
    }
    const rows = await tx`
      select
        r.id,
        r.code,
        r.password_hash,
        r.status,
        r.host_user_id,
        r.special_cards,
        r.failed_attempts,
        r.locked_until,
        r.version,
        r.sealed,
        r.created_at,
        r.finished_at,
        r.bot_step_at,
        coalesce((
          select json_agg(
            json_build_object(
              'slot', s.slot,
              'user_id', s.user_id,
              'name', s.name,
              'is_bot', s.is_bot,
              'bot_level', s.bot_level,
              'presence', s.presence,
              'replaced', s.replaced,
              'last_seen_at', s.last_seen_at,
              'reconnect_until', s.reconnect_until
            )
            order by s.slot
          )
          from private.seats s
          where s.room_id = r.id
        ), '[]'::json) as seats
      from private.rooms r
      where r.id = ${id}
    `;
    const row = rows[0];
    return row === undefined ? null : mapRoom(row);
  }

  private async writeLocked(
    tx: postgres.TransactionSql,
    basis: RoomRecord,
    next: RoomRecord,
  ): Promise<WriteResult> {
    if (basis.status === 'closed' && next.status !== 'closed') {
      return 'blocked';
    }
    const updated = await tx`
      update private.rooms set
        code = ${next.code},
        password_hash = ${next.passwordHash},
        status = ${next.status},
        host_user_id = ${next.hostUserId},
        special_cards = ${next.specialCards},
        failed_attempts = ${next.failedAttempts},
        locked_until = ${toNullableDate(next.lockedUntil)},
        version = ${next.version},
        sealed = ${next.sealed},
        created_at = ${toDate(next.createdAt)},
        finished_at = ${toNullableDate(next.finishedAt)},
        bot_step_at = ${toNullableDate(next.botStepAt)}
      where id = ${basis.id} and version = ${basis.version}
      returning id
    `;
    if (updated.length === 0) {
      return 'conflict';
    }
    await replaceSeats(tx, next);
    return 'saved';
  }

  private async deleteLocked(tx: postgres.TransactionSql, id: string): Promise<void> {
    await tx`delete from private.rooms where id = ${id}`;
  }

  private async touchBotStepLocked(tx: postgres.TransactionSql, id: string, at: number | null): Promise<void> {
    await tx`
      update private.rooms
      set bot_step_at = ${toNullableDate(at)}
      where id = ${id}
    `;
  }

  async broadcast(roomId: string, version: number): Promise<void> {
    const channel = this.realtime.channel(roomId, { config: { private: true } });
    try {
      const result: unknown = await channel.httpSend('updated', { roomId, version });
      if (isRecord(result) && result.success === false) {
        console.error('BroadcastError');
      }
    } catch (error) {
      logError(error);
    } finally {
      try {
        await this.realtime.removeChannel(channel);
      } catch (error) {
        logError(error);
      }
    }
  }

  private async selectRooms(condition: postgres.PendingQuery<postgres.Row[]>): Promise<readonly unknown[]> {
    const rows = await this.sql`
      select
        r.id,
        r.code,
        r.password_hash,
        r.status,
        r.host_user_id,
        r.special_cards,
        r.failed_attempts,
        r.locked_until,
        r.version,
        r.sealed,
        r.created_at,
        r.finished_at,
        r.bot_step_at,
        coalesce((
          select json_agg(
            json_build_object(
              'slot', s.slot,
              'user_id', s.user_id,
              'name', s.name,
              'is_bot', s.is_bot,
              'bot_level', s.bot_level,
              'presence', s.presence,
              'replaced', s.replaced,
              'last_seen_at', s.last_seen_at,
              'reconnect_until', s.reconnect_until
            )
            order by s.slot
          )
          from private.seats s
          where s.room_id = r.id
        ), '[]'::json) as seats
      from private.rooms r
      where ${condition}
    `;
    return rows;
  }

  private fail(error: unknown): Error {
    const named = namedError(error);
    console.error(named.name);
    return named;
  }
}
