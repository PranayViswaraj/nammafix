-- Support tables for the FastAPI service (credentials, refresh tokens, idempotency) and reporting functions.

-- ---------- API-owned tables: RLS on with NO policies => invisible to browser roles; only the API's owner connection reads them ----------
create table public.app_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  password_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  password_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table public.app_refresh_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  family uuid not null,                       -- rotation family: reuse of a rotated token revokes the whole family
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.app_refresh_tokens (user_id);
create table public.idempotency_keys (
  key text not null,
  user_id uuid not null,
  request_hash text not null,
  response jsonb,
  status_code int,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.app_credentials enable row level security;
alter table public.app_refresh_tokens enable row level security;
alter table public.idempotency_keys enable row level security;
revoke all on public.app_credentials, public.app_refresh_tokens, public.idempotency_keys from anon, authenticated;

-- ---------- Reports (admin only, computed from real rows) ----------
create function public.report_revenue(p_from date, p_to date, p_bucket text default 'day')
returns table (period date, bookings_created int, bookings_completed int, gross_amount numeric, verified_revenue numeric, commission numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_bucket not in ('day','week','month') then raise exception 'bucket must be day, week or month'; end if;
  if p_to < p_from or p_to - p_from > 732 then raise exception 'Invalid date range (max 2 years)'; end if;
  return query
  with s as (select generate_series(date_trunc(p_bucket, p_from::timestamp), date_trunc(p_bucket, p_to::timestamp), ('1 ' || p_bucket)::interval)::date as d)
  select s.d,
    (select count(*)::int from bookings b where date_trunc(p_bucket, b.created_at at time zone 'Asia/Kolkata')::date = s.d),
    (select count(*)::int from bookings b where b.status = 'COMPLETED' and date_trunc(p_bucket, b.completed_at at time zone 'Asia/Kolkata')::date = s.d),
    (select coalesce(sum(b.final_amount), 0) from bookings b where b.status = 'COMPLETED' and date_trunc(p_bucket, b.completed_at at time zone 'Asia/Kolkata')::date = s.d),
    (select coalesce(sum(p.amount), 0) from payments p where p.status = 'VERIFIED' and date_trunc(p_bucket, p.verified_at at time zone 'Asia/Kolkata')::date = s.d),
    (select coalesce(sum(c.commission_amount), 0) from technician_commissions c where date_trunc(p_bucket, c.created_at at time zone 'Asia/Kolkata')::date = s.d)
  from s order by s.d;
end $$;

create function public.report_funnel(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select jsonb_build_object(
    'by_status', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from bookings where created_at::date between p_from and p_to group by status) x), '{}'::jsonb),
    'total', (select count(*) from bookings where created_at::date between p_from and p_to),
    'completion_rate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where status = 'COMPLETED') / count(*), 1) end from bookings where created_at::date between p_from and p_to),
    'cancellation_rate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where status = 'CANCELLED') / count(*), 1) end from bookings where created_at::date between p_from and p_to),
    'avg_minutes_to_assign', (select round(avg(extract(epoch from (assigned_at - created_at)) / 60)::numeric, 1) from bookings where assigned_at is not null and created_at::date between p_from and p_to),
    'top_cancel_reasons', coalesce((select jsonb_agg(jsonb_build_object('reason', reason, 'count', n)) from (select coalesce(nullif(trim(cancel_reason), ''), 'No reason given') reason, count(*) n from bookings where status = 'CANCELLED' and created_at::date between p_from and p_to group by 1 order by 2 desc limit 5) y), '[]'::jsonb)
  ) into r;
  return r;
end $$;

create function public.report_technician_performance(p_from date, p_to date)
returns table (technician_id uuid, name text, jobs_completed int, offers_total int, offers_accepted int, acceptance_rate numeric, avg_rating numeric, review_count int, commission_total numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query
  select t.user_id, coalesce(p.full_name, ''),
    (select count(*)::int from bookings b where b.technician_id = t.user_id and b.status = 'COMPLETED' and b.completed_at::date between p_from and p_to),
    (select count(*)::int from assignment_offers o where o.technician_id = t.user_id and o.offered_at::date between p_from and p_to),
    (select count(*)::int from assignment_offers o where o.technician_id = t.user_id and o.status = 'ACCEPTED' and o.offered_at::date between p_from and p_to),
    (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where o.status = 'ACCEPTED') / count(*), 1) end from assignment_offers o where o.technician_id = t.user_id and o.offered_at::date between p_from and p_to),
    (select r.avg_rating from technician_ratings r where r.technician_id = t.user_id),
    coalesce((select r.review_count from technician_ratings r where r.technician_id = t.user_id), 0),
    (select coalesce(sum(c.commission_amount), 0) from technician_commissions c where c.technician_id = t.user_id and c.created_at::date between p_from and p_to)
  from technicians t left join profiles p on p.id = t.user_id
  order by 3 desc, 2;
end $$;

create function public.report_service_demand(p_from date, p_to date)
returns table (service_id uuid, service_name text, category text, bookings int, completed int, cancelled int, revenue numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query
  select s.id, s.name, c.name, count(b.id)::int, (count(b.id) filter (where b.status = 'COMPLETED'))::int, (count(b.id) filter (where b.status = 'CANCELLED'))::int,
         coalesce(sum(b.final_amount) filter (where b.status = 'COMPLETED'), 0)
  from services s join service_categories c on c.id = s.category_id
  left join bookings b on b.service_id = s.id and b.created_at::date between p_from and p_to
  group by s.id, s.name, c.name having count(b.id) > 0 order by 4 desc;
end $$;

create function public.technician_earnings(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not exists (select 1 from technicians where user_id = auth.uid()) then raise exception 'Technician account required'; end if;
  select jsonb_build_object(
    'jobs_completed', (select count(*) from bookings where technician_id = auth.uid() and status = 'COMPLETED' and completed_at::date between p_from and p_to),
    'job_value', (select coalesce(sum(final_amount), 0) from bookings where technician_id = auth.uid() and status = 'COMPLETED' and completed_at::date between p_from and p_to),
    'commission', (select coalesce(sum(commission_amount), 0) from technician_commissions where technician_id = auth.uid() and created_at::date between p_from and p_to),
    'your_share', (select coalesce(sum(technician_share), 0) from technician_commissions where technician_id = auth.uid() and created_at::date between p_from and p_to),
    'unsettled_commission_rows', (select count(*) from technician_commissions where technician_id = auth.uid() and settlement_id is null),
    'avg_rating', (select avg_rating from technician_ratings where technician_id = auth.uid()),
    'review_count', coalesce((select review_count from technician_ratings where technician_id = auth.uid()), 0)
  ) into r;
  return r;
end $$;

revoke all on function public.report_revenue(date,date,text), public.report_funnel(date,date), public.report_technician_performance(date,date), public.report_service_demand(date,date), public.technician_earnings(date,date) from public, anon;
grant execute on function public.report_revenue(date,date,text), public.report_funnel(date,date), public.report_technician_performance(date,date), public.report_service_demand(date,date), public.technician_earnings(date,date) to authenticated;
