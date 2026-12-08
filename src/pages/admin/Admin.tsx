import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Loading, StatusBadge, useAction } from '../../components/ui'
import { fmtDate, inr, useAsync } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'
import type { Booking } from '../../lib/types'

export function AdminLayout() {
  return <div className="container block"><h1>Admin control centre</h1><div className="tabs">
    {[['', 'Dashboard'], ['bookings', 'Bookings'], ['technicians', 'Technicians'], ['catalogue', 'Services & areas'], ['payments', 'Payments'], ['settlements', 'Settlements'], ['support', 'Support'], ['reviews', 'Reviews'], ['customers', 'Customers'], ['settings', 'Settings'], ['audit', 'Audit log']]
      .map(([p, l]) => <NavLink key={p} to={`/admin/${p}`} end={p === ''}>{l}</NavLink>)}</div><Outlet /></div>
}

export function Dashboard() {
  const { data, error, loading } = useAsync(async () => {
    const [d, s, c, a] = await Promise.all([rpc<Record<string, number>>('admin_dashboard'),
      supabase.from('system_settings').select('key,value'), supabase.from('commission_rules').select('id').eq('active', true),
      supabase.from('service_areas').select('id').eq('enabled', true)])
    const st = Object.fromEntries((s.data ?? []).map(r => [r.key, r.value]))
    const svc = await supabase.from('services').select('id').eq('active', true)
    return { d, st, commission: (c.data ?? []).length > 0, areas: (a.data ?? []).length, services: (svc.data ?? []).length }
  })
  if (loading || error) return <Loading error={error} />
  const { d, st, commission, areas, services } = data!
  const tiles: [string, number | string][] = [['Customers', d.customers], ['Active technicians', d.technicians_active], ['Technicians awaiting review', d.technicians_pending], ['Bookings (all)', d.bookings_total],
    ['Awaiting assignment', d.bookings_pending], ['In progress', d.bookings_in_progress], ['Completed', d.bookings_completed], ['Payments to verify', d.payments_to_verify], ['Open support tickets', d.open_tickets],
    ['Verified payments', inr(d.revenue_verified)], ['Commission earned', inr(d.commission_total)]]
  const ready: [string, boolean][] = [['Support phone configured', !!st.support_phone], ['Support email configured', !!st.support_email], ['Commission rate configured', commission], ['At least one service area enabled', areas > 0], ['At least one service live (priced)', services > 0], ['At least one ACTIVE technician', d.technicians_active > 0],
    ['Automatic matching enabled (only after testing with real technicians)', st.auto_matching_enabled === true]]
  return <><div className="grid g4">{tiles.map(([l, v]) => <div className="card" key={l}><p className="muted small">{l}</p><p className="stat">{v}</p></div>)}</div>
    <h2 style={{ marginTop: 24 }}>Launch readiness</h2><div className="card"><ul>{ready.map(([l, ok]) => <li key={l}>{ok ? '✅' : '⬜'} {l}</li>)}</ul></div></>
}

export function AdminBookings() {
  const [status, setStatus] = useState('')
  const { data, error, loading, reload } = useAsync(async () => {
    let q = supabase.from('bookings').select('*, services(name), customer:profiles!bookings_customer_profile_fk(full_name,phone), technician:profiles!bookings_technician_profile_fk(full_name)').order('created_at', { ascending: false }).limit(200)
    if (status) q = q.eq('status', status)
    const [b, t] = await Promise.all([q, supabase.from('technicians').select('user_id, profiles:profiles!technicians_profile_fk(full_name)').eq('status', 'ACTIVE')])
    return { b: (b.data ?? []) as unknown as Booking[], t: (t.data ?? []) as unknown as { user_id: string; profiles: { full_name: string } }[] }
  }, [status])
  const { busy, run, msg } = useAction()
  const [pick, setPick] = useState<Record<string, string>>({})
  if (loading || error) return <Loading error={error} />
  return <><div className="row between"><h2>Bookings</h2><div className="row"><select aria-label="Filter status" style={{ width: 220 }} value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{['PENDING_ASSIGNMENT', 'ASSIGNED', 'ARRIVED', 'ESTIMATE_PENDING', 'ESTIMATE_APPROVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map(s => <option key={s}>{s}</option>)}</select>
    <button className="btn sm ghost" disabled={busy} onClick={() => run(async () => { const n = await rpc<number>('expire_offers'); reload(); return n }, 'Expired offers processed.')}>Process expired offers</button></div></div>{msg}
    <div className="tablewrap"><table><thead><tr><th>Ref</th><th>Service</th><th>Customer</th><th>When</th><th>Where</th><th>Status</th><th>Technician</th><th>Action</th></tr></thead><tbody>
      {data!.b.map(b => <tr key={b.id}><td><Link to={`/admin/bookings/${b.id}`}>{b.reference}</Link></td><td>{b.services?.name}</td><td>{b.customer?.full_name}<br /><span className="small muted">{b.customer?.phone}</span></td><td>{fmtDate(b.scheduled_start)}</td><td>{b.address_snapshot.locality}</td><td><StatusBadge status={b.status} /></td><td>{b.technician?.full_name ?? '—'}</td>
        <td>{['PENDING_ASSIGNMENT', 'ASSIGNED'].includes(b.status) && <div className="row"><select aria-label="Technician" style={{ width: 140 }} value={pick[b.id] ?? ''} onChange={e => setPick({ ...pick, [b.id]: e.target.value })}><option value="">Assign…</option>{data!.t.map(t => <option key={t.user_id} value={t.user_id}>{t.profiles.full_name}</option>)}</select>
          <button className="btn sm dark" disabled={!pick[b.id] || busy} onClick={() => run(async () => { await rpc('admin_assign', { p_booking: b.id, p_tech: pick[b.id] }); reload() }, 'Assigned.')}>Go</button>
          {b.status === 'PENDING_ASSIGNMENT' && <button className="btn sm ghost" disabled={busy} onClick={() => run(async () => { const o = await rpc('admin_run_matching', { p_booking: b.id }); reload(); if (!o) throw new Error('No eligible technician (or an offer is already pending).') }, 'Offer sent to best-matched technician.')}>Auto-match</button>}
          <button className="btn sm danger" disabled={busy} onClick={() => confirm('Cancel this booking?') && run(async () => { await rpc('cancel_booking', { p_booking: b.id, p_reason: 'Cancelled by admin' }); reload() })}>Cancel</button></div>}</td></tr>)}
    </tbody></table></div>{data!.b.length === 0 && <p className="muted">No bookings.</p>}</>
}

export function Customers() {
  const { data, error, loading } = useAsync(async () => {
    const roles = await supabase.from('user_roles').select('user_id').eq('role', 'CUSTOMER')
    const ids = (roles.data ?? []).map(r => r.user_id)
    const p = await supabase.from('profiles').select('id,full_name,phone,created_at').in('id', ids).order('created_at', { ascending: false }).limit(300)
    return p.data ?? []
  })
  if (loading || error) return <Loading error={error} />
  return <><h2>Customers ({data!.length})</h2><div className="tablewrap"><table><thead><tr><th>Name</th><th>Phone</th><th>Joined</th></tr></thead><tbody>{data!.map(c => <tr key={c.id}><td>{c.full_name}</td><td>{c.phone}</td><td>{fmtDate(c.created_at)}</td></tr>)}</tbody></table></div></>
}
