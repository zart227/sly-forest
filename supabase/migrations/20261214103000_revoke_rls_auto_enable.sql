-- Supabase installs public.rls_auto_enable() and grants it to PUBLIC.
-- The event trigger ensure_rls runs as postgres, which keeps execute as owner.
-- anon and authenticated do not need to call it through the Data API.

revoke execute on function public.rls_auto_enable() from anon, authenticated, public;
