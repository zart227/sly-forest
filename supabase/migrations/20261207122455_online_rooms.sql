create schema if not exists private;

create table private.rooms (
  id uuid primary key,
  code text not null,
  password_hash text not null,
  status text not null,
  host_user_id uuid not null,
  special_cards boolean not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  version integer not null default 0,
  sealed text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create unique index rooms_live_code
  on private.rooms (code)
  where status in ('lobby', 'playing');

create table private.seats (
  room_id uuid not null references private.rooms (id) on delete cascade,
  slot integer not null,
  user_id uuid,
  name text not null,
  is_bot boolean not null,
  bot_level text,
  presence text not null,
  replaced boolean not null default false,
  last_seen_at timestamptz not null,
  reconnect_until timestamptz,
  primary key (room_id, slot)
);

alter table private.rooms enable row level security;
alter table private.seats enable row level security;
revoke all on table private.rooms from anon, authenticated;
revoke all on table private.seats from anon, authenticated;

create or replace function private.is_member(topic text)
returns boolean
language sql
stable
security definer
set search_path = private
as $$
  select exists (
    select 1
    from seats
    where room_id = topic::uuid
      and user_id = auth.uid()
  );
$$;

revoke all on function private.is_member(text) from public;
grant execute on function private.is_member(text) to authenticated;

create policy "member reads room broadcast"
on realtime.messages
for select
to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and private.is_member((select realtime.topic()))
);