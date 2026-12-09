import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../icons'
import { Glyph } from '../Glyphs'
import { Reveal } from '../motion'
import { PLANNED } from '../../pages/public/planned'
import { useCatalogue } from '../../lib/catalogue'

/** Practical preparation guidance per category. General advice only: no prices, no promised outcomes. */
const GUIDE: Record<string, { issues: [string, string][]; prep: string[] }> = {
  plumbing: { issues: [['Dripping or leaking tap', 'Tap repair'], ['Pipe leaking or damp wall', 'Pipe leakage'], ['Blocked drain or slow flow', 'Drainage blockage'], ['Water motor not pumping', 'Water motor repair'], ['Fit or replace a fixture', 'Bathroom fittings']],
    prep: ['Switch the motor off and close the nearest valve if water is escaping.', 'Photograph the leak and note when it started.', 'Clear the area under the fitting so the technician can reach it.'] },
  electrical: { issues: [['Fan or light not working', 'Fan / light'], ['Switchboard sparking or tripping', 'Switchboard repair'], ['Install a fan or light', 'Installation'], ['Unsure of the fault', 'Fault diagnosis'], ['Safety check of old wiring', 'Wiring inspection']],
    prep: ['Turn the affected circuit off at the main board before the visit.', 'Do not touch exposed wires or a burning smell: keep clear.', 'Note which switches or sockets are affected.'] },
  carpentry: { issues: [['Door will not close or is damaged', 'Door repair'], ['Lock stuck or needs fitting', 'Lock installation'], ['Broken furniture', 'Furniture repair'], ['Loose cupboard hinges', 'Cupboard hinges']],
    prep: ['Empty the cupboard or clear the space around the door.', 'Photograph the damage and note any measurements.', 'Keep spare keys or fittings handy if you have them.'] },
  'appliance-repair': { issues: [['Washing machine problem', 'Washing machine'], ['Fridge not cooling', 'Refrigerator'], ['Geyser not heating or leaking', 'Geyser'], ['Another appliance', 'Other appliances']],
    prep: ['Note the brand, model and any error code on the display.', 'Unplug the appliance if it is leaking or smells of burning.', 'Keep the warranty card or bill nearby if you have it.'] },
  'water-purifier': { issues: [['Regular servicing', 'General servicing'], ['Filter due for replacement', 'Filter replacement'], ['Leaking purifier', 'Water leakage'], ['New installation', 'Installation'], ['Not working', 'Repair']],
    prep: ['Note the brand and how old the unit is.', 'Check whether the water supply to the unit is on.', 'Keep the last service record if you have one.'] },
}

const FG: Record<string, string> = { plumbing: 'tap', electrical: 'bulb', carpentry: 'door', 'appliance-repair': 'washer', 'water-purifier': 'purifier' }
export function Finder() {
  const [cat, setCat] = useState<string | null>(null)
  const [issue, setIssue] = useState<string | null>(null)
  const { data } = useCatalogue()
  const c = PLANNED.find(p => p.slug === cat); const g = cat ? GUIDE[cat] : null
  const live = !!cat && !!data?.categories.some(x => x.slug === cat)
  const step = !cat ? 0 : !issue ? 1 : 2
  const reset = () => { setCat(null); setIssue(null) }
  return <section className="block"><div className="container">
    <Reveal className="sectionhead"><div className="eyebrow">Service finder</div><h2>Not sure what you need? <span className="gradtext2">Start here.</span></h2>
      <p>Tell us what is going wrong. We will point you to the right service and tell you how to prepare for the visit.</p></Reveal>
    <Reveal><div className="finder">
      <div className="fsteps" aria-hidden="true">{['Area', 'Problem', 'Next steps'].map((s, i) => <span key={s} className={i === step ? 'on' : i < step ? 'done' : ''}><b>{i < step ? '✓' : i + 1}</b>{s}</span>)}</div>
      <div className="fbody" key={step}>
        {step === 0 && <div className="fgrid">{PLANNED.map(p => { return <button key={p.slug} className="fopt" onClick={() => setCat(p.slug)}><Glyph name={FG[p.slug]} size={54} /><b>{p.name}</b><small>{p.tag}</small></button> })}</div>}
        {step === 1 && g && <><p className="fq">What is happening with your <b>{c!.name.toLowerCase()}</b>?</p><div className="fchips">{g.issues.map(([l, k]) => <button key={k} className="fchip" onClick={() => setIssue(l)}>{l}</button>)}</div></>}
        {step === 2 && g && c && <div className="fresult">
          <div><span className={`badge ${live ? 'green' : 'yellow'}`}>{live ? 'Available to book' : 'Opening soon'}</span><h3>{c.name}: {issue}</h3>
            <p className="muted">{live ? 'This service is live. Open it to see the booking options.' : 'We open a service only when verified technicians are ready. Create an account so you are ready to book the day it opens.'}</p>
            <div className="row"><Link className="btn" to={`/services/${c.slug}`}>{live ? 'Book this service' : 'View service'} <Icon.arrow /></Link><button className="btn ghost" onClick={reset}>Start over</button></div></div>
          <div className="prep"><h4>Before the technician arrives</h4><ul>{g.prep.map((x, i) => <li key={x} style={{ animationDelay: `${i * 90}ms` }}><Icon.check />{x}</li>)}</ul></div></div>}
        {step > 0 && <button className="flink" onClick={() => step === 2 ? setIssue(null) : reset()}>← Back</button>}
      </div>
    </div></Reveal>
  </div></section>
}
