-- NammaFix business logic: all state-changing marketplace operations run server-side here.
-- Clients never set roles, statuses, prices or user ids directly.

-- ---------- Technician guards ----------
create function public.technicians_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if new.status is distinct from old.status or new.phone_verified is distinct from old.phone_verified
       or new.admin_notes is distinct from old.admin_notes or new.approved_at is distinct from old.approved_at then
      raise exception 'Not allowed to change verification fields';
    end if;
  end if;
  -- A technician can only be APPROVED/ACTIVE after full verification
  if new.status in ('APPROVED','ACTIVE') and old.status is distinct from new.status and old.status not in ('APPROVED','ACTIVE') then
    if not new.phone_verified then raise exception 'Phone not verified'; end if;
    if not exists (select 1 from technician_documents where technician_id = new.user_id and doc_type = 'IDENTITY' and status = 'APPROVED') then
      raise exception 'Identity document not approved'; end if;
    if not exists (select 1 from technician_references where technician_id = new.user_id and status = 'VERIFIED') then
      raise exception 'No verified reference'; end if;
    if not exists (select 1 from technician_skill_assessments where technician_id = new.user_id and status = 'PASSED') then
      raise exception 'No passed skill assessment'; end if;
    new.approved_at = coalesce(new.approved_at, now());
  end if;
  return new;
end $$;
create trigger technicians_guard_trg before update on public.technicians for each row execute function public.technicians_guard();

create function public.technician_skill_added() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into technician_skill_assessments (technician_id, category_id) values (new.technician_id, new.category_id) on conflict do nothing;
  return new;
end $$;
create trigger technician_skill_added_trg after insert on public.technician_skills for each row execute function public.technician_skill_added();

