import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCatalogue } from '../lib/catalogue'
import { PLANNED } from '../pages/public/planned'
import { CatArt } from './Art'
import { Photo } from './Photo'
import { Icon } from './icons'

const PROMISES: [string, string, keyof typeof Icon][] = [
  ['Verified technicians', 'Identity, phone, reference and skills checked before any job.', 'userCheck'],
  ['Written estimates', 'Itemised and approved by you before chargeable work starts.', 'check'],
  ['Arrival code', 'Only the technician with your 4-digit code can start the visit.', 'lock'],
  ['Cash or UPI', 'Pay after the job. Payments are verified and recorded.', 'rupee'],
]

export function UCHero() {
  const nav = useNavigate(); const { data } = useCatalogue(); const [q, setQ] = useState('')
  const live = new Set(data?.categories.map(c => c.slug))
  return <section className="uch" aria-labelledby="h1">
    <div className="container uchgrid">
      <div className="uccopy">
        <p className="loc"><Icon.pin /> Chennai, Tamil Nadu</p>
        <h1 id="h1">Home repairs at your <span className="hl">doorstep</span></h1>
        <p className="uclead">Plumbing, electrical, carpentry, appliance and water purifier service by verified technicians, with clear estimates and a record of every job.</p>
        <form className="ucsearch" role="search" onSubmit={e => { e.preventDefault(); nav(`/services${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`) }}>
          <label htmlFor="hq" className="sr">Search for a service</label>
          <Icon.search /><input id="hq" value={q} onChange={e => setQ(e.target.value)} placeholder="Search for a service, e.g. tap repair" autoComplete="off" />
          <button className="btn">Search</button>
        </form>
        <h2 className="ucq">What are you looking for?</h2>
        <ul className="uctiles">{PLANNED.map(p => <li key={p.slug}><Link to={`/services/${p.slug}`} className="uctile">
          <CatArt slug={p.slug} /><span className="uctn">{p.name}</span><span className={`ucst ${live.has(p.slug) ? 'on' : ''}`}>{live.has(p.slug) ? 'Book now' : 'Opening soon'}</span></Link></li>)}</ul>
      </div>
      <div className="uccol" aria-hidden="true">
        <div className="collage">{PLANNED.slice(0, 4).map((p, i) => <div key={p.slug} className={`cl cl${i}`}><Photo slug={p.slug} i={0} w={600} ratio="4 / 3.4" /></div>)}</div>
        <div className="floatbadge"><Icon.check /> Verified before every job</div>
      </div>
    </div>
    <div className="container"><ul className="promises" aria-label="Our promises">{PROMISES.map(([t, d, ic]) => { const I = Icon[ic]; return <li key={t}><span className="pi"><I /></span><div><b>{t}</b><small>{d}</small></div></li> })}</ul></div>
  </section>
}
