# Online Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the live online room bugs and gaps: peers see every bot step, bot loops do not stack, lobby versions advance, replacement and reconnect are visible, rooms are cleaned on a schedule, secrets stay off plain MMKV, network failures are distinct, host password UX works without router params, and deploy docs exist.

**Architecture:** Keep `src/online` as the pure rules layer and the Edge Function as the only writer. Each task is one commit. After every task run `npm run lint`, `npx tsc --noEmit`, and `npm test`. Redeploy the `room` function and apply new migrations only after the code tasks that need them are committed.

**Tech Stack:** TypeScript strict, Jest, Expo Router, existing `@supabase/supabase-js`, new `expo-secure-store`, Supabase Edge Functions, Postgres `private` schema, `pg_cron` (or a scheduled Edge Function if cron is unavailable).

## Global Constraints

- Spec: `docs/superpowers/specs/2026-12-07-online-rooms-design.md`. If this plan disagrees with it, the reviewer's list for this session wins for the listed fixes; otherwise the spec wins.
- `src/online` does not import React, React Native, Expo, or Supabase. `src/engine` does not import `src/online`.
- No `any`. New library allowed for this work: `expo-secure-store` only (user-requested). Pin the installed version.
- UI strings through i18n (`ru` and `en`). Error codes, not sentences, on the wire.
- Function logs: `error.name` only. No body, key, password, hand, or sealed state.
- Service role / `ROOM_DATABASE_URL` never in the app or committed files.
- Commits: one task → one commit. Message starts with `fix:` or `feat:` or `docs:` or `chore:`.
- After each task: `npm run lint`, `npx tsc --noEmit`, `npm test` must pass before the commit.
- Branch: `online-hardening` from `origin/main` (`35824e7`). Do not implement on `main`.
- Windows PowerShell: `git commit -m "…"`. Do not skip hooks.
- Do not amend pushed commits.

## File map

- `supabase/functions/room/index.ts` — broadcast after every write; bot-loop guard.
- `supabase/functions/room/store.ts` — version bump on lobby writes; cleanup helpers; bot stamp column.
- `supabase/migrations/*_bot_step_guard.sql` — `private.rooms.bot_step_at`.
- `supabase/migrations/*_online_cleanup.sql` — cleanup function + cron schedule.
- `src/online/types.ts`, `redact.ts`, `room.ts`, constants/tests — `reconnectUntil` on public seats; lobby version bumps in domain or store.
- `src/app/online-table.tsx`, `lobby.tsx`, `online.tsx` — replacement UX, password memory, share, reveal toggle.
- `src/services/onlineApi.ts`, `storage.ts` — SecureStore for room key and auth; `room.offline`; AppState refresh.
- `docs/privacy.md`, `docs/ONLINE.md`, `docs/QA.md`, `.env.example`.

## Verified project settings (2026-12-09)

- Anonymous sign-ins: **on**.
- Data API schemas: `public,graphql_public` (`private` absent).
- Secret `ROOM_DATABASE_URL`: **set**.
- Realtime config reachable; app already uses `config: { private: true }` and `private.is_member`. `private_only` dashboard flag is null (not required if membership policy exists).
- Function `room` deployed; must be redeployed after tasks 1–3 and any store changes that the function imports.

---

### Task 1: Broadcast after every write

**Files:**
- Modify: `supabase/functions/room/index.ts` (`finish`, `runBots`, and any path that schedules bots without broadcasting first)
- Test: add a focused unit/integration-style test if one can run without Deno; otherwise add a pure helper that decides “must broadcast before schedule” and test that, plus a short comment in the function. Prefer extracting:

```ts
export function shouldBroadcastBeforeBots(botPending: boolean): boolean {
  return true; // always broadcast the human (or prior) write first
}
```

**Interfaces:**
- Consumes: `store().broadcast(roomId, version)`.
- Produces: every successful room write that peers must see is followed by `broadcast` before waiting for the next bot sleep.

- [ ] **Step 1: Write a failing test around broadcast ordering**

In `src/online/__tests__/botBroadcast.test.ts` (or next to a small extracted helper in `supabase/functions/room/` that Jest can import if kept free of Deno APIs), assert:

```ts
it('broadcasts the room version before a bot loop is scheduled', () => {
  expect(shouldBroadcastBeforeBots(true)).toBe(true);
});
```

For `runBots`, extract:

```ts
export function botStepNeedsBroadcast(botPending: boolean): boolean {
  return true; // after every persisted step, including when another bot is pending
}
```

