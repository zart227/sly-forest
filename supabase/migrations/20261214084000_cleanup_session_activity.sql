-- Idle anonymous users are judged by the latest session refresh, not only last_sign_in_at.
-- A refreshed session keeps the account. Sign-in and creation remain the fallback
-- when auth.sessions has no row. The cron job already calls this function.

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
    and not exists (
      select 1
      from seats s
      where s.user_id = u.id
    )
    and (
      select max(seen_at)
      from (
        select max(coalesce(sess.refreshed_at, sess.updated_at)) as seen_at
        from auth.sessions sess
        where sess.user_id = u.id
        union all
        select u.last_sign_in_at
        union all
        select u.created_at
      ) activity
    ) < now_ts - interval '30 days';

  return deleted;
end;
$$;

revoke all on function private.cleanup_online_rooms(timestamptz) from public;
grant execute on function private.cleanup_online_rooms(timestamptz) to postgres;
