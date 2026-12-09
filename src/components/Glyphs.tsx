import type { ReactNode } from 'react'

/** Original flat glyphs (64x64) used to give every service and feature its own picture. Decorative only. */
const I = '#1f1b4d', V = '#6a58f0', V2 = '#a99bff', M = '#3ec9a7', S = '#ffc857', C = '#ff8a7a', K = '#7cc4ff', W = '#fff', B = '#b77d45'
export const GLYPHS: Record<string, ReactNode> = {
  tap: <><rect x="10" y="20" width="30" height="10" rx="5" fill={V} /><rect x="30" y="10" width="10" height="14" rx="3" fill={I} /><rect x="20" y="8" width="22" height="6" rx="3" fill={I} /><rect x="10" y="26" width="8" height="12" rx="3" fill={V} /><path d="M14 46c-4 6-5 8-5 11a5 5 0 0 0 10 0c0-3-1-5-5-11z" fill={K} /></>,
  pipe: <><path d="M8 24h26a10 10 0 0 1 10 10v22H32V36a2 2 0 0 0-2-2H8z" fill={V} /><rect x="4" y="20" width="8" height="18" rx="3" fill={I} /><rect x="28" y="52" width="20" height="8" rx="3" fill={I} /><circle cx="52" cy="22" r="4" fill={K} /><circle cx="46" cy="12" r="3" fill={K} /></>,
  shower: <><path d="M14 52V22a14 14 0 0 1 28 0" stroke={I} strokeWidth="5" fill="none" strokeLinecap="round" /><rect x="30" y="20" width="26" height="10" rx="5" fill={V} /><path d="M36 36v6M43 36v10M50 36v6" stroke={K} strokeWidth="3" strokeLinecap="round" /></>,
  drain: <><ellipse cx="32" cy="38" rx="24" ry="12" fill={V2} /><ellipse cx="32" cy="36" rx="19" ry="8" fill={I} /><path d="M20 36h24M26 32v8M32 31v10M38 32v8" stroke={V2} strokeWidth="2" /><path d="M32 8c-5 8-7 12-7 15a7 7 0 0 0 14 0c0-3-2-7-7-15z" fill={K} /></>,
  pump: <><rect x="8" y="26" width="34" height="24" rx="8" fill={V} /><circle cx="25" cy="38" r="8" fill={W} /><path d="M25 32l4 6-4 6-4-6z" fill={I} /><rect x="42" y="30" width="14" height="8" fill={I} /><rect x="50" y="14" width="8" height="24" rx="3" fill={I} /><path d="M54 8c-3 4-4 5-4 7a4 4 0 0 0 8 0c0-2-1-3-4-7z" fill={K} /></>,
  fan: <><circle cx="32" cy="32" r="6" fill={I} /><path d="M32 26c-4-12-14-14-18-8s6 12 18 8zM38 32c12-4 14-14 8-18s-12 6-8 18zM32 38c4 12 14 14 18 8s-6-12-18-8zM26 32c-12 4-14 14-8 18s12-6 8-18z" fill={V} opacity=".9" /><circle cx="32" cy="32" r="3" fill={S} /></>,
  socket: <><rect x="10" y="10" width="44" height="44" rx="12" fill={V} /><circle cx="24" cy="28" r="4" fill={I} /><circle cx="40" cy="28" r="4" fill={I} /><rect x="26" y="38" width="12" height="5" rx="2.5" fill={I} /><path d="M32 4v6" stroke={S} strokeWidth="4" strokeLinecap="round" /></>,
  bulb: <><circle cx="32" cy="28" r="22" fill={S} opacity=".3" /><path d="M32 8a15 15 0 0 0-8 28v8h16v-8A15 15 0 0 0 32 8z" fill={S} /><rect x="24" y="46" width="16" height="5" rx="2.5" fill={I} /><rect x="27" y="53" width="10" height="5" rx="2.5" fill={I} /><path d="M35 14l-6 11h6l-3 10 9-13h-6z" fill={W} /></>,
  wire: <><path d="M6 44c14-22 24 10 38-10 6-8 10-6 14-12" stroke={C} strokeWidth="6" fill="none" strokeLinecap="round" /><circle cx="58" cy="22" r="5" fill={C} /><path d="M6 52c16-14 28 6 52-8" stroke={I} strokeWidth="6" fill="none" strokeLinecap="round" opacity=".85" /></>,
  bolt: <><circle cx="32" cy="32" r="26" fill={V2} opacity=".4" /><path d="M36 6L16 36h14l-4 22 22-32H34z" fill={S} stroke={I} strokeWidth="2.5" strokeLinejoin="round" /></>,
  door: <><rect x="14" y="6" width="36" height="52" rx="4" fill={B} /><rect x="20" y="12" width="24" height="18" rx="2" fill="#d9a066" /><rect x="20" y="34" width="24" height="18" rx="2" fill="#d9a066" /><circle cx="43" cy="33" r="3" fill={I} /></>,
  lock: <><path d="M20 28v-6a12 12 0 0 1 24 0v6" stroke={I} strokeWidth="6" fill="none" /><rect x="12" y="28" width="40" height="28" rx="7" fill={V} /><circle cx="32" cy="42" r="5" fill={W} /><rect x="30" y="44" width="4" height="8" rx="2" fill={W} /></>,
  chair: <><rect x="16" y="6" width="26" height="30" rx="5" fill={B} /><rect x="12" y="34" width="38" height="8" rx="3" fill="#d9a066" /><rect x="14" y="42" width="6" height="16" rx="2" fill={B} /><rect x="42" y="42" width="6" height="16" rx="2" fill={B} /></>,
  hinge: <><rect x="8" y="14" width="22" height="36" rx="4" fill={V} /><rect x="34" y="14" width="22" height="36" rx="4" fill={V2} /><circle cx="32" cy="22" r="4" fill={I} /><circle cx="32" cy="42" r="4" fill={I} /><circle cx="18" cy="32" r="2.5" fill={W} /><circle cx="46" cy="32" r="2.5" fill={W} /></>,
  washer: <><rect x="10" y="6" width="44" height="52" rx="9" fill={V} /><rect x="10" y="6" width="44" height="12" rx="9" fill={V2} /><circle cx="19" cy="12" r="2.5" fill={I} /><circle cx="32" cy="38" r="15" fill={I} /><circle cx="32" cy="38" r="11" fill={K} /><path d="M24 39c4-5 6 3 10-1s4 3 7-1" stroke={W} strokeWidth="2" fill="none" /></>,
  fridge: <><rect x="14" y="4" width="36" height="56" rx="7" fill={K} /><rect x="14" y="24" width="36" height="3" fill={I} opacity=".4" /><rect x="40" y="10" width="4" height="10" rx="2" fill={I} /><rect x="40" y="32" width="4" height="14" rx="2" fill={I} /><path d="M22 14l4 4M26 14l-4 4" stroke={W} strokeWidth="2" /></>,
  geyser: <><rect x="14" y="4" width="36" height="44" rx="14" fill={C} /><rect x="22" y="16" width="20" height="10" rx="4" fill={W} opacity=".9" /><circle cx="32" cy="36" r="4" fill={I} /><rect x="22" y="48" width="6" height="10" fill={I} /><rect x="36" y="48" width="6" height="10" fill={I} /></>,
  plug: <><path d="M22 6v14M42 6v14" stroke={I} strokeWidth="6" strokeLinecap="round" /><rect x="14" y="18" width="36" height="22" rx="9" fill={M} /><path d="M32 40v8c0 8 10 6 14 10" stroke={I} strokeWidth="5" fill="none" strokeLinecap="round" /></>,
  purifier: <><rect x="14" y="6" width="36" height="46" rx="10" fill={M} /><rect x="20" y="30" width="24" height="14" rx="5" fill={W} opacity=".9" /><path d="M32 33c-3 4-4 6-4 8a4 4 0 0 0 8 0c0-2-1-4-4-8z" fill={K} /><rect x="27" y="52" width="10" height="6" rx="2" fill={I} /><circle cx="32" cy="17" r="3" fill={W} /></>,
  filter: <><rect x="20" y="6" width="24" height="52" rx="9" fill={V2} /><path d="M20 20h24M20 30h24M20 40h24" stroke={V} strokeWidth="3" /><circle cx="32" cy="48" r="4" fill={W} /><circle cx="50" cy="16" r="4" fill={K} /><circle cx="10" cy="40" r="3" fill={K} /></>,
  drop: <><path d="M32 6C20 22 14 30 14 40a18 18 0 0 0 36 0c0-10-6-18-18-34z" fill={K} /><path d="M24 40a8 8 0 0 0 8 8" stroke={W} strokeWidth="3" fill="none" strokeLinecap="round" /></>,
  wrench: <><path d="M44 6a14 14 0 0 0-12 20L8 50a5 5 0 0 0 7 7l24-24a14 14 0 0 0 20-12l-9 8-8-2-2-8 8-9z" fill={V} /><circle cx="14" cy="52" r="3" fill={W} /></>,
  toolbox: <><rect x="6" y="22" width="52" height="34" rx="7" fill={C} /><rect x="22" y="12" width="20" height="12" rx="4" fill="none" stroke={I} strokeWidth="4" /><rect x="6" y="34" width="52" height="4" fill={I} opacity=".3" /><rect x="27" y="32" width="10" height="8" rx="2" fill={S} /></>,
  shield: <><path d="M32 4l22 8v18c0 14-9 24-22 30C19 54 10 44 10 30V12z" fill={V} /><path d="M22 32l8 8 14-16" stroke={W} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>,
  receipt: <><path d="M12 4h40v52l-7-5-6 5-7-5-7 5-6-5-7 5z" fill={W} stroke={I} strokeWidth="3" strokeLinejoin="round" /><path d="M20 16h24M20 26h24M20 36h14" stroke={V} strokeWidth="4" strokeLinecap="round" /><circle cx="46" cy="38" r="6" fill={M} /><path d="M43 38l2 2 4-4" stroke={W} strokeWidth="2" fill="none" /></>,
  code: <><rect x="6" y="14" width="52" height="36" rx="9" fill={I} /><g fill={W}><rect x="12" y="22" width="8" height="20" rx="3" /><rect x="23" y="22" width="8" height="20" rx="3" /><rect x="34" y="22" width="8" height="20" rx="3" /><rect x="45" y="22" width="8" height="20" rx="3" /></g><circle cx="16" cy="32" r="2" fill={V} /><circle cx="27" cy="32" r="2" fill={V} /><circle cx="38" cy="32" r="2" fill={V} /><circle cx="49" cy="32" r="2" fill={V} /></>,
  calendar: <><rect x="6" y="10" width="52" height="48" rx="9" fill={W} stroke={I} strokeWidth="3" /><rect x="6" y="10" width="52" height="14" rx="9" fill={V} /><path d="M18 4v10M46 4v10" stroke={I} strokeWidth="4" strokeLinecap="round" /><g fill={V2}><rect x="14" y="30" width="8" height="8" rx="2" /><rect x="28" y="30" width="8" height="8" rx="2" /><rect x="42" y="30" width="8" height="8" rx="2" /><rect x="14" y="43" width="8" height="8" rx="2" /></g><rect x="28" y="43" width="8" height="8" rx="2" fill={M} /></>,
  home: <><path d="M6 30L32 8l26 22" stroke={I} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" /><rect x="12" y="28" width="40" height="28" rx="4" fill={V2} /><rect x="26" y="38" width="12" height="18" rx="3" fill={V} /></>,
  phone: <><rect x="16" y="4" width="32" height="56" rx="8" fill={I} /><rect x="20" y="12" width="24" height="38" rx="3" fill={V2} /><circle cx="32" cy="55" r="2" fill={W} /><path d="M25 22h14M25 29h14M25 36h9" stroke={W} strokeWidth="3" strokeLinecap="round" /></>,
  user: <><circle cx="32" cy="20" r="12" fill={V} /><path d="M8 58c0-14 10-20 24-20s24 6 24 20z" fill={V2} /><path d="M24 22l5 5 10-10" stroke={W} strokeWidth="3" fill="none" strokeLinecap="round" /></>,
  rupee: <><circle cx="32" cy="32" r="26" fill={S} /><path d="M20 20h24M20 28h24M22 28h8a8 8 0 0 0 0-8M24 28l14 16" stroke={I} strokeWidth="4" fill="none" strokeLinecap="round" /></>,
  chat: <><path d="M8 12a8 8 0 0 1 8-8h32a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H28l-12 12V42a8 8 0 0 1-8-8z" fill={V} /><circle cx="22" cy="23" r="3" fill={W} /><circle cx="32" cy="23" r="3" fill={W} /><circle cx="42" cy="23" r="3" fill={W} /></>,
}
const TONES: Record<string, string> = { v: '#ece8ff', m: '#dcf6ee', s: '#fff4d6', k: '#e3f1ff', c: '#ffe5e0', b: '#fbe9d6' }
const ITEM: Record<string, [string, string]> = {
  'Tap repair': ['tap', 'k'], 'Pipe leakage': ['pipe', 'v'], 'Bathroom fittings': ['shower', 'k'], 'Drainage blockage': ['drain', 'v'], 'Water motor repair': ['pump', 'm'],
  'Fan installation': ['fan', 'v'], 'Switchboard repair': ['socket', 's'], 'Light installation': ['bulb', 's'], 'Wiring inspection': ['wire', 'c'], 'Fault diagnosis': ['bolt', 'v'],
  'Door repair': ['door', 'b'], 'Lock installation': ['lock', 'v'], 'Furniture repair': ['chair', 'b'], 'Cupboard hinges': ['hinge', 'b'],
  'Washing machine': ['washer', 'v'], 'Refrigerator': ['fridge', 'k'], 'Geyser': ['geyser', 'c'], 'Other appliances': ['plug', 'm'],
  'General servicing': ['wrench', 'm'], 'Filter replacement': ['filter', 'v'], 'Water leakage': ['drop', 'k'], 'Installation': ['purifier', 'm'], 'Repair': ['toolbox', 'c'],
}
export function glyphFor(name: string) { return ITEM[name] ?? ['toolbox', 'v'] }

export function Glyph({ name, size = 64, className = '' }: { name: string; size?: number; className?: string }) {
  return <svg className={`glyph ${className}`} width={size} height={size} style={{ width: `${size}px`, height: `${size}px` }} viewBox="0 0 64 64" aria-hidden="true" focusable="false">{GLYPHS[name] ?? GLYPHS.toolbox}</svg>
}
/** Picture tile for one specific service, with its own glyph and tint. */
export function ItemArt({ name }: { name: string }) {
  const [g, t] = glyphFor(name)
  return <div className="itemart" style={{ background: TONES[t] }}><Glyph name={g} size={92} className="gfloat" /></div>
}
