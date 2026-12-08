import { Icon } from '../icons'
import { Reveal } from '../motion'
import { usePublicStats } from '../../lib/stats'

const CHECKS = ['Identity document reviewed', 'Phone verified by a call', 'Reference contacted', 'Trade skill assessed', 'Final admin approval']

export function Bento() {
  const { data } = usePublicStats()
  return (
    <section className="block"><div className="container">
      <Reveal className="sectionhead"><div className="eyebrow">The platform</div><h2>Everything runs on <span className="gradtext2">process, not promises.</span></h2>
        <p>The tiles below are illustrations of how NammaFix works. Real figures appear only in the live status panel at the top.</p></Reveal>
      <div className="bento2">
        <Reveal className="t verify"><div className="card tile2"><span className="badge green">Trust gate</span><h3>Five checks before any job</h3>
          <ul className="checks">{CHECKS.map((c, i) => <li key={c} style={{ ['--d' as string]: `${i * 0.35}s` }}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="m7.5 12.5 3 3 6-7" /></svg>{c}</li>)}</ul></div></Reveal>
        <Reveal className="t est" delay={0.08}><div className="card tile2"><span className="badge yellow">Estimates</span><h3>You approve before work starts</h3>
          <div className="estmock">{['Labour', 'Materials', 'Extras', 'Tax'].map(x => <div key={x}><span>{x}</span><i className="sk" /></div>)}<div className="appr"><span className="a1">Approve</span><span className="a2"><Icon.check />Approved</span></div></div></div></Reveal>
        <Reveal className="t track" delay={0.16}><div className="card tile2"><span className="badge blue">Tracking</span><h3>Every status, on record</h3>
          <div className="trk">{['Booked', 'Assigned', 'Arrived', 'Done'].map((x, i) => <div key={x} style={{ ['--d' as string]: `${i * 0.5}s` }}><i /><span>{x}</span></div>)}</div></div></Reveal>
        <Reveal className="t pay" delay={0.1}><div className="card tile2"><span className="badge">Payments</span><h3>Cash or UPI, verified</h3><p className="muted small">Each payment is recorded and checked by our team before it counts. No online gateway yet, and no fake “paid” states.</p>
          <div className="toggle"><span>Cash</span><span>UPI</span><i /></div></div></Reveal>
        <Reveal className="t chat" delay={0.18}><div className="card tile2"><span className="badge">Support</span><h3>Help inside the app</h3>
          <div className="chat"><p className="you">My technician hasn’t arrived.</p><p className="us">Thanks. We’re looking into it now.</p><p className="us2"><Icon.check />Ticket resolved</p></div></div></Reveal>
        <Reveal className="t cover" delay={0.24}><div className="card tile2"><span className="badge yellow">Chennai first</span><h3>Opening locality by locality</h3>
          <div className="loc">{(data?.coverage ?? []).map(l => <span key={l.id} className={l.enabled ? 'on' : ''}>{l.locality}</span>)}</div>
          <p className="muted small" style={{ margin: '12px 0 0' }}>{data?.live ? 'Highlighted = open for booking right now.' : 'None are open yet. They light up as we enable them.'}</p></div></Reveal>
      </div>
    </div></section>
  )
}
