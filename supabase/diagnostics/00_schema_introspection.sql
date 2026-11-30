-- ============================================================================
-- LicenseTrack — Phase 1 diagnostic: READ-ONLY schema / RLS introspection
-- ----------------------------------------------------------------------------
-- Purpose : Report what actually exists in the live Supabase database so the
--           Phase 1 audit can be confirmed against reality (the project folder
--           contains no SQL files, so the schema was inferred from app code).
-- Safety  : This script only SELECTs from catalog views. It changes nothing.
--           It returns NO row data from your business tables and NO emails,
--           passwords or keys — only structure, policy text and row counts.
-- How     : Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
--           Copy the single JSON cell in the result ("schema_report") and
--           paste it back into the chat.
-- ============================================================================

select jsonb_pretty(jsonb_build_object(

  'columns', (
    select jsonb_agg(jsonb_build_object(
             'table', table_name, 'column', column_name, 'type', data_type,
             'nullable', is_nullable, 'default', column_default)
           order by table_name, ordinal_position)
    from information_schema.columns
    where table_schema = 'public'
  ),

  'constraints', (
    select jsonb_agg(jsonb_build_object(
             'table', conrelid::regclass::text, 'name', conname,
             'type', contype, 'definition', pg_get_constraintdef(oid))
           order by conrelid::regclass::text, conname)
    from pg_constraint
    where connamespace = 'public'::regnamespace
  ),

  'indexes', (
    select jsonb_agg(jsonb_build_object(
             'table', tablename, 'name', indexname, 'definition', indexdef)
           order by tablename, indexname)
    from pg_indexes
    where schemaname = 'public'
  ),

  'rls_status', (
    select jsonb_agg(jsonb_build_object(
             'table', relname, 'rls_enabled', relrowsecurity,
             'rls_forced', relforcerowsecurity)
           order by relname)
    from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r'
  ),

  'policies', (
    select jsonb_agg(jsonb_build_object(
             'table', tablename, 'name', policyname, 'command', cmd,
             'roles', roles, 'using', qual, 'with_check', with_check)
           order by tablename, policyname)
    from pg_policies
    where schemaname = 'public'
  ),

  'triggers', (
    select jsonb_agg(jsonb_build_object(
             'table', event_object_table, 'name', trigger_name,
             'timing', action_timing, 'event', event_manipulation,
             'action', action_statement)
           order by event_object_table, trigger_name)
    from information_schema.triggers
    where trigger_schema = 'public'
  ),

  'functions', (
    select jsonb_agg(jsonb_build_object(
             'name', p.proname, 'security_definer', p.prosecdef,
             'definition', pg_get_functiondef(p.oid))
           order by p.proname)
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prokind = 'f'
      and not exists (select 1 from pg_depend d
                      where d.objid = p.oid and d.deptype = 'e')  -- skip extension functions
  ),

  'enums', (
    select jsonb_agg(jsonb_build_object('type', t.typname, 'label', e.enumlabel)
           order by t.typname, e.enumsortorder)
    from pg_type t
    join pg_enum e on e.enumtypid = t.oid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
  ),

  -- Estimates only (cheap, no table scans). Good enough to size the migration risk.
  'row_estimates', (
    select jsonb_agg(jsonb_build_object('table', relname, 'approx_rows', n_live_tup)
           order by relname)
    from pg_stat_user_tables
    where schemaname = 'public'
  ),

  -- A count only; no emails or identifiers are returned.
  'auth_user_count', (select count(*) from auth.users)

)) as schema_report;
