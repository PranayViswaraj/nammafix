-- Launch readiness checklist (admin only) and optional offer-expiry scheduling.

create function public.admin_readiness() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare checks jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  checks := jsonb_build_array(
    jsonb_build_object('key','support_contact','label','Support phone or email configured',
      'ok', coalesce((select value is not null and value <> 'null'::jsonb from system_settings where key = 'support_phone'), false)
         or coalesce((select value is not null and value <> 'null'::jsonb from system_settings where key = 'support_email'), false)),
    jsonb_build_object('key','commission','label','Active commission rule set',
      'ok', exists (select 1 from commission_rules where active)),
    jsonb_build_object('key','localities','label','At least one locality enabled',
      'ok', exists (select 1 from service_areas where enabled)),
    jsonb_build_object('key','services','label','At least one service active (with a price)',
      'ok', exists (select 1 from services where active)),
    jsonb_build_object('key','technicians','label','At least one ACTIVE verified technician',
      'ok', exists (select 1 from technicians where status = 'ACTIVE')),
    jsonb_build_object('key','admin','label','At least one admin exists',
      'ok', exists (select 1 from user_roles where role = 'ADMIN')),
    jsonb_build_object('key','legal','label','Policies reviewed by counsel (record manually)','ok', false, 'manual', true)
  );
  return jsonb_build_object(
    'checks', checks,
    'ready', not exists (select 1 from jsonb_array_elements(checks) c where not (c->>'ok')::boolean and coalesce((c->>'manual')::boolean,false) = false),
    'auto_matching_enabled', public._setting_bool('auto_matching_enabled', false));
end $$;
revoke all on function public.admin_readiness() from public, anon;
grant execute on function public.admin_readiness() to authenticated;

-- Schedule expire_offers every minute when pg_cron is available (Supabase: Database → Extensions → pg_cron).
-- Harmless where pg_cron is not installed; the admin "Process expired offers" button still works.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      if not exists (select 1 from cron.job where jobname = 'nammafix-expire-offers') then
        perform cron.schedule('nammafix-expire-offers', '* * * * *', 'select public.expire_offers()');
      end if;
    exception when others then
      raise notice 'pg_cron scheduling skipped: %', sqlerrm;
    end;
  end if;
end $$;
