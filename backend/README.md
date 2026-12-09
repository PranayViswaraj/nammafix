# NammaFix API (FastAPI)

A typed, documented REST API for the NammaFix marketplace. **Business rules stay in PostgreSQL** (SECURITY DEFINER
functions + Row Level Security); the API authenticates, validates and calls them *as the signed-in user*
(`set local role authenticated` + JWT claims), so the database enforces permissions even if the API has a bug.

## Run it
```bash
cd backend
python -m venv .venv && .venv/Scripts/activate        # Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                                   # set DATABASE_URL and JWT_SECRET
python -m app                                          # http://127.0.0.1:8000/docs  (PORT=8010 to change)
```
Database: `npm run db:local` (from the repo root) gives a local Postgres with the schema applied, or point
`DATABASE_URL` at Postgres/Supabase where `supabase/bundle.sql` has been run. Docker: `docker compose up --build`.

## Auth modes
| `AUTH_MODE` | Use when | How |
|---|---|---|
| `local` | Any Postgres, no Supabase | `/auth/register`, `/auth/login`: Argon2id passwords, 30-min access JWT, rotating refresh tokens with reuse detection, lockout after 5 failures |
| `supabase` | Supabase project | Verifies Supabase Auth JWTs with `SUPABASE_JWT_SECRET`; account endpoints return 501 |

## What it offers (87 paths, see `/docs`)
- **Public:** catalogue, service detail with real ratings/reviews, search, coverage, stats, slot availability, public settings.
- **Customer:** addresses, bookings (idempotent create), reschedule, cancel, arrival code, estimate approval, reviews, `.ics` calendar export, tickets, notifications.
- **Technician:** apply, onboarding (skills, areas, hours, references, documents), offers, jobs (arrival-code check, start, complete, estimates, payment), earnings, commissions, settlements.
- **Admin:** dashboard, launch-readiness checklist, bookings & assignment, technician verification, payment verification, settlements, commission, settings, catalogue/areas, tickets, review moderation, audit log, role management.
- **Reports:** revenue time-series, funnel, technician performance, service demand, CSV exports (formula-injection safe).
- **Operations:** `/health`, `/ready`, Prometheus `/metrics`, request IDs, structured JSON logs, rate limiting, security headers, background job that expires stale offers every minute.

## Tests
`python -m pytest backend/tests -q` runs 25 tests through HTTP against the real schema (auth, lockout, token rotation, onboarding gate, booking → job → payment → commission → settlement → reports, role isolation). Tests reset the database first and refuse to run against a non-local `DATABASE_URL`.

## Production checklist
Strong `JWT_SECRET` (the app refuses to start in `ENV=production` otherwise) · HTTPS termination · set `CORS_ORIGINS` to your site · run one replica per rate-limit store or move the limiter to Redis · custom SMTP is not needed by this API (no email sent) · back up Postgres · review `docs/PRODUCTION_READINESS.md`.

## Connecting the website to this API

The web app talks to this API when `VITE_API_URL` is set (`.env.local` for development, the `VITE_API_URL` repository *variable* for the GitHub Pages build).
All browser traffic goes through two generic, RLS-enforced endpoints plus auth and files:

| Endpoint | Purpose |
|---|---|
| `POST /api/v1/data/query` | Structured select/insert/update/delete. Identifiers are validated against the database catalogue, values are parameterised, and the statement runs as the caller's Postgres role so Row Level Security decides access. `app_*` tables and tables the roles cannot touch are invisible. |
| `POST /api/v1/data/rpc/{fn}` | Calls the SECURITY DEFINER business-rule functions (booking, matching, payments, ...). |
| `POST /api/v1/files/upload`, `/files/sign` | Private uploads (own folder only, content-sniffed JPG/PNG/PDF, 5 MB) and short-lived signed download links. |
| `/api/v1/auth/*` | Register, login, refresh (rotating), logout, change password. |

Run locally: `PORT=8010 python -m app`, then `VITE_API_URL=http://127.0.0.1:8010 npm run dev`. Password reset by email is not available until an email provider is configured.
