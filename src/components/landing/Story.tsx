import { useRef } from 'react'
import { Icon } from '../icons'
import { useScrollProgress } from '../motion'

const STEPS = [
  { t: 'Choose a service', d: 'Select the trade and issue. Fixed-price jobs display their price; inspection jobs display the visit charge.' },
  { t: 'Pick your address & slot', d: 'Choose your address and a convenient window. Only localities that are open for service can be booked.' },
  { t: 'Get a verified technician', d: 'A vetted professional accepts the job. You see who is attending and every status change as it happens.' },
  { t: 'Approve, then pay', d: 'Review the itemised estimate and approve it. Settle by cash or UPI once the work is complete.' },
]
const Bar = ({ w = 100, h = 8 }: { w?: number; h?: number }) => <i className="sk" style={{ width: `${w}%`, height: h }} />

function Screen({ n }: { n: number }) {
  if (n === 0) return <div className="scr"><div className="scrh">What do you need?</div>
    {['Plumbing', 'Electrical', 'Appliance repair'].map((x, i) => <div key={x} className={`srow ${i === 0 ? 'sel' : ''}`}><span className="sic"><Icon.wrench /></span><div><b>{x}</b><Bar w={60 + i * 10} h={6} /></div><span className="tagm">{i === 1 ? 'Inspection' : 'Fixed price'}</span></div>)}</div>
  if (n === 1) return <div className="scr"><div className="scrh">When &amp; where</div><div className="srow"><span className="sic"><Icon.pin /></span><div><b>Home</b><Bar w={70} h={6} /></div></div>
    <div className="chiprow">{['Mon', 'Tue', 'Wed', 'Thu'].map((d, i) => <span key={d} className={i === 1 ? 'on' : ''}>{d}</span>)}</div>
    <div className="chiprow">{['8 AM', '10 AM', '12 PM', '2 PM', '4 PM'].map((d, i) => <span key={d} className={i === 1 ? 'on' : ''}>{d}</span>)}</div><div className="sbtn">Confirm booking</div></div>
  if (n === 2) return <div className="scr"><div className="scrh">Technician assigned</div>
    <div className="srow"><span className="sic big"><Icon.userCheck /></span><div><b>Your technician</b><Bar w={55} h={6} /></div><span className="tagm ok">Verified</span></div>
    {['Booking confirmed', 'Technician assigned', 'Arrived'].map((x, i) => <div key={x} className={`mini ${i < 2 ? 'done' : 'now'}`}><i>{i < 2 ? <Icon.check /> : <Icon.truck />}</i>{x}</div>)}</div>
  return <div className="scr"><div className="scrh">Estimate</div>
    {['Labour', 'Materials', 'Extras', 'Tax'].map(x => <div key={x} className="line"><span>{x}</span><Bar w={26} h={7} /></div>)}
    <div className="sbtn pulse">Approve estimate</div><div className="chiprow"><span className="on">Cash</span><span>UPI</span></div><p className="mnote">Pay after the work is complete</p></div>
}

export function Story() {
  const ref = useRef<HTMLDivElement>(null)
  const p = useScrollProgress(ref, true)
  const step = Math.min(STEPS.length - 1, Math.floor(p * STEPS.length))
  return (
    <section className="story" ref={ref} id="how">
      <div className="storysticky"><div className="container storygrid">
        <div>
          <div className="eyebrow">How it works</div>
          <h2>A booking process built on <span className="gradtext2">accountability.</span></h2>
          <ol className="storylist">{STEPS.map((s, i) => <li key={s.t} className={i === step ? 'on' : i < step ? 'past' : ''}><span className="n">0{i + 1}</span><div><h3>{s.t}</h3><p>{s.d}</p></div></li>)}</ol>
          <div className="sprog"><i style={{ transform: `scaleX(${p})` }} /></div>
        </div>
        <div className="phonewrap"><div className="phone" style={{ transform: `rotateY(${(-8 + p * 16).toFixed(1)}deg) rotateX(4deg)` }}>
          <div className="notch" />{STEPS.map((_, i) => <div key={i} className={`screen ${i === step ? 'on' : ''}`}><Screen n={i} /></div>)}</div>
          <p className="muted small" style={{ textAlign: 'center', marginTop: 16 }}>Preview of the booking flow · no real data shown</p></div>
      </div></div>
    </section>
  )
}
