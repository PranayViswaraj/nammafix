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

## 5. First admin
Register on the site, then: `DATABASE_URL='…' python scripts/provision.py --admin you@example.com`.
Use a strong password for that account. Nothing else is created automatically, and no demo data exists.

## Limits to expect
Both free tiers sleep when idle (slow first request) and have monthly compute caps. Password reset by email is unavailable until an email provider is added. Uploaded files are stored on the API's disk, which is wiped on every Render free-tier restart; use a paid disk or object storage before accepting real documents.