Failing expectation today: callers skip broadcast when `botPending` is true.

- [ ] **Step 2: Run the focused test — expect fail**

Run: `npx jest --watchAll=false src/online/__tests__/botBroadcast.test.ts`  
Expected: FAIL (or the helper not yet wired).

- [ ] **Step 3: Fix `finish` and `runBots`**

In `finish`, when `outcome.ok` and the room was kept:

1. `await store().broadcast(outcome.room.id, outcome.room.version)` whenever `visibleStamp` changed (or always after a successful write).
2. Then `scheduleBots(...)` if `botPending`.

In `runBots`, after every successful `persistInLock` that produced a new room, call `await store().broadcast(outcome.room.id, outcome.room.version)` **before** the next `sleep`, including when `outcome.botPending` is still true. Keep the existing terminal broadcasts for stop / error paths.

- [ ] **Step 4: lint, tsc, test**

Run: `npm run lint`, `npx tsc --noEmit`, `npm test`  
Expected: all green.

- [ ] **Step 5: Commit**

```bash
git add supabase/functions/room/index.ts src/online/__tests__/botBroadcast.test.ts
git commit -m "fix: broadcast each online room write before the next bot step"
```

---

### Task 2: Single active bot loop

**Files:**
- Create migration via `npx supabase migration new bot_step_guard`
- Modify: `supabase/functions/room/store.ts`, `supabase/functions/room/index.ts`
- Modify: `src/online/types.ts` / mapping if `RoomRecord` gains `botStepAt: number | null`
- Test: `src/online/__tests__/botLoopGuard.test.ts` for the pure gate

**Interfaces:**
- Consumes: `BOT_DELAY_MS` from `src/online/constants.ts` (1000).
- Produces: column `private.rooms.bot_step_at timestamptz`; gate:

```ts
export function canStartBotLoop(botStepAt: number | null, now: number, delayMs: number): boolean {
  if (botStepAt === null) return true;
  return now - botStepAt >= 3 * delayMs;
}
```

- [ ] **Step 1: Failing tests for the gate**

```ts
it('blocks a second loop while the stamp is fresher than 3 delays', () => {
  expect(canStartBotLoop(1000, 1000 + 3 * 1000 - 1, 1000)).toBe(false);
});
it('allows a new loop after 3 delays', () => {
  expect(canStartBotLoop(1000, 1000 + 3 * 1000, 1000)).toBe(true);
});
```

- [ ] **Step 2: Migration**

```sql
alter table private.rooms
  add column if not exists bot_step_at timestamptz;
```

Map `botStepAt` in the store (epoch ms ↔ timestamptz).

- [ ] **Step 3: Wire `scheduleBots` / `runBots`**

- Before `defer(runBots)`, load/lock the room; if `!canStartBotLoop(room.botStepAt, now, BOT_DELAY_MS)`, return.
- When starting a loop (or at the first step), set `bot_step_at = now()` in the same transaction as the bot write (or a dedicated touch at loop start).
- Each successful bot step refreshes `bot_step_at`.

- [ ] **Step 4: lint, tsc, test → commit**

```bash
git commit -m "fix: allow only one online bot loop per room window"
```

Apply the migration to project `fgozloldnhvxijbspvqj` after the commit (SQL Editor / management query). Redeploy `room` after tasks 1–3 together or after this task.

---

### Task 3: Bump version on every room change including lobby

**Files:**
- Modify: `src/online/room.ts` (create stays 0; join / kick / addBot / removeBot / lobby heartbeat / password failure that persists / host-lobby close that keeps a row)
- Or bump in `store.persistInLock` when the written row equals the basis version but seats/fields changed — prefer **domain bumps** so tests see it without the store.
- Test: extend `src/online/__tests__/lobby.test.ts`

**Interfaces:**
- Produces: any successful mutating lobby outcome has `room.version === previous + 1`.
- Compare-and-set in the store already keys off `version`; locked retries stay valid.

- [ ] **Step 1: Failing lobby version tests**

```ts
it('increments version when a guest joins the lobby', async () => {
  // create → version 0; join → version 1
});
it('increments version when the host adds a bot', async () => {
  // …
});
```

- [ ] **Step 2: Implement bumps in each mutating path** that currently leaves `version` unchanged (join success, wrong-password persist, addBot, removeBot, kick, lobby heartbeat touch, host-timeout close that saves `closed`).

Do **not** bump on pure no-op reads.

- [ ] **Step 3: lint, tsc, test → commit**

```bash
git commit -m "fix: bump online room version on lobby changes"
```

