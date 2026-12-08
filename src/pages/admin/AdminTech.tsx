import { useState } from 'react'
import { Loading, useAction } from '../../components/ui'
import { fmtDate, useAsync } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'

const STATUSES = ['APPLICATION_SUBMITTED', 'UNDER_VERIFICATION', 'APPROVED', 'ACTIVE', 'SUSPENDED', 'REJECTED']
interface T { user_id: string; status: string; phone_verified: boolean; admin_notes: string | null; experience_years: number | null; bio: string | null; created_at: string; profiles: { full_name: string; phone: string | null } }

function Detail({ t, reload }: { t: T; reload: () => void }) {
  const d = useAsync(async () => {
    const [docs, refs, ass, skills, areas, cats] = await Promise.all([supabase.from('technician_documents').select('*').eq('technician_id', t.user_id), supabase.from('technician_references').select('*').eq('technician_id', t.user_id),
      supabase.from('technician_skill_assessments').select('*').eq('technician_id', t.user_id), supabase.from('technician_skills').select('category_id').eq('technician_id', t.user_id),
      supabase.from('technician_service_areas').select('service_areas(locality)').eq('technician_id', t.user_id), supabase.from('service_categories').select('id,name')])
    return { docs: docs.data ?? [], refs: refs.data ?? [], ass: ass.data ?? [], areas: (areas.data ?? []) as unknown as { service_areas: { locality: string } }[], cats: cats.data ?? [], skills: skills.data ?? [] }
  }, [t.user_id])
  const { busy, run, msg } = useAction()
  const [status, setStatus] = useState(t.status); const [pv, setPv] = useState(t.phone_verified); const [notes, setNotes] = useState(t.admin_notes ?? '')
  if (d.loading) return <Loading error={d.error} />
  const x = d.data!
  const cname = (id: string) => x.cats.find(c => c.id === id)?.name ?? id
  const upd = (table: string, id: string, patch: object) => run(async () => { const { error } = await supabase.from(table).update(patch).eq('id', id); if (error) throw error; d.reload() })
  return <div className="card" style={{ margin: '8px 0 16px' }}>{msg}
    <p className="small">{x.skills.map(s => cname(s.category_id)).join(', ') || 'No skills'} · Areas: {x.areas.map(a => a.service_areas.locality).join(', ') || 'none'}</p>
    <h3>Documents</h3>{x.docs.map(doc => <div className="row" key={doc.id} style={{ marginBottom: 6 }}><strong>{doc.doc_type}</strong><span className="badge">{doc.status}</span>
      <button className="btn sm ghost" onClick={async () => { const { data } = await supabase.storage.from('technician-docs').createSignedUrl(doc.storage_path, 120); if (data) window.open(data.signedUrl, '_blank', 'noopener') }}>View (2 min link)</button>
      <button className="btn sm dark" disabled={busy} onClick={() => upd('technician_documents', doc.id, { status: 'APPROVED', reviewed_at: new Date().toISOString() })}>Approve</button><button className="btn sm danger" disabled={busy} onClick={() => upd('technician_documents', doc.id, { status: 'REJECTED', reviewed_at: new Date().toISOString() })}>Reject</button></div>)}
    <h3>References</h3>{x.refs.map(r => <div className="row" key={r.id} style={{ marginBottom: 6 }}>{r.name} · {r.phone} · {r.relationship}<span className="badge">{r.status}</span>
      <button className="btn sm dark" disabled={busy} onClick={() => upd('technician_references', r.id, { status: 'VERIFIED', verified_at: new Date().toISOString() })}>Mark verified</button><button className="btn sm danger" disabled={busy} onClick={() => upd('technician_references', r.id, { status: 'FAILED' })}>Failed</button></div>)}
    <h3>Skill assessments</h3>{x.ass.map(a => <div className="row" key={a.id} style={{ marginBottom: 6 }}>{cname(a.category_id)}<span className="badge">{a.status}</span>
      <button className="btn sm dark" disabled={busy} onClick={() => upd('technician_skill_assessments', a.id, { status: 'PASSED', assessed_at: new Date().toISOString() })}>Pass</button><button className="btn sm danger" disabled={busy} onClick={() => upd('technician_skill_assessments', a.id, { status: 'FAILED', assessed_at: new Date().toISOString() })}>Fail</button></div>)}
    <h3>Decision</h3><label style={{ fontWeight: 400 }}><input type="checkbox" checked={pv} onChange={e => setPv(e.target.checked)} /> Phone number verified (after calling the technician)</label>
    <select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select>
    <textarea aria-label="Admin notes" placeholder="Internal notes" value={notes} onChange={e => setNotes(e.target.value)} />
    <p><button className="btn" disabled={busy} onClick={() => run(async () => { await rpc('admin_update_technician', { p_tech: t.user_id, p_status: status, p_phone_verified: pv, p_notes: notes || null }); reload() }, 'Saved.')}>Save decision</button></p>
    <p className="small muted">APPROVED/ACTIVE is refused by the database unless phone, identity, a reference and a skill assessment are all verified.</p></div>
}

export function AdminTechnicians() {
  const { data, error, loading, reload } = useAsync(async () => (await supabase.from('technicians').select('*, profiles:profiles!technicians_profile_fk(full_name,phone)').order('created_at', { ascending: false })).data as unknown as T[])
  const [open, setOpen] = useState<string | null>(null)
  if (loading || error) return <Loading error={error} />
  return <><h2>Technicians ({data!.length})</h2>{data!.length === 0 && <p className="muted">No applications yet.</p>}
    {data!.map(t => <div key={t.user_id}><div className="card row between" style={{ marginTop: 8 }}><div><strong>{t.profiles.full_name}</strong> · {t.profiles.phone}<br /><span className="small muted">Applied {fmtDate(t.created_at)} · {t.experience_years ?? '?'} yrs</span></div>
      <div className="row"><span className={`badge ${t.status === 'ACTIVE' ? 'green' : t.status === 'SUSPENDED' || t.status === 'REJECTED' ? 'red' : 'yellow'}`}>{t.status}</span><button className="btn sm ghost" onClick={() => setOpen(open === t.user_id ? null : t.user_id)}>{open === t.user_id ? 'Close' : 'Review'}</button></div></div>
      {open === t.user_id && <Detail t={t} reload={reload} />}</div>)}</>
}
