import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { isConfigured, supabase, usingApi } from '../../lib/supabase'
import { API_URL } from '../../lib/api'
import { useAction } from '../../components/ui'
import { usePageMeta } from '../../lib/hooks'
import { Photo } from '../../components/Photo'
import { Glyph } from '../../components/Glyphs'
import { Logo } from '../../components/Logo'

const PHONE = /^[+0-9 ]{10,15}$/
const SLIDES = [
  { slug: 'plumbing', i: 0, line: 'Leaks and taps, fixed properly', sub: 'Plumbers who are identity-checked and skill-assessed before their first job.' },
  { slug: 'electrical', i: 0, line: 'Safe wiring, written estimates', sub: 'Anything beyond a simple swap is quoted in writing. You approve before work starts.' },
  { slug: 'appliance-repair', i: 0, line: 'Appliances diagnosed, not guessed', sub: 'Parts are itemised in the estimate before they are fitted.' },
  { slug: 'carpentry', i: 0, line: 'Doors, locks and furniture', sub: 'Repairs done at home, with materials listed separately.' },
]
const POINTS = [['shield', 'Verified technicians', 'Identity, phone, references and skills are checked first.'], ['receipt', 'Prices you can follow', 'Labour, parts and tax listed line by line.'], ['code', 'Arrival code', 'A 4-digit code only you hold starts every visit.']] as const

function Showcase() {
  const [k, setK] = useState(0)
  useEffect(() => { const t = setInterval(() => setK(x => (x + 1) % SLIDES.length), 5000); return () => clearInterval(t) }, [])
  return <aside className="authside" aria-label="About NammaFix">
    <div className="authslides" aria-hidden="true">{SLIDES.map((s, n) => <div key={s.slug} className={`authslide ${n === k ? 'on' : ''}`}><Photo slug={s.slug} i={s.i} w={1000} ratio="auto" /></div>)}</div>
    <div className="authshade" />
    <div className="authcopy">
      <Link to="/" className="logo" aria-label="NammaFix home"><Logo /></Link>
      <div className="authhead" key={k} aria-live="polite"><h2>{SLIDES[k].line}</h2><p>{SLIDES[k].sub}</p></div>
      <ul className="authpoints">{POINTS.map(([g, t, d]) => <li key={t}><Glyph name={g} size={40} /><span><strong>{t}</strong>{d}</span></li>)}</ul>
      <div className="authdots">{SLIDES.map((s, n) => <button key={s.slug} className={n === k ? 'on' : ''} aria-label={`Show slide ${n + 1}`} onClick={() => setK(n)} />)}</div>
      <p className="authnote">Illustrative stock photography, not NammaFix technicians.</p>
    </div>
  </aside>
}

function Shell({ children, tab }: { children: ReactNode; tab?: 'login' | 'register' }) {
  return <div className="authwrap"><Showcase />
    <main className="authmain"><div className="authcard">
      {tab && <div className="authtabs" role="tablist"><Link role="tab" aria-selected={tab === 'login'} className={tab === 'login' ? 'on' : ''} to="/login">Log in</Link><Link role="tab" aria-selected={tab === 'register'} className={tab === 'register' ? 'on' : ''} to="/register">Sign up</Link></div>}
      <Status />{children}
    </div></main></div>
}

/** Says plainly when the site is not connected to a server, and checks the server when it is. */
function Status() {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => { if (!usingApi) return; let live = true; fetch(`${API_URL}/health`).then(r => live && setOk(r.ok)).catch(() => live && setOk(false)); return () => { live = false } }, [])
  if (!isConfigured) return <div className="authwarn" role="status"><strong>Preview mode.</strong> This site is not connected to a server yet, so accounts cannot be created or used here.</div>
  if (ok === false) return <div className="authwarn" role="alert"><strong>Cannot reach the server</strong> at {API_URL}. Make sure it is running, and that you opened this page from an allowed address (for example http://127.0.0.1:5199).</div>
  return null
}

function Field({ id, label, hint, right, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: string; right?: ReactNode }) {
  return <div className="afield"><label htmlFor={id}>{label}</label><div className="ainput"><input id={id} {...p} />{right}</div>{hint && <small>{hint}</small>}</div>
}

function Password({ id, label, value, onChange, auto, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; auto: string; hint?: string }) {
  const [show, setShow] = useState(false)
  return <Field id={id} label={label} hint={hint} type={show ? 'text' : 'password'} required autoComplete={auto} value={value} onChange={e => onChange(e.target.value)}
    right={<button type="button" className="eye" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>} />
}

export function strength(p: string) {
  const checks = [p.length >= 10, /[a-z]/i.test(p) && /\d/.test(p), /[A-Z]/.test(p) && /[a-z]/.test(p), /[^A-Za-z0-9]/.test(p) || p.length >= 14]
  const n = p ? checks.filter(Boolean).length : 0
  return { n, label: ['', 'Weak', 'Fair', 'Good', 'Strong'][n], ok: checks[0] && checks[1] }
}

