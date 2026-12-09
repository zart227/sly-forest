-- Replace room cleanup so the same cron job also drops idle anonymous users.
-- Rooms go first: deleting a room cascades its seats, then a user with no seat can go.
-- The existing online-rooms-cleanup schedule already calls this function.

create or replace function private.cleanup_online_rooms(now_ts timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = private
as $$
declare
  deleted integer;
begin
  delete from rooms
  where status = 'closed'
     or (
       status in ('finished', 'abandoned')
       and finished_at is not null
       and finished_at < now_ts - interval '1 hour'
     )
     or (
       status = 'lobby'
       and not exists (
         select 1
         from seats s
         where s.room_id = rooms.id
           and s.last_seen_at > now_ts - interval '1 hour'
       )
     )
     or (
       status = 'playing'
       and not exists (
         select 1
         from seats s
         where s.room_id = rooms.id
           and s.user_id is not null
           and s.is_bot = false
           and s.last_seen_at > now_ts - interval '15 minutes'
       )
     );
  get diagnostics deleted = row_count;

  delete from auth.users u
  where u.is_anonymous is true
    and coalesce(last_sign_in_at, created_at) < now_ts - interval '30 days'
    and not exists (
      select 1
      from seats s
      where s.user_id = u.id
    );

  return deleted;
end;
$$;

revoke all on function private.cleanup_online_rooms(timestamptz) from public;
grant execute on function private.cleanup_online_rooms(timestamptz) to postgres;
