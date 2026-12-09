import { Link } from 'react-router-dom'
import { Panel } from '../../components/Hero'
import { IsoCity } from '../../components/IsoCity'
import { UCHero } from '../../components/UCHero'
import { Glyph, glyphFor } from '../../components/Glyphs'
import { Photo } from '../../components/Photo'
import { Row, Spotlight, type Slide } from '../../components/Carousel'
import { usePublicStats } from '../../lib/stats'
import { Icon } from '../../components/icons'
import { Reveal } from '../../components/motion'
import { Audience, Accordion } from '../../components/landing/Extras'
import { Finder } from '../../components/landing/Finder'
import { Pillars, Work } from '../../components/landing/Work'
import { Story } from '../../components/landing/Story'
import { useCatalogue } from '../../lib/catalogue'
import { usePageMeta } from '../../lib/hooks'
import { FAQS } from './content'
import { PLANNED } from './planned'

export { useCatalogue, priceLabel } from '../../lib/catalogue'


const SLIDES: Slide[] = [
  { id: 'verify', glyph: 'shield', eyebrow: 'Trust', title: 'Technicians are verified before they get a single job', text: 'Identity document, phone call, a reference and a skills assessment: all five checks pass, and an admin approves, before a technician can be assigned.', to: '/become-a-technician', cta: 'How technicians join', tone: 't1' },
  { id: 'estimate', glyph: 'receipt', eyebrow: 'Pricing', title: 'No chargeable work without your approval', text: 'For inspection jobs the technician sends an itemised written estimate: labour, materials, extras and tax. You approve or reject it in the app.', to: '/how-it-works', cta: 'See how it works', tone: 't2' },
  { id: 'code', glyph: 'code', eyebrow: 'Safety', title: 'A 4-digit arrival code protects your door', text: 'Share the code only when the technician arrives. It confirms the right person turned up, and the visit cannot start without it.', to: '/how-it-works', cta: 'Learn more', tone: 't3' },
  { id: 'flex', glyph: 'calendar', eyebrow: 'Flexibility', title: 'Plans change. Reschedule in a tap', text: 'Move your slot up to twice before the technician arrives, or cancel while the job has not started. Everything is on record.', to: '/services', cta: 'Browse services', tone: 't4' },
]

const CAPS: { who: string; tag: string; items: [string, string][] }[] = [
  { who: 'Customers', tag: '01', items: [['Fixed-price & inspection booking', 'Pick the model that fits the job.'], ['Written estimates you approve', 'Labour, materials, extras and tax itemised.'], ['Live job tracking', 'Every status change is recorded.'], ['Cash or UPI', 'Payment is verified before it counts.'], ['In-app support & reviews', 'Raise a ticket or review a completed job.']] },
  { who: 'Technicians', tag: '02', items: [['Verification before jobs', 'ID, phone, reference and skill assessment.'], ['Job offers by area & skill', 'One live offer at a time, with expiry.'], ['Estimates from the field', 'Submit findings; customer decides.'], ['Transparent commission', 'Charged only on completed, verified jobs.'], ['Clear settlements', 'Cash and UPI netted in one statement.']] },
  { who: 'Operations', tag: '03', items: [['Admin-managed service areas', 'Open a locality only when ready.'], ['Auto-matching or manual assign', 'Switch automation on when you choose.'], ['Payment verification', 'Reference numbers checked, duplicates blocked.'], ['Audit trail', 'Sensitive changes are logged.'], ['Role-based access', 'Enforced in the database, not the browser.']] },
]

function Coverage() {
  const city = usePublicStats()
  return <section className="block"><div className="container covgrid">
    <Reveal><div className="eyebrow">Coverage</div><h2>Opening locality by locality</h2>
      <p className="muted">We switch on a neighbourhood only when we can serve it well. Lit buildings are localities that are open for booking right now. The figures beside the map come straight from our database, never from a template.</p>
      <ul className="tick"><li>Localities are enabled by an admin, per service category</li><li>Booking is blocked outside open localities</li><li>Counts show a dash until the platform is connected</li></ul></Reveal>
    <div className="covmap"><div className="stage stage2"><IsoCity localities={city.data?.coverage ?? []} /><Panel /></div></div>
  </div></section>
}