create function public.apply_as_technician(p_name text, p_phone text, p_bio text, p_experience int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'Name is required'; end if;
  update profiles set full_name = left(p_name,120), phone = p_phone where id = auth.uid();
  insert into technicians (user_id, bio, experience_years) values (auth.uid(), left(p_bio,1000), p_experience) on conflict (user_id) do nothing;
  insert into user_roles (user_id, role) values (auth.uid(), 'TECHNICIAN') on conflict do nothing;
  perform public._notify_admins('New technician application', coalesce(p_name,'') );
end $$;

create function public.admin_update_technician(p_tech uuid, p_status technician_status, p_phone_verified boolean, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update technicians set status = p_status, phone_verified = p_phone_verified, admin_notes = p_notes where user_id = p_tech;
  if not found then raise exception 'Technician not found'; end if;
  perform public._notify(p_tech, 'Application status: ' || p_status, null);
end $$;

-- ---------- Matching ----------
create function public._eligible_technicians(p_category uuid, p_area uuid, p_start timestamptz, p_duration int, p_exclude_booking uuid default null)
returns table (technician_id uuid, score numeric)
language sql stable security definer set search_path = public as $$
  select t.user_id,
    round(public._setting_num('match_weight_rating', 0.4) * (coalesce(r.avg_rating, 3) / 5.0)
        + public._setting_num('match_weight_workload', 0.4) * (1 - least(j.n::numeric / t.max_daily_jobs, 1))
        + public._setting_num('match_weight_experience', 0.2) * least(coalesce(c.n, 0) / 50.0, 1), 4)
  from technicians t
  left join technician_ratings r on r.technician_id = t.user_id
  left join lateral (
    select count(*) n from bookings b
    where b.technician_id = t.user_id and b.id is distinct from p_exclude_booking
      and b.status in ('ASSIGNED','ARRIVED','ESTIMATE_PENDING','ESTIMATE_APPROVED','IN_PROGRESS')
      and (b.scheduled_start at time zone 'Asia/Kolkata')::date = (p_start at time zone 'Asia/Kolkata')::date) j on true
  left join lateral (select count(*) n from bookings b where b.technician_id = t.user_id and b.status = 'COMPLETED') c on true
  where t.status = 'ACTIVE' and t.accepting_jobs
    and j.n < t.max_daily_jobs
    and exists (select 1 from technician_skills s where s.technician_id = t.user_id and s.category_id = p_category)
    and exists (select 1 from technician_skill_assessments a where a.technician_id = t.user_id and a.category_id = p_category and a.status = 'PASSED')
    and exists (select 1 from technician_service_areas z where z.technician_id = t.user_id and z.area_id = p_area)
    and exists (select 1 from technician_availability v
                where v.technician_id = t.user_id
                  and v.weekday = extract(dow from (p_start at time zone 'Asia/Kolkata'))::int
                  and v.start_time <= (p_start at time zone 'Asia/Kolkata')::time
                  and v.end_time >= (p_start at time zone 'Asia/Kolkata')::time + make_interval(mins => p_duration))
    and not exists (select 1 from bookings b
                    where b.technician_id = t.user_id and b.id is distinct from p_exclude_booking
                      and b.status in ('ASSIGNED','ARRIVED','ESTIMATE_PENDING','ESTIMATE_APPROVED','IN_PROGRESS')
                      and b.scheduled_start < p_start + make_interval(mins => p_duration)
                      and b.scheduled_start + make_interval(mins => b.duration_minutes) > p_start)
$$;

-- Public, honest availability signal: how many verified technicians could take this slot (count only, no identities).
create function public.available_technician_count(p_service uuid, p_area uuid, p_start timestamptz) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public._eligible_technicians(
    (select category_id from services where id = p_service), p_area, p_start,
    (select duration_minutes from services where id = p_service))
$$;

create function public._set_status(p_booking uuid, p_status booking_status, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  update bookings set status = p_status where id = p_booking;
  insert into booking_status_history (booking_id, status, actor_id, note) values (p_booking, p_status, auth.uid(), p_note);
end $$;

-- Offer the booking to the best-ranked eligible technician not yet offered. Internal only.
create function public._run_matching(p_booking uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare b bookings; pick record; v_offer uuid;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or b.status <> 'PENDING_ASSIGNMENT' then return null; end if;
  if exists (select 1 from assignment_offers where booking_id = p_booking and status = 'PENDING' and expires_at > now()) then return null; end if;
  select e.technician_id, e.score into pick
    from public._eligible_technicians(b.category_id, b.area_id, b.scheduled_start, b.duration_minutes, b.id) e
    where not exists (select 1 from assignment_offers o where o.booking_id = b.id and o.technician_id = e.technician_id)
    order by e.score desc, e.technician_id limit 1;
  if pick.technician_id is null then
    perform public._notify_admins('Booking needs manual assignment', b.reference || ': no eligible technician', b.id);
    return null;
  end if;
  insert into assignment_offers (booking_id, technician_id, score, expires_at)
  values (b.id, pick.technician_id, pick.score, now() + make_interval(mins => public._setting_num('offer_timeout_minutes', 15)::int))
  returning id into v_offer;
  perform public._notify(pick.technician_id, 'New job offer', b.reference, b.id);
  return v_offer;
end $$;

create function public.admin_run_matching(p_booking uuid) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return public._run_matching(p_booking);
end $$;

-- Expire stale offers and re-offer. Admin-callable (and schedulable with pg_cron; see docs).
create function public.expire_offers() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  if auth.uid() is not null and not public.is_admin() then raise exception 'Admins only'; end if;
  for r in select id, booking_id from assignment_offers where status = 'PENDING' and expires_at <= now() for update skip locked loop
    update assignment_offers set status = 'EXPIRED', responded_at = now() where id = r.id;
    n := n + 1;
    if public._setting_bool('auto_matching_enabled', false) then perform public._run_matching(r.booking_id); end if;
  end loop;
  return n;
end $$;

-- ---------- Booking creation ----------
create function public.create_booking(p_service uuid, p_address uuid, p_start timestamptz, p_description text, p_photos text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s services; a customer_addresses; ar service_areas; cat service_categories; v_id uuid; v_ref text; v_price numeric; local_t time;
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  select * into s from services where id = p_service and active;
  if not found then raise exception 'This service is not available'; end if;
  select * into cat from service_categories where id = s.category_id and active;
  if not found then raise exception 'This service is not available'; end if;
  select * into a from customer_addresses where id = p_address and user_id = auth.uid();
  if not found then raise exception 'Address not found'; end if;
  select * into ar from service_areas where id = a.area_id and enabled;
  if not found then raise exception 'We do not serve this locality yet'; end if;
  if not exists (select 1 from service_area_categories where area_id = ar.id and category_id = cat.id) then
    raise exception 'This service is not offered in your locality yet'; end if;
  if p_start < now() + make_interval(hours => public._setting_num('min_lead_hours', 2)::int) then raise exception 'Please choose a later time slot'; end if;
  if p_start > now() + interval '60 days' then raise exception 'Please choose a date within 60 days'; end if;
  local_t := (p_start at time zone 'Asia/Kolkata')::time;
  if local_t < time '06:00' or local_t > time '20:00' then raise exception 'Slots are available between 6am and 8pm'; end if;
  if s.booking_type = 'INSPECTION' and char_length(coalesce(trim(p_description),'')) < 10 then raise exception 'Please describe the problem (at least 10 characters)'; end if;
  if coalesce(array_length(p_photos,1),0) > 5 then raise exception 'Maximum 5 photos'; end if;
  if exists (select 1 from unnest(coalesce(p_photos,'{}')) x where x not like auth.uid()::text || '/%') then raise exception 'Invalid photo path'; end if;
  if (select count(*) from bookings where customer_id = auth.uid() and status in ('PENDING_ASSIGNMENT','ASSIGNED','ARRIVED','ESTIMATE_PENDING','ESTIMATE_APPROVED','IN_PROGRESS')) >= 10 then
    raise exception 'Too many open bookings'; end if;
  v_price := case s.booking_type when 'FIXED_PRICE' then s.price else s.inspection_fee end;
  v_ref := 'NF-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' || lpad(nextval('booking_ref_seq')::text, 5, '0');
  begin
    insert into bookings (reference, customer_id, service_id, category_id, area_id, address_snapshot, booking_type, scheduled_start, duration_minutes, description, photo_paths, quoted_price)
    values (v_ref, auth.uid(), s.id, cat.id, ar.id,
            jsonb_build_object('label', a.label, 'line1', a.line1, 'line2', a.line2, 'landmark', a.landmark, 'locality', ar.locality, 'pincode', coalesce(a.pincode, ar.pincode)),
            s.booking_type, p_start, s.duration_minutes, left(p_description, 2000), coalesce(p_photos,'{}'), v_price)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'You already have this service booked for that time';
  end;
  insert into booking_status_history (booking_id, status, actor_id, note) values (v_id, 'PENDING_ASSIGNMENT', auth.uid(), 'Booking created');
  if public._setting_bool('auto_matching_enabled', false) then
    perform public._run_matching(v_id);
  else
    perform public._notify_admins('New booking awaiting assignment', v_ref, v_id);
  end if;
  perform public._notify(auth.uid(), 'Booking received', v_ref || ': we are finding a verified technician for you.', v_id);
  return jsonb_build_object('id', v_id, 'reference', v_ref, 'status', 'PENDING_ASSIGNMENT');
end $$;

create function public.cancel_booking(p_booking uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or (b.customer_id <> auth.uid() and not public.is_admin()) then raise exception 'Booking not found'; end if;
  if b.status not in ('PENDING_ASSIGNMENT','ASSIGNED') and not (public.is_admin() and b.status not in ('COMPLETED','CANCELLED')) then
    raise exception 'This booking can no longer be cancelled online. Please contact support.'; end if;
  update bookings set cancelled_at = now(), cancel_reason = left(p_reason, 500) where id = p_booking;
  update assignment_offers set status = 'SUPERSEDED', responded_at = now() where booking_id = p_booking and status = 'PENDING';
  perform public._set_status(p_booking, 'CANCELLED', p_reason);
  if b.technician_id is not null then perform public._notify(b.technician_id, 'Booking cancelled', b.reference, b.id); end if;
  perform public._notify_admins('Booking cancelled', b.reference, b.id);
end $$;

-- ---------- Offers ----------
create function public.my_offers() returns table (offer_id uuid, booking_id uuid, reference text, service_name text, locality text, scheduled_start timestamptz, description text, booking_type booking_type, quoted_price numeric, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.id, b.id, b.reference, s.name, b.address_snapshot->>'locality', b.scheduled_start, b.description, b.booking_type, b.quoted_price, o.expires_at
  from assignment_offers o join bookings b on b.id = o.booking_id join services s on s.id = b.service_id
  where o.technician_id = auth.uid() and o.status = 'PENDING' and o.expires_at > now() and b.status = 'PENDING_ASSIGNMENT'
  order by o.expires_at
$$;

create function public.respond_offer(p_offer uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o assignment_offers; b bookings;
begin
  select * into o from assignment_offers where id = p_offer and technician_id = auth.uid() for update;
  if not found then raise exception 'Offer not found'; end if;
  if o.status <> 'PENDING' then return jsonb_build_object('result', 'ALREADY_' || o.status); end if;
  select * into b from bookings where id = o.booking_id for update;   -- serialises simultaneous acceptance
  if o.expires_at <= now() then
    update assignment_offers set status = 'EXPIRED', responded_at = now() where id = o.id;
    if public._setting_bool('auto_matching_enabled', false) then perform public._run_matching(b.id); end if;
    return jsonb_build_object('result', 'EXPIRED');
  end if;
  if not p_accept then
    update assignment_offers set status = 'DECLINED', responded_at = now() where id = o.id;
    if public._setting_bool('auto_matching_enabled', false) then perform public._run_matching(b.id); end if;
    return jsonb_build_object('result', 'DECLINED');
  end if;
  if b.status <> 'PENDING_ASSIGNMENT' or b.technician_id is not null then
    update assignment_offers set status = 'SUPERSEDED', responded_at = now() where id = o.id;
    return jsonb_build_object('result', 'NO_LONGER_AVAILABLE');
  end if;
  if not exists (select 1 from public._eligible_technicians(b.category_id, b.area_id, b.scheduled_start, b.duration_minutes, b.id) e where e.technician_id = auth.uid()) then
    update assignment_offers set status = 'DECLINED', responded_at = now() where id = o.id;
    if public._setting_bool('auto_matching_enabled', false) then perform public._run_matching(b.id); end if;
    return jsonb_build_object('result', 'CONFLICT');
  end if;
  update bookings set technician_id = auth.uid(), assigned_at = now() where id = b.id;
  update assignment_offers set status = 'ACCEPTED', responded_at = now() where id = o.id;
  update assignment_offers set status = 'SUPERSEDED', responded_at = now() where booking_id = b.id and status = 'PENDING' and id <> o.id;
  perform public._set_status(b.id, 'ASSIGNED', 'Technician accepted');
  perform public._notify(b.customer_id, 'Technician assigned', b.reference || ': a verified technician has accepted your booking.', b.id);
  return jsonb_build_object('result', 'ACCEPTED');
end $$;

create function public.admin_assign(p_booking uuid, p_tech uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('PENDING_ASSIGNMENT','ASSIGNED') then raise exception 'Booking cannot be reassigned in status %', b.status; end if;
  if not exists (select 1 from technicians where user_id = p_tech and status = 'ACTIVE') then raise exception 'Technician is not ACTIVE'; end if;
  if not exists (select 1 from technician_skill_assessments where technician_id = p_tech and category_id = b.category_id and status = 'PASSED') then
    raise exception 'Technician has not passed assessment for this category'; end if;
  if b.technician_id is not null and b.technician_id <> p_tech then perform public._notify(b.technician_id, 'Booking reassigned', b.reference, b.id); end if;
  update assignment_offers set status = 'SUPERSEDED', responded_at = now() where booking_id = p_booking and status = 'PENDING';
  update bookings set technician_id = p_tech, assigned_at = now() where id = p_booking;
  perform public._set_status(p_booking, 'ASSIGNED', 'Assigned by admin');
  perform public._audit('ADMIN_ASSIGN', 'bookings', p_booking::text, jsonb_build_object('technician', p_tech));
  perform public._notify(p_tech, 'Job assigned', b.reference, b.id);
  perform public._notify(b.customer_id, 'Technician assigned', b.reference || ': a verified technician has been assigned.', b.id);
end $$;

-- ---------- Job progress ----------
create function public.job_action(p_booking uuid, p_action text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; est booking_estimates;
begin
  select * into b from bookings where id = p_booking and technician_id = auth.uid() for update;
  if not found then raise exception 'Job not found'; end if;
  if not exists (select 1 from technicians where user_id = auth.uid() and status = 'ACTIVE') then raise exception 'Technician account is not active'; end if;
  if p_action = 'arrive' then
    if b.status <> 'ASSIGNED' then raise exception 'Invalid status change'; end if;
    update bookings set arrived_at = now() where id = b.id;
    perform public._set_status(b.id, 'ARRIVED');
  elsif p_action = 'start' then
    if b.booking_type = 'FIXED_PRICE' and b.status = 'ARRIVED' then null;
    elsif b.booking_type = 'INSPECTION' and b.status = 'ESTIMATE_APPROVED' then null;   -- chargeable work needs an approved estimate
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
      -- Assumption: the approved estimate total is the full job value (inspection fee is adjusted within it).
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

-- ---------- Estimates ----------
create function public.submit_estimate(p_booking uuid, p_items jsonb, p_tax numeric, p_valid_hours int, p_notes text) returns uuid
language plpgsql security definer set search_path = public as $$
declare b bookings; v_ver int; v_id uuid; it jsonb; lab numeric := 0; mat numeric := 0; addl numeric := 0; v_total numeric;
begin
  select * into b from bookings where id = p_booking and technician_id = auth.uid() for update;
  if not found then raise exception 'Job not found'; end if;
  if b.booking_type <> 'INSPECTION' or b.status not in ('ARRIVED','ESTIMATE_PENDING') then raise exception 'An estimate cannot be submitted now'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Add at least one estimate item'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    if (it->>'amount')::numeric < 0 then raise exception 'Invalid amount'; end if;
    case it->>'kind' when 'LABOUR' then lab := lab + (it->>'amount')::numeric;
                     when 'MATERIAL' then mat := mat + (it->>'amount')::numeric;
                     when 'ADDITIONAL' then addl := addl + (it->>'amount')::numeric;
                     else raise exception 'Invalid item kind'; end case;
  end loop;
  v_total := lab + mat + addl + coalesce(p_tax, 0);
  if v_total <= 0 then raise exception 'Estimate total must be positive'; end if;
  update booking_estimates set status = 'SUPERSEDED' where booking_id = p_booking and status = 'PENDING';
  select coalesce(max(version), 0) + 1 into v_ver from booking_estimates where booking_id = p_booking;
  insert into booking_estimates (booking_id, version, labour, materials, additional, tax, total, valid_until, notes, created_by)
  values (p_booking, v_ver, lab, mat, addl, coalesce(p_tax,0), v_total, now() + make_interval(hours => coalesce(p_valid_hours, 48)), p_notes, auth.uid())
  returning id into v_id;
  insert into estimate_items (estimate_id, kind, description, amount)
  select v_id, x->>'kind', x->>'description', (x->>'amount')::numeric from jsonb_array_elements(p_items) x;
  perform public._set_status(p_booking, 'ESTIMATE_PENDING', 'Estimate v' || v_ver);
  perform public._notify(b.customer_id, 'Estimate ready', b.reference || ': please review and approve or reject.', b.id);
  return v_id;
end $$;

create function public.decide_estimate(p_estimate uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare e booking_estimates; b bookings;
begin
  select * into e from booking_estimates where id = p_estimate for update;
  if not found then raise exception 'Estimate not found'; end if;
  select * into b from bookings where id = e.booking_id for update;
  if b.customer_id <> auth.uid() then raise exception 'Estimate not found'; end if;
  if e.status <> 'PENDING' then raise exception 'This estimate is no longer pending'; end if;
  if e.valid_until < now() then
    update booking_estimates set status = 'EXPIRED' where id = e.id;
    raise exception 'This estimate has expired. Ask the technician for a new one.';  -- note: rolls back; expiry is re-evaluated on read
  end if;
  update booking_estimates set status = case when p_approve then 'APPROVED'::estimate_status else 'REJECTED'::estimate_status end, decided_at = now() where id = e.id;
  insert into estimate_approvals (estimate_id, decided_by, decision) values (e.id, auth.uid(), case when p_approve then 'APPROVED' else 'REJECTED' end);
  if p_approve then
    perform public._set_status(b.id, 'ESTIMATE_APPROVED', 'Estimate v' || e.version || ' approved');
  else
    perform public._set_status(b.id, 'ARRIVED', 'Estimate v' || e.version || ' rejected');
  end if;
  perform public._notify(b.technician_id, case when p_approve then 'Estimate approved' else 'Estimate rejected' end, b.reference, b.id);
end $$;

-- ---------- Payments & commission ----------
create function public.record_payment(p_booking uuid, p_method payment_method, p_amount numeric, p_txn text) returns uuid
language plpgsql security definer set search_path = public as $$
declare b bookings; v_id uuid;
begin
  select * into b from bookings where id = p_booking for update;
  if not found or (b.technician_id is distinct from auth.uid() and not public.is_admin()) then raise exception 'Booking not found'; end if;
  if b.status <> 'COMPLETED' or b.final_amount is null then raise exception 'Payment can only be recorded for completed jobs'; end if;
  if p_amount <> b.final_amount then raise exception 'Amount must equal the job total (%)', b.final_amount; end if;
  if p_method = 'UPI' and coalesce(trim(p_txn),'') = '' then raise exception 'UPI transaction reference required'; end if;
  begin
    insert into payments (booking_id, customer_id, technician_id, amount, method, txn_reference, recorded_by)
    values (b.id, b.customer_id, b.technician_id, p_amount, p_method, nullif(trim(p_txn),''), auth.uid()) returning id into v_id;
  exception when unique_violation then
    raise exception 'A payment is already recorded for this booking, or this UPI reference was already used';
  end;
  perform public._notify_admins('Payment awaiting verification', b.reference, b.id);
  return v_id;
end $$;

-- Admin verifies the payment against the real UPI statement / cash handover. Only then is commission created.
create function public.verify_payment(p_payment uuid, p_approve boolean, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
declare p payments; b bookings; r commission_rules; v_comm numeric;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into p from payments where id = p_payment for update;
  if not found then raise exception 'Payment not found'; end if;
  if p.status <> 'PENDING_VERIFICATION' then raise exception 'Payment already processed'; end if;
  if not p_approve then
    update payments set status = 'REJECTED', confirmed_by = auth.uid(), verified_at = now(), verification_notes = p_notes where id = p.id;
    return;
  end if;
  select * into r from commission_rules where active;
  if not found then raise exception 'Commission rate is not configured. Set it in Settings first.'; end if;
  select * into b from bookings where id = p.booking_id;
  v_comm := round(b.final_subtotal * r.rate_percent / 100, 2);   -- commission is on the pre-tax amount
  update payments set status = 'VERIFIED', confirmed_by = auth.uid(), verified_at = now(), verification_notes = p_notes where id = p.id;
  insert into technician_commissions (booking_id, payment_id, technician_id, rate_percent, base_amount, commission_amount, technician_share, collected_by)
  values (b.id, p.id, p.technician_id, r.rate_percent, b.final_subtotal, v_comm, p.amount - v_comm, case p.method when 'CASH' then 'TECHNICIAN' else 'PLATFORM' end);
  perform public._notify(p.customer_id, 'Payment confirmed', b.reference, b.id);
end $$;

create function public.create_settlement(p_tech uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_comm numeric; v_net numeric;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select coalesce(sum(commission_amount),0), coalesce(sum(case collected_by when 'PLATFORM' then technician_share else -commission_amount end),0)
    into v_comm, v_net from technician_commissions where technician_id = p_tech and settlement_id is null;
  if not exists (select 1 from technician_commissions where technician_id = p_tech and settlement_id is null) then raise exception 'Nothing to settle'; end if;
  insert into settlements (technician_id, total_commission, net_amount, created_by) values (p_tech, v_comm, v_net, auth.uid()) returning id into v_id;
  update technician_commissions set settlement_id = v_id where technician_id = p_tech and settlement_id is null;
  perform public._audit('CREATE_SETTLEMENT', 'settlements', v_id::text, jsonb_build_object('net', v_net));
  return v_id;
end $$;

create function public.settle(p_settlement uuid, p_reference text) returns void
language plpgsql security definer set search_path = public as $$
declare s settlements;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update settlements set status = 'SETTLED', reference = p_reference, settled_at = now() where id = p_settlement and status = 'PENDING' returning * into s;
  if not found then raise exception 'Settlement not found or already settled'; end if;
  perform public._audit('SETTLE', 'settlements', p_settlement::text, jsonb_build_object('reference', p_reference));
  perform public._notify(s.technician_id, 'Settlement completed', 'Net amount ₹' || s.net_amount);
end $$;

-- ---------- Reviews ----------
create function public.create_review(p_booking uuid, p_rating int, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking and customer_id = auth.uid();
  if not found then raise exception 'Booking not found'; end if;
  if b.status <> 'COMPLETED' or b.technician_id is null then raise exception 'Only completed jobs can be reviewed'; end if;
  begin
    insert into reviews (booking_id, customer_id, technician_id, rating, comment) values (b.id, auth.uid(), b.technician_id, p_rating, left(p_comment, 1000));
  exception when unique_violation then raise exception 'You have already reviewed this booking'; end;
end $$;

-- ---------- Support ----------
create function public.create_ticket(p_kind text, p_category text, p_subject text, p_body text, p_booking uuid, p_attachments text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Login required'; end if;
  if p_booking is not null and not exists (select 1 from bookings where id = p_booking and (customer_id = auth.uid() or technician_id = auth.uid())) then
    raise exception 'Booking not found'; end if;
  if exists (select 1 from unnest(coalesce(p_attachments,'{}')) x where x not like auth.uid()::text || '/%') then raise exception 'Invalid attachment path'; end if;
  insert into support_tickets (user_id, booking_id, kind, category, subject, body, attachment_paths)
  values (auth.uid(), p_booking, case when p_kind = 'COMPLAINT' then 'COMPLAINT' else 'TICKET' end, coalesce(p_category,'GENERAL'), p_subject, p_body, coalesce(p_attachments,'{}'))
  returning id into v_id;
  perform public._notify_admins('New ' || lower(p_kind), p_subject, p_booking);
  return v_id;
end $$;

create function public.post_ticket_message(p_ticket uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare t support_tickets; staff boolean := public.is_admin();
begin
  select * into t from support_tickets where id = p_ticket;
  if not found or (t.user_id <> auth.uid() and not staff) then raise exception 'Ticket not found'; end if;
  if t.status in ('CLOSED') then raise exception 'Ticket is closed'; end if;
  insert into ticket_messages (ticket_id, author_id, is_staff, body) values (p_ticket, auth.uid(), staff, p_body);
  if staff then
    update support_tickets set status = case when status = 'OPEN' then 'IN_PROGRESS' else status end where id = p_ticket;
    perform public._notify(t.user_id, 'Support replied', t.subject);
  else
    perform public._notify_admins('Customer replied on ticket', t.subject);
  end if;
end $$;

create function public.admin_update_ticket(p_ticket uuid, p_status ticket_status, p_resolution text, p_assigned_to uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t support_tickets;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update support_tickets set status = p_status, resolution = p_resolution, assigned_to = p_assigned_to,
    resolved_at = case when p_status in ('RESOLVED','CLOSED') then coalesce(resolved_at, now()) else null end
  where id = p_ticket returning * into t;
  if not found then raise exception 'Ticket not found'; end if;
  if p_status in ('RESOLVED','CLOSED') then perform public._notify(t.user_id, 'Your ticket was ' || lower(p_status::text), t.subject); end if;
  perform public._audit('UPDATE_TICKET', 'support_tickets', p_ticket::text, jsonb_build_object('status', p_status));
end $$;

-- ---------- Safe read helpers ----------
create function public.booking_technician(p_booking uuid) returns table (name text, phone text, avg_rating numeric, review_count int)
language sql stable security definer set search_path = public as $$
  select p.full_name, p.phone, r.avg_rating, r.review_count
  from bookings b join profiles p on p.id = b.technician_id left join technician_ratings r on r.technician_id = b.technician_id
  where b.id = p_booking and b.customer_id = auth.uid() and b.technician_id is not null
$$;
create function public.job_customer_contact(p_booking uuid) returns table (name text, phone text)
language sql stable security definer set search_path = public as $$
  select p.full_name, p.phone from bookings b join profiles p on p.id = b.customer_id
  where b.id = p_booking and b.technician_id = auth.uid() and b.status <> 'CANCELLED'
$$;

create function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'customers', (select count(*) from user_roles where role = 'CUSTOMER'),
    'technicians_active', (select count(*) from technicians where status = 'ACTIVE'),
    'technicians_pending', (select count(*) from technicians where status in ('APPLICATION_SUBMITTED','UNDER_VERIFICATION')),
    'bookings_total', (select count(*) from bookings),
    'bookings_pending', (select count(*) from bookings where status = 'PENDING_ASSIGNMENT'),
    'bookings_in_progress', (select count(*) from bookings where status in ('ASSIGNED','ARRIVED','ESTIMATE_PENDING','ESTIMATE_APPROVED','IN_PROGRESS')),
    'bookings_completed', (select count(*) from bookings where status = 'COMPLETED'),
    'payments_to_verify', (select count(*) from payments where status = 'PENDING_VERIFICATION'),
    'open_tickets', (select count(*) from support_tickets where status in ('OPEN','IN_PROGRESS')),
    'revenue_verified', (select coalesce(sum(amount),0) from payments where status = 'VERIFIED'),
    'commission_total', (select coalesce(sum(commission_amount),0) from technician_commissions));
end $$;

-- ---------- Row Level Security ----------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- identity
create policy profiles_self_select on profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_self_update on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy roles_self_select on user_roles for select using (user_id = auth.uid() or public.is_admin());   -- no write policies: roles only change via SQL/service role

-- settings / audit / notifications
create policy settings_public_read on system_settings for select using (is_public or public.is_admin());
create policy settings_admin_write on system_settings for all using (public.is_admin()) with check (public.is_admin());
create policy audit_admin_read on audit_logs for select using (public.is_admin());
create policy notif_own_select on notifications for select using (user_id = auth.uid());
create policy notif_own_update on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- catalogue (public read of active items; admin full control)
create policy cities_read on cities for select using (enabled or public.is_admin());
create policy cities_admin on cities for all using (public.is_admin()) with check (public.is_admin());
create policy areas_read on service_areas for select using (enabled or public.is_admin());
create policy areas_admin on service_areas for all using (public.is_admin()) with check (public.is_admin());
create policy cats_read on service_categories for select using (active or public.is_admin());
create policy cats_admin on service_categories for all using (public.is_admin()) with check (public.is_admin());
create policy services_read on services for select using (active or public.is_admin());
create policy services_admin on services for all using (public.is_admin()) with check (public.is_admin());
create policy sac_read on service_area_categories for select using (true);
create policy sac_admin on service_area_categories for all using (public.is_admin()) with check (public.is_admin());

create policy addr_own on customer_addresses for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy addr_admin on customer_addresses for select using (public.is_admin());

-- technicians
create policy tech_self_select on technicians for select using (user_id = auth.uid() or public.is_admin());
create policy tech_self_update on technicians for update using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
create policy tskills_own on technician_skills for all using (technician_id = auth.uid() or public.is_admin()) with check (technician_id = auth.uid() or public.is_admin());
create policy tareas_own on technician_service_areas for all using (technician_id = auth.uid() or public.is_admin()) with check (technician_id = auth.uid() or public.is_admin());
create policy tavail_own on technician_availability for all using (technician_id = auth.uid() or public.is_admin()) with check (technician_id = auth.uid() or public.is_admin());
create policy tdocs_select on technician_documents for select using (technician_id = auth.uid() or public.is_admin());
create policy tdocs_insert on technician_documents for insert with check (technician_id = auth.uid() and status = 'PENDING' and reviewed_by is null);
create policy tdocs_delete on technician_documents for delete using (technician_id = auth.uid() and status = 'PENDING');
create policy tdocs_admin_update on technician_documents for update using (public.is_admin()) with check (public.is_admin());
create policy trefs_select on technician_references for select using (technician_id = auth.uid() or public.is_admin());
create policy trefs_insert on technician_references for insert with check (technician_id = auth.uid() and status = 'PENDING');
create policy trefs_admin_update on technician_references for update using (public.is_admin()) with check (public.is_admin());
create policy tassess_select on technician_skill_assessments for select using (technician_id = auth.uid() or public.is_admin());
create policy tassess_admin_update on technician_skill_assessments for update using (public.is_admin()) with check (public.is_admin());

-- bookings: read-only from the client; all writes are RPCs
create policy bookings_select on bookings for select using (customer_id = auth.uid() or technician_id = auth.uid() or public.is_admin());
create policy history_select on booking_status_history for select using (exists (select 1 from bookings b where b.id = booking_id and (b.customer_id = auth.uid() or b.technician_id = auth.uid() or public.is_admin())));
create policy offers_select on assignment_offers for select using (technician_id = auth.uid() or public.is_admin());
create policy est_select on booking_estimates for select using (exists (select 1 from bookings b where b.id = booking_id and (b.customer_id = auth.uid() or b.technician_id = auth.uid() or public.is_admin())));
create policy estitems_select on estimate_items for select using (exists (select 1 from booking_estimates e join bookings b on b.id = e.booking_id where e.id = estimate_id and (b.customer_id = auth.uid() or b.technician_id = auth.uid() or public.is_admin())));
create policy estappr_select on estimate_approvals for select using (public.is_admin());

-- money
create policy comm_rules_admin on commission_rules for all using (public.is_admin()) with check (public.is_admin());
create policy payments_select on payments for select using (customer_id = auth.uid() or technician_id = auth.uid() or public.is_admin());
create policy commissions_select on technician_commissions for select using (technician_id = auth.uid() or public.is_admin());
create policy settlements_select on settlements for select using (technician_id = auth.uid() or public.is_admin());

-- support & reviews
create policy tickets_select on support_tickets for select using (user_id = auth.uid() or public.is_admin());
create policy ticket_msgs_select on ticket_messages for select using (exists (select 1 from support_tickets t where t.id = ticket_id and (t.user_id = auth.uid() or public.is_admin())));
create policy reviews_select on reviews for select using (customer_id = auth.uid() or technician_id = auth.uid() or public.is_admin());
create policy reviews_admin_update on reviews for update using (public.is_admin()) with check (public.is_admin());

-- growth
create policy refcodes_own on referral_codes for select using (user_id = auth.uid() or public.is_admin());
create policy refred_select on referral_redemptions for select using (referrer_id = auth.uid() or public.is_admin());
create policy analytics_insert on analytics_events for insert with check (true);
create policy analytics_admin_select on analytics_events for select using (public.is_admin());

-- ---------- Privileges ----------
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_admin(), public.has_role(app_role) to anon, authenticated;
grant execute on function public.available_technician_count(uuid, uuid, timestamptz) to anon, authenticated;
grant execute on function
  public.apply_as_technician(text,text,text,int), public.admin_update_technician(uuid,technician_status,boolean,text),
  public.admin_run_matching(uuid), public.expire_offers(),
  public.create_booking(uuid,uuid,timestamptz,text,text[]), public.cancel_booking(uuid,text),
  public.my_offers(), public.respond_offer(uuid,boolean), public.admin_assign(uuid,uuid),
  public.job_action(uuid,text), public.submit_estimate(uuid,jsonb,numeric,int,text), public.decide_estimate(uuid,boolean),
  public.record_payment(uuid,payment_method,numeric,text), public.verify_payment(uuid,boolean,text),
  public.create_settlement(uuid), public.settle(uuid,text), public.create_review(uuid,int,text),
  public.create_ticket(text,text,text,text,uuid,text[]), public.post_ticket_message(uuid,text),
  public.admin_update_ticket(uuid,ticket_status,text,uuid), public.booking_technician(uuid),
  public.job_customer_contact(uuid), public.admin_dashboard()
  to authenticated;
revoke all on public.audit_logs from anon;
grant select on public.technician_ratings to authenticated;
-- notifications: users may only flip read_at
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
-- unauthenticated visitors may read only the public catalogue/settings and write analytics
revoke all on all tables in schema public from anon;
grant select on public.cities, public.service_areas, public.service_categories, public.services, public.service_area_categories, public.system_settings to anon;
grant insert on public.analytics_events to anon;
