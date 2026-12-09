/** Client for the NammaFix FastAPI backend. It offers the same small surface the pages already use
 *  (from().select/insert/update/delete, rpc, auth, storage), but every call goes to the API, which authenticates the user
 *  and runs the query as that user under Row Level Security. No database credentials ever reach the browser. */
export const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '')

interface Tokens { access_token: string; refresh_token: string; expires_at: number }
export interface ApiUser { id: string; email: string | null }
export interface ApiSession extends Tokens { user: ApiUser }
type Err = { message: string; status?: number; code?: string } | null
type Res<T> = { data: T; error: Err; count?: number | null }

const KEY = 'nammafix.session'
const listeners = new Set<(e: string, s: ApiSession | null) => void>()
let current: ApiSession | null = null
try { current = JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { current = null }

function userOf(token: string): ApiUser {
  try { const c = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return { id: c.sub, email: c.email ?? null } } catch { return { id: '', email: null } }
}
function setSession(t: { access_token: string; refresh_token: string; expires_in: number } | null, event: string) {
  current = t ? { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Math.floor(Date.now() / 1000) + t.expires_in, user: userOf(t.access_token) } : null
  try { current ? localStorage.setItem(KEY, JSON.stringify(current)) : localStorage.removeItem(KEY) } catch { /* private mode */ }
  listeners.forEach(l => l(event, current))
}

let refreshing: Promise<boolean> | null = null
function refresh(): Promise<boolean> {
  if (!current) return Promise.resolve(false)
  refreshing ??= fetch(`${API_URL}/api/v1/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: current.refresh_token }) })
    .then(async r => { if (!r.ok) { setSession(null, 'SIGNED_OUT'); return false } setSession(await r.json(), 'TOKEN_REFRESHED'); return true })
    .catch(() => false).finally(() => { refreshing = null })
  return refreshing
}

async function call(path: string, init: RequestInit & { json?: unknown } = {}, retry = true): Promise<{ ok: boolean; status: number; body: any }> {
  if (current && current.expires_at - 30 < Date.now() / 1000) await refresh()
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) }
  if (init.json !== undefined) headers['Content-Type'] = 'application/json'
  if (current) headers.Authorization = `Bearer ${current.access_token}`
  let r: Response
  try { r = await fetch(`${API_URL}/api/v1${path}`, { ...init, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body }) }
  catch { return { ok: false, status: 0, body: { error: { message: 'Network problem. Please check your connection and try again.' } } } }
  if (r.status === 401 && retry && current && await refresh()) return call(path, init, false)
  const text = r.status === 204 ? '' : await r.text()
  let body: any = null; try { body = text ? JSON.parse(text) : null } catch { body = { error: { message: 'Unexpected response from server.' } } }
  return { ok: r.ok, status: r.status, body }
}
const toErr = (r: { status: number; body: any }): Err => ({ message: r.body?.error?.message ?? 'Something went wrong. Please try again.', status: r.status, code: r.body?.error?.code })

type Filter = { col: string; op: string; val?: unknown; negate?: boolean }
class QueryBuilder<T = any> implements PromiseLike<Res<T>> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private q: Record<string, unknown> = { filters: [] as Filter[], order: [] as unknown[] }
  private mode: 'many' | 'single' | 'maybe' = 'many'
  constructor(table: string) { this.q.table = table }
  select(cols = '*', opts?: { count?: 'exact'; head?: boolean }) { if (this.op !== 'select') this.q.returning = true; this.q.select = cols; if (opts?.count) this.q.count = true; if (opts?.head) this.q.head = true; return this }
  insert(values: unknown) { this.op = 'insert'; this.q.values = values; return this }
  update(values: unknown) { this.op = 'update'; this.q.values = values; return this }
  delete() { this.op = 'delete'; return this }
  private f(col: string, op: string, val?: unknown, negate = false) { (this.q.filters as Filter[]).push({ col, op, val, negate }); return this }
  eq(c: string, v: unknown) { return this.f(c, 'eq', v) }
  neq(c: string, v: unknown) { return this.f(c, 'neq', v) }
  gt(c: string, v: unknown) { return this.f(c, 'gt', v) }
  gte(c: string, v: unknown) { return this.f(c, 'gte', v) }
  lt(c: string, v: unknown) { return this.f(c, 'lt', v) }
  lte(c: string, v: unknown) { return this.f(c, 'lte', v) }
  ilike(c: string, v: string) { return this.f(c, 'ilike', v) }
  is(c: string, v: null | boolean) { return this.f(c, 'is', v) }
  in(c: string, v: unknown[]) { return this.f(c, 'in', v) }
  not(c: string, op: string, v: unknown) { return this.f(c, op, v, true) }
  order(c: string, o?: { ascending?: boolean }) { (this.q.order as unknown[]).push({ col: c, asc: o?.ascending !== false }); return this }
  limit(n: number) { this.q.limit = n; return this }
  single() { this.mode = 'single'; this.q.limit = 1; return this }
  maybeSingle() { this.mode = 'maybe'; this.q.limit = 1; return this }
  then<A = Res<T>, B = never>(ok?: ((v: Res<T>) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) { return this.run().then(ok, bad) }
  private async run(): Promise<Res<T>> {
    const r = await call('/data/query', { method: 'POST', json: { ...this.q, op: this.op } })
    if (!r.ok) return { data: null as T, error: toErr(r), count: null }
    let data = r.body.data
    if (this.mode !== 'many' && Array.isArray(data)) {
      if (data.length === 0 && this.mode === 'single') return { data: null as T, error: { message: 'No matching record found.' } }
      data = data[0] ?? null
    }
    return { data: data as T, error: null, count: r.body.count ?? null }
  }
}

const bucket = (name: string) => ({
  async upload(path: string, file: Blob) {
    const fd = new FormData(); fd.append('bucket', name); fd.append('path', path); fd.append('file', file)
    const r = await call('/files/upload', { method: 'POST', body: fd })
    return { data: r.ok ? { path } : null, error: r.ok ? null : toErr(r) }
  },
  async createSignedUrls(paths: string[], ttl = 300) {
    const r = await call('/files/sign', { method: 'POST', json: { bucket: name, paths, ttl } })
    return { data: r.ok ? (r.body.data as { path: string; url: string | null }[]).map(x => ({ path: x.path, signedUrl: x.url })) : null, error: r.ok ? null : toErr(r) }
  },
  async createSignedUrl(path: string, ttl = 300) {
    const r = await this.createSignedUrls([path], ttl)
    return { data: r.data?.[0]?.signedUrl ? { signedUrl: r.data[0].signedUrl } : null, error: r.error }
  },
})

export const api = {
  from: (t: string) => new QueryBuilder(t),
  async rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<Res<T>> {
    const r = await call(`/data/rpc/${fn}`, { method: 'POST', json: args ?? {} })
    return r.ok ? { data: r.body.data as T, error: null } : { data: null as T, error: toErr(r) }
  },
  storage: { from: bucket },
  auth: {
    async getSession() { return { data: { session: current } } },
    onAuthStateChange(cb: (e: string, s: ApiSession | null) => void) { listeners.add(cb); return { data: { subscription: { unsubscribe: () => { listeners.delete(cb) } } } } },
    async signInWithPassword(c: { email: string; password: string }) {
      const r = await call('/auth/login', { method: 'POST', json: c })
      if (!r.ok) return { data: { session: null }, error: toErr(r) }
      setSession(r.body, 'SIGNED_IN'); return { data: { session: current }, error: null }
    },
    async signUp(c: { email: string; password: string; options?: { data?: { full_name?: string; phone?: string; date_of_birth?: string; gender?: string } } }) {
      const r = await call('/auth/register', { method: 'POST', json: { email: c.email, password: c.password, full_name: c.options?.data?.full_name ?? '', phone: c.options?.data?.phone ?? null, date_of_birth: c.options?.data?.date_of_birth || null, gender: c.options?.data?.gender || null } })
      if (!r.ok) return { data: { session: null }, error: toErr(r) }
      setSession(r.body, 'SIGNED_IN'); return { data: { session: current }, error: null }
    },
    async signOut() {
      if (current) await call('/auth/logout', { method: 'POST', json: { refresh_token: current.refresh_token } })
      setSession(null, 'SIGNED_OUT'); return { error: null }
    },
    async resetPasswordForEmail(email: string, _o?: unknown) {
      const r = await call('/auth/forgot', { method: 'POST', json: { email } })
      return { data: null, error: r.ok ? null : toErr(r) }
    },
    async resetWithToken(token: string, newPassword: string) {
      const r = await call('/auth/reset', { method: 'POST', json: { token, new_password: newPassword } })
      return { error: r.ok ? null : toErr(r) }
    },
    async signInWithGoogle(credential: string) {
      const r = await call('/auth/google', { method: 'POST', json: { credential } })
      if (!r.ok) return { data: { session: null }, error: toErr(r) }
      setSession(r.body, 'SIGNED_IN'); return { data: { session: current }, error: null }
    },
    async providers(): Promise<{ google_client_id: string | null; email_reset: boolean }> {
      const r = await call('/auth/providers'); return r.ok ? r.body : { google_client_id: null, email_reset: false }
    },
    async updateUser(_a: { password: string }) {
      return { data: null, error: { message: 'Use "Change password" from your account while signed in.' } as Err }
    },
  },
}
