import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loading, useAction } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { fmtDate, useAsync, usePageMeta } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'

const CATS = ['GENERAL', 'SERVICE_QUALITY', 'PRICING_OR_PAYMENT', 'TECHNICIAN_CONDUCT', 'BOOKING_ISSUE', 'OTHER']

function Thread({ id }: { id: string }) {
  const { data, reload } = useAsync(async () => (await supabase.from('ticket_messages').select('*').eq('ticket_id', id).order('created_at')).data ?? [], [id])
  const [body, setBody] = useState(''); const { busy, run, msg } = useAction()
  return <div>{data?.map(m => <p key={m.id} className="small"><strong>{m.is_staff ? 'NammaFix' : 'You'}</strong> <span className="muted">{fmtDate(m.created_at)}</span><br />{m.body}</p>)}{msg}
    <div className="row"><input aria-label="Reply" style={{ flex: 1 }} value={body} onChange={e => setBody(e.target.value)} placeholder="Add a message" />
      <button className="btn sm" disabled={busy || !body.trim()} onClick={async () => { await run(async () => { await rpc('post_ticket_message', { p_ticket: id, p_body: body }); setBody(''); reload() }) }}>Send</button></div></div>
}

export default function Support() {
  usePageMeta('Support', 'NammaFix support tickets and complaints.')
  const { session } = useAuth()
  const [sp] = useSearchParams(); const bookingId = sp.get('booking')
  const { data, error, loading, reload } = useAsync(async () => (await supabase.from('support_tickets').select('*').order('created_at', { ascending: false })).data ?? [])
  const [f, setF] = useState({ kind: bookingId ? 'COMPLAINT' : 'TICKET', category: 'GENERAL', subject: '', body: '' })
  const [files, setFiles] = useState<File[]>([]); const [open, setOpen] = useState<string | null>(null)
  const { busy, run, msg } = useAction()
  return <div className="container block"><h1>Support</h1>
    <form className="card" style={{ maxWidth: 620 }} onSubmit={e => { e.preventDefault(); run(async () => {
      const paths: string[] = []
      for (const file of files.slice(0, 3)) { if (file.size > 5 * 1024 * 1024) throw new Error('Attachments must be under 5 MB.'); const p = `${session!.user.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.]/g, '_')}`; const { error } = await supabase.storage.from('support-attachments').upload(p, file); if (error) throw error; paths.push(p) }
      await rpc('create_ticket', { p_kind: f.kind, p_category: f.category, p_subject: f.subject, p_body: f.body, p_booking: bookingId, p_attachments: paths })
      setF({ ...f, subject: '', body: '' }); setFiles([]); reload()
    }, 'Submitted. We will reply here.') }}>
      <h2>New request</h2>{msg}{bookingId && <p className="small muted">Linked to your booking.</p>}
      <label htmlFor="k">Type</label><select id="k" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="TICKET">Question / help</option><option value="COMPLAINT">Complaint</option></select>
      <label htmlFor="c">Category</label><select id="c" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{CATS.map(c => <option key={c}>{c}</option>)}</select>
      <label htmlFor="s">Subject</label><input id="s" required minLength={3} maxLength={150} value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} />
      <label htmlFor="b">Details</label><textarea id="b" required minLength={3} maxLength={3000} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} />
      <label htmlFor="f">Attachments (optional, up to 3)</label><input id="f" type="file" multiple accept="image/jpeg,image/png,application/pdf" onChange={e => setFiles(Array.from(e.target.files ?? []))} />
      <p><button className="btn" disabled={busy}>Submit</button></p></form>
    <h2 style={{ marginTop: 28 }}>My requests</h2>{loading || error ? <Loading error={error} /> : data!.length === 0 ? <p className="muted">No requests yet.</p> :
      data!.map(t => <div className="card" key={t.id} style={{ marginBottom: 10 }}><div className="row between"><strong>{t.subject}</strong><span className={`badge ${t.status === 'RESOLVED' || t.status === 'CLOSED' ? 'green' : 'yellow'}`}>{t.status}</span></div>
        <p className="small muted">{t.kind} · {fmtDate(t.created_at)}</p><p className="small">{t.body}</p>{t.resolution && <p className="small"><strong>Resolution:</strong> {t.resolution}</p>}
        <button className="btn sm ghost" onClick={() => setOpen(open === t.id ? null : t.id)}>{open === t.id ? 'Hide' : 'Conversation'}</button>{open === t.id && <Thread id={t.id} />}</div>)}
  </div>
}
