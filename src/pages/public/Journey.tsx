import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Photo } from '../../components/Photo'
import { Glyph } from '../../components/Glyphs'
import { Icon } from '../../components/icons'
import { Reveal } from '../../components/motion'
import { Accordion } from '../../components/landing/Extras'
import { PLANNED } from './planned'
import { usePageMeta } from '../../lib/hooks'

interface Step { t: string; g: string; photo: [string, number]; short: string; you: string[]; we: string[]; tip: string }
const FIXED: Step[] = [
  { t: 'Choose a service', g: 'home', photo: ['phone', 0], short: 'See the price before you commit.', you: ['Browse a category and open the service.', 'Read what is included, what is not, and how to prepare.', 'Check the warranty note and the published price.'], we: ['Show one clear price for defined jobs, with no hidden add-ons.', 'Only list services that have verified technicians ready.'], tip: 'Services appear only after we have verified technicians and set real prices. Nothing is shown as available before that.' },
  { t: 'Pick address and slot', g: 'calendar', photo: ['planner', 0], short: 'Tell us where and when.', you: ['Choose a saved address or add a new one.', 'Pick a date and time slot that suits you.', 'Describe the problem and attach up to a few photos (JPG or PNG, 5 MB each).'], we: ['Check the locality is currently open for bookings.', 'Keep your photos private; only you, your assigned technician and support can view them.'], tip: 'Clear photos of the fault help the technician bring the right parts on the first visit.' },
  { t: 'Confirm and get a reference', g: 'code', photo: ['home', 2], short: 'Your booking gets a reference and a private arrival code.', you: ['Review the details and confirm.', 'Note your booking reference, for example when you contact support.'], we: ['Create the booking exactly once, even if you tap twice or lose connection.', 'Generate a 4-digit arrival code that only you can see.'], tip: 'Keep your arrival code to yourself until the technician is at your door.' },
  { t: 'A verified technician accepts', g: 'user', photo: ['technician', 0], short: 'One verified technician is offered your job at a time.', you: ['Wait for a technician to accept. You are notified the moment they do.', 'Reschedule up to twice if your plans change.'], we: ['Offer the job to one eligible technician at a time, matched by trade and locality.', 'Share the technician name and phone only after they accept.'], tip: 'If a technician does not respond in time, the offer expires and the job moves on.' },
  { t: 'The visit', g: 'wrench', photo: ['technician', 2], short: 'The technician arrives and you confirm with your code.', you: ['Give the arrival code when they reach you.', 'Follow live status updates: assigned, arrived, in progress.'], we: ['Block the visit from starting until the correct code is entered.', 'Lock the code after five wrong attempts and let support re-issue it.'], tip: 'If the code is refused repeatedly, stop and contact support. Do not let the visit start.' },
  { t: 'Pay after the job', g: 'rupee', photo: ['phone', 1], short: 'Pay by cash or UPI once the work is done.', you: ['Check the work, then pay by cash or UPI.', 'Leave a rating and review for your completed booking.'], we: ['Verify the payment before it counts as received.', 'Record every status change with a timestamp on your booking.'], tip: 'Only completed bookings can be reviewed, so every review is tied to a real job.' },
]
const INSPECT: Step[] = [
  FIXED[0], FIXED[1],
  { ...FIXED[2], short: 'You pay a visit charge, not a guess.', you: ['Review the inspection fee shown for the service.', 'Confirm and note your booking reference.'], we: ['Show the inspection fee up front.', 'Generate your private arrival code.'], tip: 'The inspection fee covers the visit and diagnosis. Repair work is quoted separately.' },
  FIXED[3], FIXED[4],
  { t: 'Written estimate', g: 'receipt', photo: ['docs', 1], short: 'The technician diagnoses and sends an itemised estimate.', you: ['Read the estimate: labour, materials, extras and tax listed separately.', 'Approve it, or reject it and pay only the inspection fee.'], we: ['Require an estimate to expire, so old quotes cannot be reused.', 'Block chargeable work until you approve.'], tip: 'No approval means no chargeable work. You are never committed by the visit alone.' },
  { t: 'Work and payment', g: 'rupee', photo: ['phone', 1], short: 'Approved work is done, then you pay.', you: ['Pay the approved total by cash or UPI after the job.', 'Rate the visit once it is complete.'], we: ['Verify the payment, then close the booking.', 'Calculate the technician commission on the pre-tax amount, only after payment is verified.'], tip: 'The final amount can never exceed the estimate you approved.' },
]

