import { useState } from 'react'
import { Link, NavLink, Outlet, useOutletContext } from 'react-router-dom'
import { Loading, StatusBadge, useAction } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { fmtDate, inr, useAsync, usePageMeta } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'
import type { Booking } from '../../lib/types'
import { useCatalogue } from '../public/Home'

interface Tech { user_id: string; status: string; phone_verified: boolean; accepting_jobs: boolean; bio: string | null; experience_years: number | null; max_daily_jobs: number }
type Ctx = { tech: Tech; reload: () => void }
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function TechnicianLayout() {
  usePageMeta('Technician portal', 'NammaFix technician portal.')
  const { session, profile, refresh } = useAuth()
  const { data, error, loading, reload } = useAsync(async () => (await supabase.from('technicians').select('*').eq('user_id', session!.user.id).maybeSingle()).data as Tech | null)
  const [f, setF] = useState({ name: profile?.full_name ?? '', phone: profile?.phone ?? '', bio: '', exp: '0' })
  const { busy, run, msg } = useAction()
  if (loading || error) return <div className="container block"><Loading error={error} /></div>
  if (!data) return <div className="container block"><form className="form card" onSubmit={e => { e.preventDefault(); run(async () => { await rpc('apply_as_technician', { p_name: f.name, p_phone: f.phone, p_bio: f.bio, p_experience: Number(f.exp) }); await refresh(); reload() }) }}>
    <h1>Technician application</h1><p className="muted small">Step 1 of 2. After this you will add skills, areas, documents and a reference.</p>{msg}
    <label htmlFor="n">Full name</label><input id="n" required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
    <label htmlFor="p">Phone</label><input id="p" required value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} />
    <label htmlFor="x">Years of experience</label><input id="x" type="number" min="0" max="60" value={f.exp} onChange={e => setF({ ...f, exp: e.target.value })} />
    <label htmlFor="b">About your work</label><textarea id="b" maxLength={1000} value={f.bio} onChange={e => setF({ ...f, bio: e.target.value })} />
    <p><button className="btn" disabled={busy}>Submit application</button></p></form></div>
  return <div className="container block">
    <div className="row between"><h1>Technician portal</h1><span className={`badge ${data.status === 'ACTIVE' ? 'green' : data.status === 'SUSPENDED' || data.status === 'REJECTED' ? 'red' : 'yellow'}`}>{data.status.replaceAll('_', ' ')}</span></div>
    <div className="tabs"><NavLink to="/technician" end>Jobs &amp; offers</NavLink><NavLink to="/technician/profile">Profile &amp; verification</NavLink><NavLink to="/technician/earnings">Earnings</NavLink><NavLink to="/support">Support</NavLink></div>
    <Outlet context={{ tech: data, reload } satisfies Ctx} /></div>
}

export function Jobs() {
  const { tech } = useOutletContext<Ctx>()
  const offers = useAsync(async () => await rpc<{ offer_id: string; reference: string; service_name: string; locality: string; scheduled_start: string; description: string | null; quoted_price: number; booking_type: string; expires_at: string }[]>('my_offers'))
  const jobs = useAsync(async () => (await supabase.from('bookings').select('*, services(name)').not('technician_id', 'is', null).order('scheduled_start', { ascending: false })).data as Booking[])
  const { busy, run, msg } = useAction()
  const active = tech.status === 'ACTIVE'
  return <>{!active && <div className="alert info">Your account is <strong>{tech.status.replaceAll('_', ' ')}</strong>. You will receive job offers only after verification is complete and an administrator activates your account.</div>}
    {msg}<h2>Job offers</h2>
    {offers.loading ? <Loading /> : offers.data!.length === 0 ? <p className="muted">No offers right now.</p> : offers.data!.map(o => <div className="card" key={o.offer_id} style={{ marginBottom: 10 }}>
      <div className="row between"><strong>{o.service_name}</strong><span className="small muted">Respond by {fmtDate(o.expires_at)}</span></div>
      <p className="small">{fmtDate(o.scheduled_start)} · {o.locality} · {o.booking_type === 'FIXED_PRICE' ? 'Fixed' : 'Inspection'} {inr(o.quoted_price)}</p>{o.description && <p className="small">{o.description}</p>}
      <div className="row"><button className="btn" disabled={busy} onClick={() => run(async () => { const r = await rpc<{ result: string }>('respond_offer', { p_offer: o.offer_id, p_accept: true }); if (r.result !== 'ACCEPTED') throw new Error(r.result === 'EXPIRED' ? 'This offer has expired.' : 'This job is no longer available.'); offers.reload(); jobs.reload() }, 'Job accepted.')}>Accept</button>
        <button className="btn ghost" disabled={busy} onClick={() => run(async () => { await rpc('respond_offer', { p_offer: o.offer_id, p_accept: false }); offers.reload() })}>Decline</button></div></div>)}
    <h2>My jobs</h2>{jobs.loading ? <Loading /> : jobs.data!.length === 0 ? <p className="muted">No jobs yet.</p> : jobs.data!.map(b => <Link className="card" key={b.id} to={`/technician/jobs/${b.id}`} style={{ marginBottom: 10 }}>
      <div className="row between"><strong>{b.services?.name}</strong><StatusBadge status={b.status} /></div><p className="small muted">{b.reference} · {fmtDate(b.scheduled_start)} · {b.address_snapshot.locality}</p></Link>)}</>
}

