/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function migrationsSql(): string {
  const dir = join(process.cwd(), 'supabase/migrations');
  return readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => readFileSync(join(dir, name), 'utf8'))
    .join('\n');
}

function latestCleanupBody(): string {
  const combined = migrationsSql();
  const parts = combined.split(/create or replace function private\.cleanup_online_rooms/i);
  const tail = parts[parts.length - 1] ?? '';
  const end = tail.indexOf('$$;');
  return end === -1 ? tail : tail.slice(0, end);
}

describe('cleanup_online_rooms', () => {
  const body = latestCleanupBody();

  it('deletes idle anonymous users with no seat after the room purge', () => {
    const roomsAt = body.search(/delete from rooms/i);
    const usersAt = body.search(/delete from auth\.users/i);
    expect(roomsAt).toBeGreaterThanOrEqual(0);
    expect(usersAt).toBeGreaterThan(roomsAt);
    expect(body).toMatch(/is_anonymous is true/);
    expect(body).toMatch(/from auth\.sessions sess/i);
    expect(body).toMatch(/max\(coalesce\(sess\.refreshed_at, sess\.updated_at\)\)/);
    expect(body).toMatch(/select u\.last_sign_in_at/);
    expect(body).toMatch(/select u\.created_at/);
    expect(body).toMatch(/< now_ts - interval '30 days'/);
    expect(body).not.toMatch(/coalesce\(last_sign_in_at, created_at\) < now_ts - interval '30 days'/);
    expect(body).toMatch(/not exists \(\s*select 1\s*from seats s\s*where s\.user_id = u\.id/i);
  });
});

describe('rls_auto_enable', () => {
  it('revokes execute from the API roles', () => {
    expect(migrationsSql()).toMatch(
      /revoke execute on function public\.rls_auto_enable\(\) from anon, authenticated, public;/i,
    );
  });
});
