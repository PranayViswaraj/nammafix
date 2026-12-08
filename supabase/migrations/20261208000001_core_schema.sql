-- NammaFix core schema. Targets Supabase (PostgreSQL 15+). Safe to run on a fresh project.
-- Timezone for all scheduling logic: Asia/Kolkata.

-- ---------- Enums ----------
create type app_role as enum ('CUSTOMER','TECHNICIAN','ADMIN');
create type technician_status as enum ('APPLICATION_SUBMITTED','UNDER_VERIFICATION','APPROVED','ACTIVE','SUSPENDED','REJECTED');
create type booking_type as enum ('FIXED_PRICE','INSPECTION');
create type booking_status as enum ('PENDING_ASSIGNMENT','ASSIGNED','ARRIVED','ESTIMATE_PENDING','ESTIMATE_APPROVED','IN_PROGRESS','COMPLETED','CANCELLED');
create type offer_status as enum ('PENDING','ACCEPTED','DECLINED','EXPIRED','SUPERSEDED');
create type estimate_status as enum ('PENDING','APPROVED','REJECTED','SUPERSEDED','EXPIRED');
create type payment_method as enum ('CASH','UPI');
create type payment_status as enum ('PENDING_VERIFICATION','VERIFIED','REJECTED');
create type ticket_status as enum ('OPEN','IN_PROGRESS','RESOLVED','CLOSED');
create type review_status as enum ('VISIBLE','HIDDEN');

-- ---------- Helpers ----------
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- Identity ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (phone is null or phone ~ '^[+0-9 ]{10,15}$'),
  marketing_consent boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role app_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create function public.has_role(_role app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = _role)
$$;
create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$ select public.has_role('ADMIN') $$;

-- New auth users get a profile and the CUSTOMER role only. Roles are NEVER read from client metadata.
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id,
          left(coalesce(new.raw_user_meta_data->>'full_name',''), 120),
          nullif(new.raw_user_meta_data->>'phone',''))
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'CUSTOMER') on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Settings, audit, notifications ----------
create table public.system_settings (
  key text primary key,
  value jsonb not null,
  description text,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger settings_touch before update on public.system_settings for each row execute function public.touch_updated_at();

create function public._setting_num(_key text, _default numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from public.system_settings where key = _key), _default)
$$;
create function public._setting_bool(_key text, _default boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::boolean from public.system_settings where key = _key), _default)
$$;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (created_at desc);

create function public._audit(_action text, _entity text, _entity_id text, _details jsonb default null) returns void
language sql security definer set search_path = public as $$
  insert into public.audit_logs (actor_id, action, entity, entity_id, details) values (auth.uid(), _action, _entity, _entity_id, _details)
$$;

create function public.audit_row() returns trigger language plpgsql security definer set search_path = public as $$
declare _id text;
begin
  _id := coalesce((to_jsonb(coalesce(new, old)) ->> 'id'), (to_jsonb(coalesce(new, old)) ->> 'key'), (to_jsonb(coalesce(new, old)) ->> 'user_id'));
  insert into public.audit_logs (actor_id, action, entity, entity_id, details)
  values (auth.uid(), tg_op, tg_table_name, _id,
          case when tg_op = 'DELETE' then to_jsonb(old) when tg_op = 'UPDATE' then jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new)) else to_jsonb(new) end);
  return coalesce(new, old);
end $$;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text,
  booking_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

create function public._notify(_user uuid, _title text, _body text, _booking uuid default null) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body, booking_id) values (_user, _title, _body, _booking)
$$;
create function public._notify_admins(_title text, _body text, _booking uuid default null) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, title, body, booking_id)
  select user_id, _title, _body, _booking from public.user_roles where role = 'ADMIN'
$$;

-- ---------- Geography & catalogue ----------
create table public.cities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  state text not null,
  enabled boolean not null default false
);

