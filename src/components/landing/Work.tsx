import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Photo } from '../Photo'
import { Glyph } from '../Glyphs'
import { Icon } from '../icons'
import { Reveal } from '../motion'
import { PLANNED } from '../../pages/public/planned'
import { useCatalogue } from '../../lib/catalogue'

export const DETAIL: Record<string, { about: string; typical: string[]; how: string; model: string }> = {
  plumbing: {
    about: 'Water problems rarely wait. Whether a tap has started to drip, a joint under the sink is seeping, or a drain has slowed to a crawl, a plumbing visit has two goals: stop the damage first, then fix the cause so it does not return. Our plumbers are verified before they receive jobs, and every visit is recorded from booking to payment.',
    typical: ['Dripping or leaking taps and mixers', 'Pipe joints, seepage and damp patches', 'Blocked or slow drains and floor traps', 'Bathroom fittings, flush tanks and showers', 'Overhead-tank and water-motor problems'],
    how: 'Straightforward repairs such as a tap washer can be booked at a published fixed price. Anything that needs diagnosis, like hidden leaks or low pressure, is booked as an inspection: the plumber visits, writes an itemised estimate, and starts chargeable work only after you approve it.',
    model: 'Fixed price for defined jobs · Inspection and written estimate for diagnosis',
  },
  electrical: {
    about: 'Electrical faults are a safety matter first and a convenience matter second. A tripping breaker, a warm switchboard or a flickering light can point to a loose connection or overloaded circuit. Our electricians are identity-checked and skill-assessed, and anything beyond a simple swap is documented in a written estimate before work begins.',
    typical: ['Fans, lights and fixture installation', 'Switchboard and socket repair or replacement', 'Tripping breakers and fault finding', 'Wiring inspection for older homes', 'Adding points for new appliances'],
    how: 'Installing a fan or fitting a light is a defined job and can carry a fixed price. Fault finding is open-ended by nature, so it is booked as an inspection: the electrician diagnoses, explains the cause in writing with labour and material costs, and waits for your approval.',
    model: 'Fixed price for installations · Inspection first for faults',
  },
  carpentry: {
    about: 'Wooden doors swell in humid weather, hinges loosen, and cupboards take daily abuse. Good carpentry is mostly careful measuring and finishing. Our carpenters handle repairs and fittings in your home, and where the job needs materials, the estimate lists them separately so you can see what you are paying for.',
    typical: ['Doors that stick, sag or will not latch', 'Lock and handle installation or replacement', 'Cupboard hinges, channels and shelves', 'Furniture repair and re-fixing', 'Minor fittings and adjustments'],
    how: 'Small fixes such as hinge replacement can be booked at a fixed price. Work that depends on the condition of the wood or needs custom materials is booked as an inspection with a written estimate.',
    model: 'Fixed price for fittings · Inspection and estimate for custom work',
  },
  'appliance-repair': {
    about: 'A washing machine that stops mid-cycle or a refrigerator that no longer cools needs a technician who can find the actual fault rather than swap parts and hope. We record the appliance details with the booking, and any part replacement is written into the estimate before it is fitted.',
    typical: ['Washing machines: drainage, spin and error codes', 'Refrigerators: cooling, noise and door seals', 'Geysers: heating, leaks and thermostats', 'Other household appliances by inspection'],
    how: 'Appliance faults need a look before they can be priced, so these jobs are inspection-based: a small visit charge, a written estimate covering labour, parts and tax, and your approval before any chargeable work.',
    model: 'Inspection first · Written estimate · You approve',
  },
  'water-purifier': {
    about: 'A purifier is only as good as its last service. Filters clog, membranes wear, and small leaks go unnoticed behind the unit. Our technicians service and repair purifiers and fit new ones, and replacement parts are itemised in the estimate rather than bundled into a single number.',
    typical: ['Routine servicing and sanitising', 'Filter and cartridge replacement', 'Leaks and low-flow problems', 'New purifier installation', 'Fault repair'],
    how: 'Routine servicing and installation are defined jobs and can carry a fixed price. When the unit is not working and the cause is unclear, it is booked as an inspection with a written estimate.',
    model: 'Fixed price for servicing and installation · Inspection for faults',
  },
}

