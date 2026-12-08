import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAction } from '../../components/ui'
import { usePageMeta } from '../../lib/hooks'

const PHONE = /^[+0-9 ]{10,15}$/

export function Login() {
  usePageMeta('Log in', 'Log in to your NammaFix account.')
  const nav = useNavigate(); const loc = useLocation()
  const from = (loc.state as { from?: string } | null)?.from ?? '/account'
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const { busy, run, msg } = useAction()
  return <div className="container block"><form className="form card" onSubmit={async e => {
    e.preventDefault()
    const ok = await run(async () => { const { error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw new Error('Incorrect email or password.'); return true })
    if (ok) nav(from, { replace: true })
  }}>
    <h1>Log in</h1>{msg}
    <label htmlFor="e">Email</label><input id="e" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
    <label htmlFor="p">Password</label><input id="p" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
    <p><button className="btn" disabled={busy} style={{ width: '100%' }}>{busy ? 'Logging in…' : 'Log in'}</button></p>
    <p className="small"><Link to="/forgot-password">Forgot password?</Link> · <Link to="/register">Create account</Link></p>
  </form></div>
}

export function Register() {
  usePageMeta('Create your account', 'Sign up for NammaFix to book trusted home services in Chennai.')
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', consent: false })
  const [sent, setSent] = useState(false)
  const nav = useNavigate()
  const { busy, run, msg } = useAction()
  const set = (k: string, v: string | boolean) => setF(s => ({ ...s, [k]: v }))
  if (sent) return <div className="container block"><div className="form card"><h1>Check your email</h1><p>We sent a confirmation link to <strong>{f.email}</strong>. Open it, then <Link to="/login">log in</Link>.</p></div></div>
  return <div className="container block"><form className="form card" onSubmit={async e => {
    e.preventDefault()
    await run(async () => {
      if (!PHONE.test(f.phone)) throw new Error('Enter a valid phone number.')
      if (f.password.length < 8) throw new Error('Password must be at least 8 characters.')
      const { data, error } = await supabase.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.name.trim(), phone: f.phone.trim() }, emailRedirectTo: window.location.origin + import.meta.env.BASE_URL + 'login' } })
      if (error) throw error
      if (f.consent && data.session) await supabase.from('profiles').update({ marketing_consent: true }).eq('id', data.session.user.id)
      if (data.session) nav('/account'); else setSent(true)
    })
  }}>
    <h1>Create account</h1>{msg}
    <label htmlFor="n">Full name</label><input id="n" required maxLength={120} autoComplete="name" value={f.name} onChange={e => set('name', e.target.value)} />
    <label htmlFor="e">Email</label><input id="e" type="email" required autoComplete="email" value={f.email} onChange={e => set('email', e.target.value)} />
    <label htmlFor="ph">Phone</label><input id="ph" type="tel" required autoComplete="tel" placeholder="9876543210" value={f.phone} onChange={e => set('phone', e.target.value)} />
    <label htmlFor="pw">Password (min 8 characters)</label><input id="pw" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={e => set('password', e.target.value)} />
    <label style={{ fontWeight: 400 }}><input type="checkbox" checked={f.consent} onChange={e => set('consent', e.target.checked)} /> Send me offers and reminders (optional)</label>
    <p className="small muted">By signing up you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</p>
    <p><button className="btn" disabled={busy} style={{ width: '100%' }}>{busy ? 'Creating…' : 'Create account'}</button></p>
    <p className="small">Already registered? <Link to="/login">Log in</Link></p>
  </form></div>
}

export function ForgotPassword() {
  usePageMeta('Reset password', 'Reset your NammaFix password.')
  const [email, setEmail] = useState('')
  const { busy, run, msg } = useAction()
  return <div className="container block"><form className="form card" onSubmit={e => { e.preventDefault(); run(async () => { const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + import.meta.env.BASE_URL + 'reset-password' }); if (error) throw error }, 'If that email has an account, a reset link is on its way.') }}>
    <h1>Reset password</h1>{msg}
    <label htmlFor="e">Email</label><input id="e" type="email" required value={email} onChange={e => setEmail(e.target.value)} />
    <p><button className="btn" disabled={busy}>Send reset link</button></p></form></div>
}

export function ResetPassword() {
  const [pw, setPw] = useState(''); const nav = useNavigate()
  const { busy, run, msg } = useAction()
  return <div className="container block"><form className="form card" onSubmit={async e => { e.preventDefault(); const ok = await run(async () => { if (pw.length < 8) throw new Error('Password must be at least 8 characters.'); const { error } = await supabase.auth.updateUser({ password: pw }); if (error) throw error; return true }, 'Password updated.'); if (ok) setTimeout(() => nav('/account'), 800) }}>
    <h1>Choose a new password</h1>{msg}
    <label htmlFor="p">New password</label><input id="p" type="password" minLength={8} required value={pw} onChange={e => setPw(e.target.value)} />
    <p><button className="btn" disabled={busy}>Update password</button></p></form></div>
}
