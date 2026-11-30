-- ============================================================================
-- LicenseTrack — database rebuild (migration 001)
-- ----------------------------------------------------------------------------
-- WHAT IT DOES
--   Rebuilds every LicenseTrack table from scratch with the final design:
--   companies, branches, lto_records, lto_renewal_history, reminder_logs,
--   reminder_runs, notifications, activity_logs, app_settings, plus the
--   security rules (Row Level Security), triggers, the atomic renew_lto()
--   function, dashboard views and the reminder-selection function.
--   It also removes the stray old table "reminder_log" and every old policy
--   (this is what caused: policy "Staff can access companies" already exists).
--
-- WHAT IT KEEPS
--   * Your login accounts (Supabase Auth users) and your "profiles" rows
--     (roles are preserved; missing profiles are created).
--   * ALL existing companies, branches, LTO records and reminder logs, with the
--     same ids, dates and values. They are copied aside, the tables are rebuilt,
--     and the rows are put back. If the counts afterwards do not match exactly,
--     the whole script is cancelled and nothing changes.
--
-- SAFETY
--   * It STOPS without changing anything if it finds data it cannot carry over
--     safely (data in the new-design tables, or in the old stray reminder_log).
--   * It is one script = one transaction: it either completes fully or changes
--     nothing.
--
-- HOW TO RUN
--   Supabase Dashboard -> SQL Editor -> New query -> paste the WHOLE file
--   (open it in a text editor, Select All, Copy) -> Run.
--   If Supabase warns about "destructive operations", confirm: that is the
--   rebuild: your rows are copied aside and put back automatically.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Safety checks, then copy existing business rows aside
-- ----------------------------------------------------------------------------
do $guard$
declare
  t text;
  n bigint;
begin
  -- Tables that only exist in the NEW design hold data that cannot be carried
  -- over from the old shape. If this script already ran and the system is in
  -- use, refuse rather than risk renewal history or the audit trail.
  foreach t in array array['lto_renewal_history', 'reminder_runs', 'notifications', 'activity_logs'] loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n > 0 then
        raise exception
          'STOPPED: public.% already holds % rows, so this rebuild has already been used. '
          'Nothing was changed. Tell Claude before going further.', t, n;
      end if;
    end if;
  end loop;

  -- The stray old table cannot be mapped onto the new design.
  if to_regclass('public.reminder_log') is not null then
    execute 'select count(*) from public.reminder_log' into n;
    if n > 0 then
      raise exception
        'STOPPED: the old stray table reminder_log holds % rows. Nothing was changed. '
        'Tell Claude before going further.', n;
    end if;
  end if;
end
$guard$;

drop table if exists pg_temp._keep_counts, pg_temp._keep_companies, pg_temp._keep_branches,
                     pg_temp._keep_lto_records, pg_temp._keep_reminder_logs;
create temp table _keep_counts (tbl text primary key, n bigint not null);

do $snapshot$
declare t text;
begin
  foreach t in array array['companies', 'branches', 'lto_records', 'reminder_logs'] loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('create temp table %I as select * from public.%I', '_keep_' || t, t);
      execute format('insert into _keep_counts select %L, count(*) from public.%I', t, t);
    end if;
  end loop;
end
$snapshot$;


-- ----------------------------------------------------------------------------
-- 1. Clean up the old objects
-- ----------------------------------------------------------------------------
drop view if exists public.v_dashboard_stats;
drop view if exists public.v_lto_overview;

-- Old policies on the table we keep (the dropped tables take theirs with them)
do $drop_policies$
declare r record;
begin
  for r in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
  loop
    execute format('drop policy %I on public.profiles', r.policyname);
  end loop;
end
$drop_policies$;

drop trigger if exists on_auth_user_created       on auth.users;
drop trigger if exists on_auth_user_email_changed on auth.users;

drop table if exists
  public.reminder_log,          -- stray old table (uuid ids)
  public.reminder_logs,
  public.reminder_runs,
  public.notifications,
  public.activity_logs,
  public.lto_renewal_history,
  public.lto_records,
  public.branches,
  public.companies,
  public.app_settings
cascade;