---

### Task 4: Replacement and reconnect UX

**Files:**
- Modify: `src/online/types.ts` (`PublicSeat.reconnectUntil: number | null`)
- Modify: `src/online/redact.ts`
- Modify: `src/online/__tests__/redact.test.ts`
- Modify: `src/services/onlineApi.ts` (`seatTitle`, fatal handling)
- Modify: `src/app/online-table.tsx`, `src/app/lobby.tsx`
- Modify: `src/i18n/ru.json`, `src/i18n/en.json`
- Test: redact + a small UI helper test for labels / countdown formatting

**Interfaces:**
- `PublicSeat` gains `reconnectUntil`.
- Keys: `online.botMark` (`бот` / `bot`), `online.youReplaced` (`Вас заменил бот` / `A bot took your seat`), reuse `online.reconnecting` / `online.replaced`.
- `room.seatGone` during `playing`: show `online.youReplaced`, then navigate to `/mode` after dismiss (or on confirm). Still fatal for lobby kick paths as today where appropriate — distinguish with optional `status` in the error path or only show the message when the previous view status was `playing`.

- [ ] **Step 1: Failing redact test** that `reconnectUntil` is present on a reconnecting seat and absent/null otherwise; ids still hidden.

- [ ] **Step 2: Implement redact + seat labels**

- Permanent mark: `Имя (бот)` / `Name (bot)` for `replaced` or original bots (still use `online.botName` for empty original bot names).
- Countdown from `reconnectUntil - now` while `presence === 'reconnecting'`.
- Move `rememberReplaced` into `useEffect` keyed by `view.roomId` + replaced slots (no MMKV writes during render).

- [ ] **Step 3: lint, tsc, test → commit**

```bash
git commit -m "fix: show reconnect countdown and permanent bot replacement labels"
```

---

### Task 5: Scheduled room cleanup + privacy sync

**Files:**
- Create: `npx supabase migration new online_cleanup`
- Modify: `docs/privacy.md`
- Optional helper in store for manual invoke; cron is the primary path

**Interfaces / SQL behavior:**

Delete (or mark closed then delete) rows where:

1. `status = 'closed'` (any age), or
2. `status = 'lobby'` and no seat `last_seen_at` within 1 hour, or
3. `status = 'playing'` and every human seat’s `last_seen_at` is older than 15 minutes (bots/replaced do not keep the room alive), or
4. existing retain rule: `finished` / `abandoned` with `finished_at` older than 1 hour.

Use `pg_cron` if the extension is available on the project; otherwise a Supabase scheduled Edge Function calling the same SQL via `ROOM_DATABASE_URL`. Prefer one SQL function `private.cleanup_online_rooms(now timestamptz default now()) returns integer`.

- [ ] **Step 1: Migration with function + schedule**

```sql
create extension if not exists pg_cron;

create or replace function private.cleanup_online_rooms(now_ts timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = private
as $$
declare deleted integer;
begin
  delete from rooms
  where status = 'closed'
     or (status in ('finished', 'abandoned') and finished_at is not null and finished_at < now_ts - interval '1 hour')
     or (status = 'lobby' and not exists (
          select 1 from seats s where s.room_id = rooms.id and s.last_seen_at > now_ts - interval '1 hour'))
     or (status = 'playing' and not exists (
          select 1 from seats s
          where s.room_id = rooms.id
            and s.user_id is not null
            and s.is_bot = false
            and s.last_seen_at > now_ts - interval '15 minutes'));
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

-- schedule every 15 minutes; ignore duplicate schedule name on re-run
select cron.schedule('online-rooms-cleanup', '*/15 * * * *', $$select private.cleanup_online_rooms()$$);
```

If `pg_cron` cannot be enabled on Free, document the fallback scheduled function in `docs/ONLINE.md` (task 9) and still ship the SQL function for manual/API invoke.

- [ ] **Step 2: Update `docs/privacy.md`** to match: closed rooms removed on the cleanup schedule; idle lobbies after 1 hour; abandoned playing tables after 15 minutes without any human heartbeat; finished/abandoned results retained 1 hour.

- [ ] **Step 3: Apply migration on the hosted project. lint/tsc/test → commit**

```bash
git commit -m "feat: schedule cleanup for idle and closed online rooms"
```

---

### Task 6: Secure storage for room key and auth session

**Files:**
- Modify: `package.json` / lockfile (`expo-secure-store`, pin version)
- Modify: `src/services/storage.ts` or new `src/services/secureStorage.ts`
- Modify: `src/services/onlineApi.ts` auth storage adapter and room key helpers
- Test: mock SecureStore in Jest; assert onlineApi uses the secure helpers for `online-room-key` and supabase auth keys

