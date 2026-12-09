-- End-to-end database tests. Runs real RLS (set role authenticated/anon) against the migrations.
-- Output: NOTICE lines "PASS - ..." / "FAIL - ...". The script fails at the end if any test failed.
create schema t;
grant usage on schema t to public;
create table t.results (name text, ok boolean, detail text);
grant all on t.results to public;

create function t.ok(_name text, _cond boolean) returns void language plpgsql as $$
begin insert into t.results values (_name, coalesce(_cond,false), null); raise notice '% - %', case when coalesce(_cond,false) then 'PASS' else 'FAIL' end, _name; end $$;
create function t.err(_name text, _sql text, _pattern text) returns void language plpgsql as $$
begin
  begin execute _sql; insert into t.results values (_name, false, 'no error raised'); raise notice 'FAIL - % (no error raised)', _name; return;
  exception when others then
    if sqlerrm ilike '%' || _pattern || '%' then insert into t.results values (_name, true, sqlerrm); raise notice 'PASS - % [%]', _name, sqlerrm;
    else insert into t.results values (_name, false, sqlerrm); raise notice 'FAIL - % (got: %)', _name, sqlerrm; end if;
  end;
end $$;
create function t.as_(u uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u::text,''), false); execute 'reset role'; execute 'set role authenticated'; end $$;
create function t.anon() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', false); execute 'reset role'; execute 'set role anon'; end $$;
create function t.su() returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', '', false); execute 'reset role'; end $$;

do $$
declare
  v_code text; i int;
  adm uuid := '00000000-0000-0000-0000-0000000000a1';
  c1 uuid := '00000000-0000-0000-0000-0000000000c1';
  c2 uuid := '00000000-0000-0000-0000-0000000000c2';
  t1 uuid := '00000000-0000-0000-0000-0000000000b1';
  t2 uuid := '00000000-0000-0000-0000-0000000000b2';
  t3 uuid := '00000000-0000-0000-0000-0000000000b3';
  cat_plumb uuid; cat_elec uuid; svc_fixed uuid; svc_insp uuid; area_adyar uuid; area_velachery uuid;
  addr1 uuid; addr2 uuid; addr_off uuid; slot timestamptz; slot2 timestamptz; slot3 timestamptz;
  bk jsonb; bk1 uuid; bk2 uuid; bk3 uuid; off uuid; off_tech uuid; other_tech uuid; n int; r jsonb;
  pay uuid; est uuid; v_final numeric; doc uuid; v_ref uuid;