drop function if exists public.get_due_reminders(date)                      cascade;
drop function if exists public.renew_lto(bigint, date, date, text, text)    cascade;
drop function if exists public.is_staff()                                   cascade;
drop function if exists public.is_admin()                                   cascade;
drop function if exists public.lagos_today()                                cascade;
drop function if exists public.touch_row()                                  cascade;
drop function if exists public.guard_archive()                              cascade;
drop function if exists public.cascade_company_archive()                    cascade;
drop function if exists public.guard_profile_change()                       cascade;
drop function if exists public.handle_new_user()                            cascade;
drop function if exists public.sync_profile_email()                         cascade;
drop function if exists public.log_activity()                               cascade;
drop function if exists public.forbid_change()                              cascade;
drop function if exists public.guard_lto_expiry()                           cascade;
drop function if exists public.ack_notification()                           cascade;


-- ----------------------------------------------------------------------------
-- 2. Helper functions
-- ----------------------------------------------------------------------------
-- "Today" in Nigeria. All expiry arithmetic uses this, never the server clock.
create function public.lagos_today()
returns date
language sql stable
set search_path = ''
as $$ select (now() at time zone 'Africa/Lagos')::date $$;


-- ----------------------------------------------------------------------------
-- 3. Staff profiles (kept; upgraded)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null,
  role       text not null default 'staff' check (role in ('admin', 'staff')),
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists email      text;
alter table public.profiles add column if not exists active     boolean not null default true;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- Deleting a login account should also remove its profile.
alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles
  add constraint profiles_id_fkey
  foreign key (id) references auth.users (id) on delete cascade;

-- Role checks. SECURITY DEFINER so policies on profiles can't recurse.
create function public.is_staff()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.active
  )
$$;

create function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.active and p.role = 'admin'
  )
$$;

-- Every existing login gets a profile; the oldest becomes admin if none exists.
insert into public.profiles (id, full_name, email, role, active)
select u.id,
       coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''),
                split_part(u.email, '@', 1), 'Staff member'),
       u.email, 'staff', true
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and p.email is distinct from u.email;

update public.profiles
set role = 'admin', active = true
where id = (select p.id
            from public.profiles p
            join auth.users u on u.id = p.id
            order by u.created_at, p.id          -- oldest login account
            limit 1)
  and not exists (select 1 from public.profiles where role = 'admin' and active);