create table public.service_areas (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities(id),
  locality text not null,
  pincode text check (pincode is null or pincode ~ '^[0-9]{6}$'),
  lat numeric(9,6), lng numeric(9,6),
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  unique (city_id, locality)
);

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  sort_order int not null default 0,
  active boolean not null default false
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.service_categories(id),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  booking_type booking_type not null,
  price numeric(10,2) check (price is null or price >= 0),            -- FIXED_PRICE amount (INR)
  inspection_fee numeric(10,2) check (inspection_fee is null or inspection_fee >= 0), -- INSPECTION visit charge (INR)
  duration_minutes int not null default 60 check (duration_minutes between 15 and 480),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- a service cannot be public until a real price is configured
  constraint services_active_needs_price check (
    not active or (booking_type = 'FIXED_PRICE' and price is not null) or (booking_type = 'INSPECTION' and inspection_fee is not null))
);
create trigger services_touch before update on public.services for each row execute function public.touch_updated_at();
create index on public.services (category_id);

create table public.service_area_categories (
  area_id uuid not null references public.service_areas(id) on delete cascade,
  category_id uuid not null references public.service_categories(id) on delete cascade,
  primary key (area_id, category_id)
);

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Home' check (char_length(label) <= 40),
  line1 text not null check (char_length(line1) between 3 and 200),
  line2 text check (line2 is null or char_length(line2) <= 200),
  landmark text check (landmark is null or char_length(landmark) <= 120),
  area_id uuid not null references public.service_areas(id),
  pincode text check (pincode is null or pincode ~ '^[0-9]{6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.customer_addresses (user_id);

-- ---------- Technicians ----------
create table public.technicians (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status technician_status not null default 'APPLICATION_SUBMITTED',
  bio text check (bio is null or char_length(bio) <= 1000),
  experience_years int check (experience_years is null or experience_years between 0 and 60),
  phone_verified boolean not null default false,     -- set by admin after a verification call (no SMS OTP provider integrated)
  accepting_jobs boolean not null default true,      -- technician-controlled pause switch
  max_daily_jobs int not null default 4 check (max_daily_jobs between 1 and 20),
  admin_notes text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger technicians_touch before update on public.technicians for each row execute function public.touch_updated_at();

create table public.technician_skills (
  technician_id uuid not null references public.technicians(user_id) on delete cascade,
  category_id uuid not null references public.service_categories(id),
  primary key (technician_id, category_id)
);
create table public.technician_service_areas (
  technician_id uuid not null references public.technicians(user_id) on delete cascade,
  area_id uuid not null references public.service_areas(id),
  primary key (technician_id, area_id)
);
create table public.technician_availability (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references public.technicians(user_id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),  -- 0 = Sunday
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);
create index on public.technician_availability (technician_id, weekday);

create table public.technician_documents (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references public.technicians(user_id) on delete cascade,
  doc_type text not null check (doc_type in ('IDENTITY','ADDRESS_PROOF','SKILL_CERTIFICATE','OTHER')),
  storage_path text not null,
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED')),
  reviewed_by uuid, reviewed_at timestamptz, review_notes text,
  created_at timestamptz not null default now()
);
create table public.technician_references (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references public.technicians(user_id) on delete cascade,
  name text not null, phone text not null check (phone ~ '^[+0-9 ]{10,15}$'), relationship text,
  status text not null default 'PENDING' check (status in ('PENDING','VERIFIED','FAILED')),
  verified_by uuid, verified_at timestamptz, notes text,
  created_at timestamptz not null default now()
);
create table public.technician_skill_assessments (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references public.technicians(user_id) on delete cascade,
  category_id uuid not null references public.service_categories(id),
  status text not null default 'PENDING' check (status in ('PENDING','PASSED','FAILED')),
  score numeric(5,2), notes text, assessed_by uuid, assessed_at timestamptz,
  unique (technician_id, category_id)
);

-- ---------- Bookings ----------
create sequence public.booking_ref_seq;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  customer_id uuid not null references auth.users(id),
  service_id uuid not null references public.services(id),
  category_id uuid not null references public.service_categories(id),
  area_id uuid not null references public.service_areas(id),
  address_snapshot jsonb not null,
  booking_type booking_type not null,
  status booking_status not null default 'PENDING_ASSIGNMENT',
  scheduled_start timestamptz not null,
  duration_minutes int not null,
  description text check (description is null or char_length(description) <= 2000),
  photo_paths text[] not null default '{}',
  quoted_price numeric(10,2) not null,            -- fixed price, or inspection fee
  technician_id uuid references public.technicians(user_id),
  final_amount numeric(10,2),
  final_subtotal numeric(10,2),                   -- final_amount excluding tax; commission base
  assigned_at timestamptz, arrived_at timestamptz, started_at timestamptz, completed_at timestamptz,
  cancelled_at timestamptz, cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger bookings_touch before update on public.bookings for each row execute function public.touch_updated_at();
create index on public.bookings (customer_id, created_at desc);
create index on public.bookings (technician_id, scheduled_start);
create index on public.bookings (status);
-- same customer cannot book the same service for the same slot twice (duplicate-submit protection)
create unique index bookings_no_duplicate on public.bookings (customer_id, service_id, scheduled_start) where status <> 'CANCELLED';

create table public.booking_status_history (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  status booking_status not null,
  actor_id uuid,
  note text,
  created_at timestamptz not null default now()
);
create index on public.booking_status_history (booking_id);

create table public.assignment_offers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  technician_id uuid not null references public.technicians(user_id),
  score numeric(8,4) not null,
  status offer_status not null default 'PENDING',
  offered_at timestamptz not null default now(),
  expires_at timestamptz not null,
  responded_at timestamptz,
  unique (booking_id, technician_id)
);
-- at most ONE live offer per booking
create unique index one_pending_offer_per_booking on public.assignment_offers (booking_id) where status = 'PENDING';
create index on public.assignment_offers (technician_id, status);

-- ---------- Estimates ----------
create table public.booking_estimates (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  version int not null,
  status estimate_status not null default 'PENDING',
  labour numeric(10,2) not null default 0 check (labour >= 0),
  materials numeric(10,2) not null default 0 check (materials >= 0),
  additional numeric(10,2) not null default 0 check (additional >= 0),
  tax numeric(10,2) not null default 0 check (tax >= 0),
  total numeric(10,2) not null check (total > 0),
  valid_until timestamptz not null,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (booking_id, version)
);
create unique index one_pending_estimate on public.booking_estimates (booking_id) where status = 'PENDING';
create unique index one_approved_estimate on public.booking_estimates (booking_id) where status = 'APPROVED';
create table public.estimate_items (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.booking_estimates(id) on delete cascade,
  kind text not null check (kind in ('LABOUR','MATERIAL','ADDITIONAL')),
  description text not null check (char_length(description) between 1 and 200),
  amount numeric(10,2) not null check (amount >= 0)
);
create table public.estimate_approvals (
  id bigint generated always as identity primary key,
  estimate_id uuid not null references public.booking_estimates(id) on delete cascade,
  decided_by uuid not null,
  decision text not null check (decision in ('APPROVED','REJECTED')),
  decided_at timestamptz not null default now()
);

-- ---------- Payments & commission ----------
create table public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  rate_percent numeric(5,2) not null check (rate_percent >= 0 and rate_percent <= 50),
  base text not null default 'PRE_TAX' check (base in ('PRE_TAX')),
  active boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);
