// Persistent local PostgreSQL with the NammaFix schema, for inspecting the database during development.
// Usage: npm run db:local   (Ctrl+C to stop; data persists in .localdb/)
// Note: this is plain Postgres with Supabase stand-ins (see tests/00_bootstrap.sql). It has no HTTP API,
// so the web app cannot talk to it. Use `supabase start` (Docker) or a hosted Supabase project for that.
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const dir = resolve(here, '..', '.localdb')
const fresh = !existsSync(join(dir, 'PG_VERSION'))
const server = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'postgres', port: 54322, persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'] })
if (fresh) await server.initialise()
await server.start()
if (fresh) {
  await server.createDatabase('nammafix')
  const c = new pg.Client({ host: 'localhost', port: 54322, user: 'postgres', password: 'postgres', database: 'nammafix' }); await c.connect()
  await c.query(readFileSync(join(here, 'tests', '00_bootstrap.sql'), 'utf8'))
  const m = join(here, 'migrations')
  for (const f of readdirSync(m).sort()) { await c.query(readFileSync(join(m, f), 'utf8')); console.log('applied', f) }
  await c.end()
}
console.log('\nLocal database ready: postgresql://postgres:postgres@localhost:54322/nammafix\nPress Ctrl+C to stop.')
const stop = async () => { await server.stop(); process.exit(0) }
process.on('SIGINT', stop); process.on('SIGTERM', stop)
setInterval(() => {}, 1 << 30)