-- ----------------------------------------------------------------------------
-- 4. Business tables
-- ----------------------------------------------------------------------------
create table public.companies (
  id            bigint generated always as identity primary key,
  company_name  text not null check (btrim(company_name) <> ''),
  contact_name  text,
  phone         text,
  email         text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notes         text,
  archived_at   timestamptz,
  archived_by   uuid references auth.users (id) on delete set null,
  created_by    uuid references auth.users (id) on delete set null,
  updated_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
-- Two live companies cannot share a name (any capitalisation).
create unique index companies_name_unique
  on public.companies (lower(btrim(company_name))) where archived_at is null;

create table public.branches (
  id           bigint generated always as identity primary key,
  company_id   bigint not null references public.companies (id) on delete restrict,
  branch_name  text not null check (btrim(branch_name) <> ''),
  address      text,
  archived_at  timestamptz,
  archived_by  uuid references auth.users (id) on delete set null,
  created_by   uuid references auth.users (id) on delete set null,
  updated_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index branches_company_id_idx on public.branches (company_id);
create unique index branches_name_unique
  on public.branches (company_id, lower(btrim(branch_name))) where archived_at is null;

-- One CURRENT licence per branch. Past licences live in lto_renewal_history.
-- "Expired" is NOT stored: it is calculated from expiry_date (see the views),
-- so it can never be out of date.
create table public.lto_records (
  id             bigint generated always as identity primary key,
  branch_id      bigint not null unique references public.branches (id) on delete restrict,
  lto_reference  text,
  issue_date     date,
  expiry_date    date not null,
  renewal_status text not null default 'active'
                 check (renewal_status in ('active', 'renewal_in_progress', 'cancelled')),
  notes          text,
  created_by     uuid references auth.users (id) on delete set null,
  updated_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (issue_date is null or expiry_date >= issue_date)
);
create index lto_expiry_date_idx on public.lto_records (expiry_date);
create index lto_status_idx      on public.lto_records (renewal_status);

-- One immutable row per renewal: what the licence was, and what it became.
create table public.lto_renewal_history (
  id                    bigint generated always as identity primary key,
  lto_id                bigint not null references public.lto_records (id) on delete restrict,
  branch_id             bigint not null references public.branches (id) on delete restrict,
  previous_reference    text,
  previous_issue_date   date,
  previous_expiry_date  date not null,
  new_reference         text,
  new_issue_date        date,
  new_expiry_date       date not null,
  renewed_on            date not null default public.lagos_today(),
  renewed_by            uuid,
  notes                 text,
  created_at            timestamptz not null default now()
);
create index lto_history_lto_idx    on public.lto_renewal_history (lto_id, created_at desc);
create index lto_history_branch_idx on public.lto_renewal_history (branch_id);

-- Reminder history. One row per LTO per reminder; rows sent in the same
-- combined company email share a batch_id.
create table public.reminder_logs (
  id                   bigint generated always as identity primary key,
  lto_id               bigint not null references public.lto_records (id) on delete restrict,
  expiry_date_at_send  date not null,
  channel              text not null check (channel in ('email', 'whatsapp')),
  reminder_days        integer not null check (reminder_days > 0),
  status               text not null default 'pending'
                       check (status in ('pending', 'sent', 'delivered', 'failed')),
  batch_id             uuid,
  recipient            text,
  attempts             integer not null default 0,
  next_retry_at        timestamptz,
  sent_at              timestamptz,
  provider_message_id  text,
  provider_response    jsonb,
  error_message        text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  -- The database itself makes a duplicate reminder impossible.
  unique (lto_id, expiry_date_at_send, channel, reminder_days)
);
create index reminder_logs_lto_id_idx on public.reminder_logs (lto_id);
create index reminder_logs_retry_idx
  on public.reminder_logs (next_retry_at) where status in ('pending', 'failed');
create index reminder_logs_batch_idx on public.reminder_logs (batch_id);

-- Heartbeat: one row per daily worker run (dashboard warns if it goes quiet).
create table public.reminder_runs (
  id             bigint generated always as identity primary key,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  status         text not null default 'running'
                 check (status in ('running', 'success', 'partial', 'failed')),
  ltos_checked   integer not null default 0,
  emails_sent    integer not null default 0,
  emails_failed  integer not null default 0,
  details        jsonb,
  error_message  text
);
create index reminder_runs_started_idx on public.reminder_runs (started_at desc);

-- In-app notification centre (shared by all staff).
create table public.notifications (
  id               bigint generated always as identity primary key,
  type             text not null
                   check (type in ('lto_expiring', 'lto_expired', 'reminder_failed',
                                   'reminder_run_missed', 'system')),
  severity         text not null default 'info'
                   check (severity in ('info', 'warning', 'critical')),
  title            text not null,
  body             text,
  lto_id           bigint references public.lto_records (id) on delete cascade,
  company_id       bigint references public.companies (id) on delete cascade,
  dedupe_key       text unique,
  created_at       timestamptz not null default now(),
  acknowledged_at  timestamptz,
  acknowledged_by  uuid references auth.users (id) on delete set null,
  resolved_at      timestamptz
);
create index notifications_open_idx on public.notifications (created_at desc) where resolved_at is null;
create index notifications_lto_idx     on public.notifications (lto_id);
create index notifications_company_idx on public.notifications (company_id);

-- Who changed what, and when. Written only by triggers; cannot be edited.
create table public.activity_logs (
  id            bigint generated always as identity primary key,
  occurred_at   timestamptz not null default now(),
  actor_id      uuid,                 -- null = system / SQL editor / worker
  action        text not null,        -- create | update | delete | archive | restore | renew
  entity_type   text not null,
  entity_id     text,
  entity_label  text,
  details       jsonb
);
create index activity_logs_time_idx   on public.activity_logs (occurred_at desc);
create index activity_logs_entity_idx on public.activity_logs (entity_type, entity_id);

-- Administrator settings.
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  updated_by  uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now(),
  check (key <> 'reminder_days' or jsonb_typeof(value) = 'array')
);
insert into public.app_settings (key, value) values
  ('reminder_days',     '[30, 7]'::jsonb),   -- client emails: 30 and 7 days before expiry
  ('reminders_enabled', 'true'::jsonb);


-- ----------------------------------------------------------------------------
-- 4b. Put the existing rows back (same ids and dates). Triggers do not exist
--     yet at this point, so creation dates are kept exactly and nothing is
--     written to the activity log.
-- ----------------------------------------------------------------------------
do $restore$
declare
  t         text;
  expected  bigint;
  actual    bigint;
begin
  if to_regclass('pg_temp._keep_companies') is not null then
    insert into public.companies (id, company_name, contact_name, phone, email, created_at, updated_at)
    overriding system value
    select id, company_name, contact_name, phone, email, created_at, created_at
    from _keep_companies order by id;
  end if;

  if to_regclass('pg_temp._keep_branches') is not null then
    insert into public.branches (id, company_id, branch_name, address, created_at, updated_at)
    overriding system value
    select id, company_id, branch_name, address, created_at, created_at
    from _keep_branches order by id;
  end if;

  if to_regclass('pg_temp._keep_lto_records') is not null then
    insert into public.lto_records (id, branch_id, lto_reference, issue_date, expiry_date,
                                    renewal_status, created_at, updated_at)
    overriding system value
    select id, branch_id, lto_reference, issue_date, expiry_date,
           -- "expired" is no longer a stored status (it is calculated from the date)
           case when renewal_status = 'expired' then 'active' else renewal_status end,
           created_at, updated_at
    from _keep_lto_records order by id;
  end if;

  if to_regclass('pg_temp._keep_reminder_logs') is not null then
    insert into public.reminder_logs (id, lto_id, expiry_date_at_send, channel, reminder_days,
                                      status, sent_at, error_message, created_at, updated_at)
    overriding system value
    select id, lto_id, expiry_date_at_send, channel, reminder_days,
           status, sent_at, error_message, created_at, created_at
    from _keep_reminder_logs order by id;
  end if;

  -- New rows continue after the highest restored id.
  perform setval(pg_get_serial_sequence('public.companies', 'id'),
                 greatest((select coalesce(max(id), 0) from public.companies), 1),
                 exists (select 1 from public.companies));
  perform setval(pg_get_serial_sequence('public.branches', 'id'),
                 greatest((select coalesce(max(id), 0) from public.branches), 1),
                 exists (select 1 from public.branches));
  perform setval(pg_get_serial_sequence('public.lto_records', 'id'),
                 greatest((select coalesce(max(id), 0) from public.lto_records), 1),
                 exists (select 1 from public.lto_records));
  perform setval(pg_get_serial_sequence('public.reminder_logs', 'id'),
                 greatest((select coalesce(max(id), 0) from public.reminder_logs), 1),
                 exists (select 1 from public.reminder_logs));

  -- Verify nothing was lost. A mismatch cancels the entire script.
  for t, expected in select tbl, n from _keep_counts loop
    execute format('select count(*) from public.%I', t) into actual;
    if actual <> expected then
      raise exception 'CANCELLED: % had % rows before the rebuild but % after. Nothing was changed.',
        t, expected, actual;
    end if;
  end loop;
end
$restore$;


-- ----------------------------------------------------------------------------
-- 5. Trigger functions
-- ----------------------------------------------------------------------------
-- Stamps updated_at / updated_by (and created_by on insert) so the browser can
-- never forge who did something or when.
create function public.touch_row()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_patch jsonb := jsonb_build_object('updated_at', now(), 'updated_by', v_uid);
begin
  if tg_op = 'INSERT' then
    v_patch := v_patch || jsonb_build_object('created_by', v_uid, 'created_at', now());
  else
    v_patch := v_patch || jsonb_build_object('created_by', to_jsonb(old) -> 'created_by',
                                             'created_at', to_jsonb(old) -> 'created_at');
  end if;
  new := jsonb_populate_record(new, v_patch);   -- keys a table lacks are ignored
  return new;
end
$$;

-- Only an administrator may archive or restore companies and branches.
create function public.guard_archive()
returns trigger
language plpgsql
set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is not null and not public.is_admin() then
    if (tg_op = 'INSERT' and new.archived_at is not null)
       or (tg_op = 'UPDATE' and (new.archived_at is distinct from old.archived_at
                                 or new.archived_by is distinct from old.archived_by)) then
      raise exception 'Only an administrator can archive or restore records'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'UPDATE' and new.archived_at is distinct from old.archived_at then
    new.archived_by := case when new.archived_at is null then null else v_uid end;
  end if;
  return new;
end
$$;

-- Archiving a company archives its branches (and restoring brings back exactly those).
create function public.cascade_company_archive()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.archived_at is distinct from old.archived_at then
    if new.archived_at is not null then
      update public.branches set archived_at = new.archived_at
      where company_id = new.id and archived_at is null;
    else
      update public.branches set archived_at = null
      where company_id = new.id and archived_at = old.archived_at;
    end if;
  end if;
  return null;
end
$$;

-- Staff can edit their own name; only an administrator can change roles or
-- switch access on/off; the last active administrator can never be removed.
create function public.guard_profile_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    if new.role is distinct from old.role or new.active is distinct from old.active then
      raise exception 'Only an administrator can change roles or access'
        using errcode = '42501';
    end if;
  end if;

  if old.role = 'admin' and old.active
     and (new.role <> 'admin' or not new.active)
     and not exists (select 1 from public.profiles p
                     where p.id <> old.id and p.role = 'admin' and p.active) then
    raise exception 'At least one active administrator is required';
  end if;
  return new;
end
$$;

-- A new login gets a profile. The very first one becomes the administrator;
-- everyone after that starts INACTIVE until an administrator switches them on,
-- so a stranger who signs up cannot see client data.
create function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare v_first boolean := not exists (select 1 from public.profiles);
begin
  insert into public.profiles (id, full_name, email, role, active)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''),
             split_part(new.email, '@', 1), 'Staff member'),
    new.email,
    case when v_first then 'admin' else 'staff' end,
    v_first
  )
  on conflict (id) do nothing;
  return new;
