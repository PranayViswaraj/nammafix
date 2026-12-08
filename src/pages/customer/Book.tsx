import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Alert, Loading, useAction } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { track } from '../../lib/analytics'
import { fmtDate, inr, useAsync, usePageMeta } from '../../lib/hooks'
import { rpc, supabase } from '../../lib/supabase'
import type { Address, Area } from '../../lib/types'
import { useCatalogue } from '../public/Home'

const HOURS = [8, 10, 12, 14, 16, 18]
const pad = (n: number) => String(n).padStart(2, '0')

export function AddressForm({ areas, onSaved }: { areas: Area[]; onSaved: (id: string) => void }) {
  const { session } = useAuth()
  const [f, setF] = useState({ label: 'Home', line1: '', line2: '', landmark: '', area_id: '', pincode: '' })
  const { busy, run, msg } = useAction()
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v }))
  return <form onSubmit={async e => {
    e.preventDefault()
    const id = await run(async () => {
      const { data, error } = await supabase.from('customer_addresses').insert({ user_id: session!.user.id, label: f.label, line1: f.line1, line2: f.line2 || null, landmark: f.landmark || null, area_id: f.area_id, pincode: f.pincode || null }).select('id').single()
      if (error) throw error; return data.id as string
    })
    if (id) onSaved(id)
  }}>
    {msg}
    <label htmlFor="al">Label</label><input id="al" value={f.label} maxLength={40} onChange={e => set('label', e.target.value)} />
    <label htmlFor="a1">Address line</label><input id="a1" required minLength={3} maxLength={200} value={f.line1} onChange={e => set('line1', e.target.value)} />
    <label htmlFor="a2">Apartment / floor (optional)</label><input id="a2" value={f.line2} onChange={e => set('line2', e.target.value)} />
    <label htmlFor="lm">Landmark (optional)</label><input id="lm" value={f.landmark} onChange={e => set('landmark', e.target.value)} />
    <label htmlFor="ar">Chennai locality</label>
    <select id="ar" required value={f.area_id} onChange={e => set('area_id', e.target.value)}><option value="">Select locality</option>{areas.map(a => <option key={a.id} value={a.id}>{a.locality} {a.pincode ?? ''}</option>)}</select>
    {areas.length === 0 && <p className="small muted">No localities are open yet.</p>}
    <p className="small muted">Don’t see your locality? We don’t serve it yet.</p>
    <p><button className="btn dark" disabled={busy}>Save address</button></p>
  </form>
}

