import { Link } from 'react-router-dom'
import { Photo } from '../Photo'
import { ItemArt } from '../Glyphs'
import { Reveal } from '../motion'
import { DETAIL } from './Work'
import { PICS } from '../../lib/photos'

const ITEMS: Record<string, string> = {
  'Tap repair': 'Dripping spouts, worn washers, loose handles and leaking mixers. A drip wastes water every hour of the day, and the fix is usually a small part. The plumber checks the cartridge, seat and seals, and replaces what is worn.',
  'Pipe leakage': 'Damp walls, stained ceilings and joints that seep under pressure. The first step is to find where the water actually comes from, because the wet spot is often not the leak. Hidden leaks are booked as an inspection with a written estimate.',
  'Bathroom fittings': 'Flush tanks, health faucets, showers, wash basins and taps. Fitting is measured and tested for leaks before the plumber leaves, with old fittings taken away if you ask.',
  'Drainage blockage': 'Slow sinks, standing water in floor traps and bad smells from drains. The plumber clears the blockage and explains the cause so it is less likely to return.',
  'Water motor repair': 'Motors that will not start, run without lifting water, trip or get unusually hot. The visit finds whether it is the motor, the float switch, the wiring or the pipework before any part is quoted.',
  'Fan installation': 'Ceiling, wall and exhaust fans, fitted securely with the correct hook, regulator and wiring. A fan that wobbles or hums is usually a mounting problem, which is checked during installation.',
  'Switchboard repair': 'Loose or burnt switches, cracked plates and sockets that spark or no longer hold a plug. Switchboards carry live current, so damaged ones should be repaired promptly.',
  'Light installation': 'Tube lights, panel lights, decorative fixtures and outdoor lamps. The electrician fits the fixture, checks the connection and tests it before leaving.',
  'Wiring inspection': 'A look at the condition of wiring, joints and the distribution board, which is especially useful in older homes or before adding new appliances. You get a written summary of what was found.',
  'Fault diagnosis': 'Tripping breakers, flickering lights, a dead circuit or a burning smell. Faults are open-ended, so this is booked as an inspection: diagnosis first, then a written estimate you approve.',
  'Door repair': 'Doors that stick, scrape the floor, will not close or have loose hinges. Humid weather swells wood, and the carpenter planes, re-hangs or re-fixes the door as needed.',
  'Lock installation': 'New locks, replacements and loose or stiff handles on doors and cupboards. The lock is fitted to align properly and tested with the key several times.',
  'Furniture repair': 'Wobbly chairs, broken joints, loose drawers and detached panels. Where possible the piece is repaired rather than replaced, and any material needed is listed in the estimate.',
  'Cupboard hinges': 'Sagging shutters, misaligned doors and broken channels. Replacing hinges and adjusting alignment is a common, quick job.',
  'Washing machine': 'Machines that will not drain, spin, fill or start, or that show error codes. The technician finds the actual fault first; parts are written into the estimate before fitting.',
  'Refrigerator': 'Poor cooling, frost build-up, noise and worn door seals. Diagnosis comes first, because cooling problems have several possible causes with very different costs.',
  'Geyser': 'No hot water, slow heating, leaks and tripping. Because geysers combine water and electricity, the technician checks both the heating element and the safety parts.',
  'Other appliances': 'Household appliances not listed above. Describe the problem when booking and the visit is treated as an inspection with a written estimate.',
  'General servicing': 'Cleaning, sanitising and checking the purifier so it performs as it should. Regular servicing is the simplest way to keep drinking water safe and the unit running.',
  'Filter replacement': 'Sediment, carbon and membrane filters wear out with use. Parts are itemised on the estimate so you can see exactly what is replaced.',
  'Water leakage': 'Drips from the unit, loose fittings and leaking tubing. Small leaks are easy to miss behind the purifier and can damage the wall or cabinet.',
  Installation: 'Fitting a new purifier on the wall or counter with water and power connections. The unit is tested for flow and leaks before the technician leaves.',
  Repair: 'Purifiers that stopped working, give little water or make unusual noises. This is booked as an inspection with a written estimate.',
}
const STEPS = [['Book', 'Choose the job and a time slot. Describe the problem so the right technician is matched.'], ['Get matched', 'A verified technician is offered the job. Their name and number are shared once they accept.'], ['Visit', 'Give the technician your 4-digit arrival code to begin. Inspection jobs get a written estimate.'], ['Pay after', 'Approve any extra work, then pay by cash or UPI after the job. Rate the visit when it is done.']]

export function CategoryRich({ slug, name, tag, items }: { slug: string; name: string; tag: string; items: string[] }) {
  const d = DETAIL[slug]; const gallery = [...(PICS[slug] ?? []), ...PICS.general]
  return <div className="catrich">
    <section className="container block"><div className="workpanel"><div className="workphoto"><Photo slug={slug} i={0} w={900} ratio="4 / 3" /></div>
      <div className="worktext"><h2>About {name.toLowerCase()} with NammaFix</h2><p>{tag}</p><p>{d.about}</p><p className="modelbadge">{d.model}</p></div></div></section>
    <section className="container block"><h2>Services we plan to offer</h2><p className="muted">Each job below is described in full. Prices are published only when a service goes live, and are never estimated here.</p>
      <div className="itemgrid">{items.map((it, i) => <Reveal key={it} delay={i * 0.05}><article className="card itemcard"><div className="itemhead"><ItemArt name={it} /><h3>{it}</h3></div><p>{ITEMS[it]}</p></article></Reveal>)}</div></section>
    <section className="container block"><h2>Typical problems we handle</h2><ul className="tick twocol">{d.typical.map(t => <li key={t}>{t}</li>)}</ul>
      <h2 style={{ marginTop: 28 }}>How pricing works</h2><p className="prose">{d.how}</p></section>
    <section className="container block"><h2>Gallery</h2><p className="muted small">Illustrative stock photography of the trade, not NammaFix technicians. Credits are in the footer.</p>
      <div className="gallery">{gallery.slice(0, 4).map((_, i) => <Photo key={i} slug={i < (PICS[slug]?.length ?? 0) ? slug : 'general'} i={i < (PICS[slug]?.length ?? 0) ? i : i - (PICS[slug]?.length ?? 0)} w={700} ratio="4 / 3" />)}</div></section>
    <section className="container block"><h2>What a booking looks like</h2><div className="stepsrow">{STEPS.map(([t, x], i) => <div className="card" key={t}><span className="tnum">{i + 1}</span><h3>{t}</h3><p className="muted">{x}</p></div>)}</div>
      <p style={{ marginTop: 24 }}><Link className="btn" to="/register">Get notified when {name.toLowerCase()} opens</Link></p></section>
  </div>
}
