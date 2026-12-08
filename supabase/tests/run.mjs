// Runs migrations + marketplace tests against a throwaway embedded PostgreSQL (no Docker/Supabase needed).
// Usage: npm run test:db
import EmbeddedPostgres from 'embedded-postgres'
import pg from 'pg'
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'nf-pg-'))
const server = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'pw', port: 54329, persistent: false, initdbFlags: ['--encoding=UTF8', '--locale=C'] })
let failed = false
try {
  await server.initialise(); await server.start(); await server.createDatabase('nf')
  const c = new pg.Client({ host: 'localhost', port: 54329, user: 'postgres', password: 'pw', database: 'nf' })
  await c.connect()
  c.on('notice', n => { if (/^(PASS|FAIL|===)/.test(n.message)) console.log(n.message) })
  const run = async (label, file) => { process.stdout.write(`-- ${label}\n`); await c.query(readFileSync(file, 'utf8')) }
  await run('bootstrap (Supabase stand-ins)', join(here, '00_bootstrap.sql'))
  const mdir = join(here, '..', 'migrations')
  for (const f of readdirSync(mdir).sort()) await run(`migration ${f}`, join(mdir, f))
  await run('tests', join(here, '01_marketplace_tests.sql'))
  await c.end()
} catch (e) { failed = true; console.error('ERROR:', e.message, e.where ?? '') }
await server.stop(); rmSync(dir, { recursive: true, force: true })
process.exit(failed ? 1 : 0)
