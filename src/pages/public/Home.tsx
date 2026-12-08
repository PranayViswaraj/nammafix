import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon, catIcon } from '../../components/icons'
import { Reveal, Rotator } from '../../components/motion'
import { isConfigured, supabase } from '../../lib/supabase'
import { inr, useAsync, usePageMeta } from '../../lib/hooks'
import type { Area, Category, Service } from '../../lib/types'
import { FAQS } from './content'
import { PLANNED } from './planned'

export function useCatalogue() {
  return useAsync(async () => {
    // If the backend is unreachable the public pages degrade to "opening soon" instead of failing.
    if (!isConfigured) return { categories: [] as Category[], services: [] as Service[], areas: [] as Area[] }
    try {
      const [c, s, a] = await Promise.all([
        supabase.from('service_categories').select('*').eq('active', true).order('sort_order'),
        supabase.from('services').select('*').eq('active', true).order('name'),
        supabase.from('service_areas').select('*').eq('enabled', true).order('locality'),
      ])
      return { categories: (c.data ?? []) as Category[], services: (s.data ?? []) as Service[], areas: (a.data ?? []) as Area[] }
    } catch { return { categories: [] as Category[], services: [] as Service[], areas: [] as Area[] } }
  })
}

export const priceLabel = (s: Service) => s.booking_type === 'FIXED_PRICE' ? `${inr(s.price)} fixed price` : `Inspection ${inr(s.inspection_fee)} · quote after visit`

const CHECKS = [
  { i: 'userCheck', t: 'Identity', d: 'Government ID reviewed by our team' },
  { i: 'phone', t: 'Phone', d: 'Number verified by a call' },
  { i: 'user', t: 'Reference', d: 'A real reference is contacted' },
  { i: 'wrench', t: 'Skills', d: 'Trade assessment must be passed' },
  { i: 'shield', t: 'Approval', d: 'Final sign-off before any job' },
] as const

