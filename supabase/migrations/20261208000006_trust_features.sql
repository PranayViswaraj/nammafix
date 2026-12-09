-- Trust & convenience features: arrival code, reschedule, service content, public reviews.

-- ---------- Service content (shown on the service page; edited by admin) ----------
alter table public.services
  add column includes text[] not null default '{}',
  add column excludes text[] not null default '{}',
  add column prep_notes text[] not null default '{}',
  add column warranty_note text check (warranty_note is null or char_length(warranty_note) <= 300);

-- ---------- Arrival code: the customer shares it so only the assigned technician can start the visit ----------
insert into public.system_settings (key, value, description, is_public) values
  ('require_arrival_code', 'true', 'Technician must enter the customer''s 4-digit code on arrival', false)
on conflict (key) do nothing;

create table public.booking_codes (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  code text not null,
  attempts int not null default 0
);
alter table public.booking_codes enable row level security;
create policy codes_customer on public.booking_codes for select
  using (exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid()));
revoke all on public.booking_codes from anon, authenticated;
grant select (booking_id, code) on public.booking_codes to authenticated;

create function public._make_code() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into booking_codes (booking_id, code) values (new.id, lpad((floor(random() * 10000))::int::text, 4, '0'));
  return new;
end $$;
create trigger bookings_code after insert on public.bookings for each row execute function public._make_code();
insert into public.booking_codes (booking_id, code)
select id, lpad((floor(random() * 10000))::int::text, 4, '0') from public.bookings on conflict do nothing;

