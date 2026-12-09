import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Glyph } from '../../components/Glyphs'
import { Photo } from '../../components/Photo'
import { Alert, Loading, StatusBadge, useAction } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { fmtDate, inr, useAsync, usePageMeta } from '../../lib/hooks'
import { supabase } from '../../lib/supabase'
import type { Address, Booking } from '../../lib/types'
import { useCatalogue } from '../public/Home'
import { AddressForm } from './Book'

export function AccountLayout() {
  const { profile, session } = useAuth()
  const first = (profile?.full_name || session?.user.email || '').split(/[ @]/)[0]
  const addr = useAsync(async () => (await supabase.from('customer_addresses').select('id', { count: 'exact', head: true })).count ?? 0, [])
  const steps = [!!profile?.full_name, !!profile?.phone, !!profile?.date_of_birth, (addr.data ?? 0) > 0]; const pct = 25 * steps.filter(Boolean).length
  const hour = new Date().getHours(); const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  return <div className="container block">
    <section className="dashhead"><div className="dashtext"><p className="eyebrow">Your account</p><h1>{hello}{first ? `, ${first}` : ''}</h1>
      <p className="muted">Everything about your home services in one place: bookings, saved addresses and support.</p>
      <div className="dashmeta">{profile?.public_id && <span className="uidchip" title="Your unique NammaFix user ID">ID <code>{profile.public_id}</code></span>}
        {pct < 100 ? <Link to="/account/profile" className="complchip"><span className="compl"><i style={{ width: `${pct}%` }} /></span>Profile {pct}% complete · finish setup</Link> : <span className="complchip ok">Profile complete</span>}</div></div>
      <div className="dashphoto" aria-hidden="true"><Photo slug="home" i={0} w={700} ratio="16 / 10" /></div></section>
    <div className="tabs">
    <NavLink to="/account" end>My bookings</NavLink><NavLink to="/account/addresses">Addresses</NavLink><NavLink to="/account/profile">Profile</NavLink><NavLink to="/account/notifications">Notifications</NavLink><NavLink to="/support">Support</NavLink></div><Outlet /></div>
}

type Row = Booking & { services?: { name: string; service_categories?: { slug: string } | null } }
const FILTERS = [['all', 'All'], ['active', 'In progress'], ['done', 'Completed'], ['cancelled', 'Cancelled']] as const
const isActive = (s: string) => !['COMPLETED', 'CANCELLED'].includes(s)
const TIPS = [['calendar', 'Be reachable', 'Keep your phone nearby around the slot. Your technician may call before arriving.'], ['code', 'Keep your arrival code private', 'Share the 4-digit code only when the technician is at your door.'], ['receipt', 'Read the estimate', 'For inspection jobs, check labour, materials and tax before you approve. You can reject.'], ['shield', 'Pay after the work', 'Pay by cash or UPI once you are satisfied. Payments are verified before they count.']] as const