create unique index one_active_commission_rule on public.commission_rules (active) where active;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id),
  customer_id uuid not null references auth.users(id),
  technician_id uuid not null references public.technicians(user_id),
  amount numeric(10,2) not null check (amount > 0),
  method payment_method not null,
  txn_reference text,
  status payment_status not null default 'PENDING_VERIFICATION',
  paid_at timestamptz not null default now(),
  recorded_by uuid not null,
  confirmed_by uuid,
  verified_at timestamptz,
  verification_notes text,
  created_at timestamptz not null default now(),
  check (method <> 'UPI' or txn_reference is not null)
);
-- one live payment per booking; a UPI reference can only be used once
create unique index one_live_payment_per_booking on public.payments (booking_id) where status <> 'REJECTED';
create unique index unique_upi_reference on public.payments (txn_reference) where txn_reference is not null and status <> 'REJECTED';

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  technician_id uuid not null references public.technicians(user_id),
  total_commission numeric(10,2) not null,
  net_amount numeric(10,2) not null,   -- >0: NammaFix pays technician; <0: technician pays NammaFix
  status text not null default 'PENDING' check (status in ('PENDING','SETTLED')),
  reference text,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

create table public.technician_commissions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id),   -- prevents duplicate commission
  payment_id uuid not null unique references public.payments(id),
  technician_id uuid not null references public.technicians(user_id),
  rate_percent numeric(5,2) not null,
  base_amount numeric(10,2) not null,
  commission_amount numeric(10,2) not null,
  technician_share numeric(10,2) not null,
  collected_by text not null check (collected_by in ('TECHNICIAN','PLATFORM')),  -- CASH => technician holds money; UPI => platform
  settlement_id uuid references public.settlements(id),
  created_at timestamptz not null default now()
);
create index on public.technician_commissions (technician_id, settlement_id);