function Steps({ steps }: { steps: Step[] }) {
  const [i, setI] = useState(0); const s = steps[Math.min(i, steps.length - 1)]
  return <div className="jsteps">
    <ol className="jlist" aria-label="Steps">{steps.map((x, n) => <li key={x.t}><button className={n === i ? 'on' : ''} aria-current={n === i} onClick={() => setI(n)}><span className="tnum">{n + 1}</span><span><strong>{x.t}</strong><small>{x.short}</small></span></button></li>)}</ol>
    <article className="jdetail" key={s.t + i}>
      <div className="jphoto"><Photo slug={s.photo[0]} i={s.photo[1]} w={900} ratio="16 / 9" /><span className="jbadge"><Glyph name={s.g} size={44} /></span></div>
      <h3>Step {i + 1}: {s.t}</h3><p className="muted">{s.short}</p>
      <div className="jcols"><div><h4>What you do</h4><ul className="tick">{s.you.map(x => <li key={x}>{x}</li>)}</ul></div><div><h4>What NammaFix does</h4><ul className="tick">{s.we.map(x => <li key={x}>{x}</li>)}</ul></div></div>
      <p className="jtip"><Icon.check /><span><strong>Good to know.</strong> {s.tip}</span></p>
      <div className="jnav"><button className="btn ghost sm" disabled={i === 0} onClick={() => setI(i - 1)}>Previous</button><button className="btn sm" disabled={i >= steps.length - 1} onClick={() => setI(i + 1)}>Next step</button></div>
    </article>
  </div>
}

const HFAQ = [
  { q: 'When do I pay?', a: 'After the job is done, by cash or UPI. Nothing is charged to you when you book. For inspection-based services you pay the inspection fee for the visit, and any approved repair work after it is completed.' },
  { q: 'What if the estimate is higher than I expected?', a: 'Reject it. You then pay only the inspection fee, and no chargeable work starts. Estimates also expire, so a quote cannot be used later without your approval.' },
  { q: 'Can I change the time of my booking?', a: 'Yes. You can reschedule a booking up to two times from the booking page.' },
  { q: 'How do I know the person at my door is the right one?', a: 'Your booking has a 4-digit arrival code that only you can see. The visit cannot start until the technician enters it. Five wrong attempts lock the visit until support re-issues a code.' },
  { q: 'Who can see my phone number and address?', a: 'Your technician sees your contact details only after they accept your job. Photos you upload are private to you, your assigned technician and support.' },
  { q: 'What if something goes wrong?', a: 'Raise a support ticket from your booking. Replies and resolutions stay in one conversation, and sensitive admin actions are recorded in an audit trail.' },
]

export function HowItWorks() {
  usePageMeta('How NammaFix works', 'How to book a home service on NammaFix: choose a service, pick a time, get a verified technician, approve estimates and pay after the job.')
  const [k, setK] = useState<'fixed' | 'inspect'>('fixed')
  return <>
    <header className="jhero"><div className="container jhero-in">
      <div><div className="eyebrow">How it works</div><h1>From broken to <span className="gradtext2">sorted.</span></h1>
        <p className="plead">Two ways to book, one promise: you always know what happens next, what it costs, and who is coming to your home.</p>
        <div className="row"><Link className="btn" to="/services">Browse services</Link><Link className="btn ghost" to="/register">Create account</Link></div>
        <ul className="jchips"><li>Verified technicians</li><li>Written estimates</li><li>Arrival code</li><li>Pay after the job</li></ul></div>
      <div className="jcollage" aria-hidden="true"><Photo slug="phone" i={0} w={700} ratio="4 / 5" className="c1" /><Photo slug="technician" i={0} w={600} ratio="1 / 1" className="c2" /><Photo slug="planner" i={0} w={600} ratio="1 / 1" className="c3" /></div>
    </div></header>
    <section className="container block">
      <Reveal className="sectionhead"><div className="eyebrow">Step by step</div><h2>Pick how you want to book</h2><p>Select any step to see what you do, what NammaFix does, and what to watch for.</p></Reveal>
      <div className="seg wide" role="tablist">{([['fixed', 'Fixed price'], ['inspect', 'Inspection first']] as const).map(([x, l]) => <button key={x} role="tab" aria-selected={k === x} className={k === x ? 'on' : ''} onClick={() => setK(x)}>{l}</button>)}</div>
      <p className="muted" style={{ margin: '14px 0 22px' }}>{k === 'fixed' ? 'For well-defined jobs such as fitting a fan or replacing a tap washer. The price is published in advance.' : 'For faults that need a look first, such as a leak, a tripping breaker or an appliance that stopped. The technician diagnoses, then sends a written estimate for you to approve.'}</p>
      <Steps key={k} steps={k === 'fixed' ? FIXED : INSPECT} />
    </section>
    <section className="block alt"><div className="container">
      <Reveal className="sectionhead"><div className="eyebrow">Behind every booking</div><h2>What happens that you do not see</h2><p>The rules below run in the database on every booking and are covered by automated tests.</p></Reveal>
      <div className="grid g3">{[
        { p: ['docs', 0] as [string, number], t: 'Technicians are verified first', d: 'Identity document, phone check, a reference, a skills assessment and a final approval. Until all five pass, a technician cannot receive jobs.' },
        { p: ['support', 0] as [string, number], t: 'Every booking has a record', d: 'Status changes are time-stamped, estimates are versioned, payments are verified, and support tickets stay attached to the booking.' },
        { p: ['technician', 1] as [string, number], t: 'Fair for technicians too', d: 'Commission is taken only on completed, paid jobs and only on the pre-tax amount. Technicians see their earnings and settlements.' },
      ].map((c, i) => <Reveal key={c.t} delay={i * 0.08}><article className="card jcard"><Photo slug={c.p[0]} i={c.p[1]} w={600} ratio="16 / 10" /><h3>{c.t}</h3><p className="muted">{c.d}</p></article></Reveal>)}</div>
    </div></section>
    <section className="container block"><Reveal className="sectionhead"><div className="eyebrow">Questions</div><h2>Before you book</h2></Reveal><Accordion items={HFAQ} />
      <div className="card glowcard jcta"><div><h3 style={{ margin: 0 }}>Ready when you are</h3><p className="muted" style={{ margin: '4px 0 0' }}>Create a free account, save your address and be first in line when your trade opens in your locality.</p></div><div className="row"><Link className="btn" to="/register">Create account</Link><Link className="btn ghost" to="/services">Browse services</Link></div></div></section>
  </>
}

