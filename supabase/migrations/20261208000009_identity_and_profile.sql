-- Personal details, a unique public user id, social-login identities and password-reset tokens.

-- ---------- unique, human-friendly user id (NF-XXXXXXXX), assigned once, never changed ----------
create function public._new_public_id() returns text language plpgsql volatile as $$
declare alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; v text; i int;
begin
  loop
    v := 'NF-';
    for i in 1..8 loop v := v || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from public.profiles where public_id = v);
  end loop;
  return v;
end $$;

alter table public.profiles
  add column public_id text,
  add column date_of_birth date,
  add column gender text,
  add column auth_provider text not null default 'password';
alter table public.profiles add constraint profiles_gender_chk check (gender is null or gender in ('FEMALE','MALE','OTHER','PREFER_NOT_TO_SAY'));
alter table public.profiles add constraint profiles_dob_chk check (date_of_birth is null or (date_of_birth >= date '1900-01-01' and date_of_birth <= current_date - interval '18 years'));
alter table public.profiles add constraint profiles_provider_chk check (auth_provider in ('password','google'));
update public.profiles set public_id = public._new_public_id() where public_id is null;
alter table public.profiles alter column public_id set not null, alter column public_id set default public._new_public_id();
create unique index profiles_public_id_key on public.profiles (public_id);

create function public._profile_guard() returns trigger language plpgsql as $$
begin
  if new.public_id is distinct from old.public_id then raise exception 'The user id cannot be changed'; end if;
  if new.auth_provider is distinct from old.auth_provider and current_user in ('authenticated','anon') then raise exception 'The sign-in method cannot be changed'; end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public._profile_guard();

-- New users: also take date of birth / gender from sign-up metadata, validated (bad values are dropped, never trusted).
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare v_dob date; v_gender text := upper(nullif(new.raw_user_meta_data->>'gender',''));
begin
  begin v_dob := nullif(new.raw_user_meta_data->>'date_of_birth','')::date; exception when others then v_dob := null; end;
  if v_dob is not null and (v_dob < date '1900-01-01' or v_dob > current_date - interval '18 years') then v_dob := null; end if;
  if v_gender is not null and v_gender not in ('FEMALE','MALE','OTHER','PREFER_NOT_TO_SAY') then v_gender := null; end if;
  insert into public.profiles (id, full_name, phone, date_of_birth, gender, auth_provider)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name',''), 120), nullif(new.raw_user_meta_data->>'phone',''), v_dob, v_gender,
          case when new.raw_user_meta_data->>'provider' = 'google' then 'google' else 'password' end)
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'CUSTOMER') on conflict do nothing;
  return new;
end $$;

-- ---------- API-owned tables (no policies, no client grants) ----------
create table public.app_identities (
  provider text not null check (provider in ('google')),
  subject text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now(),
  primary key (provider, subject)
);
create index on public.app_identities (user_id);
create table public.app_password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.app_password_resets (user_id);
alter table public.app_identities enable row level security;
alter table public.app_password_resets enable row level security;
revoke all on public.app_identities, public.app_password_resets from anon, authenticated;