-- ---------- Support, reviews, growth ----------
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid references public.bookings(id),
  kind text not null default 'TICKET' check (kind in ('TICKET','COMPLAINT')),
  category text not null default 'GENERAL',
  subject text not null check (char_length(subject) between 3 and 150),
  body text not null check (char_length(body) between 3 and 3000),
  attachment_paths text[] not null default '{}',
  status ticket_status not null default 'OPEN',
  assigned_to uuid,
  resolution text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index on public.support_tickets (user_id, created_at desc);
create table public.ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid not null,
  is_staff boolean not null default false,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id),   -- one review per booking
  customer_id uuid not null references auth.users(id),
  technician_id uuid not null references public.technicians(user_id),
  rating int not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  status review_status not null default 'VISIBLE',
  created_at timestamptz not null default now()
);
create view public.technician_ratings as
  select technician_id, round(avg(rating)::numeric, 2) as avg_rating, count(*)::int as review_count
  from public.reviews where status = 'VISIBLE' group by technician_id;

-- Referral foundation (feature stays OFF until setting referral_enabled = true and rules are configured)
create table public.referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
create table public.referral_redemptions (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users(id),
  referred_id uuid not null unique references auth.users(id),   -- a user can be referred once
  booking_id uuid references public.bookings(id),
  status text not null default 'PENDING' check (status in ('PENDING','QUALIFIED','REWARDED','REJECTED')),
  created_at timestamptz not null default now(),
  check (referrer_id <> referred_id)
);

-- Privacy-conscious analytics: no user identifiers, no PII.
create table public.analytics_events (
  id bigint generated always as identity primary key,
  event text not null check (event in ('page_view','service_view','booking_started','booking_completed','booking_abandoned','signup')),
  path text check (path is null or char_length(path) <= 200),
  ref_id text check (ref_id is null or char_length(ref_id) <= 60),
  created_at timestamptz not null default now()
);

-- ---------- Audit triggers on sensitive tables ----------
create trigger audit_services after insert or update or delete on public.services for each row execute function public.audit_row();
create trigger audit_areas after insert or update or delete on public.service_areas for each row execute function public.audit_row();
create trigger audit_settings after insert or update or delete on public.system_settings for each row execute function public.audit_row();
create trigger audit_commission after insert or update or delete on public.commission_rules for each row execute function public.audit_row();
create trigger audit_technicians after update on public.technicians for each row execute function public.audit_row();
create trigger audit_payments after insert or update on public.payments for each row execute function public.audit_row();
create trigger audit_roles after insert or update or delete on public.user_roles for each row execute function public.audit_row();

-- ---------- Extra FKs to profiles (lets the admin UI embed names via PostgREST; named for use as embed hints) ----------
alter table public.technicians add constraint technicians_profile_fk foreign key (user_id) references public.profiles(id);
alter table public.bookings add constraint bookings_customer_profile_fk foreign key (customer_id) references public.profiles(id);
alter table public.bookings add constraint bookings_technician_profile_fk foreign key (technician_id) references public.profiles(id);
alter table public.support_tickets add constraint tickets_profile_fk foreign key (user_id) references public.profiles(id);
alter table public.settlements add constraint settlements_profile_fk foreign key (technician_id) references public.profiles(id);
alter table public.payments add constraint payments_technician_profile_fk foreign key (technician_id) references public.profiles(id);
alter table public.reviews add constraint reviews_customer_profile_fk foreign key (customer_id) references public.profiles(id);
alter table public.technician_commissions add constraint commissions_profile_fk foreign key (technician_id) references public.profiles(id);
