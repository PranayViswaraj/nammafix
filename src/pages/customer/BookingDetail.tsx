import { toast } from '../../components/Extras2'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert, Loading, StatusBadge, useAction } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { fmtDate, inr, useAsync } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'
import type { Booking, Estimate } from '../../lib/types'
import { Tracker } from '../../components/Tracker'

interface EstWithItems extends Estimate { estimate_items: { id: string; kind: string; description: string; amount: number }[] }
interface Payment { id: string; amount: number; method: string; status: string; txn_reference: string | null; paid_at: string }
interface Item { kind: string; description: string; amount: string }

function Photos({ paths }: { paths: string[] }) {
  const [urls, setUrls] = useState<string[]>([])
  useEffect(() => { if (paths.length) supabase.storage.from('booking-photos').createSignedUrls(paths, 600).then(r => setUrls((r.data ?? []).map(x => x.signedUrl).filter(Boolean) as string[])) }, [paths])
  return <div className="row">{urls.map(u => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Job photo" width={96} height={96} style={{ objectFit: 'cover', borderRadius: 8 }} /></a>)}</div>
}

function EstimateForm({ bookingId, onDone }: { bookingId: string; onDone: () => void }) {
  const [items, setItems] = useState<Item[]>([{ kind: 'LABOUR', description: '', amount: '' }])
  const [tax, setTax] = useState('0'); const [hours, setHours] = useState('48'); const [notes, setNotes] = useState('')
  const { busy, run, msg } = useAction()
  const upd = (i: number, k: keyof Item, v: string) => setItems(s => s.map((x, j) => j === i ? { ...x, [k]: v } : x))
  const total = items.reduce((a, x) => a + (Number(x.amount) || 0), 0) + (Number(tax) || 0)
  return <form className="card" onSubmit={e => { e.preventDefault(); run(async () => { await rpc('submit_estimate', { p_booking: bookingId, p_items: items.map(x => ({ kind: x.kind, description: x.description, amount: Number(x.amount) })), p_tax: Number(tax) || 0, p_valid_hours: Number(hours) || 48, p_notes: notes || null }); onDone() }) }}>
    <h3>Send estimate</h3>{msg}
    {items.map((it, i) => <div className="row" key={i} style={{ marginBottom: 6 }}>
      <select aria-label="Type" style={{ flex: '0 0 130px' }} value={it.kind} onChange={e => upd(i, 'kind', e.target.value)}><option value="LABOUR">Labour</option><option value="MATERIAL">Material</option><option value="ADDITIONAL">Additional</option></select>
      <input aria-label="Description" style={{ flex: '1 1 160px' }} required maxLength={200} placeholder="Description" value={it.description} onChange={e => upd(i, 'description', e.target.value)} />
      <input aria-label="Amount" style={{ flex: '0 0 110px' }} required type="number" min="0" step="0.01" placeholder="₹" value={it.amount} onChange={e => upd(i, 'amount', e.target.value)} /></div>)}
    <button type="button" className="btn sm ghost" onClick={() => setItems(s => [...s, { kind: 'MATERIAL', description: '', amount: '' }])}>+ Add line</button>
    <label htmlFor="tx">Tax (₹, if applicable)</label><input id="tx" type="number" min="0" step="0.01" value={tax} onChange={e => setTax(e.target.value)} />
    <label htmlFor="vh">Valid for (hours)</label><input id="vh" type="number" min="1" max="720" value={hours} onChange={e => setHours(e.target.value)} />
    <label htmlFor="nt">Notes</label><textarea id="nt" maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} />
    <p><strong>Total: {inr(total)}</strong></p><button className="btn" disabled={busy || total <= 0}>Send to customer</button></form>
}


function ArrivalCode({ id }: { id: string }) {
  const { data } = useAsync(async () => ((await supabase.from('booking_codes').select('code').eq('booking_id', id).maybeSingle()).data?.code ?? null) as string | null, [id])
  if (!data) return null
  return <div className="card codecard"><div className="eyebrow">Arrival code</div><div className="codebox" aria-label={`Arrival code ${data.split('').join(' ')}`}>{data.split('').map((d, i) => <b key={i}>{d}</b>)}</div>
    <p className="small muted" style={{ margin: 0 }}>Share this 4-digit code with the technician only when they reach your door. It confirms the right person has arrived.</p></div>
}

function ArrivalForm({ id, onDone }: { id: string; onDone: () => void }) {
  const [code, setCode] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try {
      const r = await rpc<string>('verify_arrival', { p_booking: id, p_code: code })
      if (r === 'OK') onDone(); else setErr(r === 'LOCKED' ? 'Too many wrong codes. Ask NammaFix support to issue a new code.' : 'That code is not correct. Ask the customer to check their booking.')
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  return <form onSubmit={submit}><label htmlFor="ac">Customer arrival code</label>
    <input id="ac" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required autoComplete="off" placeholder="4-digit code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} style={{ maxWidth: 160, letterSpacing: '.4em', textAlign: 'center' }} />
    {err && <p className="alert err" role="alert">{err}</p>}<p><button className="btn" disabled={busy || code.length !== 4}>Confirm arrival</button></p></form>
}

function Reschedule({ b, onDone }: { b: Booking & { reschedule_count?: number }; onDone: () => void }) {
  const [when, setWhen] = useState(''); const { busy, run, msg } = useAction()
  const left = 2 - (b.reschedule_count ?? 0)
  if (left <= 0) return <div className="card" style={{ margin: '16px 0' }}><h3>Reschedule</h3><p className="muted small">You have used both reschedules for this booking. Contact support if you need a change.</p></div>
  return <form className="card" style={{ margin: '16px 0' }} onSubmit={e => { e.preventDefault(); run(async () => { await rpc('reschedule_booking', { p_booking: b.id, p_start: new Date(when).toISOString() }); setWhen(''); onDone() }, 'Booking rescheduled.') }}>
    <h3>Reschedule</h3>{msg}<p className="muted small">Pick a new time between 6am and 8pm. {left} reschedule{left > 1 ? 's' : ''} left.</p>
    <input type="datetime-local" aria-label="New date and time" required value={when} onChange={e => setWhen(e.target.value)} />
    <p><button className="btn ghost sm" disabled={busy || !when}>Confirm new time</button></p></form>
}

function downloadIcs(b: Booking) {
  const f = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); const st = new Date(b.scheduled_start); const en = new Date(st.getTime() + 2 * 3600 * 1000)
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NammaFix//Booking//EN', 'BEGIN:VEVENT', `UID:${b.id}@nammafix`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(st)}`, `DTEND:${f(en)}`, `SUMMARY:NammaFix: ${b.services?.name ?? 'Home service'}`, `DESCRIPTION:Booking ${b.reference}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = `nammafix-${b.reference}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export default function BookingDetail() {
  const { id = '' } = useParams()
  const { session, roles } = useAuth()
  const uid = session!.user.id
  const { data, error, loading, reload } = useAsync(async () => {
    const { data: b, error } = await supabase.from('bookings').select('*, services(name, slug)').eq('id', id).single()
    if (error) throw error
    const [h, e, p, r, tech, cust] = await Promise.all([
      supabase.from('booking_status_history').select('status,note,created_at').eq('booking_id', id).order('created_at'),
      supabase.from('booking_estimates').select('*, estimate_items(*)').eq('booking_id', id).order('version', { ascending: false }),
      supabase.from('payments').select('*').eq('booking_id', id).neq('status', 'REJECTED'),
      supabase.from('reviews').select('rating,comment').eq('booking_id', id).maybeSingle(),
      b.customer_id === uid ? supabase.rpc('booking_technician', { p_booking: id }) : Promise.resolve({ data: null }),
      b.technician_id === uid ? supabase.rpc('job_customer_contact', { p_booking: id }) : Promise.resolve({ data: null }),
    ])
    return { b: b as Booking, history: h.data ?? [], estimates: (e.data ?? []) as EstWithItems[], payment: ((p.data ?? [])[0] ?? null) as Payment | null, review: r.data, tech: (tech.data as { name: string; phone: string; avg_rating: number | null; review_count: number | null }[] | null)?.[0], contact: (cust.data as { name: string; phone: string }[] | null)?.[0] }
  }, [id])
  const act = useAction()
  const [rating, setRating] = useState(5); const [comment, setComment] = useState('')
  const [method, setMethod] = useState<'CASH' | 'UPI'>('CASH'); const [txn, setTxn] = useState('')
  const [reason, setReason] = useState('')
  if (loading || error || !data) return <div className="container block"><Loading error={error} /></div>
  const { b, history, estimates, payment, review, tech, contact } = data
  const isCustomer = b.customer_id === uid, isTech = b.technician_id === uid, isAdmin = roles.includes('ADMIN')
  const pending = estimates.find(e => e.status === 'PENDING')
  const go = (fn: () => Promise<unknown>, ok?: string) => act.run(async () => { await fn(); reload() }, ok)
  const wrap = (c: React.ReactNode) => isCustomer ? c : <div className="container block">{c}</div>

  return wrap(<>
    <p className="small"><Link to={isTech ? '/technician' : '/account'}>← Back</Link></p>
    <div className="row between"><h1>{b.services?.name}</h1><StatusBadge status={b.status} /></div>
    <div className="row bktools">
      <button className="btn sm ghost" onClick={() => { downloadIcs(b); toast('Calendar file downloaded') }}>Add to calendar</button>
      <button className="btn sm ghost" onClick={() => { navigator.clipboard?.writeText(b.reference); toast(`Reference ${b.reference} copied`) }}>Copy reference</button>
      {b.customer_id === uid && ['COMPLETED', 'CANCELLED'].includes(b.status) && (b as Booking & { services?: { slug?: string } }).services?.slug && <Link className="btn sm" to={`/book/${(b as Booking & { services?: { slug?: string } }).services!.slug}`}>Book again</Link>}
    </div>
    <p className="muted">{b.reference} · {fmtDate(b.scheduled_start)}</p>
    <Tracker status={b.status} type={b.booking_type} />
    {act.msg}
    <div className="grid g2">
      <div className="card"><h3>Job</h3><p>{b.address_snapshot.line1}{b.address_snapshot.line2 ? ', ' + b.address_snapshot.line2 : ''}, {b.address_snapshot.locality} {b.address_snapshot.pincode}</p>
        {b.description && <p className="small">{b.description}</p>}{b.photo_paths.length > 0 && <Photos paths={b.photo_paths} />}
        <p className="small muted">{b.booking_type === 'FIXED_PRICE' ? 'Fixed price' : 'Inspection charge'}: {inr(b.quoted_price)}{b.final_amount != null && <> · Final total: <strong>{inr(b.final_amount)}</strong></>}</p></div>
      <div className="card"><h3>{isTech ? 'Customer' : 'Technician'}</h3>
        {isCustomer && (tech ? <p><strong>{tech.name}</strong><br />{tech.phone}<br /><span className="small muted">{tech.review_count ? `★ ${tech.avg_rating} (${tech.review_count} reviews)` : 'No reviews yet'}</span></p> : <p className="muted">{b.status === 'CANCELLED' ? '—' : 'Not assigned yet. We are finding a verified technician and will notify you.'}</p>)}
        {isTech && contact && <p><strong>{contact.name}</strong><br />{contact.phone}</p>}
        {isAdmin && !isCustomer && !isTech && <p>{b.customer?.full_name} {b.customer?.phone}</p>}</div>
    </div>

    {estimates.length > 0 && <><h2>Estimates</h2>{estimates.map(e => <div className="card" key={e.id} style={{ marginBottom: 10 }}>
      <div className="row between"><strong>Version {e.version}</strong><span className={`badge ${e.status === 'APPROVED' ? 'green' : e.status === 'PENDING' ? 'yellow' : ''}`}>{e.status}</span></div>
      <table><tbody>{e.estimate_items.map(i => <tr key={i.id}><td>{i.kind}</td><td>{i.description}</td><td className="right">{inr(i.amount)}</td></tr>)}
        <tr><td colSpan={2}>Tax</td><td className="right">{inr(e.tax)}</td></tr><tr><td colSpan={2}><strong>Total</strong></td><td className="right"><strong>{inr(e.total)}</strong></td></tr></tbody></table>
      <p className="small muted">Valid until {fmtDate(e.valid_until)}{e.notes ? ` · ${e.notes}` : ''}</p>
      {isCustomer && e.status === 'PENDING' && <div className="row"><button className="btn" disabled={act.busy} onClick={() => go(() => rpc('decide_estimate', { p_estimate: e.id, p_approve: true }), 'Estimate approved.')}>Approve estimate</button>
        <button className="btn ghost" disabled={act.busy} onClick={() => go(() => rpc('decide_estimate', { p_estimate: e.id, p_approve: false }), 'Estimate rejected.')}>Reject</button></div>}</div>)}</>}

    {isTech && <div className="card" style={{ margin: '16px 0' }}><h3>Job actions</h3>
      {b.status === 'ASSIGNED' && <ArrivalForm id={b.id} onDone={reload} />}
      {b.status === 'ARRIVED' && b.booking_type === 'FIXED_PRICE' && <button className="btn" disabled={act.busy} onClick={() => go(() => rpc('job_action', { p_booking: b.id, p_action: 'start' }))}>Start work</button>}
      {b.status === 'ARRIVED' && b.booking_type === 'INSPECTION' && <><EstimateForm bookingId={b.id} onDone={reload} />
        <p><button className="btn ghost sm" disabled={act.busy} onClick={() => confirm('Close with inspection charge only?') && go(() => rpc('job_action', { p_booking: b.id, p_action: 'close_inspection' }))}>Close as inspection only</button></p></>}
      {b.status === 'ESTIMATE_PENDING' && <><p className="muted">Waiting for the customer to approve your estimate.</p></>}
      {b.status === 'ESTIMATE_APPROVED' && <button className="btn" disabled={act.busy} onClick={() => go(() => rpc('job_action', { p_booking: b.id, p_action: 'start' }))}>Start approved work</button>}
      {b.status === 'IN_PROGRESS' && <button className="btn" disabled={act.busy} onClick={() => go(() => rpc('job_action', { p_booking: b.id, p_action: 'complete' }))}>Mark completed</button>}
      {b.status === 'COMPLETED' && !payment && <form onSubmit={e => { e.preventDefault(); go(() => rpc('record_payment', { p_booking: b.id, p_method: method, p_amount: b.final_amount, p_txn: txn || null }), 'Payment recorded. NammaFix will verify it.') }}>
        <p>Collect <strong>{inr(b.final_amount)}</strong> from the customer, then record it.</p>
        <select aria-label="Method" value={method} onChange={e => setMethod(e.target.value as 'CASH' | 'UPI')}><option value="CASH">Cash</option><option value="UPI">UPI</option></select>
        {method === 'UPI' && <input aria-label="UPI transaction reference" required placeholder="UPI transaction reference (UTR)" value={txn} onChange={e => setTxn(e.target.value)} />}
        <p><button className="btn" disabled={act.busy}>Record payment</button></p></form>}
      {['PENDING_ASSIGNMENT', 'CANCELLED'].includes(b.status) && <p className="muted">No actions available.</p>}</div>}

    {payment && <div className="card"><h3>Payment</h3><p>{inr(payment.amount)} by {payment.method}{payment.txn_reference ? ` (ref ${payment.txn_reference})` : ''} · <span className={`badge ${payment.status === 'VERIFIED' ? 'green' : 'yellow'}`}>{payment.status === 'VERIFIED' ? 'Verified' : 'Awaiting verification'}</span></p></div>}

    {isCustomer && b.status === 'ASSIGNED' && <ArrivalCode id={b.id} />}
    {isCustomer && ['PENDING_ASSIGNMENT', 'ASSIGNED'].includes(b.status) && <Reschedule b={b} onDone={reload} />}
    {isCustomer && ['PENDING_ASSIGNMENT', 'ASSIGNED'].includes(b.status) && <div className="card" style={{ margin: '16px 0' }}><h3>Cancel booking</h3>
      <input aria-label="Reason" placeholder="Reason (optional)" value={reason} onChange={e => setReason(e.target.value)} />
      <p><button className="btn danger sm" disabled={act.busy} onClick={() => confirm('Cancel this booking?') && go(() => rpc('cancel_booking', { p_booking: b.id, p_reason: reason }), 'Booking cancelled.')}>Cancel booking</button></p></div>}

    {isCustomer && b.status === 'COMPLETED' && (review ? <div className="card"><h3>Your review</h3><p>{'★'.repeat(review.rating)} {review.comment}</p></div> :
      <form className="card" style={{ margin: '16px 0' }} onSubmit={e => { e.preventDefault(); go(() => rpc('create_review', { p_booking: b.id, p_rating: rating, p_comment: comment || null }), 'Thanks for your review.') }}>
        <h3>Review this job</h3><label htmlFor="rt">Rating</label><select id="rt" value={rating} onChange={e => setRating(Number(e.target.value))}>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} ★</option>)}</select>
        <label htmlFor="cm">Comment</label><textarea id="cm" maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} /><p><button className="btn" disabled={act.busy}>Submit review</button></p></form>)}

    {(isCustomer || isTech) && b.status !== 'CANCELLED' && <p><Link to={`/support?booking=${b.id}`}>Raise a complaint or get help with this booking</Link></p>}
    <h2>Progress</h2><ul className="timeline">{history.map((h, i) => <li key={i}><strong>{h.status.replaceAll('_', ' ')}</strong> <span className="small muted">{fmtDate(h.created_at)}{h.note ? ` · ${h.note}` : ''}</span></li>)}</ul>
    {pending && !isCustomer && null}
    {!tech && isCustomer && b.status === 'PENDING_ASSIGNMENT' && <Alert kind="info">Still looking for a technician. If this takes too long our team will step in.</Alert>}
  </>)
}
