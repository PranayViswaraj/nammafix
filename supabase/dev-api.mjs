// Local backend test console: persistent Postgres + a tiny HTTP API to call the real RPC functions as any test user.
// Usage: npm run db:api   then open http://127.0.0.1:54330   (Ctrl+C to stop)
// DEV ONLY: binds to 127.0.0.1, uses stand-in auth, and must never be exposed publicly.
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'
import http from 'node:http'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const dir = resolve(here, '..', '.localdb')
const fresh = !existsSync(join(dir, 'PG_VERSION'))
const PGPORT = 54322, PORT = Number(process.env.PORT || 54330)
const server = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'postgres', port: PGPORT, persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'] })
if (fresh) await server.initialise()
await server.start()
const conf = { host: 'localhost', port: PGPORT, user: 'postgres', password: 'postgres' }
if (fresh) {
  await server.createDatabase('nammafix')
  const c = new pg.Client({ ...conf, database: 'nammafix' }); await c.connect()
  await c.query(readFileSync(join(here, 'tests', '00_bootstrap.sql'), 'utf8'))
  for (const f of readdirSync(join(here, 'migrations')).sort()) await c.query(readFileSync(join(here, 'migrations', f), 'utf8'))
  await c.end()
}
const pool = new pg.Pool({ ...conf, database: 'nammafix', max: 4 })
const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
const body = req => new Promise(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { r(JSON.parse(d || '{}')) } catch { r({}) } }) })

async function asUser(userId, fn) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    if (userId) { await c.query(`set local role authenticated`); await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]) }
    else await c.query('set local role anon')
    const out = await fn(c); await c.query('commit'); return out
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}

const routes = {
  'GET /api/health': async () => ({ ok: true, db: (await pool.query('select version()')).rows[0].version }),
  'GET /api/functions': async () => (await pool.query(`select p.proname as name, pg_get_function_arguments(p.oid) as args, pg_get_function_result(p.oid) as returns
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname !~ '^_' and p.prokind = 'f' order by 1`)).rows,
  'GET /api/users': async () => (await pool.query(`select u.id, u.email, p.full_name, coalesce(array_agg(r.role) filter (where r.role is not null), '{}') as roles
      from auth.users u left join public.profiles p on p.id = u.id left join public.user_roles r on r.user_id = u.id group by 1,2,3 order by u.email`)).rows,
  'POST /api/users': async (_q, b) => {
    const email = String(b.email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('Valid email required')
    const id = (await pool.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, JSON.stringify({ full_name: b.name || email.split('@')[0] })])).rows[0].id
    if (b.admin) await pool.query(`insert into public.user_roles (user_id, role) values ($1,'ADMIN') on conflict do nothing`, [id])
    return { id, email }
  },
  'POST /api/rpc': async (q, b) => {
    const fn = String(b.fn || ''); if (!/^[a-z][a-z0-9_]*$/.test(fn)) throw new Error('Bad function name')
    const known = await pool.query(`select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1 and p.proname !~ '^_'`, [fn])
    if (!known.rowCount) throw new Error('Unknown function')
    const args = b.args && typeof b.args === 'object' ? b.args : {}
    const keys = Object.keys(args).filter(k => /^[a-z][a-z0-9_]*$/.test(k))
    const vals = keys.map(k => typeof args[k] === 'object' && args[k] !== null && !Array.isArray(args[k]) || (Array.isArray(args[k]) && typeof args[k][0] === 'object') ? JSON.stringify(args[k]) : Array.isArray(args[k]) ? `{${args[k].map(x => `"${String(x).replace(/"/g, '\\"')}"`).join(',')}}` : args[k])
    const sql = `select * from public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')})`
    return asUser(b.user || null, async c => { const r = await c.query(sql, vals); return r.rows.length === 1 && Object.keys(r.rows[0]).length === 1 && r.rows[0][fn] !== undefined ? r.rows[0][fn] : r.rows })
  },
  'POST /api/sql': async (_q, b) => { // read-only table peek, as the chosen user (RLS applies)
    const t = String(b.table || ''); if (!/^[a-z_]+$/.test(t)) throw new Error('Bad table')
    return asUser(b.user || null, async c => (await c.query(`select * from public.${t} limit 50`)).rows)
  },
}
const page = readFileSync(join(here, 'dev-console.html'), 'utf8')
http.createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://x').pathname
    if (req.method === 'GET' && path === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page) }
    const h = routes[`${req.method} ${path}`]; if (!h) return json(res, 404, { error: 'Not found' })
    json(res, 200, await h(req, req.method === 'POST' ? await body(req) : {}))
  } catch (e) { json(res, 400, { error: e.message }) }
}).listen(PORT, '127.0.0.1', () => console.log(`\nBackend test console: http://127.0.0.1:${PORT}\nPostgres: postgresql://postgres:postgres@localhost:${PGPORT}/nammafix\nCtrl+C to stop.`))
const stop = async () => { await pool.end(); await server.stop(); process.exit(0) }
process.on('SIGINT', stop); process.on('SIGTERM', stop)
