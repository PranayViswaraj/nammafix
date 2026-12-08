import { useState } from 'react'
import { Loading, useAction } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { fmtDate, useAsync } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'

export function AdminSupport() {
  const { session } = useAuth()
  const { data, error, loading, reload } = useAsync(async () => (await supabase.from('support_tickets').select('*, user:profiles!tickets_profile_fk(full_name,phone), bookings(reference)').order('created_at', { ascending: false }).limit(200)).data ?? [])
  const [open, setOpen] = useState<string | null>(null); const [reply, setReply] = useState(''); const [res, setRes] = useState('')
  const { busy, run, msg } = useAction()
  const msgs = useAsync(async () => open ? (await supabase.from('ticket_messages').select('*').eq('ticket_id', open).order('created_at')).data ?? [] : [], [open])
  if (loading || error) return <Loading error={error} />
  return <><h2>Support tickets &amp; complaints</h2>{msg}{data!.map(t => <div className="card" key={t.id} style={{ marginBottom: 8 }}>
    <div className="row between"><strong>{t.kind === 'COMPLAINT' ? '⚠ ' : ''}{t.subject}</strong><span className={`badge ${t.status === 'OPEN' ? 'red' : t.status === 'IN_PROGRESS' ? 'yellow' : 'green'}`}>{t.status}</span></div>
    <p className="small muted">{t.user?.full_name} ({t.user?.phone}) · {t.category} · {t.bookings?.reference ?? 'no booking'} · {fmtDate(t.created_at)}</p><p className="small">{t.body}</p>
    {t.attachment_paths.length > 0 && <p className="small">{t.attachment_paths.map((p: string) => <button key={p} className="btn sm ghost" onClick={async () => { const { data } = await supabase.storage.from('support-attachments').createSignedUrl(p, 120); if (data) window.open(data.signedUrl, '_blank', 'noopener') }}>Attachment</button>)}</p>}
    <button className="btn sm ghost" onClick={() => setOpen(open === t.id ? null : t.id)}>{open === t.id ? 'Close' : 'Open'}</button>
    {open === t.id && <div style={{ marginTop: 10 }}>{msgs.data?.map(m => <p key={m.id} className="small"><strong>{m.is_staff ? 'Staff' : 'User'}</strong> {fmtDate(m.created_at)}<br />{m.body}</p>)}
      <div className="row"><input aria-label="Reply" style={{ flex: 1 }} placeholder="Reply to user" value={reply} onChange={e => setReply(e.target.value)} /><button className="btn sm" disabled={busy || !reply.trim()} onClick={() => run(async () => { await rpc('post_ticket_message', { p_ticket: t.id, p_body: reply }); setReply(''); msgs.reload(); reload() })}>Send</button></div>
      <input aria-label="Resolution" style={{ marginTop: 8 }} placeholder="Resolution details" value={res} onChange={e => setRes(e.target.value)} />
      <div className="row" style={{ marginTop: 8 }}>{(['IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const).map(s => <button key={s} className="btn sm dark" disabled={busy || (s !== 'IN_PROGRESS' && !res.trim())} onClick={() => run(async () => { await rpc('admin_update_ticket', { p_ticket: t.id, p_status: s, p_resolution: res || t.resolution, p_assigned_to: session!.user.id }); reload() })}>{s.replace('_', ' ')}</button>)}</div></div>}</div>)}</>
}

export function AdminReviews() {
  const { data, error, loading, reload } = useAsync(async () => (await supabase.from('reviews').select('*, customer:profiles!reviews_customer_profile_fk(full_name), bookings(reference)').order('created_at', { ascending: false }).limit(200)).data ?? [])
  const { run, msg } = useAction()
  if (loading || error) return <Loading error={error} />
  return <><h2>Reviews</h2>{msg}{data!.length === 0 && <p className="muted">No reviews yet.</p>}{data!.map(r => <div className="card row between" key={r.id} style={{ marginBottom: 8 }}><div>{'★'.repeat(r.rating)} <span className="small muted">{r.bookings?.reference} · {r.customer?.full_name}</span><br />{r.comment}</div>
    <button className="btn sm ghost" onClick={() => run(async () => { await supabase.from('reviews').update({ status: r.status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE' }).eq('id', r.id); reload() })}>{r.status === 'VISIBLE' ? 'Hide' : 'Unhide'}</button></div>)}</>
}

const FIELDS: [string, string, 'text' | 'bool' | 'num'][] = [['support_phone', 'Support phone (shown publicly)', 'text'], ['support_email', 'Support email (shown publicly)', 'text'], ['support_hours', 'Support hours (only what you can honour)', 'text'],
  ['auto_matching_enabled', 'Automatic technician matching', 'bool'], ['offer_timeout_minutes', 'Offer timeout (minutes)', 'num'], ['min_lead_hours', 'Minimum booking lead time (hours)', 'num'], ['referral_enabled', 'Referral programme (keep off until reward rules exist)', 'bool']]

export function AdminSettings() {
  const { session } = useAuth()
  const { data, error, loading, reload } = useAsync(async () => {
    const [s, c] = await Promise.all([supabase.from('system_settings').select('key,value'), supabase.from('commission_rules').select('*').order('created_at', { ascending: false })])
    return { st: Object.fromEntries((s.data ?? []).map(r => [r.key, r.value])) as Record<string, unknown>, rules: c.data ?? [] }
  })
  const { busy, run, msg } = useAction(); const [rate, setRate] = useState('')
  if (loading || error) return <Loading error={error} />
  const set = (key: string, value: unknown) => run(async () => { const { error } = await supabase.from('system_settings').update({ value }).eq('key', key); if (error) throw error; reload() }, 'Saved.')
  const active = data!.rules.find(r => r.active)
  return <>{msg}<h2>Commission</h2><div className="card"><p>Active rate: <strong>{active ? `${active.rate_percent}% of the pre-tax job value` : 'NOT CONFIGURED: payments cannot be verified'}</strong></p>
    <form className="row" onSubmit={e => { e.preventDefault(); run(async () => { const u = await supabase.from('commission_rules').update({ active: false }).eq('active', true); if (u.error) throw u.error; const { error } = await supabase.from('commission_rules').insert({ rate_percent: Number(rate), active: true, created_by: session!.user.id }); if (error) throw error; setRate(''); reload() }, 'New commission rate active. Applies to payments verified from now on.') }}>
      <input aria-label="Commission %" type="number" min="0" max="50" step="0.01" required placeholder="Percent" style={{ width: 140 }} value={rate} onChange={e => setRate(e.target.value)} /><button className="btn sm dark" disabled={busy}>Set rate</button></form></div>
    <h2>Business settings</h2>{FIELDS.map(([k, l, t]) => <Field key={k} k={k} label={l} type={t} value={data!.st[k]} onSave={set} />)}</>
}
function Field({ k, label, type, value, onSave }: { k: string; label: string; type: 'text' | 'bool' | 'num'; value: unknown; onSave: (k: string, v: unknown) => void }) {
  const [v, setV] = useState(type === 'bool' ? Boolean(value) : String(value ?? ''))
  if (type === 'bool') return <label className="card" style={{ fontWeight: 400, display: 'block', marginBottom: 8 }}><input type="checkbox" checked={v as boolean} onChange={e => { setV(e.target.checked); onSave(k, e.target.checked) }} /> {label}</label>
  return <div className="card row" style={{ marginBottom: 8 }}><label htmlFor={k} style={{ flex: '1 1 260px', margin: 0 }}>{label}</label><input id={k} style={{ flex: '1 1 200px' }} value={v as string} onChange={e => setV(e.target.value)} />
    <button className="btn sm dark" onClick={() => onSave(k, type === 'num' ? Number(v) : v === '' ? null : v)}>Save</button></div>
}

export function AdminAudit() {
  const { data, error, loading } = useAsync(async () => (await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200)).data ?? [])
  if (loading || error) return <Loading error={error} />
  return <><h2>Audit log (latest 200)</h2><div className="tablewrap"><table><thead><tr><th>When</th><th>Action</th><th>Entity</th><th>ID</th></tr></thead><tbody>{data!.map(a => <tr key={a.id}><td>{fmtDate(a.created_at)}</td><td>{a.action}</td><td>{a.entity}</td><td className="small">{a.entity_id}</td></tr>)}</tbody></table></div></>
}