end
$$;

create function public.sync_profile_email()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email
  where id = new.id and email is distinct from new.email;
  return new;
end
$$;

-- Audit trail.
create function public.log_activity()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor   uuid := (select auth.uid());
  v_noise   text[] := array['updated_at', 'updated_by', 'created_at', 'created_by'];
  v_row     jsonb;
  v_old     jsonb;
  v_changes jsonb;
  v_action  text;
  v_label   text;
  v_id      text;
begin
  if coalesce(current_setting('app.skip_activity_log', true), '') = '1' then
    return null;
  end if;

  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
    v_action := 'delete';
    v_changes := v_row - v_noise;
  elsif tg_op = 'INSERT' then
    v_row := to_jsonb(new);
    v_action := 'create';
    v_changes := v_row - v_noise;
  else
    v_row := to_jsonb(new);
    v_old := to_jsonb(old);
    select jsonb_object_agg(n.key, jsonb_build_object('old', v_old -> n.key, 'new', n.value))
      into v_changes
    from jsonb_each(v_row) n
    where n.key <> all (v_noise)
      and n.value is distinct from (v_old -> n.key);

    if v_changes is null then
      return null;                       -- nothing meaningful changed
    end if;
    v_action := case
      when v_changes ? 'archived_at' and (v_row ->> 'archived_at') is not null then 'archive'
      when v_changes ? 'archived_at' then 'restore'
      else 'update' end;
  end if;

  v_id    := coalesce(v_row ->> 'id', v_row ->> 'key');
  v_label := coalesce(v_row ->> 'company_name', v_row ->> 'branch_name',
                      v_row ->> 'lto_reference', v_row ->> 'full_name',
                      v_row ->> 'key', tg_table_name || ' #' || v_id);

  insert into public.activity_logs (actor_id, action, entity_type, entity_id, entity_label, details)
  values (v_actor, v_action, tg_table_name, v_id, v_label, v_changes);
  return null;
