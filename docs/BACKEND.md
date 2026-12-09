# NammaFix backend

The backend is a Supabase project (Postgres + Auth + Storage). All business rules live in the database as
`SECURITY DEFINER` functions and Row Level Security; the browser only holds the anon key.

## What is built (and tested)
| Area | Where | Notes |
|---|---|---|
| Schema, enums, constraints, audit triggers | migration 1 | unique no-duplicate booking, one live payment/UPI ref, one commission per booking |
| Workflow RPCs, RLS, grants | migration 2 | booking, offers, assignment, estimates, payments, settlements, tickets, reviews, notifications |
| Seed + private storage buckets | migration 3 | Chennai, 10 localities (disabled), 5 categories, 23 services (inactive, no prices) |
| Public counts for the landing page | migration 4 | `public_stats()`, `public_coverage()`: real numbers only |
| Readiness checklist + offer expiry cron | migration 5 | `admin_readiness()`; pg_cron job if the extension exists |
| Trust & convenience features | migration 6 | 4-digit arrival code (5 misses lock, admin resets), reschedule (max 2), service content (included/excluded/prep/warranty), public service reviews (first name only) |

Verified by `npm run test:db`: 116 checks against a throwaway PostgreSQL 
(roles, RLS isolation, matching, estimates, commissions, settlements, notifications, readiness).

## Connect your Supabase project
1. Create a project (region `ap-south-1` Mumbai).
2. SQL Editor → paste `supabase/bundle.sql` → Run (once). Regenerate with `npm run db:bundle` after any migration change.
3. Auth → Providers: Email on, confirmations on. URL Configuration: Site URL = your site; redirect URLs `/login`, `/reset-password`.
4. Register on the site, then run `supabase/admin_bootstrap.sql` with your email.
5. Frontend env (`.env.local` and GitHub repo variables for Pages): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (anon key only, never the service-role key).
6. Admin → Settings: support contact, commission %; Services & areas: real prices, enable localities, activate services; verify first technicians.
7. Optional: Database → Extensions → enable `pg_cron` (offer expiry runs every minute). Turn on `auto_matching_enabled` only after testing.

## Local development
- `npm run test:db` – migrations + full test suite on a disposable embedded Postgres.
- `npm run db:local` – persistent local Postgres (port 54322, data in `.localdb/`) with the schema applied, for inspecting tables in any SQL client.
  It has no HTTP API, so the web app cannot use it. For the full local stack run `supabase start` (needs Docker; `supabase/config.toml` is included), then point `.env.local` at the URL/anon key it prints.

- `npm run db:api` – **backend test console** at http://127.0.0.1:54330: pick or create a test user (optionally admin), choose any public RPC function, send JSON arguments and see the real result, or peek at a table with that user's row-level security applied. Runs on the persistent local Postgres, localhost only, dev only. A hosted URL requires your Supabase project.

## Known limits (not built, by design)
- No SMS/OTP provider: phone verification is an admin call. No payment gateway: cash/UPI are recorded and verified manually.
- Email delivery uses Supabase's built-in mailer (rate-limited); configure custom SMTP before launch.
- Browser-to-database paths (PostgREST embeds, Storage uploads, Auth flows) have not been exercised against a real Supabase project yet.
