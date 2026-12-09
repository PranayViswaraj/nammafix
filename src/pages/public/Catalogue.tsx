import { Photo } from '../../components/Photo'
import { CategoryRich } from '../../components/landing/CategoryRich'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Loading } from '../../components/ui'
import { supabase, isConfigured } from '../../lib/supabase'
import { fmtDate, useAsync, usePageMeta } from '../../lib/hooks'
import { priceLabel, useCatalogue } from './Home'
import { PLANNED } from './planned'
import { Icon, catIcon } from '../../components/icons'
import { CatArt } from '../../components/Art'
import { PageHero } from '../../components/PageHero'

const LANDING: Record<string, string> = {
  plumbing: 'Plumber in Chennai', electrical: 'Electrician in Chennai', carpentry: 'Carpenter in Chennai',
  'appliance-repair': 'Appliance repair in Chennai', 'water-purifier': 'Water purifier service in Chennai',
}

export function Services() {
  usePageMeta('Home services in Chennai', 'Browse plumbing, electrical, carpentry, appliance repair and water purifier services available in Chennai.')
  const { data, error, loading } = useCatalogue()
  const [sp] = useSearchParams()
  const q = (sp.get('q') ?? '').toLowerCase()
  if (loading || error) return <div className="container block"><Loading error={error} /></div>
  const services = data!.services.filter(s => !q || (s.name + ' ' + (s.description ?? '')).toLowerCase().includes(q))
  return (
    <>
      <PageHero eyebrow="Services" title="Home services in" accent="Chennai" lead="Verified technicians, written estimates and a record of every job. A service goes live only when we have technicians ready for it.">
        <div className="pillrow">{PLANNED.map(pl => { const I = Icon[catIcon(pl.slug)]; const live = data!.categories.some(c => c.slug === pl.slug); return <Link key={pl.slug} to={`/services/${pl.slug}`} className="catpill"><I />{pl.name}<em className={live ? 'on' : ''}>{live ? 'Live' : 'Soon'}</em></Link> })}</div>
      </PageHero>
      <div className="container block" style={{ paddingTop: 20 }}>
        {data!.services.length === 0 && <>
          <div className="statusbar"><i />No services are live yet. Each one opens as soon as its verified technicians are in place.</div>
          <div className="grid g3x" style={{ marginTop: 22 }}>{PLANNED.map(pl => { return <Link key={pl.slug} to={`/services/${pl.slug}`} className="card cat"><div className="cardphotos"><Photo slug={pl.slug} i={0} w={600} ratio="16 / 9" /><Photo slug={pl.slug} i={1} w={300} ratio="1 / 1" /></div><div className="row between"><span className="badge yellow">Opening soon</span></div><h3>{pl.name}</h3><p className="muted small" style={{ margin: 0 }}>{pl.tag}</p><ul>{pl.items.map(x => <li key={x}>{x}</li>)}</ul></Link> })}
            <Link to="/become-a-technician" className="card cat joincard"><div className="ico"><Icon.sparkle /></div><h3>Are you a skilled technician?</h3><p className="muted small">Get verified and receive jobs near you. Commission only on completed jobs.</p><span className="btn sm">Apply to join <Icon.arrow /></span></Link></div></>}
        {q && <p>Results for “{sp.get('q')}” ({services.length})</p>}
        {data!.categories.map(c => {
          const list = services.filter(s => s.category_id === c.id)
          if (!list.length) return null
          return <section key={c.id} style={{ marginBottom: 32 }}>
            <h2><Link to={`/services/${c.slug}`}>{c.name}</Link></h2>
            <div className="grid g3x">{list.map(s => <Link key={s.id} className="card svc" to={`/service/${s.slug}`}><h3>{s.name}</h3><p className="muted small">{s.description}</p><strong>{priceLabel(s)}</strong></Link>)}</div>
          </section>
        })}
      </div>
    </>
  )
}

export function CategoryPage() {
  const { slug = '' } = useParams()
  const { data, error, loading } = useCatalogue()
  const cat = data?.categories.find(c => c.slug === slug)
  const title = LANDING[slug] ?? (cat ? `${cat.name} in Chennai` : 'Service in Chennai')
  usePageMeta(title, cat ? `${title}: ${cat.description ?? ''} Book through NammaFix with verified technicians.` : 'This service is not available yet.')
  if (loading || error) return <div className="container block"><Loading error={error} /></div>
  if (!cat) { const pl = PLANNED.find(p => p.slug === slug); return <div><div className="container block prose"><span className="badge yellow">Opening soon</span><h1 style={{ marginTop: 12 }}>{title}</h1>
    {pl && <><p>{pl.tag}</p><div className="row">{pl.items.map(i => <span className="chip" key={i}>{i}</span>)}</div></>}
    <div className="alert info">We only open a service once we have verified technicians ready for it. <Link to="/register">Create an account</Link> and we’ll let you know, or <Link to="/services">see what’s live</Link>.</div></div>
    {pl && <CategoryRich slug={pl.slug} name={pl.name} tag={pl.tag} items={pl.items} />}</div> }
  const list = data!.services.filter(s => s.category_id === cat.id)
  return (
    <div className="container block">
      <h1>{title}</h1><p className="prose">{cat.description}</p>
      <div className="grid g3">{list.map(s => <Link key={s.id} className="card" to={`/service/${s.slug}`}><h3>{s.name}</h3><p className="muted small">{s.description}</p><strong>{priceLabel(s)}</strong></Link>)}</div>
      <h2 style={{ marginTop: 32 }}>Localities currently served</h2>
      {data!.areas.length ? <p>{data!.areas.map((a, i) => <span key={a.id}>{i > 0 && ', '}<Link to={`/areas/${a.id}`}>{a.locality}</Link></span>)}</p> : <p className="muted">No localities are enabled yet.</p>}
    </div>
  )
}

