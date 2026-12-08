import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/** Fades/slides children in when scrolled into view. Content is visible without JS. */
export function Reveal({ children, delay = 0, className = '', as: Tag = 'div', style }: { children: ReactNode; delay?: number; className?: string; as?: 'div' | 'section' | 'li'; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current; if (!el) return
    if (!('IntersectionObserver' in window)) { el.classList.add('in'); return }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' })
    io.observe(el); return () => io.disconnect()
  }, [])
  return <Tag ref={ref as never} className={`reveal ${className}`} style={{ '--d': `${delay}s`, ...style } as CSSProperties}>{children}</Tag>
}

/** Cycles through words with an entrance animation. */
export function Rotator({ words, every = 2400 }: { words: string[]; every?: number }) {
  const [i, setI] = useState(0)
  useEffect(() => { const t = setInterval(() => setI(x => (x + 1) % words.length), every); return () => clearInterval(t) }, [words.length, every])
  return <span className="rot inl"><span key={i}>{words[i]}</span></span>
}

/** Global effects: scroll progress bar + cursor spotlight on cards. Mount once. */
export function GlobalFX() {
  useEffect(() => {
    document.documentElement.classList.add('js')
    const bar = document.getElementById('progress')
    const onScroll = () => { const h = document.documentElement; const p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight); if (bar) bar.style.transform = `scaleX(${p})`; document.querySelector('header.site')?.classList.toggle('scrolled', h.scrollTop > 12) }
    const fine = window.matchMedia('(hover:hover) and (pointer:fine)').matches && !window.matchMedia('(prefers-reduced-motion:reduce)').matches
    const tilt = (e: MouseEvent) => {
      if (!fine) return
      const t = (e.target as HTMLElement).closest?.('.cat,.capcol,.tile2,.finder .fopt') as HTMLElement | null
      if (t) { const r = t.getBoundingClientRect(); t.style.setProperty('--ty', `${(((e.clientX - r.left) / r.width) - .5) * 8}deg`); t.style.setProperty('--tx', `${-(((e.clientY - r.top) / r.height) - .5) * 8}deg`) }
      const m = (e.target as HTMLElement).closest?.('.btn.lg,.btn.wa') as HTMLElement | null
      if (m) { const r = m.getBoundingClientRect(); m.style.setProperty('--bx', `${(e.clientX - r.left - r.width / 2) * .18}px`); m.style.setProperty('--by', `${(e.clientY - r.top - r.height / 2) * .3}px`) }
    }
    const leave = (e: MouseEvent) => { const t = e.target as HTMLElement; if (t.matches?.('.cat,.capcol,.tile2,.fopt,.btn.lg,.btn.wa')) { ['--tx', '--ty', '--bx', '--by'].forEach(v => t.style.removeProperty(v)) } }
    document.addEventListener('mousemove', tilt, { passive: true }); document.addEventListener('mouseout', leave, { passive: true })
    const onMove = (e: MouseEvent) => { const c = (e.target as HTMLElement).closest?.('.card') as HTMLElement | null; if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`) } }
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true }); document.addEventListener('mousemove', onMove, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); document.removeEventListener('mousemove', onMove); document.removeEventListener('mousemove', tilt); document.removeEventListener('mouseout', leave) }
  }, [])
  return <div id="progress" className="progress" aria-hidden="true" />
}

/** 0..1 progress of an element passing through the viewport (or through its sticky range when `sticky`). */
export function useScrollProgress(ref: React.RefObject<HTMLElement | null>, sticky = false) {
  const [p, setP] = useState(0)
  useEffect(() => {
    let raf = 0
    const calc = () => {
      const el = ref.current; if (!el) return
      const r = el.getBoundingClientRect(); const vh = window.innerHeight
      const v = sticky ? -r.top / Math.max(1, r.height - vh) : (vh - r.top) / (vh + r.height)
      setP(Math.min(1, Math.max(0, v)))
    }
    const on = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(calc) }
    calc(); window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); window.removeEventListener('resize', on) }
  }, [ref, sticky])
  return p
}
