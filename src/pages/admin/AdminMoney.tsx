import { useState } from 'react'
import { Loading, useAction } from '../../components/ui'
import { fmtDate, inr, useAsync } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'

export function AdminPayments() {
  const { data, error, loading, reload } = useAsync(async () => (await supabase.from('payments').select('*, bookings(reference), tech:profiles!payments_technician_profile_fk(full_name)').order('created_at', { ascending: false }).limit(200)).data ?? [])
  const { busy, run, msg } = useAction(); const [notes, setNotes] = useState<Record<string, string>>({})
  if (loading || error) return <Loading error={error} />
  return <><h2>Payments</h2><p className="small muted">Verify UPI payments against your bank/UPI statement, and cash against the technician’s handover. Commission is created only when you verify.</p>{msg}
    <div className="tablewrap"><table><thead><tr><th>Booking</th><th>Technician</th><th>Amount</th><th>Method / ref</th><th>Status</th><th>Action</th></tr></thead><tbody>{data!.map(p => <tr key={p.id}><td>{p.bookings?.reference}<br /><span className="small muted">{fmtDate(p.created_at)}</span></td><td>{p.tech?.full_name}</td><td>{inr(p.amount)}</td><td>{p.method}{p.txn_reference ? ` · ${p.txn_reference}` : ''}</td><td><span className={`badge ${p.status === 'VERIFIED' ? 'green' : p.status === 'REJECTED' ? 'red' : 'yellow'}`}>{p.status}</span></td>
      <td>{p.status === 'PENDING_VERIFICATION' && <div className="row"><input aria-label="Notes" placeholder="Notes" style={{ width: 130 }} value={notes[p.id] ?? ''} onChange={e => setNotes({ ...notes, [p.id]: e.target.value })} />
        <button className="btn sm dark" disabled={busy} onClick={() => run(async () => { await rpc('verify_payment', { p_payment: p.id, p_approve: true, p_notes: notes[p.id] || null }); reload() }, 'Verified; commission recorded.')}>Verify</button>
        <button className="btn sm danger" disabled={busy} onClick={() => run(async () => { await rpc('verify_payment', { p_payment: p.id, p_approve: false, p_notes: notes[p.id] || null }); reload() })}>Reject</button></div>}</td></tr>)}</tbody></table></div></>
}

export function AdminSettlements() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [c, s] = await Promise.all([supabase.from('technician_commissions').select('technician_id, commission_amount, technician_share, collected_by, tech:profiles!commissions_profile_fk(full_name)').is('settlement_id', null),
      supabase.from('settlements').select('*, tech:profiles!settlements_profile_fk(full_name)').order('created_at', { ascending: false })])
    const by: Record<string, { name: string; jobs: number; net: number; comm: number }> = {}
    for (const x of (c.data ?? []) as unknown as { technician_id: string; commission_amount: number; technician_share: number; collected_by: string; tech: { full_name: string } }[]) {
      const r = (by[x.technician_id] ??= { name: x.tech.full_name, jobs: 0, net: 0, comm: 0 }); r.jobs++; r.comm += Number(x.commission_amount); r.net += x.collected_by === 'PLATFORM' ? Number(x.technician_share) : -Number(x.commission_amount)
    }
    return { by, s: (s.data ?? []) as unknown as { id: string; created_at: string; net_amount: number; total_commission: number; status: string; reference: string | null; tech: { full_name: string } }[] }
  })
  const { busy, run, msg } = useAction(); const [ref, setRef] = useState<Record<string, string>>({})
  if (loading || error) return <Loading error={error} />
  return <><h2>Unsettled earnings</h2><p className="small muted">Net &gt; 0: NammaFix owes the technician (UPI jobs). Net &lt; 0: technician owes NammaFix commission (cash jobs).</p>{msg}
    <div className="tablewrap"><table><thead><tr><th>Technician</th><th>Jobs</th><th>Commission</th><th>Net</th><th /></tr></thead><tbody>{Object.entries(data!.by).map(([id, r]) => <tr key={id}><td>{r.name}</td><td>{r.jobs}</td><td>{inr(r.comm)}</td><td>{inr(r.net)}</td><td><button className="btn sm dark" disabled={busy} onClick={() => run(async () => { await rpc('create_settlement', { p_tech: id }); reload() }, 'Settlement created.')}>Create settlement</button></td></tr>)}</tbody></table></div>
    <h2 style={{ marginTop: 24 }}>Settlements</h2><div className="tablewrap"><table><thead><tr><th>Date</th><th>Technician</th><th>Commission</th><th>Net</th><th>Status</th><th /></tr></thead><tbody>{data!.s.map(s => <tr key={s.id}><td>{fmtDate(s.created_at)}</td><td>{s.tech.full_name}</td><td>{inr(s.total_commission)}</td><td>{inr(s.net_amount)}</td><td>{s.status}{s.reference ? ` · ${s.reference}` : ''}</td>
      <td>{s.status === 'PENDING' && <div className="row"><input aria-label="Payment reference" placeholder="Payment reference" style={{ width: 150 }} value={ref[s.id] ?? ''} onChange={e => setRef({ ...ref, [s.id]: e.target.value })} /><button className="btn sm" disabled={busy || !ref[s.id]} onClick={() => run(async () => { await rpc('settle', { p_settlement: s.id, p_reference: ref[s.id] }); reload() })}>Mark settled</button></div>}</td></tr>)}</tbody></table></div></>
}
