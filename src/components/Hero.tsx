import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePublicStats } from '../lib/stats'
import { useCatalogue, priceLabel } from '../lib/catalogue'
import { PLANNED } from '../pages/public/planned'
import { Icon } from './icons'
import { IsoCity } from './IsoCity'
import { Rotator } from './motion'

function useCountUp(target: number | null, run: boolean) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (target === null || !run) return
    if (target === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(target); return }
    let raf = 0; const t0 = performance.now()
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / 1100); setV(Math.round(target * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf)
  }, [target, run])
  return v
}

const TABS = ['Coverage', 'Services', 'Technicians'] as const

export function Panel() {
  const { data } = usePublicStats()
  const [tab, setTab] = useState<(typeof TABS)[number]>('Coverage')
  const s = data?.stats ?? null; const live = !!data?.live
  const open = useCountUp(s ? s.localities_open : null, live)
  const total = s?.localities_total ?? 0
  const svc = useCountUp(s ? s.services_live : null, live)
  const cats = useCountUp(s ? s.categories_live : null, live)
  const techs = useCountUp(s ? s.technicians_active : null, live)
  const num = (n: number) => (live ? n : '–')
  const pct = live && total ? Math.round(((s?.localities_open ?? 0) / total) * 100) : 0
  return (
    <div className="gpanel" role="region" aria-label="Live platform status">
      <div className="seg" role="tablist">{TABS.map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
      <div className="tiles" key={tab}>
        {tab === 'Coverage' && <>
          <div className="tile"><span className="dotl ok" /><small>Localities open</small><b>{num(open)}</b></div>
          <div className="tile"><span className="dotl" /><small>Opening soon</small><b>{live ? Math.max(0, total - (s?.localities_open ?? 0)) : '–'}</b></div></>}
        {tab === 'Services' && <>
          <div className="tile"><span className="dotl ok" /><small>Services live</small><b>{num(svc)}</b></div>
          <div className="tile"><span className="dotl" /><small>Categories live</small><b>{num(cats)}<em>/{PLANNED.length}</em></b></div></>}
        {tab === 'Technicians' && <>
          <div className="tile"><span className="dotl ok" /><small>Active &amp; verified</small><b>{num(techs)}</b></div>
          <div className="tile"><span className="dotl ok" /><small>Checks required</small><b>5<em>/5</em></b></div></>}
      </div>
      <div className="chartcard">
        <div className="row between"><span className="muted small">{tab === 'Coverage' ? 'Chennai coverage' : tab === 'Services' ? 'Categories live' : 'Verification gate'}</span><Link to={tab === 'Technicians' ? '/become-a-technician' : '/services'} className="arrowbtn" aria-label="Open"><Icon.arrow /></Link></div>
        <div className="bigpct">{tab === 'Coverage' ? <>{live ? pct : '–'}<em>%</em></> : tab === 'Services' ? <>{live ? Math.round(((s?.categories_live ?? 0) / PLANNED.length) * 100) : '–'}<em>%</em></> : <>100<em>%</em></>}</div>
        <div className="bar"><i style={{ width: `${tab === 'Technicians' ? 100 : tab === 'Services' ? Math.round(((s?.categories_live ?? 0) / PLANNED.length) * 100) : pct}%` }} /></div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>{tab === 'Technicians' ? 'No technician receives a job until identity, phone, reference and skills are all verified and an admin approves.' : live ? 'Real figures from our database. They rise as we open areas and services.' : 'Live figures appear once the platform is connected. Nothing is shown until it is real.'}</p>
      </div>
    </div>
  )
}

export function Hero() {
  const nav = useNavigate(); const { data } = useCatalogue(); const city = usePublicStats()
  const [q, setQ] = useState(''); const [area, setArea] = useState(''); const [focus, setFocus] = useState(false)
  const sugg = useRef<HTMLDivElement>(null)
  const liveSlugs = new Set(data?.categories.map(c => c.slug))
  const suggestions = q.trim() ? [
    ...(data?.services ?? []).filter(s => s.name.toLowerCase().includes(q.toLowerCase())).map(s => ({ k: s.id, label: s.name, to: `/service/${s.slug}`, note: priceLabel(s) })),
    ...PLANNED.filter(p => !liveSlugs.has(p.slug) && (p.name + ' ' + p.items.join(' ')).toLowerCase().includes(q.toLowerCase())).map(p => ({ k: p.slug, label: p.name, to: `/services/${p.slug}`, note: 'Opening soon' })),
  ].slice(0, 5) : []
  const words = ['Home repairs,', 'done by people', 'you can trust.']
  return (
    <section className="hero2">
      <div className="aurora" /><div className="noise" />
      <div className="container h2grid">
        <div className="h2copy">
          <div className="pill"><span className="pulsedot" /> Chennai · launching locality by locality</div>
          <h1 aria-label="Home repairs, done by people you can trust.">{words.map((w, i) => <span key={w} className="ln" aria-hidden="true"><span style={{ animationDelay: `${0.15 + i * 0.14}s` }} className={i === 2 ? 'gradtext2' : ''}>{w}</span></span>)}</h1>
          <p className="lead">Book verified <Rotator words={['plumbers', 'electricians', 'carpenters', 'appliance experts', 'purifier technicians']} /> in Chennai. Transparent pricing, itemised written estimates and a complete record of every job.</p>
          <form className="searchbox" role="search" onSubmit={e => { e.preventDefault(); nav(`/services?q=${encodeURIComponent(q)}&area=${area}`) }}>
            <div className="searchrow">
              <input aria-label="Search services" placeholder="What needs fixing? e.g. leaking tap" value={q} onChange={e => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)} autoComplete="off" />
              <select aria-label="Chennai locality" value={area} onChange={e => setArea(e.target.value)}><option value="">Your locality</option>{data?.areas.map(a => <option key={a.id} value={a.id}>{a.locality}</option>)}</select>
              <button className="btn"><Icon.search />Search</button>
            </div>
            {focus && suggestions.length > 0 && <div className="suggest" ref={sugg}>{suggestions.map(s => <Link key={s.k} to={s.to}><span>{s.label}</span><span className="muted small">{s.note}</span></Link>)}</div>}
          </form>
          <div className="chips"><span className="chip"><Icon.shield />Verified technicians</span><span className="chip"><Icon.file />Written estimates</span><span className="chip"><Icon.rupee />Cash or UPI</span></div>
        </div>
        <div className="stage">
          <div className="stagetop"><span className="chip2"><i className={city.data?.live ? 'live' : ''} />Chennai · {city.data?.live ? 'Live' : 'Preview'}</span><span className="chip2 dim">Lit buildings = localities open</span></div>
          <IsoCity localities={city.data?.coverage ?? []} />
          <Panel />
        </div>
      </div>
    </section>
  )
}