export function Login() {
  usePageMeta('Log in', 'Log in to your NammaFix account.')
  const nav = useNavigate(); const loc = useLocation()
  const from = (loc.state as { from?: string } | null)?.from ?? '/account'
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const { busy, run, msg } = useAction()
  return <Shell tab="login"><form onSubmit={async e => {
    e.preventDefault()
    const ok = await run(async () => { const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw new Error(/network|reach/i.test(error.message) ? error.message : 'Incorrect email or password.'); return true })
    if (ok) nav(from, { replace: true })
  }}>
    <h1>Welcome back</h1><p className="asub">Log in to manage your bookings and track your technician.</p>{msg}
    <Field id="e" label="Email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} />
    <Password id="p" label="Password" value={password} onChange={setPassword} auto="current-password" />
    <div className="arow"><span /><Link to="/forgot-password">Forgot password?</Link></div>
    <button className="btn abtn" disabled={busy || !isConfigured}>{busy ? 'Logging in…' : 'Log in'}</button>
    <p className="aalt">New to NammaFix? <Link to="/register">Create an account</Link></p>
    <p className="aalt aterms">Technician? <Link to="/become-a-technician">Apply to join</Link></p>
  </form></Shell>
}

export function Register() {
  usePageMeta('Create your account', 'Sign up for NammaFix to book trusted home services in Chennai.')
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', consent: false })
  const nav = useNavigate()
  const { busy, run, msg } = useAction()
  const set = (k: string, v: string | boolean) => setF(s => ({ ...s, [k]: v }))
  const st = strength(f.password)
  return <Shell tab="register"><form onSubmit={async e => {
    e.preventDefault()
    await run(async () => {
      const phone = f.phone.trim()
      if (!PHONE.test(phone)) throw new Error('Enter a valid phone number, for example 9876543210.')
      if (!st.ok) throw new Error('Password needs at least 10 characters, with letters and numbers.')
      const { data, error } = await supabase.auth.signUp({ email: f.email.trim(), password: f.password, options: { data: { full_name: f.name.trim(), phone }, emailRedirectTo: window.location.origin + import.meta.env.BASE_URL + 'login' } })
      if (error) throw error
      if (f.consent && data.session) await supabase.from('profiles').update({ marketing_consent: true }).eq('id', data.session.user.id)
      if (data.session) nav('/account'); else nav('/login')
    })
  }}>
    <h1>Create your account</h1><p className="asub">Book verified technicians in Chennai. Free to join, pay only after the job.</p>{msg}
    <Field id="n" label="Full name" required maxLength={120} autoComplete="name" placeholder="As on your ID" value={f.name} onChange={e => set('name', e.target.value)} />
    <Field id="e" label="Email" type="email" required autoComplete="email" placeholder="you@example.com" value={f.email} onChange={e => set('email', e.target.value)} />
    <Field id="ph" label="Phone" type="tel" required autoComplete="tel" placeholder="+91 98765 43210" hint="Shared with your technician only after they accept a job." value={f.phone} onChange={e => set('phone', e.target.value)} />
    <Password id="pw" label="Password" value={f.password} onChange={v => set('password', v)} auto="new-password" hint="At least 10 characters, with letters and numbers." />
    <div className={`meter m${st.n}`} aria-live="polite"><span><i /><i /><i /><i /></span><em>{st.label}</em></div>
    <label className="acheck"><input type="checkbox" checked={f.consent} onChange={e => set('consent', e.target.checked)} /> Send me offers and reminders (optional)</label>
    <button className="btn abtn" disabled={busy || !isConfigured}>{busy ? 'Creating account…' : 'Create account'}</button>
    <p className="aalt aterms">By signing up you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</p>
    <p className="aalt">Already registered? <Link to="/login">Log in</Link></p>
  </form></Shell>
}

export function ForgotPassword() {
  usePageMeta('Reset password', 'Reset your NammaFix password.')
  const [email, setEmail] = useState('')
  const { busy, run, msg } = useAction()
  return <Shell><form onSubmit={e => { e.preventDefault(); run(async () => { const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + import.meta.env.BASE_URL + 'reset-password' }); if (error) throw error }, 'If that email has an account, a reset link is on its way.') }}>
    <h1>Reset your password</h1><p className="asub">Enter your email and we will send a reset link.</p>{msg}
    <Field id="e" label="Email" type="email" required placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} />
    <button className="btn abtn" disabled={busy}>Send reset link</button>
    <p className="aalt"><Link to="/login">Back to log in</Link></p>
  </form></Shell>
}

export function ResetPassword() {
  const [pw, setPw] = useState(''); const nav = useNavigate()
  const { busy, run, msg } = useAction()
  return <Shell><form onSubmit={async e => { e.preventDefault(); const ok = await run(async () => { if (!strength(pw).ok) throw new Error('Password needs at least 10 characters, with letters and numbers.'); const { error } = await supabase.auth.updateUser({ password: pw }); if (error) throw error; return true }, 'Password updated.'); if (ok) setTimeout(() => nav('/account'), 800) }}>
    <h1>Choose a new password</h1>{msg}
    <Password id="p" label="New password" value={pw} onChange={setPw} auto="new-password" hint="At least 10 characters, with letters and numbers." />
    <button className="btn abtn" disabled={busy}>Update password</button>
  </form></Shell>
}
