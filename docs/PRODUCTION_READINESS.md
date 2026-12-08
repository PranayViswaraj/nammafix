# Production readiness report (2026-12-08)

## Implemented AND tested (executed)
Database tests (`npm run test:db`, 97 checks against real PostgreSQL with RLS enforced via `set role`):
- New users get CUSTOMER only; client metadata cannot grant roles. Customers/technicians cannot self-promote to ADMIN, edit services, insert bookings directly, or call admin functions. Anonymous users cannot read bookings/profiles/audit logs and see only active services/enabled areas.
- Technician verification gating (phone, identity doc, reference, assessment) enforced by trigger; technicians cannot self-activate or self-approve documents.
- Private documents: other technicians/customers cannot read a technician's files (storage policy) or document rows; admin can.
- Booking creation: inactive-area, past-slot, missing description, foreign photo path, duplicate booking all rejected; server-side price snapshot.
- Matching: eligibility (active, skill + passed assessment, area, working hours, no clash), ranked offer, single live offer per booking, accept / idempotent re-accept, decline → next technician, expiry → re-offer, no technicians → stays pending + admin notified, admin override, cancel supersedes offers.
- Job lifecycle with invalid transitions refused; inspection flow with estimate versions, customer-only approval, no chargeable start without approval; fixed-price completion.
- Payments: amount must match, UPI reference required and unique, one live payment per booking; commission created only on admin verification, once per booking (15% of pre-tax tested; rate is configurable); cash/UPI settlement netting; no double settlement.
- Reviews (one per completed booking, owner only, derived ratings), support tickets/complaints (privacy, resolution notification), dashboard returns real counts.

Frontend: type-checks and builds (`npm run build`).

## Implemented but NOT tested
- All React screens have not been exercised in a browser or against a live Supabase project (no credentials available here). Queries that use PostgREST embeds (e.g. `profiles!technicians_profile_fk`) are unverified; an API-level test (`supabase/tests/api.mjs`) was attempted but the run was blocked by the environment and is not included.
- True concurrent acceptance (two simultaneous sessions). Safety relies on `FOR UPDATE` row locks plus the unique "one pending offer per booking" index; the sequential duplicate-accept path is tested.
- Storage upload/signed-URL flows against real Supabase Storage (policies tested with a stub table only).
- Email confirmation, password reset flows (depend on Supabase Auth settings).
- Sitemap generator with live data.

## Requires your credentials / access
Supabase project (URL + anon key; to apply migrations: DB password or CLI login), hosting account (Vercel/Netlify), domain + DNS, error monitoring account (e.g. Sentry) if wanted.

## Requires your business information
Support phone/email/hours; commission %; real service prices (every service is seeded INACTIVE with no price); which localities and categories to open; legal review of Terms/Privacy/Cancellation/Refund (marked draft via `LEGAL_REVIEWED=false` in `src/pages/public/content.ts`); real photographs; Google Business Profile details; refund timelines.

## Not implemented
- Competitor research and gap report (Part B) was not performed.
- Phone OTP verification (admin marks phone verified after calling); SMS/email/WhatsApp notifications (in-app only); online payment gateway (intentionally none).
- Distance-based ranking (matching uses exact locality coverage; coordinates columns exist), per-locality SEO pre-rendering (SPA; meta tags set client-side, so crawlers that don't run JS see generic tags; consider pre-rendering/SSR later), referral rules/redemption flow (tables only, feature flag off), repeat-booking reminders, rebooking button, rate limiting beyond DB constraints (use Supabase Auth rate limits / Cloudflare), error monitoring, uptime/backups setup, Edge Functions (not needed so far), reports beyond the dashboard, admin UI for role grants (SQL only, by design).
- Admin can approve payments and amounts only against what technician reports; there is no automated UPI verification.

## Blocking issues before public launch
1. Supabase project not created/connected; migrations not applied to a real project.
2. No real prices, locations, support details or approved technicians exist yet; with none, customers will see "services opening soon" (this is intentional and honest).
3. Legal pages need review. 4. Browser smoke test on mobile + desktop against the live backend. 5. Domain/HTTPS/backups not set up.

## Deployed URL
None. Nothing has been deployed.