export function TechProfile() {
  const { tech, reload } = useOutletContext<Ctx>()
  const { session } = useAuth(); const uid = session!.user.id
  const cat = useCatalogue()
  const data = useAsync(async () => {
    const [skills, areas, avail, docs, refs, ass] = await Promise.all([
      supabase.from('technician_skills').select('category_id'), supabase.from('technician_service_areas').select('area_id'), supabase.from('technician_availability').select('*').order('weekday'),
      supabase.from('technician_documents').select('*'), supabase.from('technician_references').select('*'), supabase.from('technician_skill_assessments').select('category_id,status'),
    ])
    return { skills: (skills.data ?? []).map(x => x.category_id as string), areas: (areas.data ?? []).map(x => x.area_id as string), avail: avail.data ?? [], docs: docs.data ?? [], refs: refs.data ?? [], ass: ass.data ?? [] }
  })
  const { busy, run, msg } = useAction()
  const [av, setAv] = useState({ weekday: '1', start: '09:00', end: '18:00' })
  const [ref, setRef] = useState({ name: '', phone: '', relationship: '' }); const [docType, setDocType] = useState('IDENTITY')
  if (data.loading || cat.loading) return <Loading error={data.error} />
  const d = data.data!
  const toggle = (table: string, col: string, id: string, on: boolean) => run(async () => { const q = on ? supabase.from(table).delete().eq('technician_id', uid).eq(col, id) : supabase.from(table).insert({ technician_id: uid, [col]: id }); const { error } = await q; if (error) throw error; data.reload() })
  const checks = [['Phone verified by NammaFix', tech.phone_verified], ['Identity document approved', d.docs.some(x => x.doc_type === 'IDENTITY' && x.status === 'APPROVED')], ['Reference verified', d.refs.some(x => x.status === 'VERIFIED')], ['Skill assessment passed', d.ass.some(x => x.status === 'PASSED')]] as const
  return <>{msg}
    <div className="card"><h3>Verification progress</h3><ul>{checks.map(([l, ok]) => <li key={l}>{ok ? '✅' : '⏳'} {l}</li>)}</ul><p className="small muted">An administrator reviews each item and activates your account when all are complete. Phone verification is done by our team by calling you.</p>
      <label style={{ fontWeight: 400 }}><input type="checkbox" checked={tech.accepting_jobs} onChange={e => run(async () => { await supabase.from('technicians').update({ accepting_jobs: e.target.checked }).eq('user_id', uid); reload() })} /> I am accepting new jobs</label></div>
    <h2>Skills</h2><p className="small muted">Select your trades. Each needs a passed assessment before you receive jobs in it.</p>
    <div className="row">{cat.data!.categories.length === 0 && <span className="muted small">Categories will appear once enabled.</span>}{cat.data!.categories.map(c => { const on = d.skills.includes(c.id); const a = d.ass.find(x => x.category_id === c.id); return <label key={c.id} className="card" style={{ margin: 0, fontWeight: 400 }}><input type="checkbox" checked={on} disabled={busy} onChange={() => toggle('technician_skills', 'category_id', c.id, on)} /> {c.name}{on && a && <span className={`badge ${a.status === 'PASSED' ? 'green' : 'yellow'}`}> {a.status}</span>}</label> })}</div>
    <h2>Service areas</h2><div className="row">{cat.data!.areas.map(a => { const on = d.areas.includes(a.id); return <label key={a.id} className="card" style={{ margin: 0, fontWeight: 400 }}><input type="checkbox" checked={on} disabled={busy} onChange={() => toggle('technician_service_areas', 'area_id', a.id, on)} /> {a.locality}</label> })}</div>
    <h2>Working hours</h2>{d.avail.map(a => <p key={a.id} className="small">{DAYS[a.weekday]} {a.start_time.slice(0, 5)}–{a.end_time.slice(0, 5)} <button className="btn sm danger" onClick={() => run(async () => { await supabase.from('technician_availability').delete().eq('id', a.id); data.reload() })}>Remove</button></p>)}
    <form className="row" onSubmit={e => { e.preventDefault(); run(async () => { const { error } = await supabase.from('technician_availability').insert({ technician_id: uid, weekday: Number(av.weekday), start_time: av.start, end_time: av.end }); if (error) throw new Error('End time must be after start time.'); data.reload() }) }}>
      <select aria-label="Day" style={{ width: 110 }} value={av.weekday} onChange={e => setAv({ ...av, weekday: e.target.value })}>{DAYS.map((x, i) => <option key={x} value={i}>{x}</option>)}</select>
      <input aria-label="Start" type="time" style={{ width: 130 }} value={av.start} onChange={e => setAv({ ...av, start: e.target.value })} /><input aria-label="End" type="time" style={{ width: 130 }} value={av.end} onChange={e => setAv({ ...av, end: e.target.value })} /><button className="btn sm dark">Add</button></form>
    <h2>Documents</h2><p className="small muted">Stored privately. Only you and NammaFix administrators can view them.</p>
    {d.docs.map(x => <p key={x.id} className="small">{x.doc_type} <span className={`badge ${x.status === 'APPROVED' ? 'green' : x.status === 'REJECTED' ? 'red' : 'yellow'}`}>{x.status}</span> {x.review_notes}</p>)}
    <div className="row"><select aria-label="Document type" style={{ width: 200 }} value={docType} onChange={e => setDocType(e.target.value)}><option value="IDENTITY">Identity (e.g. Aadhaar / voter ID)</option><option value="ADDRESS_PROOF">Address proof</option><option value="SKILL_CERTIFICATE">Skill certificate</option></select>
      <input aria-label="File" type="file" accept="image/jpeg,image/png,application/pdf" style={{ width: 260 }} onChange={e => { const f = e.target.files?.[0]; if (!f) return; run(async () => { if (f.size > 5 * 1024 * 1024) throw new Error('File must be under 5 MB.'); const p = `${uid}/${crypto.randomUUID()}.${f.type === 'application/pdf' ? 'pdf' : f.type === 'image/png' ? 'png' : 'jpg'}`; const up = await supabase.storage.from('technician-docs').upload(p, f); if (up.error) throw up.error; const { error } = await supabase.from('technician_documents').insert({ technician_id: uid, doc_type: docType, storage_path: p }); if (error) throw error; data.reload() }, 'Uploaded.') }} /></div>
    <h2>References</h2>{d.refs.map(x => <p key={x.id} className="small">{x.name} ({x.phone}) <span className={`badge ${x.status === 'VERIFIED' ? 'green' : 'yellow'}`}>{x.status}</span></p>)}
    <form className="row" onSubmit={e => { e.preventDefault(); run(async () => { const { error } = await supabase.from('technician_references').insert({ technician_id: uid, ...ref }); if (error) throw new Error('Check the reference phone number.'); setRef({ name: '', phone: '', relationship: '' }); data.reload() }) }}>
      <input aria-label="Reference name" required placeholder="Name" style={{ flex: '1 1 140px' }} value={ref.name} onChange={e => setRef({ ...ref, name: e.target.value })} /><input aria-label="Reference phone" required placeholder="Phone" style={{ flex: '1 1 140px' }} value={ref.phone} onChange={e => setRef({ ...ref, phone: e.target.value })} />
      <input aria-label="Relationship" placeholder="Relationship" style={{ flex: '1 1 140px' }} value={ref.relationship} onChange={e => setRef({ ...ref, relationship: e.target.value })} /><button className="btn sm dark">Add reference</button></form></>
}