begin
  perform t.su();
  insert into auth.users (id, email, raw_user_meta_data) values
    (adm,'admin@test', '{"full_name":"Admin"}'), (c1,'c1@test','{"full_name":"Cust One","role":"ADMIN"}'), (c2,'c2@test','{"full_name":"Cust Two"}'),
    (t1,'t1@test','{"full_name":"Tech One"}'), (t2,'t2@test','{"full_name":"Tech Two"}'), (t3,'t3@test','{"full_name":"Tech Three"}');
  insert into user_roles (user_id, role) values (adm, 'ADMIN');
  perform t.ok('signup creates CUSTOMER role only (metadata role ignored)', (select array_agg(role::text) from user_roles where user_id = c1) = array['CUSTOMER']);

  select id into cat_plumb from service_categories where slug = 'plumbing';
  select id into cat_elec from service_categories where slug = 'electrical';
  select id into area_adyar from service_areas where locality = 'Adyar';
  select id into area_velachery from service_areas where locality = 'Velachery';

  -- ===== Security: privilege escalation =====
  perform t.as_(c1);
  perform t.err('customer cannot self-promote to ADMIN', format('insert into user_roles(user_id, role) values (%L, ''ADMIN'')', c1), 'row-level security');
  perform t.err('customer cannot call admin_dashboard', 'select admin_dashboard()', 'Admins only');
  update services set active = true; get diagnostics n = row_count; perform t.ok('customer cannot edit services (0 rows affected)', n = 0);
  select count(*) into n from services; perform t.ok('customer sees no inactive services', n = 0);
  perform t.err('customer cannot insert bookings directly', format('insert into bookings (reference,customer_id,service_id,category_id,area_id,address_snapshot,booking_type,scheduled_start,duration_minutes,quoted_price) values (''X'',%L,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),''{}'',''FIXED_PRICE'',now(),60,1)', c1), 'row-level security');

  -- anonymous
  perform t.anon();
  perform t.err('anon cannot read bookings', 'select * from bookings', 'permission denied');
  perform t.err('anon cannot read profiles', 'select * from profiles', 'permission denied');
  perform t.err('anon cannot read audit logs', 'select * from audit_logs', 'permission denied');
  perform t.err('anon cannot create booking', 'select create_booking(gen_random_uuid(), gen_random_uuid(), now(), null, null)', 'permission denied');

  -- ===== Admin configures catalogue =====
  perform t.as_(adm);
  update service_categories set active = true where slug in ('plumbing','electrical');
  update service_areas set enabled = true where locality = 'Adyar';
  insert into service_area_categories (area_id, category_id) values (area_adyar, cat_plumb), (area_adyar, cat_elec);
  update services set booking_type = 'FIXED_PRICE', price = 500, active = true where slug = 'tap-repair';
  perform t.err('cannot activate a service without a price', 'update services set active = true where slug = ''pipe-leakage''', 'services_active_needs_price');
  update services set inspection_fee = 200, active = true where slug = 'pipe-leakage';
  select id into svc_fixed from services where slug = 'tap-repair';
  select id into svc_insp from services where slug = 'pipe-leakage';
  perform t.ok('audit log records admin changes', (select count(*) from audit_logs where entity = 'services') > 0);

  perform t.anon();
  select count(*) into n from services; perform t.ok('anon sees only active services (2)', n = 2);
  select count(*) into n from service_areas; perform t.ok('anon sees only enabled areas (1)', n = 1);

  -- ===== Technician onboarding & verification =====
  foreach off_tech in array array[t1, t2, t3] loop
    perform t.as_(off_tech);
    perform apply_as_technician('Tech ' || right(off_tech::text, 2), '9876543210', 'Plumber', 5);
    insert into technician_skills values (off_tech, cat_plumb);
    insert into technician_service_areas values (off_tech, area_adyar);
    for i in 0..6 loop insert into technician_availability (technician_id, weekday, start_time, end_time) values (off_tech, i, '06:00', '21:00'); end loop;
    insert into technician_documents (technician_id, doc_type, storage_path) values (off_tech, 'IDENTITY', off_tech::text || '/id.pdf');
    insert into technician_references (technician_id, name, phone) values (off_tech, 'Ref', '9123456780');
  end loop;
  perform t.as_(t3);
  perform t.err('technician cannot self-activate', 'update technicians set status = ''ACTIVE''', 'Not allowed');
  perform t.err('technician cannot mark own doc approved', format('insert into technician_documents (technician_id, doc_type, storage_path, status) values (%L,''IDENTITY'',''x/y'',''APPROVED'')', t3), 'row-level security');
  perform t.err('technician cannot grant themselves ADMIN', format('insert into user_roles(user_id, role) values (%L, ''ADMIN'')', t3), 'row-level security');

  perform t.as_(adm);
  perform t.err('admin cannot activate unverified technician', format('select admin_update_technician(%L, ''ACTIVE'', false, null)', t1), 'Phone not verified');
  foreach off_tech in array array[t1, t2] loop
    update technician_documents set status = 'APPROVED', reviewed_by = adm, reviewed_at = now() where technician_id = off_tech;
    update technician_references set status = 'VERIFIED', verified_by = adm, verified_at = now() where technician_id = off_tech;
    update technician_skill_assessments set status = 'PASSED', score = 80, assessed_by = adm, assessed_at = now() where technician_id = off_tech and category_id = cat_plumb;
    perform admin_update_technician(off_tech, 'ACTIVE', true, null);
  end loop;
  perform t.ok('t1 and t2 are ACTIVE', (select count(*) from technicians where status = 'ACTIVE') = 2);
  perform t.ok('t3 remains unverified', (select status from technicians where user_id = t3) = 'APPLICATION_SUBMITTED');
  perform t.err('admin cannot activate t3 (incomplete verification)', format('select admin_update_technician(%L, ''ACTIVE'', true, null)', t3), 'Identity document not approved');

  -- ===== Public aggregate stats (real counts only) =====
  perform t.anon();
  r := public_stats();
  perform t.ok('public_stats: real counts (2 active technicians, 1 open locality, 2 live services)', (r->>'technicians_active')::int = 2 and (r->>'localities_open')::int = 1 and (r->>'services_live')::int = 2 and (r->>'localities_total')::int = 10);
  select count(*) into n from public_coverage(); perform t.ok('public_coverage lists all 10 localities with open flags', n = 10 and (select count(*) from public_coverage() where enabled) = 1);

  -- ===== Document privacy =====
  perform t.su();
  insert into storage.objects (bucket_id, name, owner) values ('technician-docs', t1::text || '/id.pdf', t1);
  perform t.as_(t2);
  select count(*) into n from technician_documents where technician_id = t1; perform t.ok('technician cannot read another technician''s documents (table)', n = 0);
  select count(*) into n from storage.objects where bucket_id = 'technician-docs'; perform t.ok('technician cannot read another technician''s files (storage)', n = 0);
  perform t.as_(c1);
  select count(*) into n from storage.objects; perform t.ok('customer cannot read technician files', n = 0);
  perform t.as_(t1);
  select count(*) into n from storage.objects; perform t.ok('technician reads own file', n = 1);
  perform t.as_(adm);
  select count(*) into n from storage.objects; perform t.ok('admin can review technician files', n = 1);
  perform t.as_(t2);
  perform t.err('technician cannot upload into another user''s folder', format('insert into storage.objects (bucket_id, name, owner) values (''technician-docs'', ''%s/evil.pdf'', %L)', t1, t2), 'row-level security');

  -- ===== Customer bookings =====
  perform t.as_(c1);
  insert into customer_addresses (user_id, label, line1, area_id) values (c1, 'Home', '12 Test Street', area_adyar) returning id into addr1;
  insert into customer_addresses (user_id, label, line1, area_id) values (c1, 'Office', '5 Off Street', area_velachery) returning id into addr_off;
  perform t.err('customer cannot save address for another user', format('insert into customer_addresses (user_id, line1, area_id) values (%L, ''abc'', %L)', c2, area_adyar), 'row-level security');
  slot := (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '1 day 10 hours') at time zone 'Asia/Kolkata';
  slot2 := slot + interval '1 day';
  slot3 := slot + interval '2 days';

  perform t.err('booking in inactive area is rejected', format('select create_booking(%L,%L,%L,null,null)', svc_fixed, addr_off, slot), 'do not serve');
  perform t.err('booking in the past/too soon is rejected', format('select create_booking(%L,%L,%L,null,null)', svc_fixed, addr1, now()), 'later time slot');
  perform t.err('inspection requires a problem description', format('select create_booking(%L,%L,%L,''short'',null)', svc_insp, addr1, slot), 'describe the problem');
  perform t.err('photos must be in the user''s own folder', format('select create_booking(%L,%L,%L,null,array[%L])', svc_fixed, addr1, slot, c2::text || '/x.jpg'), 'Invalid photo path');

  -- matching disabled (default): honest admin queue
  bk := create_booking(svc_fixed, addr1, slot, 'Leaking tap in kitchen', null); bk1 := (bk->>'id')::uuid;
  perform t.ok('booking saved with reference + PENDING_ASSIGNMENT', bk->>'reference' like 'NF-%' and bk->>'status' = 'PENDING_ASSIGNMENT');
  perform t.err('duplicate booking is blocked', format('select create_booking(%L,%L,%L,''Leaking tap in kitchen'',null)', svc_fixed, addr1, slot), 'already have');
  select count(*) into n from assignment_offers where booking_id = bk1; perform t.ok('no offers while auto-matching is disabled', n = 0);
  perform t.ok('booking price is server-side snapshot (500)', (select quoted_price from bookings where id = bk1) = 500);
  perform t.ok('availability count = 2 verified technicians', available_technician_count(svc_fixed, area_adyar, slot) = 2);

  perform t.as_(c2);
  select count(*) into n from bookings; perform t.ok('customer 2 cannot see customer 1 bookings', n = 0);
  perform t.err('customer 2 cannot cancel customer 1 booking', format('select cancel_booking(%L,''x'')', bk1), 'Booking not found');

  -- ===== Automatic matching =====
  perform t.as_(adm);
  update system_settings set value = 'true' where key = 'auto_matching_enabled';
  off := admin_run_matching(bk1);
  perform t.ok('admin-triggered matching creates exactly one offer', off is not null and (select count(*) from assignment_offers where booking_id = bk1) = 1);
  select technician_id into off_tech from assignment_offers where id = off;
  other_tech := case when off_tech = t1 then t2 else t1 end;
  perform t.ok('re-running matching does not create a second live offer', admin_run_matching(bk1) is null);
  perform t.su();
  perform t.err('only one pending offer can exist per booking', format('insert into assignment_offers (booking_id, technician_id, score, expires_at) values (%L,%L,1,now()+interval ''1 hour'')', bk1, other_tech), 'one_pending_offer_per_booking');
  perform t.as_(other_tech);
  perform t.err('technician cannot respond to someone else''s offer', format('select respond_offer(%L,true)', off), 'Offer not found');
  perform t.as_(off_tech);
  select count(*) into n from my_offers(); perform t.ok('technician sees pending offer without street address', n = 1);
  r := respond_offer(off, true);
  perform t.ok('technician accepts -> ACCEPTED', r->>'result' = 'ACCEPTED');
  r := respond_offer(off, true);
  perform t.ok('second accept is idempotent (no duplicate assignment)', r->>'result' = 'ALREADY_ACCEPTED');
  perform t.su();
  perform t.ok('booking ASSIGNED to accepting technician', (select status::text || technician_id::text from bookings where id = bk1) = 'ASSIGNED' || off_tech::text);
  perform t.ok('customer notified of assignment', (select count(*) from notifications where user_id = c1 and title = 'Technician assigned') = 1);

  -- decline -> next technician -> decline -> back to admin queue
  perform t.as_(c2);
  insert into customer_addresses (user_id, line1, area_id) values (c2, '9 Second Road', area_adyar) returning id into addr2;
  bk := create_booking(svc_fixed, addr2, slot2, null, null); bk2 := (bk->>'id')::uuid;
  perform t.su();
  select technician_id, id into off_tech, off from assignment_offers where booking_id = bk2 and status = 'PENDING';
  perform t.ok('auto-matching created offer at booking time', off is not null);
  perform t.as_(off_tech); r := respond_offer(off, false);
  perform t.ok('decline recorded', r->>'result' = 'DECLINED');
  perform t.su();
  select technician_id, id into other_tech, off from assignment_offers where booking_id = bk2 and status = 'PENDING';
  perform t.ok('declined offer moved to next eligible technician', other_tech is not null and other_tech <> off_tech);
  perform t.as_(other_tech); r := respond_offer(off, false);
  perform t.su();
  perform t.ok('no technicians left -> booking stays PENDING_ASSIGNMENT', (select status from bookings where id = bk2) = 'PENDING_ASSIGNMENT' and (select count(*) from assignment_offers where booking_id = bk2 and status = 'PENDING') = 0);
  perform t.ok('admin notified of unmatched booking', (select count(*) from notifications where user_id = adm and title = 'Booking needs manual assignment') >= 1);
  perform t.as_(adm);
  perform t.err('admin cannot assign an unverified technician', format('select admin_assign(%L,%L)', bk2, t3), 'not ACTIVE');
  perform admin_assign(bk2, t2);
  perform t.ok('admin manual override assigns', (select technician_id from bookings where id = bk2) = t2);

  -- expired offer
  perform t.as_(c1);
  bk := create_booking(svc_fixed, addr1, slot3, null, null); bk3 := (bk->>'id')::uuid;
  perform t.su();
  select technician_id, id into off_tech, off from assignment_offers where booking_id = bk3 and status = 'PENDING';
  update assignment_offers set expires_at = now() - interval '1 minute' where id = off;
  perform t.as_(off_tech); r := respond_offer(off, true);
  perform t.ok('accepting an expired offer is refused', r->>'result' = 'EXPIRED');
  perform t.su();
  perform t.ok('expired offer re-offered to another technician', (select count(*) from assignment_offers where booking_id = bk3 and status = 'PENDING') = 1);
  perform t.as_(c1); perform cancel_booking(bk3, 'changed mind');
  perform t.ok('customer can cancel before work starts', (select status from bookings where id = bk3) = 'CANCELLED');
  perform t.su();
  perform t.ok('cancel supersedes live offers', (select count(*) from assignment_offers where booking_id = bk3 and status = 'PENDING') = 0);

  -- ===== Job progress (fixed price) + payments + commission =====
  select technician_id into off_tech from bookings where id = bk1;
  other_tech := case when off_tech = t1 then t2 else t1 end;
  perform t.as_(off_tech);
  perform t.err('cannot start before arriving', format('select job_action(%L,''start'')', bk1), 'Cannot start');
  perform t.as_(other_tech);
  perform t.err('other technician cannot act on the job', format('select job_action(%L,''arrive'')', bk1), 'Job not found');
  select count(*) into n from bookings where id = bk1; perform t.ok('other technician cannot see the job', n = 0);
  perform t.as_(off_tech);
  perform t.err('arrival cannot bypass the customer code', format('select job_action(%L,''arrive'')', bk1), 'arrival code');
  perform t.su(); select code into v_code from booking_codes where booking_id = bk1;
  perform t.as_(off_tech);
  perform t.ok('wrong arrival code is rejected', verify_arrival(bk1, case when v_code = '0000' then '1111' else '0000' end) = 'WRONG');
  perform t.ok('technician cannot read arrival codes (RLS)', (select count(*) from booking_codes) = 0);
  perform t.ok('correct arrival code is accepted', verify_arrival(bk1, v_code) = 'OK');
  perform job_action(bk1, 'start'); perform job_action(bk1, 'complete');
  perform t.su();
  perform t.ok('fixed-price job completes at configured price', (select final_amount from bookings where id = bk1) = 500);
  perform t.as_(off_tech);
  perform t.err('payment amount must match job total', format('select record_payment(%L,''CASH'',400,null)', bk1), 'Amount must equal');
  perform t.err('UPI requires a transaction reference', format('select record_payment(%L,''UPI'',500,null)', bk1), 'reference required');
  pay := record_payment(bk1, 'CASH', 500, null);
  perform t.err('duplicate payment for a booking is blocked', format('select record_payment(%L,''CASH'',500,null)', bk1), 'already recorded');
  perform t.as_(c1);
  select count(*) into n from payments; perform t.ok('customer sees own payment record', n = 1);
  perform t.err('customer cannot verify payments', format('select verify_payment(%L,true,null)', pay), 'Admins only');
  perform t.as_(adm);
  perform t.err('verification blocked until commission rate configured', format('select verify_payment(%L,true,null)', pay), 'not configured');
  insert into commission_rules (rate_percent, active, created_by) values (15, true, adm);
  perform verify_payment(pay, true, 'cash handed over');
  perform t.ok('commission = 15% of 500 = 75, technician share 425', (select commission_amount::text || '/' || technician_share::text from technician_commissions where booking_id = bk1) = '75.00/425.00');
  perform t.err('payment cannot be verified twice', format('select verify_payment(%L,true,null)', pay), 'already processed');
  perform t.ok('exactly one commission record for the booking', (select count(*) from technician_commissions where booking_id = bk1) = 1);
  perform t.su();
  perform t.err('duplicate commission blocked at DB level', format('insert into technician_commissions (booking_id,payment_id,technician_id,rate_percent,base_amount,commission_amount,technician_share,collected_by) select booking_id,payment_id,technician_id,15,1,1,1,''PLATFORM'' from technician_commissions where booking_id = %L', bk1), 'duplicate key');

  perform t.as_(adm);
  -- settlement: cash job => technician owes the commission
  r := to_jsonb(create_settlement(off_tech));
  perform t.ok('cash settlement nets to -75 (technician owes platform)', (select net_amount from settlements where technician_id = off_tech) = -75);
  perform t.err('nothing left to settle twice', format('select create_settlement(%L)', off_tech), 'Nothing to settle');
  perform settle((select id from settlements where technician_id = off_tech), 'UPI-REF-1');
  perform t.ok('settlement marked SETTLED', (select status from settlements where technician_id = off_tech) = 'SETTLED');
  perform t.as_(off_tech);
  select count(*) into n from technician_commissions; perform t.ok('technician sees own commissions only', n = 1);
  perform t.as_(other_tech);
  select count(*) into n from technician_commissions; perform t.ok('other technician sees none', n = 0);

  -- ===== Reviews =====
  perform t.as_(c2);
  perform t.err('customer cannot review another customer''s booking', format('select create_review(%L,5,''x'')', bk1), 'Booking not found');
  perform t.as_(c1);
  perform create_review(bk1, 5, 'Great');
  perform t.err('duplicate review blocked', format('select create_review(%L,4,''again'')', bk1), 'already reviewed');
  perform t.err('review rating must be 1-5', format('select create_review(%L,9,''x'')', bk1), 'check constraint');
  perform t.ok('rating derived from real reviews', (select avg_rating from technician_ratings where technician_id = off_tech) = 5);

  -- ===== Inspection workflow with estimate =====
  perform t.as_(c2);
  bk := create_booking(svc_insp, addr2, slot2, 'Water leaking under the sink badly', null); bk3 := (bk->>'id')::uuid;
  perform t.as_(adm); perform admin_assign(bk3, t1);
  -- reschedule before arrival
  perform t.as_(c2);
  perform reschedule_booking(bk3, slot2 + interval '1 day');
  perform t.ok('reschedule moves the slot and counts it', (select reschedule_count from bookings where id = bk3) = 1);
  perform t.as_(c1);
  perform t.err('other customer cannot reschedule', format('select reschedule_booking(%L, now() + interval ''3 days'')', bk3), 'Booking not found');
  perform t.as_(c2);
  perform t.err('reschedule respects minimum lead time', format('select reschedule_booking(%L, now())', bk3), 'later time slot');
  perform t.su(); select code into v_code from booking_codes where booking_id = bk3;
  perform t.as_(c2); perform t.ok('customer sees own arrival code', (select count(*) from booking_codes where booking_id = bk3) = 1);
  perform t.as_(c1); perform t.ok('other customer cannot see the code', (select count(*) from booking_codes where booking_id = bk3) = 0);
  perform t.as_(t1);
  for i in 1..5 loop perform verify_arrival(bk3, case when v_code = '0000' then '1111' else '0000' end); end loop;
  perform t.ok('five wrong codes lock the visit', verify_arrival(bk3, v_code) = 'LOCKED');
  perform t.as_(adm); perform admin_reset_arrival_code(bk3);
  perform t.su(); select code into v_code from booking_codes where booking_id = bk3;
  perform t.as_(t1);
  perform t.ok('admin reset unlocks with the new code', verify_arrival(bk3, v_code) = 'OK');
  perform t.err('cannot start chargeable work without an approved estimate', format('select job_action(%L,''start'')', bk3), 'approve an estimate');
  est := submit_estimate(bk3, '[{"kind":"LABOUR","description":"Fix","amount":300},{"kind":"MATERIAL","description":"Pipe","amount":100}]'::jsonb, 18, 48, 'note');
  perform t.err('technician cannot approve own estimate', format('select decide_estimate(%L,true)', est), 'Estimate not found');
  perform t.as_(c1);
  perform t.err('other customer cannot approve estimate', format('select decide_estimate(%L,true)', est), 'Estimate not found');
  perform t.as_(c2);
  perform decide_estimate(est, false);
  perform t.ok('rejected estimate returns job to ARRIVED', (select status from bookings where id = bk3) = 'ARRIVED');
  perform t.as_(t1);
  est := submit_estimate(bk3, '[{"kind":"LABOUR","description":"Fix","amount":250},{"kind":"MATERIAL","description":"Pipe","amount":100}]'::jsonb, 18, 48, 'revised');
  perform t.ok('estimate version increments', (select version from booking_estimates where id = est) = 2);
  perform t.as_(c2); perform decide_estimate(est, true);
  perform t.err('estimate cannot be approved twice', format('select decide_estimate(%L,true)', est), 'no longer pending');
  perform t.as_(t1); perform job_action(bk3, 'start'); perform job_action(bk3, 'complete');
  perform t.su();
  select final_amount into v_final from bookings where id = bk3;
  perform t.ok('inspection final amount = approved estimate total (368)', v_final = 368);
  perform t.ok('commission base excludes tax (350)', (select final_subtotal from bookings where id = bk3) = 350);
  perform t.as_(t1);
  pay := record_payment(bk3, 'UPI', 368, 'UTR123456');
  perform t.as_(adm); perform verify_payment(pay, true, 'matched bank statement');
  perform t.ok('UPI commission = 15% of 350 = 52.50; share 315.50', (select commission_amount::text || '/' || technician_share::text from technician_commissions where booking_id = bk3) = '52.50/315.50');
  perform t.as_(adm); v_ref := create_settlement(t1);
  perform t.ok('UPI job settlement is positive: platform owes technician 315.50', (select net_amount from settlements where id = v_ref) = 315.50);

  -- ===== Support =====
  perform t.as_(c1);
  v_ref := create_ticket('COMPLAINT', 'SERVICE_QUALITY', 'Technician was late', 'He arrived two hours late', bk1, null);
  perform t.as_(c2);
  select count(*) into n from support_tickets; perform t.ok('customer cannot see another customer''s tickets', n = 0);
  perform t.err('cannot create ticket about someone else''s booking', format('select create_ticket(''TICKET'',''X'',''subject'',''body text'',%L,null)', bk1), 'Booking not found');
  perform t.as_(adm); perform post_ticket_message(v_ref, 'Sorry, looking into it');
  perform admin_update_ticket(v_ref, 'RESOLVED', 'Apologised and logged', adm);
  perform t.as_(c1);
  perform t.ok('customer notified of resolution', (select count(*) from notifications where user_id = c1 and title like 'Your ticket was resolved') = 1);
  perform t.ok('ticket conversation visible to owner', (select count(*) from ticket_messages) = 1);

  -- ===== Dashboard reads real data =====
  perform t.as_(adm);
  r := admin_dashboard();
  perform t.ok('dashboard returns real counts', (r->>'bookings_total')::int = 4 and (r->>'bookings_completed')::int = 2 and (r->>'technicians_active')::int = 2);

  -- ===== Public service reviews =====
  perform t.anon();
  perform t.ok('service_rating works for anon and counts real reviews only', (select (service_rating(slug)->>'count')::int from services where active limit 1) >= 0);
  perform t.ok('service_reviews exposes first name only', not exists (select 1 from service_reviews((select slug from services where active limit 1)) where reviewer like '% %'));
  perform t.as_(c1);
  perform t.err('customer cannot call admin reset', format('select admin_reset_arrival_code(%L)', bk3), 'Admins only');

  -- ===== Reports =====
  perform t.as_(adm);
  perform t.ok('revenue report covers the range', (select count(*) from report_revenue(current_date - 3, current_date, 'day')) = 4);
  perform t.ok('revenue report totals match verified payments', (select sum(verified_revenue) from report_revenue(current_date - 3, current_date, 'day')) = (select coalesce(sum(amount),0) from payments where status = 'VERIFIED' and verified_at::date between current_date - 3 and current_date));
  perform t.ok('funnel counts all bookings', (report_funnel(current_date - 3, current_date)->>'total')::int = (select count(*) from bookings));
  perform t.ok('technician report lists technicians', (select count(*) from report_technician_performance(current_date - 3, current_date)) >= 2);
  perform t.ok('service demand has rows', (select count(*) from report_service_demand(current_date - 3, current_date)) >= 1);
  perform t.err('revenue report rejects bad bucket', 'select * from report_revenue(current_date - 3, current_date, ''year'')', 'bucket must be');
  perform t.as_(c1);
  perform t.err('customer cannot run reports', 'select * from report_revenue(current_date - 3, current_date, ''day'')', 'Admins only');
  perform t.err('customer has no technician earnings', 'select technician_earnings(current_date - 3, current_date)', 'Technician account required');
  perform t.as_(t1);
  perform t.ok('technician sees own earnings', (technician_earnings(current_date - 3, current_date)->>'jobs_completed')::int >= 1);
  perform t.err('technician cannot run admin reports', 'select * from report_funnel(current_date - 3, current_date)', 'Admins only');
  perform t.as_(c1);
  perform t.err('browser roles cannot read credentials', 'select * from app_credentials', 'permission denied');

  -- ===== Launch readiness =====
  perform t.as_(adm);
  r := admin_readiness();
  perform t.ok('readiness lists checks and is admin-only data', jsonb_array_length(r->'checks') = 7);
  perform t.as_(c1);
  perform t.err('customer cannot read readiness', 'select admin_readiness()', 'Admins only');
  perform t.anon();
  perform t.err('anon cannot call readiness', 'select admin_readiness()', 'permission denied');

  perform t.su();
  select count(*) into n from t.results where not ok;
  raise notice '=== % tests, % failed ===', (select count(*) from t.results), n;
  if n > 0 then raise exception '% test(s) failed', n; end if;
end $$;