const VERIFY: { t: string; g: string; p: [string, number]; d: string; need: string }[] = [
  { t: 'Identity document', g: 'shield', p: ['docs', 1], d: 'Upload a clear photo or PDF of a government-issued ID. An admin reviews it and approves or rejects it with a reason.', need: 'JPG, PNG or PDF, up to 5 MB.' },
  { t: 'Phone verification', g: 'phone', p: ['phone', 1], d: 'We call the number on your application to confirm it is yours. Customers get your number only after you accept a job.', need: 'A phone you can answer.' },
  { t: 'Reference', g: 'user', p: ['technician', 2], d: 'Give a contact who can speak to your work, such as a previous employer or customer. We reach out and record the result.', need: 'Name and phone of one reference.' },
  { t: 'Skills assessment', g: 'toolbox', p: ['training', 0], d: 'A short assessment for each trade you want jobs in, so customers get people who can do the work.', need: 'Tools and know-how for your trade.' },
  { t: 'Final approval', g: 'receipt', p: ['support', 0], d: 'An admin reviews the full file. Only after approval can you switch on availability and receive offers.', need: 'Nothing more. We will notify you.' },
]
const BEN: [string, string, string][] = [
  ['calendar', 'You set your hours', 'Choose the days and times you are available. Jobs are offered only inside them.'],
  ['code', 'Real jobs near you', 'Offers are matched by your trade and the localities you serve, one technician at a time.'],
  ['receipt', 'Clear earnings', 'Every job shows the amount, the commission and your share. Settlements are recorded and visible to you.'],
  ['shield', 'Safe and accountable', 'Arrival codes, status history and support tickets protect you as much as the customer.'],
]
const TFAQ = [
  { q: 'What does it cost to join?', a: 'There is no commission until you complete a paid job. The commission rate is a percentage of the pre-tax job value and is confirmed to you during onboarding, so you know it before you accept work.' },
  { q: 'How and when do I get paid?', a: 'Customers pay by cash or UPI after the job. An admin verifies the payment, and the commission is calculated then. Where you collect cash, settlements between you and NammaFix are recorded and shown on your earnings page.' },
  { q: 'Can I decline a job?', a: 'Yes. Offers can be declined, and an unanswered offer expires and moves to the next technician. Frequent no-shows may affect your standing.' },
  { q: 'Which trades are you onboarding?', a: 'Plumbing, electrical, carpentry, appliance repair and water purifier servicing, starting in Chennai. A trade opens to customers only when verified technicians are ready for it.' },
  { q: 'How long does verification take?', a: 'It depends on how quickly your documents, reference and assessment are completed. You can see the status of each check on your technician dashboard.' },
  { q: 'Do I need a smartphone?', a: 'Yes. You receive offers, see job details, enter status updates and verify the arrival code from your phone.' },
]

