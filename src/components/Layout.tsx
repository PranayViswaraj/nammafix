import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { supabase, isConfigured } from '../lib/supabase'
import { fmtDate, useAsync } from '../lib/hooks'
import type { Role } from '../lib/types'
import { useCatalogue } from '../pages/public/Home'
import { PLANNED } from '../pages/public/planned'
import { GlobalFX } from './motion'
import { Icon, catIcon } from './icons'
import { ALL_PICS } from '../lib/photos'
import { Logo } from './Logo'

function useSettings() {
  return useAsync(async () => {
    if (!isConfigured) return {} as Record<string, string | boolean | null>
    const { data } = await supabase.from('system_settings').select('key,value').eq('is_public', true)
    return Object.fromEntries((data ?? []).map(r => [r.key, r.value])) as Record<string, string | boolean | null>
  })
}

function ThemeToggle() {
  const [t, setT] = useState(document.documentElement.dataset.theme ?? 'light')
  const flip = () => { const n = t === 'dark' ? 'light' : 'dark'; setT(n); document.documentElement.dataset.theme = n; try { localStorage.setItem('nf-theme', n) } catch { /* private mode */ } }
  return <button className="iconbtn" onClick={flip} aria-label={`Switch to ${t === 'dark' ? 'light' : 'dark'} theme`} title="Toggle theme">{t === 'dark' ? <Icon.sun /> : <Icon.moon />}</button>
}

function Bell() {
  const { session } = useAuth()
  const [open, setOpen] = useState(false)
  const [n, setN] = useState(0)
  const [items, setItems] = useState<{ id: string; title: string; body: string | null; created_at: string; read_at: string | null }[]>([])
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!session) return
    const load = () => supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null).then(r => setN(r.count ?? 0))
    load(); const t = setInterval(load, 30000); return () => clearInterval(t)
  }, [session])
  useEffect(() => { const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h) }, [])
  if (!session) return null
  return <div ref={ref} style={{ position: 'relative' }}>
    <button className="iconbtn" aria-label={`Notifications${n ? `, ${n} unread` : ''}`} aria-expanded={open} onClick={async () => { setOpen(!open); if (!open) { const { data } = await supabase.from('notifications').select('id,title,body,created_at,read_at').order('created_at', { ascending: false }).limit(6); setItems(data ?? []) } }}>
      <Icon.bell />{n > 0 && <span className="dot">{n > 9 ? '9+' : n}</span>}</button>
    {open && <div className="pop" role="menu">{items.length === 0 ? <p className="muted small" style={{ padding: 10, margin: 0 }}>No notifications yet.</p> : items.map(i => <Link key={i.id} to="/account/notifications" className="item" onClick={() => setOpen(false)}>
      <strong style={{ opacity: i.read_at ? .6 : 1 }}>{i.title}</strong><br /><span className="small muted">{i.body} · {fmtDate(i.created_at)}</span></Link>)}
      <Link to="/account/notifications" className="item" onClick={() => setOpen(false)} style={{ textAlign: 'center', color: 'var(--accent)' }}>View all</Link></div>}
  </div>
}

function NavTabs({ open }: { open: boolean }) {
  const ref = useRef<HTMLElement>(null); const loc = useLocation()
  const [ind, setInd] = useState({ l: 0, w: 0, o: 0 })
  useLayoutEffect(() => {
    const place = () => { const a = ref.current?.querySelector('a.active') as HTMLElement | null; setInd(a ? { l: a.offsetLeft, w: a.offsetWidth, o: 1 } : i => ({ ...i, o: 0 })) }
    place(); window.addEventListener('resize', place); return () => window.removeEventListener('resize', place)
  }, [loc.pathname, open])
  return <nav ref={ref} className={`tabsnav ${open ? 'open' : ''}`} aria-label="Main">
    <span className="indicator" style={{ transform: `translateX(${ind.l}px)`, width: ind.w, opacity: ind.o }} />
    <NavLink to="/" end>Overview</NavLink><NavLink to="/services">Services</NavLink><NavLink to="/how-it-works">How it works</NavLink><NavLink to="/become-a-technician">Technicians</NavLink><NavLink to="/help">Help</NavLink>
  </nav>
}

/** Ctrl/⌘+K command palette: jump to any page or live service. */
function Palette({ onClose }: { onClose: () => void }) {
  const nav = useNavigate(); const { session } = useAuth(); const cat = useCatalogue()
  const [q, setQ] = useState(''); const [sel, setSel] = useState(0)
  const pages: [string, string][] = [['Services', '/services'], ['How it works', '/how-it-works'], ['Become a technician', '/become-a-technician'], ['Help centre & FAQs', '/help'], ['Contact', '/contact'], ['About NammaFix', '/about'], [session ? 'My account' : 'Log in', session ? '/account' : '/login']]
  const live = (cat.data?.services ?? []).map(s => [s.name, `/service/${s.slug}`, 'Service'] as [string, string, string])
  const soon = PLANNED.filter(p => !cat.data?.categories.some(c => c.slug === p.slug)).map(p => [p.name, `/services/${p.slug}`, 'Opening soon'] as [string, string, string])
  const all: [string, string, string][] = [...live, ...soon, ...pages.map(p => [p[0], p[1], 'Page'] as [string, string, string])]
  const res = all.filter(r => r[0].toLowerCase().includes(q.toLowerCase())).slice(0, 9)
  const go = (to: string) => { nav(to); onClose() }
  return <div className="overlay" onMouseDown={onClose}><div className="palette" role="dialog" aria-label="Search" onMouseDown={e => e.stopPropagation()}>
    <input autoFocus placeholder="Search services and pages…" value={q} onChange={e => { setQ(e.target.value); setSel(0) }}
      onKeyDown={e => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, res.length - 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)) } if (e.key === 'Enter' && res[sel]) go(res[sel][1]) }} />
    <div className="list">{res.length === 0 && <p className="muted" style={{ padding: 14 }}>Nothing found.</p>}
      {res.map((r, i) => <a key={r[1] + r[0]} href={r[1]} className={i === sel ? 'sel' : ''} onMouseEnter={() => setSel(i)} onClick={e => { e.preventDefault(); go(r[1]) }}><span>{r[0]}</span><span className="muted small">{r[2]}</span></a>)}</div></div></div>
}

