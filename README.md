# NammaFix

Home-services marketplace (Chennai first). Vite + React + TypeScript frontend; Supabase (Postgres, Auth, Storage) backend.
All business rules (booking validation, matching, offers, estimates, payments, commission, settlements) live in the database as migrations + SQL functions, protected by Row Level Security.

## Run locally
```bash
npm install
cp .env.example .env.local        # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (public anon key ONLY)
npm run dev
```

## Set up Supabase (one time)
1. Create a Supabase project (choose a region near India, e.g. Mumbai `ap-south-1`).
2. Apply the schema: paste `supabase/bundle.sql` into the SQL Editor (run once), or `supabase db push` with the Supabase CLI. The bundle contains these six migrations in order:
   - `supabase/migrations/20261208000001_core_schema.sql`
   - `supabase/migrations/20261208000002_business_logic.sql`
   - `supabase/migrations/20261208000003_seed_and_storage.sql`
   - `supabase/migrations/20261208000004_public_stats.sql`
   - `supabase/migrations/20261208000005_readiness_and_scheduling.sql`
   - `supabase/migrations/20261208000006_trust_features.sql`
3. Auth settings: enable Email provider, require email confirmation, set Site URL to your domain and add `https://YOUR-DOMAIN/login` and `/reset-password` to redirect URLs.
4. **Create the first admin** (roles can never be self-assigned). Register normally on the site, then in the SQL Editor:
   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'ADMIN' from auth.users where email = 'YOU@EXAMPLE.COM' on conflict do nothing;
   ```
5. Log in → `/admin` → **Settings**: set support phone/email/hours, commission %. **Services & areas**: set real prices, enable localities, tick which categories each locality serves, and switch services on.
6. Storage buckets (`technician-docs`, `booking-photos`, `support-attachments`) are created private by migration 3.

## Operating the marketplace
- Default mode is an **admin-managed assignment queue**: new bookings notify admins, who assign an ACTIVE, verified technician (Bookings → Assign).
- **Automatic matching** is OFF (`auto_matching_enabled`). Turn it on in Admin → Settings only after you have tested with real approved technicians. Offers expire after `offer_timeout_minutes`; use *Process expired offers* in Admin → Bookings, or schedule it:
  ```sql
  -- requires the pg_cron extension (Database → Extensions)
  select cron.schedule('nammafix-expire-offers', '* * * * *', $$select public.expire_offers()$$);
  ```
- Technician verification: Admin → Technicians → Review. The database refuses ACTIVE/APPROVED unless phone verified (you call them), an IDENTITY document approved, one reference verified and one skill assessment passed.
- Payments: technician records cash/UPI → Admin → Payments → **Verify** (check your bank/UPI statement). Commission (rate from Settings, on pre-tax amount) is created only at verification, once per booking. Settlements: Admin → Settlements.

## Tests
```bash
npm run test:db     # applies all migrations to a throwaway embedded Postgres and runs 116 role/RLS/workflow tests
npm run build       # type-check + production build
```

## Deploy (Vercel or Netlify)
Build command `npm run build`, output `dist`. Set env vars `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL`. SPA fallbacks are included (`vercel.json`, `public/_redirects`). `npm run build` regenerates `public/sitemap.xml` from live services/areas; then put the absolute sitemap URL in `public/robots.txt`.
Never put the `service_role` key in any frontend env var.

## Backups & recovery
Supabase Pro includes daily backups (and optional PITR). On the free plan there are **no** managed backups: schedule `pg_dump` yourself, e.g. weekly:
`pg_dump "$SUPABASE_DB_URL" --no-owner -Fc -f nammafix-$(date +%F).dump`. Restore with `pg_restore --no-owner -d "$TARGET_DB_URL" file.dump`. Uploaded files (Storage) are not in the dump; export them separately.
