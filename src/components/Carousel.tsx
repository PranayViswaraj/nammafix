import { Glyph } from './Glyphs'
import { Link } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

/** Accessible horizontally scrolling row with prev/next buttons (keyboard + touch friendly). */
export function Row({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ start: true, end: false })
  const upd = useCallback(() => { const e = ref.current; if (!e) return; setEdge({ start: e.scrollLeft < 8, end: e.scrollLeft + e.clientWidth >= e.scrollWidth - 8 }) }, [])
  useEffect(() => { upd(); const e = ref.current; e?.addEventListener('scroll', upd, { passive: true }); window.addEventListener('resize', upd); return () => { e?.removeEventListener('scroll', upd); window.removeEventListener('resize', upd) } }, [upd])
  const go = (d: number) => ref.current?.scrollBy({ left: d * Math.max(240, (ref.current?.clientWidth ?? 600) * 0.8), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return <div className="rowwrap" role="region" aria-label={label}>
    <div className="rowbtns"><button type="button" className="rbtn" onClick={() => go(-1)} disabled={edge.start} aria-label={`Scroll ${label} left`}>‹</button>
      <button type="button" className="rbtn" onClick={() => go(1)} disabled={edge.end} aria-label={`Scroll ${label} right`}>›</button></div>
    <div className="rowscroll" ref={ref} tabIndex={0}>{children}</div>
  </div>
}

export interface Slide { id: string; eyebrow: string; title: string; text: string; to: string; cta: string; tone: string; glyph: string }

/** Auto-advancing banner carousel with pause control, dots and reduced-motion support. */
export function Spotlight({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0)
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [play, setPlay] = useState(!reduce); const [hover, setHover] = useState(false)
  useEffect(() => { if (!play || hover) return; const t = setInterval(() => setI(v => (v + 1) % slides.length), 6000); return () => clearInterval(t) }, [play, hover, slides.length])
  const s = slides[i]
  return <section className="spot" aria-roledescription="carousel" aria-label="Why NammaFix" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
    <div className={`spotslide ${s.tone}`} key={s.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`} aria-live={play ? 'off' : 'polite'}>
      <div><div className="eyebrow">{s.eyebrow}</div><h3>{s.title}</h3><p>{s.text}</p><Link className="btn" to={s.to}>{s.cta}</Link></div>
      <div className="spotart" aria-hidden="true"><Glyph name={s.glyph} size={190} className="gfloat" /></div>
    </div>
    <div className="spotctl"><div role="tablist" aria-label="Choose slide">{slides.map((x, k) => <button key={x.id} role="tab" aria-selected={k === i} aria-label={`Slide ${k + 1}: ${x.title}`} className={k === i ? 'on' : ''} onClick={() => setI(k)} />)}</div>
      <button type="button" className="rbtn sm" onClick={() => setPlay(p => !p)} aria-label={play ? 'Pause slideshow' : 'Play slideshow'}>{play ? '❚❚' : '▶'}</button></div>
  </section>
}
