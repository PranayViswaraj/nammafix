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

export { BecomeTechnician, HowItWorks } from './Journey'