export function Work() {
  const [k, setK] = useState(PLANNED[0].slug); const { data } = useCatalogue()
  const p = PLANNED.find(x => x.slug === k)!; const d = DETAIL[k]; const live = !!data?.categories.some(c => c.slug === k)
  return <section className="block"><div className="container">
    <Reveal className="sectionhead"><div className="eyebrow">What we handle</div><h2>Every trade, explained before you book</h2>
      <p>Choose a trade to see the problems it covers, how the booking works, and what to expect on the day.</p></Reveal>
    <div className="worktabs" role="tablist" aria-label="Trades">{PLANNED.map(x => <button key={x.slug} role="tab" aria-selected={k === x.slug} className={k === x.slug ? 'on' : ''} onClick={() => setK(x.slug)}>{x.name}</button>)}</div>
    <div className="workpanel" key={k} role="tabpanel">
      <div className="workphoto"><Photo slug={k} i={0} w={900} ratio="4 / 3" /><span className={`ucst ${live ? 'on' : ''}`}>{live ? 'Book now' : 'Opening soon'}</span></div>
      <div className="worktext">
        <h3>{p.name}</h3><p>{d.about}</p>
        <h4>Typical jobs</h4><ul className="tick">{d.typical.map(t => <li key={t}>{t}</li>)}</ul>
        <h4>How booking works</h4><p>{d.how}</p>
        <p className="modelbadge"><Icon.check />{d.model}</p>
        <Link className="btn" to={`/services/${k}`}>View {p.name.toLowerCase()} <Icon.arrow /></Link>
      </div>
    </div>
  </div></section>
}

const PILLARS: { g: string; t: string; d: string; pts: string[] }[] = [
  { g: 'shield', t: 'Verification before the first job', d: 'Anyone can say they are a plumber. Before a technician is eligible for a single booking, five checks must pass, and the database refuses to activate an account until they do.', pts: ['Identity document reviewed and approved by an admin', 'Phone number verified by a call, not just typed in', 'At least one reference contacted and verified', 'A skills assessment passed in each trade they offer', 'Final approval by an admin, recorded in the audit log'] },
  { g: 'receipt', t: 'Pricing you can follow line by line', d: 'We separate what is known from what is not. Defined jobs carry a published price. Everything else begins with an inspection and ends with a written estimate that you accept or reject.', pts: ['Labour, materials, extras and tax listed separately', 'Estimates expire, so quotes cannot be reused later', 'No approval means no chargeable work', 'Commission is taken on the pre-tax amount only, and only after payment is verified'] },
  { g: 'code', t: 'Safety at your door', d: 'Letting someone into your home is a decision, so we built the visit around consent. Every booking carries a 4-digit code that only you can see.', pts: ['Technician name and number shared once a job is accepted', 'The visit cannot begin until the code is entered', 'Five wrong attempts lock the visit until support re-issues a code', 'Status changes are time-stamped on your booking'] },
  { g: 'chat', t: 'Accountability when things go wrong', d: 'Jobs do not always go to plan. When that happens you should not have to chase anyone. Every booking has a timeline, and every complaint has an owner.', pts: ['Raise a ticket or complaint from the booking itself', 'Replies and resolutions stay in one conversation', 'Reviews come only from completed bookings', 'Sensitive admin changes are written to an audit trail'] },
]
export function Pillars() {
  return <section className="block alt"><div className="container">
    <Reveal className="sectionhead"><div className="eyebrow">How we work</div><h2>The standards behind every booking</h2>
      <p>These are the rules the platform enforces, in code, on every job. They are not slogans: each one is checked by automated tests.</p></Reveal>
    <div className="pillars">{PILLARS.map((p, i) => <Reveal key={p.t} delay={i * 0.08}><article className="card pillar">
      <div className="phead"><Glyph name={p.g} size={56} className="gfloat" /><h3>{p.t}</h3></div><p>{p.d}</p>
      <ul className="tick">{p.pts.map(x => <li key={x}>{x}</li>)}</ul></article></Reveal>)}</div>
  </div></section>
}
