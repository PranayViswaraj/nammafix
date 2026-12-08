import { useState } from 'react'
import { Link, NavLink, Outlet, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { supabase, isConfigured } from '../lib/supabase'
import { useAsync } from '../lib/hooks'
import type { Role } from '../lib/types'

function useSettings() {
  return useAsync(async () => {
    const { data } = await supabase.from('system_settings').select('key,value').eq('is_public', true)
    return Object.fromEntries((data ?? []).map(r => [r.key, r.value])) as Record<string, string | boolean | null>
  })
}

export function Layout() {
  const { session, roles, loading } = useAuth()
  const [open, setOpen] = useState(false)
  const { data: settings } = useSettings()
  const loc = useLocation()
  const home = roles.includes('ADMIN') ? '/admin' : roles.includes('TECHNICIAN') ? '/technician' : '/account'
  const phone = settings?.support_phone as string | null | undefined
  const email = settings?.support_email as string | null | undefined
  const hours = settings?.support_hours as string | null | undefined
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      {!isConfigured && <div className="banner">Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.</div>}
      <header className="site"><div className="container bar">
        <Link to="/" className="logo">Namma<span>Fix</span></Link>
        <button className="menu-btn" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>☰</button>
        <nav className={`main ${open ? 'open' : ''}`} onClick={() => setOpen(false)} aria-label="Main">
          <NavLink to="/services">Services</NavLink><NavLink to="/how-it-works">How it works</NavLink>
          <NavLink to="/become-a-technician">Become a technician</NavLink><NavLink to="/help">Help</NavLink>
          {!loading && (session
            ? <><NavLink to={home}>My account</NavLink><button className="link" onClick={() => supabase.auth.signOut()}>Log out</button></>
            : <><NavLink to="/login" state={{ from: loc.pathname }}>Log in</NavLink><Link className="btn sm" to="/register">Sign up</Link></>)}
        </nav>
      </div></header>
      <main id="main"><Outlet /></main>
      <footer className="site"><div className="container">
        <div className="grid g4">
          <div><h3>NammaFix</h3><p className="small">Your Neighbourhood. Your Trusted Service Partner.</p><p className="small">Launching in Chennai, Tamil Nadu.</p></div>
          <div><h3>Company</h3><p className="small"><Link to="/about">About us</Link><br /><Link to="/how-it-works">How it works</Link><br /><Link to="/become-a-technician">Become a technician</Link><br /><Link to="/contact">Contact</Link></p></div>
          <div><h3>Support</h3><p className="small"><Link to="/help">Help centre &amp; FAQs</Link><br />
            {phone ? <>Phone: <a href={`tel:${phone}`}>{phone}</a><br /></> : null}{email ? <>Email: <a href={`mailto:${email}`}>{email}</a><br /></> : null}{hours ? <>Hours: {hours}</> : null}
            {!phone && !email && <span>Use in-app support after logging in.</span>}</p></div>
          <div><h3>Policies</h3><p className="small"><Link to="/terms">Terms &amp; Conditions</Link><br /><Link to="/privacy">Privacy Policy</Link><br /><Link to="/cancellation-policy">Cancellation Policy</Link><br /><Link to="/refund-policy">Refund Policy</Link></p></div>
        </div>
        <p className="small" style={{ marginTop: 24 }}>© {new Date().getFullYear()} NammaFix. All rights reserved.</p>
      </div></footer>
    </>
  )
}

/** Route guard. Real enforcement is in the database (RLS); this only improves UX. */
export function RequireRole({ role, children }: { role?: Role; children: React.ReactNode }) {
  const { session, roles, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <div className="container block"><p>Loading…</p></div>
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  if (role && !roles.includes(role)) return <div className="container block"><h1>Access denied</h1><p>You do not have access to this area.</p></div>
  return <>{children}</>
}