export function Bookings() {
  usePageMeta('My bookings', 'Your NammaFix bookings.')
  const [f, setF] = useState<(typeof FILTERS)[number][0]>('all')
  const { data, error, loading } = useAsync(async () => {
    const { data, error } = await supabase.from('bookings').select('*, services(name, service_categories(slug))').order('created_at', { ascending: false })
    if (error) throw error; return data as unknown as Row[]
  })
  if (loading || error) return <Loading error={error} />
  const all = data!; const upcoming = all.filter(b => isActive(b.status)).sort((a, b) => +new Date(a.scheduled_start) - +new Date(b.scheduled_start))
  const shown = all.filter(b => f === 'all' || (f === 'active' && isActive(b.status)) || (f === 'done' && b.status === 'COMPLETED') || (f === 'cancelled' && b.status === 'CANCELLED'))
  const next = upcoming[0]
  const slug = (b: Row) => b.services?.service_categories?.slug ?? 'general'
  return <>
    <div className="actiongrid">{[['home', 'Book a service', 'Browse trades open in Chennai', '/services'], ['pin', 'Saved addresses', 'Add where we should come', '/account/addresses'], ['user', 'Your profile', 'Details and your user ID', '/account/profile'], ['chat', 'Get help', 'Raise or follow a ticket', '/support']].map(([g, t, d, to]) =>
      <Link key={t} to={to} className="card actiontile"><Glyph name={g === 'pin' ? 'home' : g} size={46} /><strong>{t}</strong><span className="muted small">{d}</span></Link>)}</div>
    {all.length > 0 && <div className="statrow"><div className="card stat"><strong>{upcoming.length}</strong><span>In progress</span></div><div className="card stat"><strong>{all.filter(b => b.status === 'COMPLETED').length}</strong><span>Completed</span></div><div className="card stat"><strong>{all.length}</strong><span>Total bookings</span></div></div>}
    {next && <Link to={`/account/bookings/${next.id}`} className="nextcard"><div className="nextphoto"><Photo slug={slug(next)} i={0} w={600} ratio="4 / 3" /></div>
      <div><p className="eyebrow" style={{ margin: 0 }}>Next up</p><h2 style={{ margin: '4px 0' }}>{next.services?.name}</h2><p className="muted" style={{ margin: 0 }}>{fmtDate(next.scheduled_start)} · {next.reference}</p>
        <p style={{ margin: '10px 0 0' }}><StatusBadge status={next.status} /> <span className="small muted">{next.technician_id ? 'Technician assigned' : 'Finding you a verified technician'}</span></p><p className="small" style={{ margin: '10px 0 0', color: 'var(--accent)', fontWeight: 700 }}>View booking details →</p></div></Link>}
    <div className="rowhead"><h2 style={{ margin: 0 }}>My bookings</h2>{all.length > 0 && <div className="chips" role="tablist" aria-label="Filter bookings">{FILTERS.map(([k, l]) => <button key={k} role="tab" aria-selected={f === k} className={`chip ${f === k ? 'on' : ''}`} onClick={() => setF(k)}>{l}</button>)}</div>}</div>
    {all.length === 0 ? <section className="emptyhero"><div className="emptyphoto"><Photo slug="home" i={2} w={800} ratio="4 / 3" /></div>
      <div><h3>Your first booking starts here</h3><p>Browse the trades we are opening in Chennai and pick a time that suits you. Here is what you will see on this page once you book:</p>
        <ul className="tick"><li>A live status for every booking, from finding a technician to completion.</li><li>Your technician's name and phone once they accept.</li><li>Your private 4-digit arrival code and written estimates to approve.</li><li>Receipts, reviews and a support route for each job.</li></ul>
        <div className="row"><Link className="btn" to="/services">Book a service</Link><Link className="btn ghost" to="/account/addresses">Add an address first</Link></div></div></section> :
      shown.length === 0 ? <p className="muted">No bookings in this view.</p> : <div className="grid g3x">{shown.map(b => <Link className="card bookcard" key={b.id} to={`/account/bookings/${b.id}`}>
        <Photo slug={slug(b)} i={0} w={420} ratio="16 / 8" /><div className="row between" style={{ marginTop: 10 }}><strong>{b.services?.name}</strong><StatusBadge status={b.status} /></div>
        <p className="small muted" style={{ margin: '4px 0' }}>{b.reference} · {fmtDate(b.scheduled_start)}</p><p className="small" style={{ margin: 0 }}>{b.final_amount != null ? `Total ${inr(b.final_amount)}` : `${b.booking_type === 'FIXED_PRICE' ? 'Price' : 'Inspection'} ${inr(b.quoted_price)}`}</p></Link>)}</div>}
    <section className="tipsec"><div className="tipphoto"><Photo slug="planner" i={0} w={700} ratio="4 / 3" /></div><div><h2 style={{ marginTop: 0 }}>Before your technician arrives</h2>
      <div className="tipgrid">{TIPS.map(([g, t, d]) => <div key={t} className="tip"><Glyph name={g} size={40} /><div><strong>{t}</strong><p className="muted small" style={{ margin: '2px 0 0' }}>{d}</p></div></div>)}</div></div></section>
    <p className="small muted" style={{ marginTop: 18 }}>Need help with a booking? Open it and raise a ticket, or visit <Link to="/support">Support</Link>.</p>
  </>
}

export function Addresses() {
  const cat = useCatalogue()
  const { data, error, loading, reload } = useAsync(async () => {
    const { data, error } = await supabase.from('customer_addresses').select('*, service_areas(locality,enabled)').order('created_at')
    if (error) throw error; return data as Address[]
  })
  const [adding, setAdding] = useState(false)
  const { run, msg } = useAction()
  if (loading || error || cat.loading) return <Loading error={error} />
  return <><h1>My addresses</h1>{msg}
    {data!.map(a => <div className="card row between" key={a.id} style={{ marginBottom: 10 }}><div><strong>{a.label}</strong><br />{a.line1}{a.line2 ? ', ' + a.line2 : ''}, {a.service_areas?.locality}{!a.service_areas?.enabled && <span className="badge red"> not served yet</span>}</div>
      <button className="btn sm danger" onClick={() => run(async () => { const { error } = await supabase.from('customer_addresses').delete().eq('id', a.id); if (error) throw new Error('This address is used by a booking and cannot be deleted.'); reload() })}>Delete</button></div>)}
    {adding ? <div className="card"><AddressForm areas={cat.data?.areas ?? []} onSaved={() => { setAdding(false); reload() }} /></div> : <button className="btn" onClick={() => setAdding(true)}>+ Add address</button>}</>
}

