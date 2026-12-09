-- Cleanup idle and closed online rooms.
-- If pg_cron cannot be enabled on the Free plan, call private.cleanup_online_rooms()
-- from a scheduled Edge Function instead (see docs/ONLINE.md).

create extension if not exists pg_cron with schema pg_catalog;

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
  return deleted;
end;
$$;

revoke all on function private.cleanup_online_rooms(timestamptz) from public;
grant execute on function private.cleanup_online_rooms(timestamptz) to postgres;

do $$
begin
  perform cron.schedule(
    'online-rooms-cleanup',
    '*/15 * * * *',
    $cron$select private.cleanup_online_rooms()$cron$
  );
exception
  when others then
    raise notice 'pg_cron schedule skipped: %', sqlerrm;
end;
$$;