end
$$;

-- History tables are permanent.
create function public.forbid_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'This is a permanent history record and cannot be changed or deleted'
    using errcode = '42501';
end
$$;

-- The expiry date can only move FORWARD through renew_lto() (which writes the
-- history row). Moving it earlier (fixing a typo) is allowed; moving it later
-- by hand needs an administrator.
create function public.guard_lto_expiry()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.expiry_date > old.expiry_date
     and coalesce(current_setting('app.renewing', true), '') <> '1'
     and (select auth.uid()) is not null
     and not public.is_admin() then
    raise exception 'Use "Renew" to move the expiry date forward, so the renewal history is kept'
      using errcode = '42501';
  end if;
  return new;
end
$$;

create function public.ack_notification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.acknowledged_at is distinct from old.acknowledged_at then
    new.acknowledged_by := case when new.acknowledged_at is null then null
                                else (select auth.uid()) end;
  else
    new.acknowledged_by := old.acknowledged_by;
  end if;
  return new;
end
$$;


-- ----------------------------------------------------------------------------
-- 6. Triggers
-- ----------------------------------------------------------------------------
create trigger a_touch_row before insert or update on public.companies
  for each row execute function public.touch_row();
create trigger a_touch_row before insert or update on public.branches
  for each row execute function public.touch_row();
create trigger a_touch_row before insert or update on public.lto_records
  for each row execute function public.touch_row();
create trigger a_touch_row before insert or update on public.app_settings
  for each row execute function public.touch_row();
create trigger a_touch_row before update on public.profiles
  for each row execute function public.touch_row();
create trigger a_touch_row before update on public.reminder_logs
  for each row execute function public.touch_row();

create trigger b_guard_archive before insert or update on public.companies
  for each row execute function public.guard_archive();
create trigger b_guard_archive before insert or update on public.branches
  for each row execute function public.guard_archive();
