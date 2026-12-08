import { useMemo, useRef, useState } from 'react'
import type { Locality } from '../lib/stats'

// Isometric projection. Grid is 8x8 lots; heights are in screen px.
const S = 44, CX = 400, CY = 235
const P = (x: number, y: number, z: number): [number, number] => [CX + (x - y) * S * 0.866, CY + (x + y) * S * 0.5 - z]
const pts = (...a: [number, number][]) => a.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')

interface B { gx: number; gy: number; w: number; d: number; h: number }
// First 10 are locality slots (labelled, lit when that locality is open). The rest are decorative city blocks.
const SLOTS: B[] = [
  { gx: 3, gy: 3, w: 1.2, d: 1.2, h: 190 }, { gx: 1, gy: 2, w: 1, d: 1, h: 120 }, { gx: 5, gy: 2, w: 1, d: 1, h: 140 }, { gx: 2, gy: 5, w: 1, d: 1, h: 110 },
  { gx: 5, gy: 5, w: 1.1, d: 1.1, h: 150 }, { gx: 0, gy: 5, w: 0.9, d: 0.9, h: 90 }, { gx: 6, gy: 0, w: 0.9, d: 0.9, h: 100 }, { gx: 1, gy: 0, w: 0.9, d: 0.9, h: 80 },
  { gx: 3, gy: 6, w: 0.9, d: 0.9, h: 95 }, { gx: 7, gy: 3, w: 0.9, d: 0.9, h: 105 },
]
const FILL: B[] = [
  { gx: 0, gy: 0, w: .8, d: .8, h: 50 }, { gx: 2, gy: 0, w: .7, d: .7, h: 60 }, { gx: 4, gy: 0, w: .8, d: .8, h: 70 }, { gx: 0, gy: 2, w: .8, d: .8, h: 60 }, { gx: 0, gy: 3, w: .7, d: .7, h: 45 },
  { gx: 2, gy: 3, w: .7, d: .7, h: 55 }, { gx: 1, gy: 4, w: .8, d: .8, h: 70 }, { gx: 4, gy: 1, w: .8, d: .8, h: 55 }, { gx: 6, gy: 2, w: .7, d: .7, h: 50 }, { gx: 3, gy: 1, w: .7, d: .7, h: 65 },
  { gx: 5, gy: 4, w: .7, d: .7, h: 60 }, { gx: 6, gy: 4, w: .7, d: .7, h: 55 }, { gx: 6.2, gy: 6.2, w: .8, d: .8, h: 70 }, { gx: 4, gy: 6, w: .7, d: .7, h: 60 }, { gx: 7, gy: 5, w: .7, d: .7, h: 50 },
  { gx: 7, gy: 1, w: .7, d: .7, h: 60 }, { gx: 2, gy: 7, w: .7, d: .7, h: 50 }, { gx: 0, gy: 7, w: .7, d: .7, h: 40 }, { gx: 5, gy: 7, w: .7, d: .7, h: 45 }, { gx: 7, gy: 7, w: .7, d: .7, h: 40 }, { gx: 1, gy: 6, w: .7, d: .7, h: 55 },
]
// glowing streets (decorative)
const ROUTES: [number, number][][] = [
  [[0.2, 4.6], [2.6, 4.6], [2.6, 2.6], [4.6, 2.6], [4.6, 0.4]],
  [[7.8, 2.4], [4.8, 2.4], [4.8, 4.8], [2.4, 4.8], [2.4, 7.8]],
  [[0.4, 1.6], [3.4, 1.6], [3.4, 5.4], [7.6, 5.4]],
]
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

function Windows({ b, lit }: { b: B; lit: boolean }) {
  const out: React.ReactElement[] = []
  const rows = Math.floor(b.h / 17), cols = Math.max(2, Math.floor(b.w * 3.4))
  for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (rnd() > (lit ? 0.62 : 0.38)) continue
    const z = r * 17, u0 = (c + 0.25) / cols, u1 = (c + 0.7) / cols
    const left = rnd() > 0.5 // left face (varies y) or right face (varies x)
    const poly = left
      ? pts(P(b.gx + u0 * b.w, b.gy + b.d, z), P(b.gx + u1 * b.w, b.gy + b.d, z), P(b.gx + u1 * b.w, b.gy + b.d, z + 8), P(b.gx + u0 * b.w, b.gy + b.d, z + 8))
      : pts(P(b.gx + b.w, b.gy + u0 * b.d, z), P(b.gx + b.w, b.gy + u1 * b.d, z), P(b.gx + b.w, b.gy + u1 * b.d, z + 8), P(b.gx + b.w, b.gy + u0 * b.d, z + 8))
    const tw = rnd() > 0.7
    out.push(<polygon key={`${r}-${c}`} className={`win ${tw ? 'tw' : ''}`} points={poly} style={tw ? { animationDelay: `${(rnd() * 5).toFixed(2)}s` } : undefined} />)
  }
  return <>{out}</>
}