export function Profile() {
  const { profile, session, refresh } = useAuth()
  const [name, setName] = useState(profile?.full_name ?? ''); const [phone, setPhone] = useState(profile?.phone ?? ''); const [consent, setConsent] = useState(profile?.marketing_consent ?? false)
  const [dob, setDob] = useState(profile?.date_of_birth ?? ''); const [gender, setGender] = useState(profile?.gender ?? ''); const [copied, setCopied] = useState(false)
  const addr = useAsync(async () => (await supabase.from('customer_addresses').select('id', { count: 'exact', head: true })).count ?? 0, [])
  const { busy, run, msg } = useAction()
  const maxDob = (() => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10) })()
  const age = dob ? Math.floor((Date.now() - new Date(dob).getTime()) / 31557600000) : null
  const steps = [!!name, !!phone, !!dob, (addr.data ?? 0) > 0]; const pct = Math.round(25 * steps.filter(Boolean).length)
  return <form className="card" style={{ maxWidth: 520 }} onSubmit={e => { e.preventDefault(); run(async () => { if (dob && dob > maxDob) throw new Error('You must be at least 18 years old.'); const { error } = await supabase.from('profiles').update({ full_name: name, phone: phone || null, marketing_consent: consent, date_of_birth: dob || null, gender: gender || null }).eq('id', session!.user.id); if (error) throw error; await refresh() }, 'Profile saved.') }}>
    <h1>Profile</h1>{msg}
    <p className="muted small" style={{ margin: 0 }}>Your NammaFix user ID</p>
    <div className="uid"><code>{profile?.public_id ?? '…'}</code><button type="button" className="btn sm ghost" onClick={() => { navigator.clipboard?.writeText(profile?.public_id ?? ''); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? 'Copied' : 'Copy'}</button></div>
    <p className="small" style={{ margin: 0 }}>Profile {pct}% complete{pct < 100 && !steps[3] ? ' · add an address under Addresses' : ''}</p><div className="compl"><i style={{ width: `${pct}%` }} /></div>
    <p className="muted small">{session?.user.email}{profile?.auth_provider === 'google' ? ' · signed in with Google' : ''}</p>
    <label htmlFor="n">Full name</label><input id="n" value={name} maxLength={120} onChange={e => setName(e.target.value)} required />
    <label htmlFor="p">Phone</label><input id="p" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91 98765 43210" />
    <label htmlFor="d">Date of birth{age !== null && age >= 0 ? ` (age ${age})` : ''}</label><input id="d" type="date" value={dob} max={maxDob} min="1900-01-01" onChange={e => setDob(e.target.value)} />
    <label htmlFor="g">Gender (optional)</label><select id="g" value={gender} onChange={e => setGender(e.target.value)}><option value="">Prefer not to say</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option></select>
    <label style={{ fontWeight: 400 }}><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> I agree to receive offers and reminders</label>
    <p className="muted small">We use these details to run your bookings and keep technicians and customers safe. See our <Link to="/privacy">Privacy Policy</Link>.</p>
    <p><button className="btn" disabled={busy}>Save</button></p></form>
}

export function Notifications() {
  const { data, error, loading, reload } = useAsync(async () => (await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)).data ?? [])
  if (loading || error) return <Loading error={error} />
  return <><h1>Notifications</h1>{data!.length === 0 && <p className="muted">Nothing yet.</p>}
    {data!.map(n => <div className="card" key={n.id} style={{ marginBottom: 8, opacity: n.read_at ? .6 : 1 }}><div className="row between"><strong>{n.title}</strong><span className="small muted">{fmtDate(n.created_at)}</span></div><p className="small">{n.body}</p>
      {!n.read_at && <button className="btn sm ghost" onClick={async () => { await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id); reload() }}>Mark read</button>}</div>)}
    {!data && <Alert>Could not load</Alert>}</>
}