export function Earnings() {
  const { data, error, loading } = useAsync(async () => {
    const [c, s] = await Promise.all([supabase.from('technician_commissions').select('*, bookings(reference)').order('created_at', { ascending: false }), supabase.from('settlements').select('*').order('created_at', { ascending: false })])
    return { c: c.data ?? [], s: s.data ?? [] }
  })
  if (loading || error) return <Loading error={error} />
  const { c, s } = data!
  return <><div className="grid g3"><div className="card"><p className="muted small">Jobs paid &amp; verified</p><p className="stat">{c.length}</p></div>
    <div className="card"><p className="muted small">Your earnings (after commission)</p><p className="stat">{inr(c.reduce((a, x) => a + Number(x.technician_share), 0))}</p></div>
    <div className="card"><p className="muted small">Commission deducted</p><p className="stat">{inr(c.reduce((a, x) => a + Number(x.commission_amount), 0))}</p></div></div>
    <h2>Per job</h2><div className="tablewrap"><table><thead><tr><th>Booking</th><th>Base</th><th>Rate</th><th>Commission</th><th>Your share</th><th>Collected by</th><th>Settled</th></tr></thead><tbody>
      {c.map(x => <tr key={x.id}><td>{x.bookings?.reference}</td><td>{inr(x.base_amount)}</td><td>{x.rate_percent}%</td><td>{inr(x.commission_amount)}</td><td>{inr(x.technician_share)}</td><td>{x.collected_by === 'TECHNICIAN' ? 'You (cash)' : 'NammaFix (UPI)'}</td><td>{x.settlement_id ? 'Yes' : 'Pending'}</td></tr>)}</tbody></table></div>
    <h2>Settlements</h2><p className="small muted">Positive: NammaFix pays you. Negative: you owe NammaFix commission on cash jobs.</p>
    <div className="tablewrap"><table><thead><tr><th>Date</th><th>Net</th><th>Status</th><th>Reference</th></tr></thead><tbody>{s.map(x => <tr key={x.id}><td>{fmtDate(x.created_at)}</td><td>{inr(x.net_amount)}</td><td>{x.status}</td><td>{x.reference}</td></tr>)}</tbody></table></div></>
}