create trigger c_cascade_archive after update of archived_at on public.companies
  for each row execute function public.cascade_company_archive();

create trigger b_guard_expiry before update on public.lto_records
  for each row execute function public.guard_lto_expiry();
create trigger b_guard_profile before update on public.profiles
  for each row execute function public.guard_profile_change();
create trigger b_ack before update on public.notifications
  for each row execute function public.ack_notification();

create trigger z_forbid_change before update or delete on public.lto_renewal_history
  for each row execute function public.forbid_change();
create trigger z_forbid_change before update or delete on public.activity_logs
  for each row execute function public.forbid_change();

create trigger z_log_activity after insert or update or delete on public.companies
  for each row execute function public.log_activity();
create trigger z_log_activity after insert or update or delete on public.branches
  for each row execute function public.log_activity();
create trigger z_log_activity after insert or update or delete on public.lto_records
  for each row execute function public.log_activity();
create trigger z_log_activity after insert or update or delete on public.profiles
  for each row execute function public.log_activity();
create trigger z_log_activity after insert or update or delete on public.app_settings
  for each row execute function public.log_activity();

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function public.sync_profile_email();


-- ----------------------------------------------------------------------------
-- 7. Renewal: one atomic step that always writes history
-- ----------------------------------------------------------------------------
create function public.renew_lto(
  p_lto_id          bigint,
  p_new_expiry_date date,
  p_new_issue_date  date default null,
  p_new_reference   text default null,
  p_notes           text default null
)
returns public.lto_records
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_old   public.lto_records;
  v_new   public.lto_records;
  v_label text;
begin
  if not public.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_new_expiry_date is null then
    raise exception 'The new expiry date is required';
  end if;

  select * into v_old from public.lto_records where id = p_lto_id for update;
  if not found then
    raise exception 'LTO record % not found', p_lto_id using errcode = 'P0002';
  end if;
  if v_old.renewal_status = 'cancelled' then
    raise exception 'A cancelled LTO cannot be renewed. Reactivate it first.';
  end if;
  if p_new_expiry_date <= v_old.expiry_date then
    raise exception 'The new expiry date (%) must be later than the current expiry date (%)',
      p_new_expiry_date, v_old.expiry_date;
  end if;
  if p_new_issue_date is not null and p_new_expiry_date < p_new_issue_date then
    raise exception 'The new expiry date cannot be before the new issue date';
  end if;

  insert into public.lto_renewal_history (
    lto_id, branch_id,
    previous_reference, previous_issue_date, previous_expiry_date,
    new_reference, new_issue_date, new_expiry_date,
    renewed_by, notes)
  values (
    v_old.id, v_old.branch_id,
    v_old.lto_reference, v_old.issue_date, v_old.expiry_date,
    coalesce(p_new_reference, v_old.lto_reference), p_new_issue_date, p_new_expiry_date,
    v_actor, p_notes);

  perform set_config('app.renewing', '1', true);
  perform set_config('app.skip_activity_log', '1', true);   -- we write a richer entry below
  update public.lto_records
  set lto_reference  = coalesce(p_new_reference, v_old.lto_reference),
      issue_date     = p_new_issue_date,
      expiry_date    = p_new_expiry_date,
      renewal_status = 'active'
  where id = p_lto_id
  returning * into v_new;
  perform set_config('app.skip_activity_log', '0', true);
  perform set_config('app.renewing', '0', true);

  v_label := coalesce(v_new.lto_reference, 'LTO #' || v_new.id);
  insert into public.activity_logs (actor_id, action, entity_type, entity_id, entity_label, details)
  values (v_actor, 'renew', 'lto_records', v_new.id::text, v_label,
          jsonb_build_object(
            'previous', jsonb_build_object('reference', v_old.lto_reference,
                                           'issue_date', v_old.issue_date,
                                           'expiry_date', v_old.expiry_date),
            'new',      jsonb_build_object('reference', v_new.lto_reference,
                                           'issue_date', v_new.issue_date,
                                           'expiry_date', v_new.expiry_date),
            'notes', p_notes));

  -- Follow-ups about the old expiry are now done.
  update public.notifications
  set resolved_at = now()
  where lto_id = p_lto_id and resolved_at is null
    and type in ('lto_expiring', 'lto_expired');

  return v_new;
end
$$;