export default function Home() {
  usePageMeta('NammaFix – Trusted home services in Chennai', 'Book plumbers, electricians, carpenters, appliance and water purifier technicians in Chennai. Technicians are verified before they receive jobs.')
  const { data } = useCatalogue()
  const nav = useNavigate()
  const [q, setQ] = useState(''); const [area, setArea] = useState(''); const [focus, setFocus] = useState(false)
  const liveSlugs = new Set(data?.categories.map(c => c.slug))
  const suggestions = q.trim().length > 0 ? [
    ...(data?.services ?? []).filter(s => s.name.toLowerCase().includes(q.toLowerCase())).map(s => ({ k: s.id, label: s.name, to: `/service/${s.slug}`, note: priceLabel(s) })),
    ...PLANNED.filter(p => !liveSlugs.has(p.slug) && (p.name + ' ' + p.items.join(' ')).toLowerCase().includes(q.toLowerCase())).map(p => ({ k: p.slug, label: p.name, to: `/services/${p.slug}`, note: 'Opening soon' })),
  ].slice(0, 5) : []
  return (
    <>
      <section className="hero">
        <div className="grid-bg" /><div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
        <div className="container herogrid">
          <div>
            <div className="pill"><b>Chennai</b> Launching locality by locality</div>
            <h1>Your trusted <Rotator words={['plumber', 'electrician', 'carpenter', 'AC & appliance expert', 'purifier technician']} />is a tap away.</h1>
            <p className="lead">NammaFix connects Chennai households with local professionals who pass identity, phone, reference and skill checks before they ever receive a job. Clear prices. Written estimates. No surprises.</p>
            <form className="searchbox" role="search" onSubmit={e => { e.preventDefault(); nav(`/services?q=${encodeURIComponent(q)}&area=${area}`) }}>
              <div className="searchrow">
                <input aria-label="Search services" placeholder="What needs fixing? e.g. leaking tap" value={q} onChange={e => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)} autoComplete="off" />
                <select aria-label="Chennai locality" value={area} onChange={e => setArea(e.target.value)}>
                  <option value="">Your locality</option>{data?.areas.map(a => <option key={a.id} value={a.id}>{a.locality}</option>)}</select>
                <button className="btn"><Icon.search />Search</button>
              </div>
              {focus && suggestions.length > 0 && <div className="suggest">{suggestions.map(s => <Link key={s.k} to={s.to}><span>{s.label}</span><span className="muted small">{s.note}</span></Link>)}</div>}
            </form>
            <div className="chips">
              <span className="chip"><Icon.shield />Verified technicians</span><span className="chip"><Icon.file />Written estimates</span>
              <span className="chip"><Icon.rupee />Cash or UPI</span><span className="chip"><Icon.pin />Chennai only, for now</span></div>
            {data && data.areas.length === 0 && <p className="small muted" style={{ marginTop: 14 }}>We’re opening locality by locality. <Link to="/register">Create an account</Link> and we’ll tell you when your area goes live.</p>}
          </div>
          <div className="mock" aria-hidden="true">
            <div className="tag t1"><Icon.shield /><span><b>Verified technician</b><br /><span className="muted">ID · phone · reference · skills</span></span></div>
            <div className="card"><div className="top"><strong>Your booking</strong></div>
              <div className="body mockstep">
                <div className="step done"><div className="ico"><Icon.check /></div><div><b>Booking confirmed</b><span>You get a reference number</span></div></div>
                <div className="step done"><div className="ico"><Icon.userCheck /></div><div><b>Technician assigned</b><span>Name and number shared with you</span></div></div>
                <div className="step now"><div className="ico"><Icon.truck /></div><div><b>Technician arrives</b><span>Inspection or fixed-price work begins</span></div></div>
                <div className="step"><div className="ico"><Icon.file /></div><div><b>Approve the estimate</b><span>Work starts only after you say yes</span></div></div></div></div>
            <div className="tag t2"><Icon.file /><span><b>You approve every estimate</b><br /><span className="muted">No chargeable work without it</span></span></div>
            <p className="small muted" style={{ textAlign: 'center', marginTop: 40 }}>Illustration of how a booking works</p>
          </div>
        </div>
      </section>

      <div className="marquee" aria-hidden="true"><div className="track">
        {[...PLANNED, ...PLANNED, ...PLANNED, ...PLANNED].map((p, i) => { const I = Icon[catIcon(p.slug)]; return <span key={i}><I />{p.name}</span> })}</div></div>

      <section className="block"><div className="container">
        <Reveal className="sectionhead"><div className="eyebrow">Services</div><h2>Everything your home needs, <span className="gradtext">one trusted place.</span></h2>
          <p>We switch a service on only when we have verified technicians ready for it. Anything not live yet is clearly marked.</p></Reveal>
        <div className="grid g3x">{PLANNED.map((p, i) => { const live = liveSlugs.has(p.slug); const I = Icon[catIcon(p.slug)]; return (
          <Reveal key={p.slug} delay={i * 0.07}><Link to={`/services/${p.slug}`} className="card cat" style={{ height: '100%' }}>
            <div className="row between"><div className="ico"><I /></div><span className={`badge ${live ? 'green' : 'yellow'}`}>{live ? '● Book now' : 'Opening soon'}</span></div>
            <h3>{p.name}</h3><p className="muted small" style={{ margin: 0 }}>{p.tag}</p>
            <ul>{p.items.map(x => <li key={x}>{x}</li>)}</ul></Link></Reveal>) })}
          <Reveal delay={0.4}><Link to="/become-a-technician" className="card cat" style={{ height: '100%', background: 'linear-gradient(150deg,rgba(245,199,106,.12),rgba(47,216,166,.08))' }}>
            <div className="ico"><Icon.sparkle /></div><h3>Are you a skilled technician?</h3><p className="muted small">Join NammaFix, get verified, and receive jobs near you. Commission is charged only on completed jobs.</p><span className="btn sm">Apply to join <Icon.arrow /></span></Link></Reveal></div>
      </div></section>

      <section className="block alt"><div className="container">
        <Reveal className="sectionhead"><div className="eyebrow">How it works</div><h2>From “something’s broken” to <span className="gradtext">sorted</span> in four steps.</h2></Reveal>
        <div className="flow">{[['Choose a service', 'See the real price, or the inspection charge, before you book.'], ['Pick address & slot', 'Only localities we actually serve can be booked.'], ['Get a verified technician', 'A checked professional accepts your job and you see who is coming.'], ['Approve & pay after', 'Approve estimates in-app. Pay by cash or UPI once the job is done.']].map(([t, d], i) =>
          <Reveal key={t} delay={i * 0.1}><div className="card" style={{ height: '100%' }}><div className="num">0{i + 1}</div><h3>{t}</h3><p className="muted small" style={{ margin: 0 }}>{d}</p></div></Reveal>)}</div>
      </div></section>

      <section className="block"><div className="container">
        <Reveal className="sectionhead"><div className="eyebrow">Pricing you can trust</div><h2>Two ways to book. <span className="gradtext">Zero guesswork.</span></h2></Reveal>
        <div className="compare">
          <Reveal className="left"><div className="card" style={{ height: '100%' }}><span className="badge green">Fixed price</span><h3 style={{ marginTop: 12 }}>Know the price before you book</h3><p className="muted small">For well-defined jobs, the price is set in advance.</p>
            <ul>{['Price shown on the service page', 'Pick your time slot, confirm, done', 'Pay after the job is completed'].map(x => <li key={x}><Icon.check />{x}</li>)}</ul></div></Reveal>
          <Reveal delay={0.1}><div className="card" style={{ height: '100%' }}><span className="badge yellow">Inspection-based</span><h3 style={{ marginTop: 12 }}>Inspect first, then you decide</h3><p className="muted small">For problems that need a look before they can be priced.</p>
            <ul>{['Small inspection charge up front', 'Written estimate: labour, materials, extras, tax', 'You approve or reject. No approval, no chargeable work'].map(x => <li key={x}><Icon.check />{x}</li>)}</ul></div></Reveal></div>
      </div></section>

      <section className="block alt"><div className="container">
        <Reveal className="sectionhead"><div className="eyebrow">Trust &amp; safety</div><h2>Five checks before anyone <span className="gradtext">enters your home.</span></h2>
          <p>A technician cannot be activated, and cannot receive a job, until every one of these is complete.</p></Reveal>
        <div className="pipeline">{CHECKS.map((c, i) => { const I = Icon[c.i]; return <Reveal key={c.t} delay={i * 0.08}><div className="card" style={{ height: '100%' }}><div className="ico"><I /></div><h3>{c.t}</h3><p className="muted small" style={{ margin: 0 }}>{c.d}</p></div></Reveal> })}</div>
      </div></section>

      <section className="block"><div className="container">
        <Reveal className="sectionhead"><div className="eyebrow">Why NammaFix</div><h2>Built around accountability.</h2></Reveal>
        <div className="bento">
          <Reveal className="a" style={{ gridColumn: 'span 3' }}><div className="card" style={{ height: '100%' }}><div className="ico" style={{ width: 46, height: 46, borderRadius: 14, display: "grid", placeItems: "center", background: "rgba(47,216,166,.14)", color: "var(--mint)", marginBottom: 14 }}><Icon.clock /></div><h3>A record of everything</h3><p className="muted small" style={{ margin: 0 }}>Every booking has a reference, a status timeline and a complaint route, so you’re never left chasing someone on the phone.</p></div></Reveal>
          <Reveal className="b" delay={0.08}><div className="card" style={{ height: '100%' }}><h3>Local by design</h3><p className="muted small" style={{ margin: 0 }}>We expand city by city, and locality by locality, so coverage is real rather than promised.</p></div></Reveal>
          <Reveal className="c" delay={0.16}><div className="card" style={{ height: '100%' }}><h3>Honest availability</h3><p className="muted small" style={{ margin: 0 }}>If we can’t find a technician for your slot, we tell you plainly.</p></div></Reveal>
          <Reveal className="c" delay={0.24}><div className="card" style={{ height: '100%' }}><h3>Your data, private</h3><p className="muted small" style={{ margin: 0 }}>Technicians see only what they need for your job. Documents are stored privately.</p></div></Reveal>
          <Reveal className="c" delay={0.32}><div className="card" style={{ height: '100%' }}><h3>Reviews that are real</h3><p className="muted small" style={{ margin: 0 }}>Only customers with a completed job can review, and only once.</p></div></Reveal></div>
      </div></section>

      <section className="block alt"><div className="container"><div style={{ maxWidth: 820 }}>
        <Reveal className="sectionhead"><div className="eyebrow">FAQ</div><h2>Questions, answered.</h2></Reveal>
        {FAQS.slice(0, 6).map((f, i) => <Reveal key={f.q} delay={i * 0.04}><details><summary>{f.q}</summary><p>{f.a}</p></details></Reveal>)}
        <p><Link to="/help">More help &amp; support <Icon.arrow /></Link></p>
      </div></div></section>

      <section className="block"><div className="container"><Reveal><div className="cta">
        <div className="eyebrow" style={{ color: 'var(--accent)' }}>Ready when you are</div>
        <h2>Fix it the NammaFix way.</h2><p style={{ maxWidth: 520 }}>Create a free account to book, track and review every job in one place.</p>
        <div className="row"><Link className="btn lg" to="/register">Create free account <Icon.arrow /></Link><Link className="btn ghost lg" to="/services" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Browse services</Link></div></div></Reveal></div></section>
    </>
  )
}