**Interfaces:**
- `readSecure` / `writeSecure` / `removeSecure` over `expo-secure-store`.
- Keep plain MMKV for non-secret prefs (stats, replaced-seen, language).
- Auth storage adapter for `createClient` must be async-capable (Supabase supports async storage).

- [ ] **Step 1: Install and pin** `npx expo install expo-secure-store`

- [ ] **Step 2: Failing test** that room key write goes through secure storage (mock).

- [ ] **Step 3: Implement + migrate**: on read miss in SecureStore, optionally read legacy MMKV once and move the value.

- [ ] **Step 4: lint, tsc, test → commit**

```bash
git commit -m "fix: keep online room key and auth session in SecureStore"
```

---

### Task 7: Offline error + AppState refresh

**Files:**
- Modify: `src/services/onlineApi.ts` — map fetch / FunctionsHttpError / network failures to `room.offline` (not `room.badRequest`)
- Modify: `src/online/types.ts` — add `'room.offline'` to `ROOM_ERROR_CODES`
- Modify: screens + i18n: banner `online.offline` («Нет соединения» / «No connection»)
- Modify: lobby + table — on `AppState` `'active'`, immediate `view` + heartbeat
- Test: unit test for error mapping

- [ ] **Step 1: Failing test** `mapInvokeError(network) === 'room.offline'`.

- [ ] **Step 2: Implement mapping, banner, AppState listener.**

- [ ] **Step 3: lint, tsc, test → commit**

```bash
git commit -m "fix: show offline state and refresh online rooms on resume"
```

---

### Task 8: Password memory, share, reveal toggle

**Files:**
- Modify: `src/app/online.tsx`, `src/app/lobby.tsx`
- Prefer a tiny module `src/services/onlineLobbyMemory.ts` holding `{ roomId, password }` in process memory until lobby unmount/close
- Modify: i18n for share sheet / reveal
- Use `Share` from React Native for code + password
- Password fields: secure text entry with a show/hide control (Pressable), not router params

**Interfaces:**
- Create/join success: write memory, navigate to `/lobby` **without** password in params.
- Lobby host reads password only from memory for display + share; if missing (process killed), show that the password is only known on the creating device / ask to share out of band — do not read from server.

- [ ] **Step 1: Remove password from `router.replace` params; add memory helper tests if pure.**

- [ ] **Step 2: Share button + show/hide on create/join inputs.**

- [ ] **Step 3: lint, tsc, test → commit**

```bash
git commit -m "fix: keep lobby password in memory and add share and reveal"
```

---

### Task 9: Deploy docs and QA scenarios

**Files:**
- Create: `.env.example`
- Create: `docs/ONLINE.md`
- Modify: `docs/QA.md`

**.env.example:**

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_KEY=
```

**docs/ONLINE.md** must include:

1. Create project, enable Anonymous sign-ins.
2. Data API exposed schemas: only `public` and `graphql_public`.
3. Apply migrations; grant `USAGE` on `private` to `authenticated` (already in repo).
4. Set function secret `ROOM_DATABASE_URL` (direct/session pooler URL; name must not start with `SUPABASE_`).
5. Deploy `room` with import map / bundled entry (note esbuild bundle if Deno extensionless imports fail).
6. Enable Realtime; private channels rely on `private.is_member` policy.
7. App env: publishable URL + key only.
8. Cleanup cron / fallback.

**docs/QA.md** add online scenarios: create/join, lockout, bot replacement, bot chain visibility, challenge by index, host lobby timeout, offline banner, share password, SecureStore after relaunch.

- [ ] **Step 1: Write the three doc files.**

- [ ] **Step 2: lint, tsc, test → commit**

```bash
git commit -m "docs: add online deploy guide and QA scenarios"
```

---

## After all tasks

1. Redeploy Edge Function `room` (bundled) to `fgozloldnhvxijbspvqj`.
2. Confirm migrations applied (bot_step_at, cleanup).
3. Whole-branch review; then finishing-a-development-branch (PR).

## Spec coverage

- Broadcast each write / bot step: task 1.
- One bot loop: task 2.
- Lobby version: task 3.
- Replacement UX + reconnectUntil: task 4.
- Cleanup + privacy: task 5.
- SecureStore: task 6.
- Offline + AppState: task 7.
- Password UX: task 8.
- Deploy/QA docs: task 9.