-- ----------------------------------------------------------------------------
-- 8. Views for the app
-- ----------------------------------------------------------------------------
-- security_invoker = the viewer's own permissions (Row Level Security) apply.
create view public.v_lto_overview
with (security_invoker = true) as
select
  l.id                     as lto_id,
  l.branch_id,
  b.branch_name,
  b.address                as branch_address,
  c.id                     as company_id,
  c.company_name,
  c.contact_name,
  c.phone                  as company_phone,
  c.email                  as company_email,
  l.lto_reference,
  l.issue_date,
  l.expiry_date,
  l.renewal_status,
  (l.expiry_date - public.lagos_today())  as days_left,
  case
    when l.renewal_status = 'cancelled'                         then 'cancelled'
    when l.expiry_date <  public.lagos_today()                  then 'expired'
    when l.expiry_date <= public.lagos_today() + 7              then 'within_7'
    when l.expiry_date <= public.lagos_today() + 30             then 'within_30'
    else 'ok'
  end                      as expiry_bucket,
  l.notes,
  l.updated_at
from public.lto_records l
join public.branches  b on b.id = l.branch_id
join public.companies c on c.id = b.company_id
where b.archived_at is null and c.archived_at is null;

create view public.v_dashboard_stats
with (security_invoker = true) as
select
  (select count(*) from public.companies where archived_at is null)        as companies,
  (select count(*) from public.branches  b
     join public.companies c on c.id = b.company_id
    where b.archived_at is null and c.archived_at is null)                 as branches,
  count(*) filter (where expiry_bucket <> 'cancelled')                     as active_ltos,
  count(*) filter (where expiry_bucket = 'expired')                        as expired,
  count(*) filter (where expiry_bucket = 'within_7')                       as expiring_7_days,
  count(*) filter (where expiry_bucket = 'within_30')                      as expiring_30_days,
  count(*) filter (where expiry_bucket = 'ok')                             as healthy,
  count(*) filter (where renewal_status = 'renewal_in_progress')           as renewals_in_progress,
  count(*) filter (where expiry_bucket <> 'cancelled'
                     and coalesce(btrim(company_email), '') = '')          as active_ltos_without_client_email
from public.v_lto_overview;

-- Which client reminders should go out today? (read-only; the worker sends them)
-- Rule: client emails only at the configured days (default 30 and 7).
--   * An LTO inside a window gets that window's email on the next daily run
--     (catch-up), e.g. 20 days left -> the "30 day" email; 5 days left -> "7 day".
--   * Never on or after the expiry date; never for cancelled LTOs or companies
--     without an email; never twice (reminder_logs unique key).
create function public.get_due_reminders(p_today date default public.lagos_today())
returns table (
  lto_id        bigint,
  company_id    bigint,
  company_name  text,
  company_email text,
  branch_name   text,
  lto_reference text,
  expiry_date   date,
  days_left     integer,
  reminder_days integer
)
language sql stable
set search_path = ''
as $$
  with cfg as (
    select coalesce(
      (select array_agg(e::integer order by e::integer)
         from public.app_settings a, jsonb_array_elements_text(a.value) e
        where a.key = 'reminder_days'),
      array[7, 30]) as days
  ),
  cand as (
    select v.lto_id, v.company_id, v.company_name, v.company_email, v.branch_name,
           v.lto_reference, v.expiry_date,
           (v.expiry_date - p_today) as dl,
           (select min(d) from unnest(cfg.days) d where d >= (v.expiry_date - p_today)) as target
    from public.v_lto_overview v
    cross join cfg
    where v.renewal_status <> 'cancelled'
      and coalesce(btrim(v.company_email), '') <> ''
  )
  select c.lto_id, c.company_id, c.company_name, c.company_email, c.branch_name,
         c.lto_reference, c.expiry_date, c.dl, c.target
  from cand c
  where c.dl >= 1
    and c.target is not null
    and coalesce((select (value)::boolean from public.app_settings where key = 'reminders_enabled'), true)
    and not exists (
      select 1 from public.reminder_logs r
      where r.lto_id = c.lto_id
        and r.expiry_date_at_send = c.expiry_date
        and r.channel = 'email'
        and r.reminder_days = c.target)
  order by c.company_id, c.expiry_date
$$;


-- ----------------------------------------------------------------------------
-- 9. Security: Row Level Security + privileges
--    Rule: only active staff see anything; signed-out visitors see nothing.
--    All staff can view and edit all records; only administrators manage
--    staff, settings, archiving and deleting LTOs.
-- ----------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.companies           enable row level security;
alter table public.branches            enable row level security;
alter table public.lto_records         enable row level security;
alter table public.lto_renewal_history enable row level security;
alter table public.reminder_logs       enable row level security;
alter table public.reminder_runs       enable row level security;
alter table public.notifications       enable row level security;
alter table public.activity_logs       enable row level security;
alter table public.app_settings        enable row level security;

