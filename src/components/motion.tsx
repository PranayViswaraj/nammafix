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
  return <span className="rot"><span key={i}>{words[i]}</span></span>
}

/** Global effects: scroll progress bar + cursor spotlight on cards. Mount once. */
export function GlobalFX() {
  useEffect(() => {
    document.documentElement.classList.add('js')
    const bar = document.getElementById('progress')
    const onScroll = () => { const h = document.documentElement; const p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight); if (bar) bar.style.transform = `scaleX(${p})`; document.querySelector('header.site')?.classList.toggle('scrolled', h.scrollTop > 12) }
    const onMove = (e: MouseEvent) => { const c = (e.target as HTMLElement).closest?.('.card') as HTMLElement | null; if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`) } }
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true }); document.addEventListener('mousemove', onMove, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); document.removeEventListener('mousemove', onMove) }
  }, [])
  return <div id="progress" className="progress" aria-hidden="true" />
}
