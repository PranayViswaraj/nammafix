import type { ReactNode } from 'react'

/** Shared header band for inner pages. */
export function PageHero({ eyebrow, title, accent, lead, children }: { eyebrow: string; title: string; accent?: string; lead?: string; children?: ReactNode }) {
  return <header className="phero"><div className="container">
    <div className="eyebrow">{eyebrow}</div>
    <h1>{title} {accent && <span className="gradtext2">{accent}</span>}</h1>
    {lead && <p className="plead">{lead}</p>}{children}
  </div></header>
}
