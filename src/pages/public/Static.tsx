import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Glyph } from '../../components/Glyphs'
import { Icon } from '../../components/icons'
import { PageHero } from '../../components/PageHero'
import { useAsync, usePageMeta } from '../../lib/hooks'
import { supabase } from '../../lib/supabase'
import { FAQS, LEGAL_REVIEWED, POLICIES } from './content'

export function Policy({ id }: { id: keyof typeof POLICIES }) {
  const p = POLICIES[id]
  usePageMeta(p.title, `NammaFix ${p.title}.`)
  return <div className="container block prose"><h1>{p.title}</h1>
    {!LEGAL_REVIEWED && <div className="alert info">Draft policy text, pending legal review.</div>}
    {p.sections.map(([h, t]) => <section key={h}><h2>{h}</h2><p>{t}</p></section>)}</div>
}

export function About() {
  usePageMeta('About NammaFix', 'NammaFix is a home-services marketplace launching in Chennai, connecting households with verified local technicians.')
  return <div className="container block prose"><h1>About NammaFix</h1>
    <p>NammaFix is a technology-enabled home-services marketplace starting in Chennai. We connect households with local service professionals for plumbing, electrical, carpentry, appliance repair and water purifier servicing.</p>
    <p>We are new, and we will not claim numbers we have not earned. What we do promise is process: technicians are checked before they work, prices and estimates are shown clearly, and every booking has a record and a support route.</p>
    <p>We are expanding city by city, only where we can serve customers well.</p><p><Link className="btn" to="/services">Browse services</Link></p></div>
}

const SG = ['home', 'calendar', 'code', 'user', 'rupee', 'chat']
const FLOWS: Record<string, { label: string; blurb: string; steps: [string, string][] }> = {
  fixed: { label: 'Fixed-price', blurb: 'For well-defined jobs where the price is set in advance.', steps: [
    ['Choose a service', 'See the price on the service page before you commit.'], ['Pick address and slot', 'Select where and when. Only open localities can book.'],
    ['Confirm and get a reference', 'Your booking gets a reference number straight away.'], ['A verified technician accepts', 'You see who is coming before they arrive.'],
    ['Track and pay after the job', 'Follow each status update. Pay by cash or UPI once the work is done.'], ['Review the job', 'Rate the work and raise a ticket if anything is wrong.'] ] },
  inspect: { label: 'Inspection-based', blurb: 'For problems that need a look before they can be priced.', steps: [
    ['Choose a service', 'You see the inspection charge up front.'], ['Describe the problem', 'Add notes and optional photos for the technician.'],
    ['Technician inspects', 'They send a written estimate: labour, materials, extras and tax.'], ['You approve or reject', 'No approval means no chargeable work, ever.'],
    ['Work, then pay', 'Pay by cash or UPI after completion. Payments are verified.'], ['Review the job', 'Your feedback stays attached to the technician’s record.'] ] },
}

export function HowItWorks() {
  usePageMeta('How NammaFix works', 'How to book a home service on NammaFix: choose a service, pick a time, get a verified technician, approve estimates and pay after the job.')
  const [k, setK] = useState<'fixed' | 'inspect'>('fixed')
  const f = FLOWS[k]
  return <>
    <PageHero eyebrow="How it works" title="From broken to" accent="sorted." lead="Two ways to book, one promise: you always know what happens next." />
    <div className="container block" style={{ paddingTop: 10 }}>
      <div className="seg wide" role="tablist">{(Object.keys(FLOWS) as ('fixed' | 'inspect')[]).map(x => <button key={x} role="tab" aria-selected={k === x} className={k === x ? 'on' : ''} onClick={() => setK(x)}>{FLOWS[x].label}</button>)}</div>
      <div className="hiw">
        <div key={k} className="timeline">
          <p className="muted" style={{ marginTop: 0 }}>{f.blurb}</p>
          {f.steps.map(([t, d], i) => <div className="tstep" key={t} style={{ animationDelay: `${i * 70}ms` }}><span className="tnum">{i + 1}</span><Glyph name={SG[i]} size={56} className="tglyph" /><div><h3>{t}</h3><p>{d}</p></div></div>)}
        </div>
        <aside className="hiwside">
          <div className="card"><div className="eyebrow">Our promises</div><ul className="checklist">
            {['Technicians verified before any job', 'Written estimates, approved by you', 'Cash or UPI, verified before it counts', 'Every booking has a record and a support route'].map(x => <li key={x}><Icon.check />{x}</li>)}</ul></div>
          <div className="card glowcard"><h3 style={{ marginTop: 0 }}>Ready to book?</h3><p className="muted small">Browse what is coming to Chennai and create a free account.</p><div className="row"><Link className="btn" to="/services">Browse services</Link><Link className="btn ghost" to="/register">Sign up</Link></div></div>
        </aside>
      </div>
    </div>
  </>
}

export function Contact() {
  usePageMeta('Contact NammaFix', 'Contact NammaFix support.')
  const { data } = useAsync(async () => Object.fromEntries(((await supabase.from('system_settings').select('key,value').eq('is_public', true)).data ?? []).map(r => [r.key, r.value])) as Record<string, string | null>)
  const phone = data?.support_phone, email = data?.support_email, hours = data?.support_hours
  return <div className="container block prose"><h1>Contact us</h1>
    {phone && <p>Phone: <a href={`tel:${phone}`}>{phone}</a></p>}{email && <p>Email: <a href={`mailto:${email}`}>{email}</a></p>}{hours && <p>Support hours: {hours}</p>}
    {!phone && !email && <p>Our phone and email details will be published here shortly.</p>}
    <p>For help with a booking, <Link to="/login">log in</Link> and use in-app support: you can raise a ticket or complaint and follow its progress.</p></div>
}

export function Help() {
  usePageMeta('Help centre & FAQs', 'Answers to common questions about booking, pricing, payments, cancellation and support at NammaFix.')
  return <div className="container block prose"><h1>Help centre</h1>
    {FAQS.map(f => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
    <p>Still need help? <Link to="/support">Open a support ticket</Link> or see <Link to="/contact">contact details</Link>.</p></div>
}

export function BecomeTechnician() {
  usePageMeta('Become a NammaFix technician', 'Join NammaFix as a plumber, electrician, carpenter, appliance or water purifier technician in Chennai.')
  return <div className="container block prose"><h1>Become a NammaFix technician</h1>
    <p>Get jobs from households near you. You keep the job value minus a percentage commission that applies only to completed jobs; the current rate is confirmed during onboarding.</p>
    <h2>What we check</h2><ul><li>Identity document</li><li>Phone number</li><li>Reference</li><li>Skill assessment</li><li>Final approval by our team</li></ul>
    <p>Only approved technicians receive jobs.</p>
    <p><Link className="btn" to="/technician">Start application</Link></p></div>
}
