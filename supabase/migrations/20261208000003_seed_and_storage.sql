-- Seed data. EVERYTHING is seeded INACTIVE/DISABLED: nothing is advertised or bookable until an admin
-- sets real prices, enables areas and approves technicians. No fake technicians, reviews or prices.

insert into cities (name, state, enabled) values ('Chennai', 'Tamil Nadu', true);

insert into service_areas (city_id, locality, pincode)
select c.id, v.locality, v.pincode from cities c, (values
  ('T. Nagar','600017'),('Adyar','600020'),('Velachery','600042'),('Anna Nagar','600040'),
  ('Tambaram','600045'),('Porur','600116'),('Guindy','600032'),('Mylapore','600004'),
  ('Kodambakkam','600024'),('Sholinganallur','600119')) as v(locality, pincode)
where c.name = 'Chennai';

insert into service_categories (slug, name, description, sort_order) values
  ('plumbing','Plumbing','Taps, leaks, drainage, bathroom fittings and water motors.',1),
  ('electrical','Electrical','Fans, lights, switchboards, wiring checks and fault diagnosis.',2),
  ('carpentry','Carpentry','Doors, locks, furniture and cupboard repairs.',3),
  ('appliance-repair','Appliance Repair','Washing machines, refrigerators, geysers and other home appliances.',4),
  ('water-purifier','Water Purifier Servicing','Servicing, filter changes, leakage, installation and repair.',5);

-- Services default to INSPECTION (price confirmed by technician after visit) with no fee set, so inactive.
insert into services (category_id, slug, name, description, booking_type, duration_minutes)
select c.id, v.slug, v.name, v.descr, 'INSPECTION', 60
from service_categories c join (values
  ('plumbing','tap-repair','Tap repair','Repair or replacement of leaking or faulty taps.'),
  ('plumbing','pipe-leakage','Pipe leakage','Locate and fix leaking pipes and joints.'),
  ('plumbing','bathroom-fittings','Bathroom fittings','Installation and repair of bathroom fittings.'),
  ('plumbing','drainage-blockage','Drainage blockage','Clear blocked drains and sinks.'),
  ('plumbing','water-motor-repair','Water motor repair','Diagnosis and repair of water motors and pumps.'),
  ('electrical','fan-installation','Fan installation','Install or replace ceiling and wall fans.'),
  ('electrical','switchboard-repair','Switchboard repair','Repair or replace switches, sockets and boards.'),
  ('electrical','light-installation','Light installation','Install lights and fixtures.'),
  ('electrical','wiring-inspection','Wiring inspection','Safety inspection of home wiring.'),
  ('electrical','electrical-fault-diagnosis','Electrical fault diagnosis','Find and diagnose electrical faults.'),
  ('carpentry','door-repair','Door repair','Repair doors, frames and alignment.'),
  ('carpentry','lock-installation','Lock installation','Install or replace door locks.'),
  ('carpentry','furniture-repair','Furniture repair','Repair wooden furniture.'),
  ('carpentry','cupboard-hinge-repair','Cupboard hinge repair','Fix or replace cupboard hinges.'),
  ('appliance-repair','washing-machine-repair','Washing machine repair','Diagnosis and repair of washing machines.'),
  ('appliance-repair','refrigerator-repair','Refrigerator repair','Diagnosis and repair of refrigerators.'),
  ('appliance-repair','geyser-repair','Geyser repair','Diagnosis and repair of water heaters.'),
  ('appliance-repair','other-appliance-repair','Other appliance repair','Other supported home appliances (confirm on booking).'),
  ('water-purifier','purifier-general-servicing','General servicing','Routine water purifier servicing.'),
  ('water-purifier','filter-replacement','Filter replacement','Replace filters and membranes.'),
  ('water-purifier','purifier-water-leakage','Water leakage','Fix leaks in water purifiers.'),
  ('water-purifier','purifier-installation','Installation','Install a new water purifier.'),
  ('water-purifier','purifier-repair','Repair','Diagnose and repair water purifier faults.')
) as v(cat, slug, name, descr) on v.cat = c.slug;

insert into system_settings (key, value, description, is_public) values
  ('business_name', '"NammaFix"', 'Display name', true),
  ('support_phone', 'null', 'Real support phone number. Leave null until configured.', true),
  ('support_email', 'null', 'Real support email. Leave null until configured.', true),
  ('support_hours', 'null', 'Support hours text. Only state hours you can honour.', true),
  ('referral_enabled', 'false', 'Referral programme switch (keep false until reward rules exist)', true),
  ('auto_matching_enabled', 'false', 'Automatic technician matching. Enable only after testing with real approved technicians.', false),
  ('offer_timeout_minutes', '15', 'Minutes a technician has to respond to an offer', false),
  ('min_lead_hours', '2', 'Minimum hours between booking and slot', false),
  ('match_weight_rating', '0.4', 'Matching weight: rating', false),
  ('match_weight_workload', '0.4', 'Matching weight: lighter workload', false),
  ('match_weight_experience', '0.2', 'Matching weight: completed jobs', false);

-- ---------- Storage (private buckets) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('technician-docs', 'technician-docs', false, 5242880, array['image/jpeg','image/png','application/pdf']),
  ('booking-photos', 'booking-photos', false, 5242880, array['image/jpeg','image/png']),
  ('support-attachments', 'support-attachments', false, 5242880, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do nothing;

-- Files live under "<user_id>/..." so ownership is checkable from the path.
create policy "owner upload" on storage.objects for insert to authenticated
  with check (bucket_id in ('technician-docs','booking-photos','support-attachments') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner read" on storage.objects for select to authenticated
  using (bucket_id in ('technician-docs','booking-photos','support-attachments') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner delete" on storage.objects for delete to authenticated
  using (bucket_id in ('technician-docs','booking-photos','support-attachments') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "admin read all" on storage.objects for select to authenticated
  using (bucket_id in ('technician-docs','booking-photos','support-attachments') and public.is_admin());
-- assigned technician may view the customer's job photos (only)
create policy "assigned technician reads job photos" on storage.objects for select to authenticated
  using (bucket_id = 'booking-photos' and exists (select 1 from public.bookings b where b.technician_id = auth.uid() and name = any (b.photo_paths)));