export function Layout() {
  const { session, roles, loading, profile } = useAuth()
  const [open, setOpen] = useState(false)
  const [pal, setPal] = useState(false)
  const { data: settings } = useSettings()
  const loc = useLocation()
  const home = roles.includes('ADMIN') ? '/admin' : roles.includes('TECHNICIAN') ? '/technician' : '/account'
  const phone = settings?.support_phone as string | null | undefined
  const email = settings?.support_email as string | null | undefined
  const hours = settings?.support_hours as string | null | undefined
  useEffect(() => { window.scrollTo(0, 0); setOpen(false) }, [loc.pathname])
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal(p => !p) } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [])
  return (
    <>
      <GlobalFX />
      <a className="skip" href="#main">Skip to content</a>
      {!isConfigured && <div className="banner">Preview mode: the backend is not connected yet, so sign-in and booking are disabled.</div>}
      <header className="site"><div className="container"><div className="navframe">
        <Link to="/" className="logo" aria-label="NammaFix home"><Logo /></Link>
        <NavTabs open={open} />
        <div className="tools">
          <button className="iconbtn searchbtn" onClick={() => setPal(true)} aria-label="Search"><Icon.search /><span className="kbd">Ctrl K</span></button>
          <ThemeToggle /><Bell />
          {!loading && (session
            ? <><Link className="avatar" to={home} aria-label="My account" title="My account">{(profile?.full_name || session.user.email || '?').trim().slice(0, 1).toUpperCase()}</Link><button className="iconbtn" onClick={() => supabase.auth.signOut()} aria-label="Log out" title="Log out"><Icon.lock /></button></>
            : <><Link className="btn ghost sm" to="/login" state={{ from: loc.pathname }}>Log in</Link><Link className="btn sm wa" to="/register">Sign up</Link></>)}
          <button className="iconbtn menu-btn" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}><Icon.menu /></button>
        </div>
      </div></div></header>
      <nav className="catnav" aria-label="Service categories"><div className="container">{PLANNED.map(p => { const I = Icon[catIcon(p.slug)]; return <NavLink key={p.slug} to={`/services/${p.slug}`}><I />{p.name}</NavLink> })}</div></nav>
      {pal && <Palette onClose={() => setPal(false)} />}
      <main id="main"><div className="page" key={loc.pathname}><Outlet /></div></main>
      <footer className="site"><div className="container">
        <div className="grid g4">
          <div><Link to="/" className="logo" style={{ marginBottom: 12 }}><Logo /></Link><p className="small">Your Neighbourhood. Your Trusted Service Partner.</p><p className="small">Launching in Chennai, Tamil Nadu.</p></div>
          <div><h3>Company</h3><Link to="/about">About us</Link><br /><Link to="/how-it-works">How it works</Link><br /><Link to="/become-a-technician">Become a technician</Link><br /><Link to="/contact">Contact</Link></div>
          <div><h3>Support</h3><Link to="/help">Help centre &amp; FAQs</Link><br />
            {phone ? <>Phone: <a href={`tel:${phone}`}>{phone}</a><br /></> : null}{email ? <>Email: <a href={`mailto:${email}`}>{email}</a><br /></> : null}{hours ? <span className="small">Hours: {hours}</span> : null}
            {!phone && !email && <span className="small">Use in-app support after logging in.</span>}</div>
          <div><h3>Policies</h3><Link to="/terms">Terms &amp; Conditions</Link><br /><Link to="/privacy">Privacy Policy</Link><br /><Link to="/cancellation-policy">Cancellation Policy</Link><br /><Link to="/refund-policy">Refund Policy</Link></div>
        </div>
        <details className="credits"><summary>Photo credits</summary><p className="small">Photographs are illustrative stock images from Unsplash and do not show NammaFix technicians. Credits: {[...new Map(ALL_PICS.map(x => [x.by, x])).values()].map((x, i) => <span key={x.by}>{i ? ', ' : ''}<a href={x.page} target="_blank" rel="noreferrer">{x.by}</a></span>)}.</p></details>
        <p className="small" style={{ marginTop: 30, paddingTop: 20, borderTop: '1px solid var(--line)' }}>© {new Date().getFullYear()} NammaFix. All rights reserved.</p>
      </div></footer>
      <nav className="tabbar" aria-label="Quick navigation">
        <NavLink to="/" end><Icon.home />Home</NavLink><NavLink to="/services"><Icon.list />Services</NavLink>
        <NavLink to={session ? home : '/login'}><Icon.user />{session ? 'Account' : 'Log in'}</NavLink><NavLink to="/help"><Icon.help />Help</NavLink></nav>
    </>
  )
}

/** Route guard. Real enforcement is in the database (RLS); this only improves UX. */
export function RequireRole({ role, children }: { role?: Role; children: React.ReactNode }) {
  const { session, roles, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <div className="container block"><div className="skel"><i /><i /><i /></div></div>
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  if (role && !roles.includes(role)) return <div className="container block"><h1>Access denied</h1><p>You do not have access to this area.</p></div>
  return <>{children}</>
}
