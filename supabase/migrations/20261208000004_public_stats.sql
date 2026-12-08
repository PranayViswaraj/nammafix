-- Aggregate, non-sensitive figures for the public website. Real counts only (0 when nothing is live).
create function public.public_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'localities_open',    (select count(*) from service_areas where enabled),
    'localities_total',   (select count(*) from service_areas),
    'services_live',      (select count(*) from services s join service_categories c on c.id = s.category_id where s.active and c.active),
    'categories_live',    (select count(*) from service_categories where active),
    'technicians_active', (select count(*) from technicians where status = 'ACTIVE' and accepting_jobs))
$$;

-- Locality names and whether each is currently open (names are public, no coordinates or technician data).
create function public.public_coverage() returns table (id uuid, locality text, enabled boolean)
language sql stable security definer set search_path = public as $$
  select a.id, a.locality, a.enabled from service_areas a join cities c on c.id = a.city_id where c.enabled order by a.locality
$$;

revoke all on function public.public_stats(), public.public_coverage() from public;
grant execute on function public.public_stats(), public.public_coverage() to anon, authenticated;
