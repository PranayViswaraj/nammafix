import { useState } from 'react'
import { Loading, useAction } from '../../components/ui'
import { useAsync } from '../../lib/hooks'
import { supabase } from '../../lib/supabase'
import type { Area, Category, Service } from '../../lib/types'

export function AdminCatalogue() {
  const { data, error, loading, reload } = useAsync(async () => {
    const [c, s, a, ac, ci] = await Promise.all([supabase.from('service_categories').select('*').order('sort_order'), supabase.from('services').select('*').order('name'),
      supabase.from('service_areas').select('*').order('locality'), supabase.from('service_area_categories').select('*'), supabase.from('cities').select('*')])
    return { c: (c.data ?? []) as Category[], s: (s.data ?? []) as Service[], a: (a.data ?? []) as Area[], ac: ac.data ?? [], city: ci.data?.[0] }
  })
  const { busy, run, msg } = useAction()
  const [n, setN] = useState({ category_id: '', name: '', slug: '' }); const [area, setArea] = useState({ locality: '', pincode: '' })
  if (loading || error) return <Loading error={error} />
  const { c, s, a, ac } = data!
  const save = (table: string, id: string, patch: object) => run(async () => { const { error } = await supabase.from(table).update(patch).eq('id', id); if (error) throw new Error(error.message.includes('services_active_needs_price') ? 'Set a price (or inspection fee) before activating this service.' : error.message); reload() })
  return <>{msg}<h2>Categories</h2>
    <div className="row">{c.map(x => <label key={x.id} className="card" style={{ margin: 0, fontWeight: 400 }}><input type="checkbox" checked={x.active} disabled={busy} onChange={e => save('service_categories', x.id, { active: e.target.checked })} /> {x.name}</label>)}</div>
    <h2>Services &amp; pricing</h2><p className="small muted">A service can go live only with a price. Only activate services you have approved technicians for.</p>
    <div className="tablewrap"><table><thead><tr><th>Service</th><th>Type</th><th>Price / inspection fee (₹)</th><th>Minutes</th><th>Live</th></tr></thead><tbody>{s.map(x => <ServiceRow key={x.id} x={x} cat={c.find(k => k.id === x.category_id)?.name ?? ''} onSave={p => save('services', x.id, p)} busy={busy} />)}</tbody></table></div>
    <ContentEditor services={s} onSave={(id, p) => save('services', id, p)} busy={busy} />
    <form className="card row" style={{ marginTop: 12 }} onSubmit={e => { e.preventDefault(); run(async () => { const { error } = await supabase.from('services').insert({ ...n, booking_type: 'INSPECTION' }); if (error) throw error; setN({ category_id: '', name: '', slug: '' }); reload() }, 'Service added (inactive).') }}>
      <select aria-label="Category" required style={{ flex: '1 1 160px' }} value={n.category_id} onChange={e => setN({ ...n, category_id: e.target.value })}><option value="">Category</option>{c.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
      <input aria-label="Name" required placeholder="Service name" style={{ flex: '1 1 160px' }} value={n.name} onChange={e => setN({ ...n, name: e.target.value })} /><input aria-label="Slug" required pattern="[a-z0-9-]+" placeholder="url-slug" style={{ flex: '1 1 140px' }} value={n.slug} onChange={e => setN({ ...n, slug: e.target.value })} /><button className="btn sm dark">Add service</button></form>
    <h2>Chennai service areas</h2><p className="small muted">Customers can only book in enabled localities, for the categories ticked there.</p>
    {a.map(x => <div className="card" key={x.id} style={{ marginBottom: 8 }}><div className="row between"><strong>{x.locality} {x.pincode}</strong><label style={{ margin: 0, fontWeight: 400 }}><input type="checkbox" checked={x.enabled} disabled={busy} onChange={e => save('service_areas', x.id, { enabled: e.target.checked })} /> Enabled</label></div>
      <div className="row small">{c.map(k => { const on = ac.some(r => r.area_id === x.id && r.category_id === k.id); return <label key={k.id} style={{ margin: 0, fontWeight: 400 }}><input type="checkbox" checked={on} disabled={busy} onChange={e => run(async () => { const q = e.target.checked ? supabase.from('service_area_categories').insert({ area_id: x.id, category_id: k.id }) : supabase.from('service_area_categories').delete().eq('area_id', x.id).eq('category_id', k.id); const { error } = await q; if (error) throw error; reload() })} /> {k.name}</label> })}</div></div>)}
    <form className="card row" onSubmit={e => { e.preventDefault(); run(async () => { const { error } = await supabase.from('service_areas').insert({ city_id: data!.city!.id, locality: area.locality, pincode: area.pincode || null }); if (error) throw error; setArea({ locality: '', pincode: '' }); reload() }, 'Area added (disabled).') }}>
      <input aria-label="Locality" required placeholder="New locality" style={{ flex: '1 1 160px' }} value={area.locality} onChange={e => setArea({ ...area, locality: e.target.value })} /><input aria-label="Pincode" pattern="[0-9]{6}" placeholder="Pincode" style={{ flex: '0 0 120px' }} value={area.pincode} onChange={e => setArea({ ...area, pincode: e.target.value })} /><button className="btn sm dark">Add area</button></form></>
}

const lines = (v: string) => v.split('\n').map(x => x.trim()).filter(Boolean)
function ContentEditor({ services, onSave, busy }: { services: Service[]; onSave: (id: string, p: object) => void; busy: boolean }) {
  const [id, setId] = useState(''); const x = services.find(v => v.id === id)
  const [f, setF] = useState({ inc: '', exc: '', prep: '', warranty: '' })
  const pick = (v: string) => { setId(v); const y = services.find(q => q.id === v); setF({ inc: (y?.includes ?? []).join('\n'), exc: (y?.excludes ?? []).join('\n'), prep: (y?.prep_notes ?? []).join('\n'), warranty: y?.warranty_note ?? '' }) }
  return <details className="card" style={{ marginTop: 12 }}><summary><strong>Service page content</strong> <span className="small muted">(what is included, preparation, warranty)</span></summary>
    <p className="small muted">Shown on the public service page. Write only what you will honour; leave blank to hide a section. One item per line.</p>
    <select aria-label="Service" value={id} onChange={e => pick(e.target.value)}><option value="">Choose a service</option>{services.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
    {x && <><label htmlFor="ci">Included</label><textarea id="ci" rows={4} value={f.inc} onChange={e => setF({ ...f, inc: e.target.value })} />
      <label htmlFor="ce">Not included</label><textarea id="ce" rows={3} value={f.exc} onChange={e => setF({ ...f, exc: e.target.value })} />
      <label htmlFor="cp">Before the technician arrives</label><textarea id="cp" rows={3} value={f.prep} onChange={e => setF({ ...f, prep: e.target.value })} />
      <label htmlFor="cw">Warranty note (only if you offer one)</label><input id="cw" maxLength={300} value={f.warranty} onChange={e => setF({ ...f, warranty: e.target.value })} />
      <p><button className="btn sm dark" disabled={busy} onClick={() => onSave(x.id, { includes: lines(f.inc), excludes: lines(f.exc), prep_notes: lines(f.prep), warranty_note: f.warranty.trim() || null })}>Save content</button></p></>}</details>
}

function ServiceRow({ x, cat, onSave, busy }: { x: Service; cat: string; onSave: (p: object) => void; busy: boolean }) {
  const [type, setType] = useState(x.booking_type); const [price, setPrice] = useState(String((x.booking_type === 'FIXED_PRICE' ? x.price : x.inspection_fee) ?? '')); const [mins, setMins] = useState(String(x.duration_minutes))
  const dirty = type !== x.booking_type || price !== String((x.booking_type === 'FIXED_PRICE' ? x.price : x.inspection_fee) ?? '') || mins !== String(x.duration_minutes)
  return <tr><td><strong>{x.name}</strong><br /><span className="small muted">{cat}</span></td>
    <td><select aria-label="Type" value={type} onChange={e => setType(e.target.value as Service['booking_type'])}><option value="INSPECTION">Inspection</option><option value="FIXED_PRICE">Fixed price</option></select></td>
    <td><input aria-label="Price" type="number" min="0" step="1" style={{ width: 100 }} value={price} onChange={e => setPrice(e.target.value)} /></td>
    <td><input aria-label="Minutes" type="number" min="15" max="480" style={{ width: 80 }} value={mins} onChange={e => setMins(e.target.value)} /></td>
    <td><div className="row"><input type="checkbox" aria-label="Live" checked={x.active} disabled={busy || dirty} onChange={e => onSave({ active: e.target.checked })} />{dirty && <button className="btn sm dark" disabled={busy} onClick={() => onSave({ booking_type: type, price: type === 'FIXED_PRICE' && price !== '' ? Number(price) : null, inspection_fee: type === 'INSPECTION' && price !== '' ? Number(price) : null, duration_minutes: Number(mins) })}>Save</button>}</div></td></tr>
}