-- Wrong codes are counted and never raise, so the counter survives. Five misses lock the visit until an admin resets it.
create function public.verify_arrival(p_booking uuid, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare b bookings; c booking_codes;
begin
  select * into b from bookings where id = p_booking and technician_id = auth.uid() for update;
  if not found then raise exception 'Job not found'; end if;
  if not exists (select 1 from technicians where user_id = auth.uid() and status = 'ACTIVE') then raise exception 'Technician account is not active'; end if;
  if b.status <> 'ASSIGNED' then raise exception 'Invalid status change'; end if;
  select * into c from booking_codes where booking_id = b.id for update;
  if c.attempts >= 5 then return 'LOCKED'; end if;
  if trim(coalesce(p_code, '')) <> c.code then
    update booking_codes set attempts = attempts + 1 where booking_id = b.id;
    return case when c.attempts + 1 >= 5 then 'LOCKED' else 'WRONG' end;
  end if;
  update bookings set arrived_at = now() where id = b.id;
  perform public._set_status(b.id, 'ARRIVED', 'Arrival code verified');
  return 'OK';
end $$;

create function public.admin_reset_arrival_code(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update booking_codes set attempts = 0, code = lpad((floor(random() * 10000))::int::text, 4, '0') where booking_id = p_booking;
  perform public._notify((select customer_id from bookings where id = p_booking), 'New arrival code issued', 'Open your booking to see the new code.', p_booking);
end $$;

-- job_action 'arrive' now requires the code unless the setting is switched off.
create or replace function public.job_action(p_booking uuid, p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; est booking_estimates;
begin
  select * into b from bookings where id = p_booking and technician_id = auth.uid() for update;
  if not found then raise exception 'Job not found'; end if;
  if not exists (select 1 from technicians where user_id = auth.uid() and status = 'ACTIVE') then raise exception 'Technician account is not active'; end if;
  if p_action = 'arrive' then
    if public._setting_bool('require_arrival_code', true) then raise exception 'Enter the customer''s arrival code to confirm arrival'; end if;
    if b.status <> 'ASSIGNED' then raise exception 'Invalid status change'; end if;
    update bookings set arrived_at = now() where id = b.id;
    perform public._set_status(b.id, 'ARRIVED');
  elsif p_action = 'start' then
    if b.booking_type = 'FIXED_PRICE' and b.status = 'ARRIVED' then null;
    elsif b.booking_type = 'INSPECTION' and b.status = 'ESTIMATE_APPROVED' then null;
    else raise exception 'Cannot start work: %', case when b.booking_type = 'INSPECTION' then 'customer must approve an estimate first' else 'invalid status' end; end if;
    update bookings set started_at = now() where id = b.id;
    perform public._set_status(b.id, 'IN_PROGRESS');
  elsif p_action = 'complete' then
    if b.status <> 'IN_PROGRESS' then raise exception 'Invalid status change'; end if;
    if b.booking_type = 'FIXED_PRICE' then
      update bookings set final_amount = quoted_price, final_subtotal = quoted_price, completed_at = now() where id = b.id;
    else
      select * into est from booking_estimates where booking_id = b.id and status = 'APPROVED';
      if not found then raise exception 'No approved estimate'; end if;
      update bookings set final_amount = est.total, final_subtotal = est.total - est.tax, completed_at = now() where id = b.id;
    end if;
    perform public._set_status(b.id, 'COMPLETED');
    perform public._notify(b.customer_id, 'Job completed', b.reference || ': please review and pay your technician.', b.id);
  elsif p_action = 'close_inspection' then
    if b.booking_type <> 'INSPECTION' or b.status <> 'ARRIVED' then raise exception 'Invalid status change'; end if;
    update bookings set final_amount = quoted_price, final_subtotal = quoted_price, completed_at = now() where id = b.id;
    perform public._set_status(b.id, 'COMPLETED', 'Inspection only');
    perform public._notify(b.customer_id, 'Inspection completed', b.reference || ': inspection charge applies.', b.id);
  else
    raise exception 'Unknown action';
  end if;
end $$;

-- ---------- Reschedule (customer, before the technician arrives; max 2 times) ----------
alter table public.bookings add column reschedule_count int not null default 0;

create function public.reschedule_booking(p_booking uuid, p_start timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; local_t time;
begin
  select * into b from bookings where id = p_booking and customer_id = auth.uid() for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('PENDING_ASSIGNMENT','ASSIGNED') then raise exception 'This booking can no longer be rescheduled online. Please contact support.'; end if;
  if b.reschedule_count >= 2 then raise exception 'You can reschedule a booking at most twice. Please contact support.'; end if;
  if p_start < now() + make_interval(hours => public._setting_num('min_lead_hours', 2)::int) then raise exception 'Please choose a later time slot'; end if;
  if p_start > now() + interval '60 days' then raise exception 'Please choose a date within 60 days'; end if;
  local_t := (p_start at time zone 'Asia/Kolkata')::time;
  if local_t < time '06:00' or local_t > time '20:00' then raise exception 'Slots are available between 6am and 8pm'; end if;
  begin
    update bookings set scheduled_start = p_start, reschedule_count = reschedule_count + 1 where id = b.id;
  exception when unique_violation then
    raise exception 'You already have this service booked for that time';
  end;
  insert into booking_status_history (booking_id, status, actor_id, note)
    values (b.id, b.status, auth.uid(), 'Rescheduled to ' || to_char(p_start at time zone 'Asia/Kolkata', 'DD Mon YYYY HH24:MI'));
  if b.technician_id is not null then perform public._notify(b.technician_id, 'Booking rescheduled', b.reference || ' has a new time. Open the job to confirm you can make it.', b.id); end if;
  perform public._notify_admins('Booking rescheduled', b.reference, b.id);
end $$;

-- ---------- Public service reviews: first name only, real reviews only ----------
create function public.service_reviews(p_slug text) returns table (rating int, comment text, reviewer text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.rating, r.comment, nullif(split_part(coalesce(p.full_name, ''), ' ', 1), ''), r.created_at
  from reviews r join bookings b on b.id = r.booking_id join services s on s.id = b.service_id
  left join profiles p on p.id = r.customer_id
  where s.slug = p_slug and s.active and r.status = 'VISIBLE'
  order by r.created_at desc limit 20
$$;
create function public.service_rating(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('count', count(*), 'average', case when count(*) = 0 then null else round(avg(r.rating)::numeric, 1) end)
  from reviews r join bookings b on b.id = r.booking_id join services s on s.id = b.service_id
  where s.slug = p_slug and s.active and r.status = 'VISIBLE'
$$;

revoke all on function public.verify_arrival(uuid, text), public.admin_reset_arrival_code(uuid), public.reschedule_booking(uuid, timestamptz) from public, anon;
grant execute on function public.verify_arrival(uuid, text), public.admin_reset_arrival_code(uuid), public.reschedule_booking(uuid, timestamptz) to authenticated;
revoke all on function public.service_reviews(text), public.service_rating(text), public._make_code() from public;
grant execute on function public.service_reviews(text), public.service_rating(text) to anon, authenticated;
