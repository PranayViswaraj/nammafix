import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { inr, useAsync, usePageMeta } from '../../lib/hooks'
import type { Area, Category, Service } from '../../lib/types'
import { FAQS } from './content'

export function useCatalogue() {
  return useAsync(async () => {
    const [c, s, a] = await Promise.all([
      supabase.from('service_categories').select('*').eq('active', true).order('sort_order'),
      supabase.from('services').select('*').eq('active', true).order('name'),
      supabase.from('service_areas').select('*').eq('enabled', true).order('locality'),
    ])
    if (c.error) throw c.error
    return { categories: (c.data ?? []) as Category[], services: (s.data ?? []) as Service[], areas: (a.data ?? []) as Area[] }
  })
}

export const priceLabel = (s: Service) => s.booking_type === 'FIXED_PRICE' ? `${inr(s.price)} fixed price` : `Inspection ${inr(s.inspection_fee)} · quote after visit`

export default function Home() {
  usePageMeta('NammaFix – Trusted home services in Chennai', 'Book plumbers, electricians, carpenters, appliance and water purifier technicians in Chennai. Technicians are verified before they receive jobs.')
  const { data } = useCatalogue()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [area, setArea] = useState('')
  const live = (data?.services.length ?? 0) > 0
  return (
    <>
      <section className="hero"><div className="container">
        <h1>Home repairs in Chennai, handled by people you can trust.</h1>
        <p>NammaFix connects Chennai households with local service professionals who pass identity, phone, reference and skill checks before they receive any job.</p>
        <form className="search" onSubmit={e => { e.preventDefault(); nav(`/services?q=${encodeURIComponent(q)}&area=${area}`) }} role="search">
          <input aria-label="Search services" placeholder="What do you need fixed?" value={q} onChange={e => setQ(e.target.value)} />
          <select aria-label="Chennai locality" value={area} onChange={e => setArea(e.target.value)}>
            <option value="">Your Chennai locality</option>
            {data?.areas.map(a => <option key={a.id} value={a.id}>{a.locality}</option>)}
          </select>
          <button className="btn">Search</button>
        </form>
        {data && data.areas.length === 0 && <p className="small">We are opening locality by locality. Sign up to be told when your area goes live.</p>}
      </div></section>

      <section className="block"><div className="container">
        <h2>Popular services</h2>
        {live ? <div className="grid g3">{data!.services.slice(0, 6).map(s => (
          <Link key={s.id} className="card" to={`/service/${s.slug}`}><h3>{s.name}</h3><p className="muted small">{s.description}</p><strong>{priceLabel(s)}</strong></Link>))}</div>
          : <div className="card"><h3>Services are opening soon</h3><p>We only list a service once we have verified technicians to fulfil it. Check back shortly, or <Link to="/register">create an account</Link>. If you are a technician, <Link to="/become-a-technician">apply here</Link>.</p></div>}
        <p><Link to="/services">See all services →</Link></p>
      </div></section>

      <section className="block alt"><div className="container">
        <h2>How booking works</h2>
        <div className="grid g4 steps">
          <div className="card"><h3>Choose a service</h3><p className="small">Pick your service and see the real price, or the inspection charge.</p></div>
          <div className="card"><h3>Pick a time</h3><p className="small">Select your address and an available slot in a served locality.</p></div>
          <div className="card"><h3>Get a technician</h3><p className="small">A verified technician accepts your job. You see their details before they arrive.</p></div>
          <div className="card"><h3>Approve &amp; pay</h3><p className="small">Inspection jobs need your approval of the estimate before work starts. Pay in cash or UPI after the job.</p></div>
        </div>
      </div></section>

      <section className="block"><div className="container">
        <h2>Why choose NammaFix</h2>
        <div className="grid g3">
          <div className="card"><h3>Verified before they work</h3><p className="small">Technicians need approved identity documents, a verified phone number, a checked reference and a passed skill assessment before they can be assigned any job.</p></div>
          <div className="card"><h3>No surprise bills</h3><p className="small">Fixed-price services show their price up front. For inspection jobs, no chargeable work starts without your approval of a written estimate.</p></div>
          <div className="card"><h3>Local and accountable</h3><p className="small">Every booking has a reference, a status history and a support route if something goes wrong.</p></div>
        </div>
      </div></section>

      <section className="block alt"><div className="container"><div className="card row between">
        <div><h2>Are you a skilled technician?</h2><p className="muted">Join NammaFix, get verified and receive jobs near you. We charge a commission only on completed jobs.</p></div>
        <Link className="btn dark" to="/become-a-technician">Apply to join</Link></div></div></section>

      <section className="block"><div className="container prose">
        <h2>Frequently asked questions</h2>
        {FAQS.slice(0, 5).map(f => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
        <p><Link to="/help">More help &amp; support →</Link></p>
      </div></section>
    </>
  )
}