-- profiles
create policy profiles_select on public.profiles
  for select to authenticated using ((select public.is_staff()));
create policy profiles_update on public.profiles
  for update to authenticated
  using      (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

-- companies / branches: staff read, add and edit (archive is guarded by trigger)
create policy companies_select on public.companies
  for select to authenticated using ((select public.is_staff()));
create policy companies_insert on public.companies
  for insert to authenticated with check ((select public.is_staff()));
create policy companies_update on public.companies
  for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy branches_select on public.branches
  for select to authenticated using ((select public.is_staff()));
create policy branches_insert on public.branches
  for insert to authenticated with check ((select public.is_staff()));
create policy branches_update on public.branches
  for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

-- LTO records: staff read/add/edit; only an administrator deletes (mistakes)
create policy lto_select on public.lto_records
  for select to authenticated using ((select public.is_staff()));
create policy lto_insert on public.lto_records
  for insert to authenticated with check ((select public.is_staff()));
create policy lto_update on public.lto_records
  for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
create policy lto_delete on public.lto_records
  for delete to authenticated using ((select public.is_admin()));

-- read-only for everyone signed in; written by triggers / renew_lto / the worker
create policy history_select on public.lto_renewal_history
  for select to authenticated using ((select public.is_staff()));
create policy reminder_logs_select on public.reminder_logs
  for select to authenticated using ((select public.is_staff()));
create policy reminder_runs_select on public.reminder_runs
  for select to authenticated using ((select public.is_staff()));
create policy activity_select on public.activity_logs
  for select to authenticated using ((select public.is_staff()));

-- notifications: staff read and acknowledge/resolve
create policy notifications_select on public.notifications
  for select to authenticated using ((select public.is_staff()));
create policy notifications_update on public.notifications
  for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

-- settings: staff read, administrator changes
create policy settings_select on public.app_settings
  for select to authenticated using ((select public.is_staff()));
create policy settings_insert on public.app_settings
  for insert to authenticated with check ((select public.is_admin()));
create policy settings_update on public.app_settings
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Privileges: start from nothing for signed-out (anon) and signed-in users,
-- then grant only what the app needs. (The server-side worker uses the
-- service_role key, which keeps full access.)
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select, insert, update on public.companies, public.branches to authenticated;
grant select, insert, update, delete on public.lto_records        to authenticated;
grant select on public.lto_renewal_history, public.reminder_logs,
                public.reminder_runs, public.activity_logs         to authenticated;
grant select on public.notifications                               to authenticated;
grant update (acknowledged_at, resolved_at) on public.notifications to authenticated;
grant select on public.profiles                                    to authenticated;
grant update (full_name, role, active) on public.profiles          to authenticated;
grant select, insert, update on public.app_settings                to authenticated;
grant select on public.v_lto_overview, public.v_dashboard_stats    to authenticated;

revoke all on function
  public.renew_lto(bigint, date, date, text, text),
  public.get_due_reminders(date),
  public.is_staff(), public.is_admin(), public.lagos_today()
from public, anon;
grant execute on function
  public.renew_lto(bigint, date, date, text, text),
  public.get_due_reminders(date),
  public.is_staff(), public.is_admin(), public.lagos_today()
to authenticated, service_role;

-- Trigger-only functions are never callable from the browser.
revoke all on function
  public.touch_row(), public.guard_archive(), public.cascade_company_archive(),
  public.guard_profile_change(), public.handle_new_user(), public.sync_profile_email(),
  public.log_activity(), public.forbid_change(), public.guard_lto_expiry(),
  public.ack_notification()
from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 10. Result (shown in the SQL Editor when everything succeeded)
-- ----------------------------------------------------------------------------
select
  'Rebuild complete' as status,
  (select count(*) from pg_tables  where schemaname = 'public')                       as tables,
  (select count(*) from pg_policies where schemaname = 'public')                      as policies,
  (select count(*) from public.profiles)                                              as profiles,
  (select count(*) from public.companies)                                             as companies_kept,
  (select count(*) from public.branches)                                              as branches_kept,
  (select count(*) from public.lto_records)                                           as ltos_kept,
  (select coalesce(string_agg(email, ', '), '(none yet: the first account to sign in becomes administrator)')
     from public.profiles where role = 'admin' and active)                            as administrators,
  (select count(*) from public.profiles where not active)                             as inactive_profiles;