function Building({ b, i, lit, label, open, onHover }: { b: B; i: number; lit: boolean; label?: string; open?: boolean; onHover: (l: string | null) => void }) {
  const p0 = P(b.gx, b.gy, b.h), p1 = P(b.gx + b.w, b.gy, b.h), p2 = P(b.gx + b.w, b.gy + b.d, b.h), p3 = P(b.gx, b.gy + b.d, b.h)
  const c = P(b.gx + b.w / 2, b.gy + b.d / 2, b.h)
  return (
    <g className={`bld ${lit ? 'lit' : ''} ${label ? 'loc' : ''}`} style={{ ['--i' as string]: i }} onMouseEnter={() => label && onHover(label)} onMouseLeave={() => onHover(null)}>
      <polygon className="fl" points={pts(P(b.gx, b.gy + b.d, 0), P(b.gx + b.w, b.gy + b.d, 0), p2, p3)} />
      <polygon className="fr" points={pts(P(b.gx + b.w, b.gy + b.d, 0), P(b.gx + b.w, b.gy, 0), p1, p2)} />
      <polygon className="ft" points={pts(p0, p1, p2, p3)} />
      <Windows b={b} lit={lit} />
      {lit && <><polygon className="glow" points={pts(p0, p1, p2, p3)} /><rect className="beacon" x={c[0] - 9} y={c[1] - 5} width="18" height="10" rx="2" /></>}
      {label && <rect className="hit" x={p3[0] - 4} y={c[1] - 14} width={(P(b.gx + b.w, b.gy + b.d, 0)[0] - p3[0]) + 24} height={b.h + 24} fill="transparent" />}
      {label && <title>{label} · {open ? 'open for booking' : 'opening soon'}</title>}
    </g>
  )
}

/** Isometric Chennai. Each labelled building is a real locality; it lights up only when that locality is enabled in the admin. */
export function IsoCity({ localities }: { localities: Locality[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<string | null>(null)
  const items = useMemo(() => {
    seed = 7
    const slots = SLOTS.map((b, i) => ({ b, loc: localities[i] }))
    return [...slots.map(s => ({ ...s, fill: false })), ...FILL.map(b => ({ b, loc: undefined, fill: true }))]
      .sort((a, c) => (a.b.gx + a.b.gy + (a.b.w + a.b.d) / 2) - (c.b.gx + c.b.gy + (c.b.w + c.b.d) / 2))
  }, [localities])
  const tip = localities.find(l => l.locality === hover)

  const onMove = (e: React.MouseEvent) => {
    const el = ref.current; if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--ry', `${(((e.clientX - r.left) / r.width) - 0.5) * 7}deg`)
    el.style.setProperty('--rx', `${(0.5 - ((e.clientY - r.top) / r.height)) * 5}deg`)
  }
  const onLeave = () => { ref.current?.style.setProperty('--ry', '0deg'); ref.current?.style.setProperty('--rx', '0deg') }

  return (
    <div className="citywrap" ref={ref} onMouseMove={onMove} onMouseLeave={onLeave}>
      <div className="citytilt">
        <svg className="city" viewBox="0 0 800 640" role="img" aria-label="Isometric map of Chennai localities. Lit buildings are localities open for booking.">
          <defs>
            <linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b373c" /><stop offset="1" stopColor="#0f1416" /></linearGradient>
            <linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1c262a" /><stop offset="1" stopColor="#0a0e10" /></linearGradient>
            <linearGradient id="route" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2fd8a6" stopOpacity="0" /><stop offset=".5" stopColor="#F5C76A" /><stop offset="1" stopColor="#2fd8a6" stopOpacity="0" /></linearGradient>
            <radialGradient id="ground" cx="50%" cy="55%" r="55%"><stop offset="0" stopColor="#f5c76a" stopOpacity=".12" /><stop offset="1" stopColor="#f5c76a" stopOpacity="0" /></radialGradient>
            <filter id="blur"><feGaussianBlur stdDeviation="7" /></filter>
          </defs>
          <ellipse cx="400" cy="400" rx="380" ry="190" fill="url(#ground)" />
          <g className="grid">{Array.from({ length: 9 }, (_, k) => <g key={k}><polyline points={pts(P(k, 0, 0), P(k, 8, 0))} /><polyline points={pts(P(0, k, 0), P(8, k, 0))} /></g>)}</g>
          <g className="routes">{ROUTES.map((r, k) => <polyline key={k} className="route" style={{ animationDelay: `${k * 1.3}s` }} points={pts(...r.map(([x, y]) => P(x, y, 0)))} />)}</g>
          {items.map((it, i) => <Building key={i} b={it.b} i={i} lit={!!it.loc?.enabled} label={it.loc?.locality} open={it.loc?.enabled} onHover={setHover} />)}
        </svg>
      </div>
      <div className="citylabel" aria-live="polite">{tip ? <><i className={tip.enabled ? 'on' : ''} />{tip.locality} · {tip.enabled ? 'Open for booking' : 'Opening soon'}</> : <>Hover a building</>}</div>
    </div>
  )
}
