# Online rooms (Supabase)

How to stand up the hosted backend for «Хитрый лес» online lobbies.

## 1. Project

1. Create a Supabase project (EU is fine).
2. Authentication → Providers → Anonymous: **enable**.
3. Do not put the service role key or database password in the app.

## 2. Data API schemas

Settings → API → Exposed schemas must be only:

- `public`
- `graphql_public`

Do **not** expose `private`. Room rows and sealed state live in `private` and are reached only by the Edge Function over a direct Postgres URL.

## 3. Migrations

From the repo root (linked CLI or SQL Editor):

```bash
npx supabase db push
```

Migrations under `supabase/migrations/` create:

- `private` rooms/seats and redacted public helpers
- `USAGE` on `private` for `authenticated` (membership checks for Realtime)
- `private.rooms.bot_step_at` (single bot-loop guard)
- `private.cleanup_online_rooms(...)` plus optional `pg_cron` schedule. The same function deletes idle anonymous users who hold no seat.

Confirm `bot_step_at` and `cleanup_online_rooms` exist after apply.

## 4. Function secret

Set a secret named **`ROOM_DATABASE_URL`** (not `SUPABASE_*` — the CLI rejects that prefix).

Use the **direct** or **session** pooler connection string for Postgres, with a role that can read/write `private`. The Edge Function opens its own `postgres` client with this URL so room data stays off the Data API.

```bash
npx supabase secrets set ROOM_DATABASE_URL="postgresql://..."
```

## 5. Deploy the `room` function

Source: `supabase/functions/room/` with `deno.json` import map into `src/online` and `src/engine`.

```bash
node scripts/deploy-room.mjs
```

The hosted runtime does not resolve the extensionless imports in `src/engine` and `src/bots`, so a plain `functions deploy` boots with `Module not found` and the web client reports no connection. The script bundles the function with esbuild (keeping `@supabase/supabase-js` and `postgres` external) and deploys that single entry as `room`. Re-run it after any change to `supabase/functions/room/*` or the `src/online` / `src/engine` / `src/bots` modules it imports.

`supabase/config.toml` sets `[functions.room] verify_jwt = true`. The gateway rejects a missing or invalid JWT before the function runs, so those calls do not spend the invocation quota. The function still checks the user with `auth.getUser()` and returns 401 before it touches the database. Do not pass `--no-verify-jwt`.

## 6. Realtime

Enable Realtime for the project. Private broadcast channels rely on `private.is_member` (see migrations). The app joins with `config: { private: true }`.

## 7. App environment

Copy `.env.example` to `.env` (or EAS secrets):

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_KEY=
```

Publishable URL + anon key only. Room password and AES key stay on device (SecureStore / in-memory lobby password). Never ship `ROOM_DATABASE_URL` or the service role to the client.

## 8. Cleanup schedule

Migration schedules `pg_cron` job `online-rooms-cleanup` every 15 minutes calling `private.cleanup_online_rooms()`.

Retention (also in `docs/privacy.md`):

- `closed` rooms: deleted on the next cleanup run
- idle lobbies: no human heartbeat for 1 hour
- playing tables: no human heartbeat for 15 minutes
- `finished` / `abandoned`: kept 1 hour after `finished_at`
- anonymous users (`auth.users.is_anonymous`) with no row in `private.seats` whose latest activity is older than 30 days. Activity is the newest of `auth.sessions.refreshed_at` (or `updated_at` when refresh is null), `last_sign_in_at`, and `created_at`. Room rows are deleted first, so a seat in a room removed by the same run does not keep the user.

If `pg_cron` cannot be enabled on the plan, the migration still creates the SQL function. Fallback: a scheduled Edge Function (or manual SQL) that connects with `ROOM_DATABASE_URL` and runs `select private.cleanup_online_rooms();`.

## Smoke check

1. App creates a room → lobby shows code; share works; password is not in the route.
2. Second device joins with code + password.
3. Host starts; both see moves; bot chain updates appear on the peer.
4. Kill network → offline banner; resume app → view/heartbeat refresh.
5. Leave / close → cleanup eventually removes the row.
