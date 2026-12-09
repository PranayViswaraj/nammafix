# Deployed architecture (current)

| Part | Where | Address |
|---|---|---|
| Website | GitHub Pages (Actions on push to `main`) | https://pranayviswaraj.github.io/nammafix/ |
| API (FastAPI) | Vercel, project `nammafix-api` | https://nammafix-api.vercel.app (docs at `/docs`) |
| Database + files | Neon Postgres (uploads stored in `app_files`) | project `bold-lab-72847326` |

Redeploy API: `cd backend && vercel deploy --prod`. Env vars live in Vercel (DATABASE_URL pooled, JWT_SECRET, CORS_ORIGINS, STORAGE_BACKEND=db, SCHEDULER_ENABLED=false). Database changes: `DATABASE_URL=<direct url> python backend/scripts/provision.py`. Offers expire on request traffic (no background loop on serverless). The Render notes below are an alternative host.

# Deploying NammaFix on free tiers

| Part | Where | Cost | Notes |
|---|---|---|---|
| Website | GitHub Pages (already deployed) | free | static files |
| Database | Neon free Postgres | free, no card | sleeps after 5 min idle; ~1 GB storage |
| API | Render free web service (`render.yaml`) | free | sleeps when idle; first request after a pause is slow |

## 1. Database (you)
1. Create a free project at neon.com. Copy the **connection string** (`postgresql://…?sslmode=require`).
2. Treat it as a password. It goes only into Render's environment settings and your own terminal, never into the repo or the website.

## 2. Prepare the database
```
cd backend
DATABASE_URL='postgresql://…' python scripts/provision.py
```
Creates the roles, applies all migrations, and records them. Re-running is safe.

## 3. API
Render dashboard → New → Blueprint → pick this repo → paste `DATABASE_URL` when asked. Render generates `JWT_SECRET`.
Check `https://<service>.onrender.com/health` and `/docs`.

## 4. Connect the website
GitHub repo → Settings → Secrets and variables → Actions → **Variables** → `VITE_API_URL` = the Render URL. Re-run the Pages workflow.

## 4b. Persistent file storage
`neon buckets create nammafix-files`, then `neon credentials create --scope storage:read --scope storage:write --name nammafix-api`, and copy the endpoint, region and key pair into the `S3_*` settings in Render.

## 5. First admin
Register on the site, then: `DATABASE_URL='…' python scripts/provision.py --admin you@example.com`.
Use a strong password for that account. Nothing else is created automatically, and no demo data exists.

## Limits to expect
Both free tiers sleep when idle (slow first request) and have monthly compute caps. Password reset by email is unavailable until an email provider is added. Without `S3_*` settings, uploads go to the API's disk, which Render's free tier wipes on every restart. Set the `S3_*` variables (Neon object storage or any S3-compatible bucket) before accepting real documents.

## Enabling Google sign-in
1. Google Cloud Console → APIs & Services → Credentials → Create credentials → **OAuth client ID** → Web application.
2. Authorised JavaScript origins: `https://pranayviswaraj.github.io` (add `http://localhost:5199` for local testing).
3. Copy the **Client ID** (public, not secret). Set it as `GOOGLE_CLIENT_ID` in Vercel (`vercel env add GOOGLE_CLIENT_ID production`) and redeploy the API. The "Continue with Google" button then goes live automatically.

## Accessibility check
`axe-core` colour-contrast audit: 0 violations across public pages, auth pages and signed-in account pages, in both light and dark themes.
