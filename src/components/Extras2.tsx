import { Component, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Glyph } from './Glyphs'
import { PLANNED } from '../pages/public/planned'

/* ---------- toasts ---------- */
type T = { id: number; msg: string; kind: 'ok' | 'error' }
const subs = new Set<(t: T) => void>(); let n = 0
export const toast = (msg: string, kind: T['kind'] = 'ok') => subs.forEach(s => s({ id: ++n, msg, kind }))
export function ToastHost() {
  const [items, setItems] = useState<T[]>([])
  useEffect(() => { const s = (t: T) => { setItems(x => [...x.slice(-3), t]); setTimeout(() => setItems(x => x.filter(y => y.id !== t.id)), 4200) }; subs.add(s); return () => { subs.delete(s) } }, [])
  return <div className="toasts" role="status" aria-live="polite">{items.map(t => <div key={t.id} className={`toast ${t.kind}`}><span className="tick-anim" aria-hidden="true">{t.kind === 'ok' ? '✓' : '!'}</span>{t.msg}</div>)}</div>
}

/* ---------- back to top + reading progress feel ---------- */
export function BackToTop() {
  const [show, setShow] = useState(false)
  useEffect(() => { const f = () => setShow(window.scrollY > 700); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f) }, [])
  return <button className={`totop ${show ? 'show' : ''}`} aria-label="Back to top" tabIndex={show ? 0 : -1} onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>↑</button>
}

/* ---------- button ripple (decorative, respects reduced motion) ---------- */
export function Ripple() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const h = (e: PointerEvent) => {
      const b = (e.target as HTMLElement | null)?.closest<HTMLElement>('.btn, .chip, .jlist button'); if (!b || (b as HTMLButtonElement).disabled) return
      const r = b.getBoundingClientRect(); const s = document.createElement('span'); s.className = 'ripple'
      s.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px`; b.classList.add('rip'); b.appendChild(s); setTimeout(() => s.remove(), 650)
    }
    document.addEventListener('pointerdown', h); return () => document.removeEventListener('pointerdown', h)
  }, [])
  return null
}

/* ---------- 404 ---------- */
export function NotFound() {
  return <div className="container block notfound">
    <Glyph name="wrench" size={96} className="gfloat" /><p className="eyebrow">Error 404</p><h1>We could not find that page</h1>
    <p className="muted">The link may be old, or the page may have moved. Try one of these instead.</p>
    <div className="row" style={{ justifyContent: 'center' }}><Link className="btn" to="/">Go home</Link><Link className="btn ghost" to="/services">Browse services</Link><Link className="btn ghost" to="/help">Help centre</Link></div>
    <div className="chips" style={{ justifyContent: 'center', marginTop: 22 }}>{PLANNED.map(p => <Link key={p.slug} className="chip" to={`/services/${p.slug}`}>{p.name}</Link>)}</div>
  </div>
}

/* ---------- error boundary ---------- */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(e: unknown) { console.error('UI error', e) }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="container block notfound"><Glyph name="wrench" size={96} /><h1>Something went wrong</h1><p className="muted">The page hit an unexpected problem. Your data is safe. Reload to try again.</p>
      <div className="row" style={{ justifyContent: 'center' }}><button className="btn" onClick={() => location.reload()}>Reload page</button><a className="btn ghost" href={import.meta.env.BASE_URL}>Go home</a></div></div>
  }
}