export function BecomeTechnician() {
  usePageMeta('Become a NammaFix technician', 'Join NammaFix as a plumber, electrician, carpenter, appliance or water purifier technician in Chennai. Verified onboarding, clear earnings, jobs near you.')
  return <>
    <header className="jhero"><div className="container jhero-in">
      <div><div className="eyebrow">For technicians</div><h1>Steady work near home. <span className="gradtext2">Paid for every job you complete.</span></h1>
        <p className="plead">NammaFix connects verified plumbers, electricians, carpenters and appliance and water purifier technicians with households in Chennai. You keep the job value minus a commission that applies only to completed jobs.</p>
        <div className="row"><Link className="btn" to="/technician">Start application</Link><Link className="btn ghost" to="/login">I already applied</Link></div>
        <ul className="jchips"><li>Verified onboarding</li><li>You set your hours</li><li>Commission on completed jobs only</li></ul></div>
      <div className="jcollage" aria-hidden="true"><Photo slug="technician" i={0} w={700} ratio="4 / 5" className="c1" /><Photo slug="technician" i={1} w={600} ratio="1 / 1" className="c2" /><Photo slug="technician" i={2} w={600} ratio="1 / 1" className="c3" /></div>
    </div></header>
    <section className="container block"><Reveal className="sectionhead"><div className="eyebrow">Why NammaFix</div><h2>Built to be fair to the person doing the work</h2></Reveal>
      <div className="grid g4">{BEN.map(([g, t, d], i) => <Reveal key={t} delay={i * 0.07}><article className="card jbenefit"><Glyph name={g} size={56} className="gfloat" /><h3>{t}</h3><p className="muted">{d}</p></article></Reveal>)}</div></section>
    <section className="block alt"><div className="container">
      <Reveal className="sectionhead"><div className="eyebrow">How earning works</div><h2>From job value to your share</h2><p>We publish the method, not made-up numbers. Your exact commission rate is confirmed in writing during onboarding.</p></Reveal>
      <div className="earnflow">{[['Customer pays', 'Cash or UPI after the job is done.'], ['Payment verified', 'An admin confirms it before anything counts.'], ['Commission calculated', 'A percentage of the pre-tax amount, created once per booking.'], ['Your share recorded', 'Visible on your earnings page, with settlements.']].map(([t, d], i) => <div className="earnstep" key={t}><span className="tnum">{i + 1}</span><div><strong>{t}</strong><p className="muted small" style={{ margin: 0 }}>{d}</p></div></div>)}</div>
    </div></section>
    <section className="container block"><Reveal className="sectionhead"><div className="eyebrow">Onboarding</div><h2>Five checks before your first job</h2><p>Each check is tracked on your dashboard. The system will not activate your account until all five pass.</p></Reveal>
      <div className="vlist">{VERIFY.map((v, i) => <Reveal key={v.t} delay={i * 0.05}><article className={`vrow ${i % 2 ? 'rev' : ''}`}><div className="vphoto"><Photo slug={v.p[0]} i={v.p[1]} w={700} ratio="16 / 10" /></div>
        <div className="vtext"><span className="tnum">{i + 1}</span><h3><Glyph name={v.g} size={34} /> {v.t}</h3><p>{v.d}</p><p className="modelbadge"><Icon.check />You need: {v.need}</p></div></article></Reveal>)}</div></section>
    <section className="block alt"><div className="container"><Reveal className="sectionhead"><div className="eyebrow">Trades</div><h2>Where we are onboarding</h2><p>A trade opens to customers only when verified technicians are ready for it.</p></Reveal>
      <div className="jtradegrid">{PLANNED.map((p, i) => <Reveal key={p.slug} delay={i * 0.05}><Link to={`/services/${p.slug}`} className="card jtrade"><Photo slug={p.slug} i={0} w={500} ratio="16 / 10" /><h3>{p.name}</h3><p className="muted small">{p.items.join(' · ')}</p></Link></Reveal>)}</div></div></section>
    <section className="container block"><Reveal className="sectionhead"><div className="eyebrow">Questions</div><h2>Before you apply</h2></Reveal><Accordion items={TFAQ} />
      <div className="card glowcard jcta"><div><h3 style={{ margin: 0 }}>Ready to apply?</h3><p className="muted" style={{ margin: '4px 0 0' }}>Create an account, upload your documents and add your trades and localities. It takes a few minutes.</p></div><div className="row"><Link className="btn" to="/technician">Start application</Link></div></div></section>
  </>
}
