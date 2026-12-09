"""Prepare an empty PostgreSQL database (for example a free Neon project) for NammaFix, then apply every migration.

    DATABASE_URL=postgresql://... python scripts/provision.py            # roles, auth/storage stand-ins, migrations
    DATABASE_URL=postgresql://... python scripts/provision.py --admin you@example.com   # promote a registered account to ADMIN

Safe to re-run: applied migrations are recorded in public.schema_migrations and skipped. The connection string is read from the
environment only and is never printed or stored."""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import psycopg

MIGRATIONS = Path(__file__).resolve().parents[2] / "supabase" / "migrations"

STAND_INS = """
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
end $$;
grant anon, authenticated, service_role to current_user;   -- lets the API run a request as `authenticated` / `anon`
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb not null default '{}');
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create schema if not exists storage;
create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant usage on schema public, auth, storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now());
"""


def main() -> int:
    ap = argparse.ArgumentParser(); ap.add_argument("--admin", help="email of an existing account to promote to ADMIN"); a = ap.parse_args()
    url = os.environ.get("DATABASE_URL")
    if not url:
        print("Set DATABASE_URL first.", file=sys.stderr); return 2
    with psycopg.connect(url, autocommit=True) as c:
        if a.admin:
            row = c.execute("select id from auth.users where lower(email) = lower(%s)", (a.admin,)).fetchone()
            if not row:
                print("No account with that email. Register it on the site first.", file=sys.stderr); return 1
            c.execute("insert into public.user_roles (user_id, role) values (%s, 'ADMIN') on conflict do nothing", (row[0],))
            print("Promoted to ADMIN."); return 0
        c.execute(STAND_INS)
        done = {r[0] for r in c.execute("select name from public.schema_migrations")}
        files = sorted(MIGRATIONS.glob("*.sql"))
        for f in files:
            if f.name in done:
                print(f"skip   {f.name}"); continue
            with c.transaction():
                c.execute(f.read_text(encoding="utf8"))
                c.execute("insert into public.schema_migrations (name) values (%s)", (f.name,))
            print(f"apply  {f.name}")
        n = c.execute("select count(*) from information_schema.tables where table_schema = 'public'").fetchone()[0]
        print(f"Done: {len(files)} migrations known, {n} public tables.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
