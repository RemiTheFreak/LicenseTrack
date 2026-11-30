-- Phase 5: notification centre support.
-- 1) refresh_notifications(): creates / updates / resolves the stored alerts
--    for expired and expiring LTOs. Idempotent. Called by the app when staff
--    open the dashboard or notification centre, and by the Phase 6 daily job.
-- 2) Staff may only claim / release an alert (acknowledged_at). Resolving is
--    done by the system (refresh_notifications, renew_lto).

revoke update on public.notifications from authenticated;
grant update (acknowledged_at) on public.notifications to authenticated;

create or replace function public.refresh_notifications()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_created  integer := 0;
  v_resolved integer := 0;
begin
  if (select auth.uid()) is not null and not public.is_staff() then
    raise exception 'Only staff can refresh notifications' using errcode = '42501';
  end if;

  with wanted as (
    select
      v.lto_id,
      v.company_id,
      case when v.expiry_bucket = 'expired' then 'lto_expired' else 'lto_expiring' end as ntype,
      case when v.expiry_bucket in ('expired', 'within_7') then 'critical' else 'warning' end as sev,
      (case when v.expiry_bucket = 'expired' then 'lto_expired' else 'lto_expiring' end)
        || ':' || v.lto_id || ':' || v.expiry_date as dkey,
      case
        when v.expiry_bucket = 'expired'
          then 'Licence expired: ' || v.company_name || ' – ' || v.branch_name
        when v.days_left = 0
          then 'Licence expires today: ' || v.company_name || ' – ' || v.branch_name
        else 'Licence expires in ' || v.days_left || ' day' || case when v.days_left = 1 then '' else 's' end
             || ': ' || v.company_name || ' – ' || v.branch_name
      end as title,
      'Reference ' || coalesce(nullif(btrim(v.lto_reference), ''), 'not recorded')
        || ' · expiry ' || to_char(v.expiry_date, 'DD Mon YYYY')
        || case when coalesce(btrim(v.company_email), '') = ''
                then ' · No client email on file, so no reminder can be sent.'
                else '' end as body
    from public.v_lto_overview v
    where v.expiry_bucket in ('expired', 'within_7', 'within_30')
  ),
  upserted as (
    insert into public.notifications (type, severity, title, body, lto_id, company_id, dedupe_key)
    select ntype, sev, title, body, lto_id, company_id, dkey from wanted
    on conflict (dedupe_key) do update
      set severity = excluded.severity,
          title = excluded.title,
          body = excluded.body,
          resolved_at = null
      where public.notifications.severity is distinct from excluded.severity
         or public.notifications.title    is distinct from excluded.title
         or public.notifications.body     is distinct from excluded.body
         or public.notifications.resolved_at is not null
    returning (xmax = 0) as inserted
  )
  select count(*) filter (where inserted) into v_created from upserted;

  with wanted as (
    select (case when v.expiry_bucket = 'expired' then 'lto_expired' else 'lto_expiring' end)
             || ':' || v.lto_id || ':' || v.expiry_date as dkey
    from public.v_lto_overview v
    where v.expiry_bucket in ('expired', 'within_7', 'within_30')
  ),
  closed as (
    update public.notifications n
       set resolved_at = now()
     where n.resolved_at is null
       and n.type in ('lto_expiring', 'lto_expired')
       and not exists (select 1 from wanted w where w.dkey = n.dedupe_key)
    returning 1
  )
  select count(*) into v_resolved from closed;

  return jsonb_build_object('created', v_created, 'resolved', v_resolved);
end
$$;

revoke all on function public.refresh_notifications() from public, anon;
grant execute on function public.refresh_notifications() to authenticated, service_role;
