import { useState } from 'react'
import { CatArt } from './Art'
import { pic, photoUrl } from '../lib/photos'

const TRADES = ['plumbing', 'electrical', 'carpentry', 'appliance-repair', 'water-purifier']

/** Photograph with graceful fallback to the illustration if it cannot load. */
export function Photo({ slug, i = 0, w = 800, className = '', ratio = '4 / 3' }: { slug: string; i?: number; w?: number; className?: string; ratio?: string }) {
  const [bad, setBad] = useState(false); const [ok, setOk] = useState(false)
  const p = pic(slug, i)
  if (bad) return <div className={`photo photofb ${className}`} style={{ aspectRatio: ratio }}>{TRADES.includes(slug) && <CatArt slug={slug} />}</div>
  return <div className={`photo ${ok ? 'ready' : ''} ${className}`} style={{ aspectRatio: ratio }}>
    <img src={photoUrl(p, w)} alt={p.alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onLoad={() => setOk(true)} onError={() => setBad(true)} /></div>
}