export default function Home() {
  usePageMeta('NammaFix – Trusted home services in Chennai', 'Book plumbers, electricians, carpenters, appliance and water purifier technicians in Chennai. Technicians are verified before they receive jobs.')
  const { data } = useCatalogue()
  const liveSlugs = new Set(data?.categories.map(c => c.slug))
  return (
    <>
      <UCHero />
      <section className="block tight"><div className="container"><Spotlight slides={SLIDES} /></div></section>

      <section className="block tight"><div className="container">
        <div className="rowhead"><div><h2>Services we are opening in Chennai</h2><p className="muted">A service goes live only when verified technicians are ready for it.</p></div><Link className="btn ghost" to="/services">See all</Link></div>
        <Row label="Services">{PLANNED.flatMap(p => p.items.map(it => ({ p, it }))).map(({ p, it }) => { const live = liveSlugs.has(p.slug); return <Link key={p.slug + it} to={`/services/${p.slug}`} className="scard">
          <div className="sphoto"><Photo slug={p.slug} i={p.items.indexOf(it)} w={500} ratio="16 / 10" /><span className="gchip"><Glyph name={glyphFor(it)[0]} size={34} /></span></div><div className="sbody"><b>{it}</b><span className="muted small">{p.name}</span><span className={`ucst ${live ? 'on' : ''}`}>{live ? 'Book now' : 'Opening soon'}</span></div></Link> })}</Row>
      </div></section>

      <Work />
      <Finder />
      <Coverage />
      <Story />
      <Pillars />

      <section className="block"><div className="container">
        <Reveal className="sectionhead"><div className="eyebrow">Platform</div><h2>One platform, <span className="gradtext2">three sides of the job.</span></h2>
          <p>Each capability below is built into the system. Nothing here is a mock-up of a feature we do not have.</p></Reveal>
        <div className="caps">{CAPS.map((c, i) => <Reveal key={c.who} delay={i * 0.1}><div className="card capcol"><div className="caphead"><span>{c.tag}</span><h3>{c.who}</h3></div>
          <ul>{c.items.map(([t, d]) => <li key={t}><Icon.check /><div><b>{t}</b><small>{d}</small></div></li>)}</ul></div></Reveal>)}</div>
      </div></section>

      <section className="block"><div className="container">
        <Reveal className="sectionhead"><div className="eyebrow">Pricing you can trust</div><h2>Two booking models. <span className="gradtext2">No surprises on the bill.</span></h2></Reveal>
        <div className="compare">
          <Reveal className="left"><div className="card" style={{ height: '100%' }}><span className="badge green">Fixed price</span><h3 style={{ marginTop: 12 }}>Priced before you commit</h3><p className="muted small">For standard jobs, the price is published in advance.</p>
            <ul>{['Price shown on the service page', 'Pick your time slot, confirm, done', 'Pay after the job is completed'].map(x => <li key={x}><Icon.check />{x}</li>)}</ul></div></Reveal>
          <Reveal delay={0.1}><div className="card" style={{ height: '100%' }}><span className="badge yellow">Inspection-based</span><h3 style={{ marginTop: 12 }}>Assessed first, approved by you</h3><p className="muted small">For faults that must be diagnosed before they can be quoted.</p>
            <ul>{['Small inspection charge up front', 'Written estimate: labour, materials, extras, tax', 'You approve or reject. No approval, no chargeable work'].map(x => <li key={x}><Icon.check />{x}</li>)}</ul></div></Reveal></div>
      </div></section>

      <Audience />

      <section className="block"><div className="container"><div className="faqgrid">
        <Reveal><div className="eyebrow">FAQ</div><h2>Questions, answered.</h2><p className="muted">Can’t find it? <Link to="/help">Visit the help centre</Link>.</p></Reveal>
        <Reveal delay={0.1}><Accordion items={FAQS} /></Reveal></div></div></section>

      <section className="block tight"><div className="container"><h2 className="smallh">Popular services in Chennai</h2>
        <ul className="chiplist">{PLANNED.flatMap(p => p.items.map(it => <li key={p.slug + it}><Link to={`/services/${p.slug}`}>{it}</Link></li>))}</ul>
        <p className="muted small seo">NammaFix connects households in Chennai with verified plumbers, electricians, carpenters, appliance repair technicians and water purifier service professionals. Services open locality by locality; check a service page for current availability.</p></div></section>

      <section className="block"><div className="container"><Reveal><div className="cta">
        <div className="eyebrow" style={{ color: 'var(--accent)' }}>Ready when you are</div>
        <h2>Fix it the NammaFix way.</h2><p style={{ maxWidth: 520 }}>Create a free account to book, track and review every job in one place.</p>
        <div className="row"><Link className="btn lg" to="/register">Create free account <Icon.arrow /></Link><Link className="btn ghost lg" to="/services" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Browse services</Link></div></div></Reveal></div></section>
    </>
  )
}
