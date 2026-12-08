import { Link } from 'react-router-dom'
import { Hero } from '../../components/Hero'
import { Icon, catIcon } from '../../components/icons'
import { Reveal } from '../../components/motion'
import { Audience, Accordion, Manifesto } from '../../components/landing/Extras'
import { Bento } from '../../components/landing/Bento'
import { Finder } from '../../components/landing/Finder'
import { Story } from '../../components/landing/Story'
import { useCatalogue } from '../../lib/catalogue'
import { usePageMeta } from '../../lib/hooks'
import { FAQS } from './content'
import { PLANNED } from './planned'

export { useCatalogue, priceLabel } from '../../lib/catalogue'


const CAPS: { who: string; tag: string; items: [string, string][] }[] = [
  { who: 'Customers', tag: '01', items: [['Fixed-price & inspection booking', 'Pick the model that fits the job.'], ['Written estimates you approve', 'Labour, materials, extras and tax itemised.'], ['Live job tracking', 'Every status change is recorded.'], ['Cash or UPI', 'Payment is verified before it counts.'], ['In-app support & reviews', 'Raise a ticket or review a completed job.']] },
  { who: 'Technicians', tag: '02', items: [['Verification before jobs', 'ID, phone, reference and skill assessment.'], ['Job offers by area & skill', 'One live offer at a time, with expiry.'], ['Estimates from the field', 'Submit findings; customer decides.'], ['Transparent commission', 'Charged only on completed, verified jobs.'], ['Clear settlements', 'Cash and UPI netted in one statement.']] },
  { who: 'Operations', tag: '03', items: [['Admin-managed service areas', 'Open a locality only when ready.'], ['Auto-matching or manual assign', 'Switch automation on when you choose.'], ['Payment verification', 'Reference numbers checked, duplicates blocked.'], ['Audit trail', 'Sensitive changes are logged.'], ['Role-based access', 'Enforced in the database, not the browser.']] },
]

export default function Home() {
  usePageMeta('NammaFix – Trusted home services in Chennai', 'Book plumbers, electricians, carpenters, appliance and water purifier technicians in Chennai. Technicians are verified before they receive jobs.')
  const { data } = useCatalogue()
  const liveSlugs = new Set(data?.categories.map(c => c.slug))
  return (
    <>
      <Hero />
      <div className="marquee" aria-hidden="true"><div className="track">
        {[...PLANNED, ...PLANNED, ...PLANNED, ...PLANNED].map((p, i) => { const I = Icon[catIcon(p.slug)]; return <span key={i}><I />{p.name}</span> })}</div></div>

      <section className="block"><div className="container">
        <Reveal className="sectionhead"><div className="eyebrow">Services</div><h2>Five trades. <span className="gradtext2">One accountable standard.</span></h2>
          <p>Each service goes live only once verified technicians are in place for it. Availability is always shown honestly.</p></Reveal>
        <div className="grid g3x">{PLANNED.map((p, i) => { const live = liveSlugs.has(p.slug); const I = Icon[catIcon(p.slug)]; return (
          <Reveal key={p.slug} delay={i * 0.07}><Link to={`/services/${p.slug}`} className="card cat" style={{ height: '100%' }}>
            <div className="row between"><div className="ico"><I /></div><span className={`badge ${live ? 'green' : 'yellow'}`}>{live ? '● Book now' : 'Opening soon'}</span></div>
            <h3>{p.name}</h3><p className="muted small" style={{ margin: 0 }}>{p.tag}</p>
            <ul>{p.items.map(x => <li key={x}>{x}</li>)}</ul></Link></Reveal>) })}
          <Reveal delay={0.4}><Link to="/become-a-technician" className="card cat" style={{ height: '100%', background: 'linear-gradient(150deg,rgba(139,124,255,.12),rgba(110,168,255,.08))' }}>
            <div className="ico"><Icon.sparkle /></div><h3>Skilled technician?</h3><p className="muted small">Join NammaFix, get verified, and receive jobs near you. Commission is charged only on completed jobs.</p><span className="btn sm">Apply to join <Icon.arrow /></span></Link></Reveal></div>
      </div></section>

      <Finder />
      <Story />
      <Bento />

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

      <Manifesto />
      <Audience />

      <section className="block"><div className="container"><div className="faqgrid">
        <Reveal><div className="eyebrow">FAQ</div><h2>Questions, answered.</h2><p className="muted">Can’t find it? <Link to="/help">Visit the help centre</Link>.</p></Reveal>
        <Reveal delay={0.1}><Accordion items={FAQS} /></Reveal></div></div></section>

      <section className="block"><div className="container"><Reveal><div className="cta">
        <div className="eyebrow" style={{ color: 'var(--accent)' }}>Ready when you are</div>
        <h2>Fix it the NammaFix way.</h2><p style={{ maxWidth: 520 }}>Create a free account to book, track and review every job in one place.</p>
        <div className="row"><Link className="btn lg" to="/register">Create free account <Icon.arrow /></Link><Link className="btn ghost lg" to="/services" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.3)' }}>Browse services</Link></div></div></Reveal></div></section>
    </>
  )
}
