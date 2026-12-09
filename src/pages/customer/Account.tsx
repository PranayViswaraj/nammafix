import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Alert, Loading, StatusBadge, useAction } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { fmtDate, inr, useAsync, usePageMeta } from '../../lib/hooks'
import { supabase } from '../../lib/supabase'
import type { Address, Booking } from '../../lib/types'
import { useCatalogue } from '../public/Home'
import { AddressForm } from './Book'

export function AccountLayout() {
  return <div className="container block"><div className="tabs">
    <NavLink to="/account" end>My bookings</NavLink><NavLink to="/account/addresses">Addresses</NavLink><NavLink to="/account/profile">Profile</NavLink><NavLink to="/account/notifications">Notifications</NavLink><NavLink to="/support">Support</NavLink></div><Outlet /></div>
}

export function Bookings() {
  usePageMeta('My bookings', 'Your NammaFix bookings.')
  const { data, error, loading } = useAsync(async () => {
    const { data, error } = await supabase.from('bookings').select('*, services(name)').order('created_at', { ascending: false })
    if (error) throw error; return data as Booking[]
  })
  if (loading || error) return <Loading error={error} />
  return <><h1>My bookings</h1>
    {data!.length === 0 ? <div className="card"><p>You have no bookings yet.</p><Link className="btn" to="/services">Book a service</Link></div> :
      <div className="grid">{data!.map(b => <Link className="card" key={b.id} to={`/account/bookings/${b.id}`}>
        <div className="row between"><strong>{b.services?.name}</strong><StatusBadge status={b.status} /></div>
        <p className="small muted">{b.reference} · {fmtDate(b.scheduled_start)}</p><p className="small">{b.final_amount != null ? `Total ${inr(b.final_amount)}` : `${b.booking_type === 'FIXED_PRICE' ? 'Price' : 'Inspection'} ${inr(b.quoted_price)}`}</p></Link>)}</div>}</>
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
