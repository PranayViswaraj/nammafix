import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../icons'
import { Reveal, useScrollProgress } from '../motion'

const TEXT = 'Trust is not a badge we print. It is a process we run: every technician checked, every price written down, every job on record.'
export function Manifesto() {
  const ref = useRef<HTMLDivElement>(null); const p = useScrollProgress(ref)
  const words = TEXT.split(' ')
  const k = Math.min(1, Math.max(0, (p - 0.2) / 0.45))
  return <section className="manifesto" ref={ref}><div className="container"><p aria-label={TEXT}>{words.map((w, i) => { const o = Math.min(1, Math.max(0.16, k * words.length - i + 1)); return <span key={i} aria-hidden="true" style={{ opacity: o }}>{w} </span> })}</p></div></section>
}

const AUD = {
  customers: { cta: ['Create free account', '/register'], items: [['Search & book in minutes', 'Pick a service, address and slot. Reference number instantly.', 'search'], ['See who is coming', 'Technician name and number once they accept your job.', 'userCheck'], ['Approve estimates in-app', 'No chargeable work without your approval.', 'file'], ['Complaints & reviews', 'Raise issues with attachments. Review completed jobs.', 'help']] },
  technicians: { cta: ['Apply to join', '/become-a-technician'], items: [['Jobs near you', 'Receive offers matched to your skills, area and working hours.', 'pin'], ['You control your time', 'Set availability and pause any time.', 'clock'], ['Transparent commission', 'A percentage on completed jobs only, visible per job.', 'rupee'], ['Earnings & settlements', 'See every job, commission and settlement in one place.', 'sparkle']] },
} as const
export function Audience() {
  const [tab, setTab] = useState<'customers' | 'technicians'>('customers'); const a = AUD[tab]
  return <section className="block alt"><div className="container">
    <Reveal className="sectionhead"><div className="eyebrow">Two sides, one platform</div><h2>Built for the people on <span className="gradtext2">both sides of the door.</span></h2></Reveal>
    <div className="seg wide" role="tablist">{(['customers', 'technicians'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'customers' ? 'For customers' : 'For technicians'}</button>)}</div>
    <div className="grid g4 aud" key={tab}>{a.items.map(([t, d, ic], i) => { const I = Icon[ic as keyof typeof Icon]; return <div className="card" key={t} style={{ animationDelay: `${i * 70}ms` }}><div className="ic"><I /></div><h3>{t}</h3><p className="muted small" style={{ margin: 0 }}>{d}</p></div> })}</div>
    <p style={{ marginTop: 24 }}><Link className="btn" to={a.cta[1]}>{a.cta[0]} <Icon.arrow /></Link></p>
  </div></section>
}

export function Accordion({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0)
  return <div className="acc">{items.map((f, i) => <div key={f.q} className={`accitem ${open === i ? 'open' : ''}`}>
    <button aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}><span>{f.q}</span><i /></button>
    <div className="accbody"><div><p>{f.a}</p></div></div></div>)}</div>
}