export function ServiceDetail() {
  const { slug = '' } = useParams()
  const { data, error, loading } = useCatalogue()
  const s = data?.services.find(x => x.slug === slug)
  const cat = data?.categories.find(c => c.id === s?.category_id)
  usePageMeta(s ? `${s.name} in Chennai` : 'Service', s ? `${s.name} in Chennai. ${s.description ?? ''} ${priceLabel(s)}.` : 'Service not found.',
    s ? { '@context': 'https://schema.org', '@type': 'Service', name: s.name, description: s.description, areaServed: { '@type': 'City', name: 'Chennai' }, provider: { '@type': 'Organization', name: 'NammaFix' },
      offers: { '@type': 'Offer', priceCurrency: 'INR', price: s.booking_type === 'FIXED_PRICE' ? s.price : s.inspection_fee } } : undefined)
  if (loading || error) return <div className="container block"><Loading error={error} /></div>
  if (!s) return <div className="container block"><h1>Service not available</h1><p>This service is not live yet. <Link to="/services">Browse services</Link></p></div>
  return (
    <div className="container block prose">
      <p className="small"><Link to="/services">Services</Link> / {cat && <Link to={`/services/${cat.slug}`}>{cat.name}</Link>}</p>
      <h1>{s.name} in Chennai</h1><p>{s.description}</p>
      <div className="card"><h3>{s.booking_type === 'FIXED_PRICE' ? 'Fixed price' : 'Inspection-based'}</h3>
        <p className="stat">{s.booking_type === 'FIXED_PRICE' ? `₹${s.price}` : `₹${s.inspection_fee}`}</p>
        <p className="muted small">{s.booking_type === 'FIXED_PRICE' ? 'The price shown is the price you pay for this service (excluding any extra work you approve).'
          : 'This is the inspection visit charge. The technician will give you a written estimate; no chargeable work starts unless you approve it.'} Approx. duration {s.duration_minutes} minutes. Pay by cash or UPI after the job.</p>
        <Link className="btn" to={`/book/${s.slug}`}>Book this service</Link></div>
      <ServiceContent s={s} />
    </div>
  )
}


function ServiceContent({ s }: { s: { slug: string; includes?: string[]; excludes?: string[]; prep_notes?: string[]; warranty_note?: string | null } }) {
  const rev = useAsync(async () => {
    if (!isConfigured) return { rating: null as { count: number; average: number | null } | null, list: [] as { rating: number; comment: string | null; reviewer: string | null; created_at: string }[] }
    const [r, l] = await Promise.all([supabase.rpc('service_rating', { p_slug: s.slug }), supabase.rpc('service_reviews', { p_slug: s.slug })])
    return { rating: r.data as { count: number; average: number | null } | null, list: (l.data ?? []) as { rating: number; comment: string | null; reviewer: string | null; created_at: string }[] }
  }, [s.slug])
  const inc = s.includes ?? [], exc = s.excludes ?? [], prep = s.prep_notes ?? []
  return <div className="svcextra">
    {(inc.length > 0 || exc.length > 0) && <div className="grid g2"><div className="card"><h3>What is included</h3><ul className="tick">{inc.map(x => <li key={x}>{x}</li>)}</ul></div>
      {exc.length > 0 && <div className="card"><h3>Not included</h3><ul className="cross">{exc.map(x => <li key={x}>{x}</li>)}</ul></div>}</div>}
    {prep.length > 0 && <div className="card"><h3>Before the technician arrives</h3><ul className="tick">{prep.map(x => <li key={x}>{x}</li>)}</ul></div>}
    {s.warranty_note && <div className="card"><h3>Warranty</h3><p style={{ margin: 0 }}>{s.warranty_note}</p></div>}
    {rev.data && rev.data.rating && rev.data.rating.count > 0 && <div className="card"><h3>Customer reviews</h3>
      <p className="stat" style={{ margin: 0 }}>★ {rev.data.rating.average} <span className="small muted">from {rev.data.rating.count} verified booking{rev.data.rating.count > 1 ? 's' : ''}</span></p>
      {rev.data.list.filter(r => r.comment).map((r, i) => <blockquote key={i} className="rev"><span>{'★'.repeat(r.rating)}</span> {r.comment}<cite>{r.reviewer ?? 'Customer'} · {fmtDate(r.created_at)}</cite></blockquote>)}</div>}
  </div>
}

export function AreaPage() {
  const { id } = useParams()
  const { data, error, loading } = useCatalogue()
  const area = data?.areas.find(a => a.id === id)
  const cats = useAsync(async () => (await supabase.from('service_area_categories').select('category_id').eq('area_id', id ?? '')).data?.map(r => r.category_id) ?? [], [id])
  usePageMeta(area ? `Home services in ${area.locality}, Chennai` : 'Service area', area ? `Book home services in ${area.locality}, Chennai with NammaFix.` : 'This area is not served yet.')
  if (loading || error) return <div className="container block"><Loading error={error} /></div>
  if (!area) return <div className="container block"><h1>Not served yet</h1><p>We do not serve this locality yet. <Link to="/services">See services</Link></p></div>
  return <div className="container block"><h1>Home services in {area.locality}, Chennai</h1>
    <div className="grid g3">{data!.services.filter(s => cats.data?.includes(s.category_id)).map(s => <Link key={s.id} className="card" to={`/service/${s.slug}`}><h3>{s.name}</h3><strong>{priceLabel(s)}</strong></Link>)}</div>
    <p className="small muted">Which services are bookable at your address is confirmed when you choose your address at booking.</p></div>
}
