import { Link } from 'react-router-dom'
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

export function HowItWorks() {
  usePageMeta('How NammaFix works', 'How to book a home service on NammaFix: choose a service, pick a time, get a verified technician, approve estimates and pay after the job.')
  return <div className="container block prose"><h1>How NammaFix works</h1>
    <h2>Fixed-price services</h2><ol><li>Choose a service and see its price.</li><li>Select your address and time slot.</li><li>Confirm and receive a booking reference.</li><li>A verified technician accepts your job; you see who is coming.</li><li>Track progress; pay by cash or UPI after completion.</li><li>Review the job.</li></ol>
    <h2>Inspection-based services</h2><ol><li>Choose a service and see the inspection charge.</li><li>Describe the problem and optionally add photos.</li><li>A technician inspects and sends a written estimate (labour, materials, extras, tax).</li><li>You approve or reject the estimate in the app. Work starts only after approval.</li><li>Pay after completion and leave a review.</li></ol>
    <p><Link className="btn" to="/services">Get started</Link></p></div>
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