export default function Book() {
  const { slug = '' } = useParams()
  const nav = useNavigate()
  const { session } = useAuth()
  const cat = useCatalogue()
  const svc = cat.data?.services.find(s => s.slug === slug)
  usePageMeta(svc ? `Book ${svc.name}` : 'Book a service', 'Book a home service with NammaFix.')
  const addrs = useAsync(async () => {
    const { data, error } = await supabase.from('customer_addresses').select('*, service_areas(locality,enabled)').order('created_at')
    if (error) throw error; return (data ?? []) as Address[]
  })
  const [addrId, setAddrId] = useState(''); const [adding, setAdding] = useState(false)
  const [day, setDay] = useState(''); const [slot, setSlot] = useState<string>('')
  const [desc, setDesc] = useState(''); const [files, setFiles] = useState<File[]>([])
  const [avail, setAvail] = useState<number | null>(null)
  const { busy, run, msg } = useAction()
  const [result, setResult] = useState<{ reference: string } | null>(null)

  useEffect(() => { if (svc) track('booking_started', svc.slug) }, [svc?.id])
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() + i * 864e5 + 5.5 * 36e5); return d.toISOString().slice(0, 10) }), [])
  const addr = addrs.data?.find(a => a.id === addrId)
  const slotIso = (h: number) => new Date(`${day}T${pad(h)}:00:00+05:30`).toISOString()
  const minTime = Date.now() + 2 * 36e5 + 6e4

  useEffect(() => {
    setAvail(null)
    if (!svc || !addr || !slot) return
    rpc<number>('available_technician_count', { p_service: svc.id, p_area: addr.area_id, p_start: slot }).then(setAvail).catch(() => setAvail(null))
  }, [svc?.id, addr?.area_id, slot])

  if (cat.loading || addrs.loading) return <div className="container block"><Loading error={cat.error || addrs.error} /></div>
  if (!svc) return <div className="container block"><h1>Service not available</h1><p><Link to="/services">Browse services</Link></p></div>
  if (result) return <div className="container block prose"><div className="card"><h1>Booking received</h1><p>Your booking reference is <strong>{result.reference}</strong>.</p>
    <p>We are now finding a verified technician. You will see their details on your booking page as soon as one accepts. If we cannot find one for your slot we will tell you.</p>
    <Link className="btn" to="/account">View my bookings</Link></div></div>
  const priceTxt = svc.booking_type === 'FIXED_PRICE' ? `${inr(svc.price)} fixed price` : `${inr(svc.inspection_fee)} inspection charge (estimate after visit)`
  const areaOk = !addr || addr.service_areas?.enabled
  const ready = addr && areaOk && slot && (svc.booking_type === 'FIXED_PRICE' || desc.trim().length >= 10)

  async function submit() {
    const r = await run(async () => {
      const paths: string[] = []
      for (const f of files) {
        if (!['image/jpeg', 'image/png'].includes(f.type) || f.size > 5 * 1024 * 1024) throw new Error('Photos must be JPG or PNG under 5 MB.')
        const p = `${session!.user.id}/${crypto.randomUUID()}.${f.type === 'image/png' ? 'png' : 'jpg'}`
        const { error } = await supabase.storage.from('booking-photos').upload(p, f)
        if (error) throw error
        paths.push(p)
      }
      return rpc<{ reference: string }>('create_booking', { p_service: svc!.id, p_address: addrId, p_start: slot, p_description: desc || null, p_photos: paths })
    })
    if (r) { track('booking_completed', svc!.slug); setResult(r) }
  }

  return <div className="container block prose">
    <h1>Book {svc.name}</h1>
    <div className="wiz" aria-hidden="true">{[!!addr && !!areaOk, !!slot, svc.booking_type === 'FIXED_PRICE' || desc.trim().length >= 10, !!ready].map((on, i) => <div key={i} className={on ? 'on' : ''} />)}</div>
    <div className="card"><strong>{priceTxt}</strong><p className="small muted">{svc.description} Pay by cash or UPI after the job.</p></div>
    {msg}
    <h2>1. Address</h2>
    {addrs.data!.length > 0 && <select aria-label="Address" value={addrId} onChange={e => setAddrId(e.target.value)}><option value="">Select address</option>
      {addrs.data!.map(a => <option key={a.id} value={a.id}>{a.label}: {a.line1}, {a.service_areas?.locality}</option>)}</select>}
    {addr && !areaOk && <Alert>We do not serve {addr.service_areas?.locality} yet, so this address can’t be booked.</Alert>}
    {!adding ? <p><button className="btn ghost sm" onClick={() => setAdding(true)}>+ Add new address</button></p>
      : <div className="card"><AddressForm areas={cat.data!.areas} onSaved={id => { setAdding(false); addrs.reload(); setAddrId(id) }} /></div>}
    <h2>2. Date &amp; time</h2>
    <select aria-label="Date" value={day} onChange={e => { setDay(e.target.value); setSlot('') }}><option value="">Select date</option>{days.map(d => <option key={d} value={d}>{new Date(d + 'T00:00:00+05:30').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</option>)}</select>
    {day && <div className="slots" style={{ marginTop: 10 }}>{HOURS.map(h => { const iso = slotIso(h); return <button type="button" key={h} className={`slot ${slot === iso ? 'sel' : ''}`} disabled={new Date(iso).getTime() < minTime} onClick={() => setSlot(iso)}>{h > 12 ? h - 12 : h}:00 {h >= 12 ? 'PM' : 'AM'}</button> })}</div>}
    {slot && avail !== null && (avail > 0 ? <Alert kind="ok">Verified technicians are available for this slot.</Alert>
      : <Alert kind="info">No technician is confirmed for this slot yet. You can still book; we will try to assign one and tell you honestly if we cannot.</Alert>)}
    <h2>3. Job details {svc.booking_type === 'INSPECTION' ? '' : '(optional)'}</h2>
    <textarea aria-label="Describe the job" placeholder={svc.booking_type === 'INSPECTION' ? 'Describe the problem (at least 10 characters)' : 'Anything the technician should know'} maxLength={2000} value={desc} onChange={e => setDesc(e.target.value)} />
    <label htmlFor="ph">Photos (optional, up to 5, JPG/PNG)</label>
    <input id="ph" type="file" accept="image/jpeg,image/png" multiple onChange={e => setFiles(Array.from(e.target.files ?? []).slice(0, 5))} />
    <h2>4. Review &amp; confirm</h2>
    <div className="card"><p><strong>{svc.name}</strong> · {priceTxt}</p><p className="small">{addr ? `${addr.line1}, ${addr.service_areas?.locality}` : 'No address selected'}<br />{slot ? fmtDate(slot) : 'No slot selected'}</p></div>
    <p><button className="btn" disabled={!ready || busy} onClick={submit}>{busy ? 'Submitting…' : 'Confirm booking'}</button>{' '}
      <button className="btn ghost" onClick={() => { track('booking_abandoned', svc.slug); nav(-1) }}>Cancel</button></p>
  </div>
}
