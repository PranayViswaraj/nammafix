import type { ReactNode } from 'react'
const P = (d: ReactNode) => ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>)

export const Icon = {
  plumbing: P(<><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" /><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" /></>),
  electrical: P(<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />),
  carpentry: P(<><path d="m14 4 6 6-3 3-6-6 3-3Z" /><path d="m11 7-8 8v4h4l8-8" /><path d="M7 14l3 3" /></>),
  appliance: P(<><rect x="4" y="2.5" width="16" height="19" rx="3" /><circle cx="12" cy="13.5" r="4.5" /><circle cx="7.5" cy="6" r=".6" /><path d="M10.5 6h6" /></>),
  purifier: P(<><path d="M8 3h8v4l2 3v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-9l2-3V3Z" /><path d="M9 15c1 1 2 1 3 0s2-1 3 0" /></>),
  shield: P(<><path d="M12 3 4.5 6v6c0 4.5 3 7.5 7.5 9 4.5-1.5 7.5-4.5 7.5-9V6L12 3Z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>),
  check: P(<path d="m5 12.5 4.5 4.5L19 7.5" />),
  clock: P(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  file: P(<><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>),
  rupee: P(<><path d="M7 5h10M7 9h10M7 13h4.5a3.5 3.5 0 0 0 0-8" /><path d="m8 13 8 7" /></>),
  user: P(<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6" /></>),
  userCheck: P(<><circle cx="10" cy="8" r="4" /><path d="M2.5 21c0-4 3-6 7.5-6" /><path d="m15 18 2.5 2.5L22 15" /></>),
  pin: P(<><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></>),
  search: P(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
  bell: P(<><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7Z" /><path d="M10 20a2 2 0 0 0 4 0" /></>),
  sun: P(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>),
  moon: P(<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />),
  menu: P(<path d="M4 7h16M4 12h16M4 17h16" />),
  arrow: P(<path d="M5 12h14m-6-6 6 6-6 6" />),
  phone: P(<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />),
  star: P(<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" />),
  home: P(<><path d="m3 11 9-8 9 8" /><path d="M5 10v10h14V10" /></>),
  list: P(<><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></>),
  help: P(<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" /></>),
  truck: P(<><path d="M2 6h11v10H2zM13 9h4l3 3v4h-7" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="16.5" cy="17.5" r="1.8" /></>),
  wrench: P(<path d="M14.5 6.5a4 4 0 0 0 5 5L21 13l-8 8a2.1 2.1 0 0 1-3-3l8-8-1.5-1.5Z" />),
  sparkle: P(<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />),
  lock: P(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>),
}
export type IconName = keyof typeof Icon
export const catIcon = (slug: string): IconName => ({ plumbing: 'plumbing', electrical: 'electrical', carpentry: 'carpentry', 'appliance-repair': 'appliance', 'water-purifier': 'purifier' } as Record<string, IconName>)[slug] ?? 'wrench'
