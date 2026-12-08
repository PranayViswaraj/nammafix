// Generates public/sitemap.xml from LIVE data (active categories/services, enabled areas) so we never list pages for services we don't offer.
// Reads VITE_SITE_URL, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY from the environment or .env.local. Falls back to static pages only.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
const env = { ...process.env }
for (const f of ['.env.local', '.env']) if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, '') }
const site = (env.VITE_SITE_URL ?? '').replace(/\/$/, '')
if (!site) { console.warn('sitemap: VITE_SITE_URL not set, skipping'); process.exit(0) }
const urls = ['/', '/services', '/about', '/how-it-works', '/become-a-technician', '/contact', '/help', '/terms', '/privacy', '/cancellation-policy', '/refund-policy']
if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) {
  const get = async q => { const r = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${q}`, { headers: { apikey: env.VITE_SUPABASE_ANON_KEY } }); return r.ok ? r.json() : [] }
  for (const c of await get('service_categories?select=slug&active=eq.true')) urls.push(`/services/${c.slug}`)
  for (const s of await get('services?select=slug&active=eq.true')) urls.push(`/service/${s.slug}`)
  for (const a of await get('service_areas?select=id&enabled=eq.true')) urls.push(`/areas/${a.id}`)
} else console.warn('sitemap: Supabase env missing, static pages only')
writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${site}${u}</loc></url>`).join('\n')}\n</urlset>\n`)
console.log(`sitemap: ${urls.length} URLs written`)
