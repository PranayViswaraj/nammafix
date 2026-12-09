/** Original flat illustrations for each service category (no stock photos, no licensing issues). Decorative. */
const C = { ink: '#1f1b4d', v: '#6a58f0', v2: '#a99bff', mint: '#3ec9a7', sun: '#ffc857', coral: '#ff8a7a', sky: '#7cc4ff', white: '#fff' }

function Plumbing() {
  return <g>
    <rect x="0" y="86" width="200" height="14" fill={C.ink} opacity=".08" />
    <path d="M30 42h72a14 14 0 0 1 14 14v8h-22v-6a2 2 0 0 0-2-2H30z" fill={C.v} />
    <rect x="22" y="36" width="14" height="28" rx="4" fill={C.ink} />
    <rect x="94" y="28" width="26" height="12" rx="4" fill={C.ink} />
    <path d="M107 28v-8h-10" stroke={C.ink} strokeWidth="6" strokeLinecap="round" fill="none" />
    <path d="M105 72c-7 10-10 16-10 21a10 10 0 0 0 20 0c0-5-3-11-10-21z" fill={C.sky} />
    <path d="M150 50h24a8 8 0 0 1 8 8v28h-12V62h-20z" fill={C.mint} />
    <circle cx="170" cy="30" r="4" fill={C.sky} /><circle cx="158" cy="22" r="3" fill={C.sky} opacity=".7" />
  </g>
}
function Electrical() {
  return <g>
    <circle cx="100" cy="50" r="34" fill={C.sun} opacity=".35" />
    <path d="M100 18a22 22 0 0 0-13 40v10h26V58a22 22 0 0 0-13-40z" fill={C.sun} />
    <rect x="88" y="68" width="24" height="6" rx="3" fill={C.ink} /><rect x="91" y="77" width="18" height="6" rx="3" fill={C.ink} />
    <path d="M104 26l-10 18h9l-4 16 14-22h-9z" fill={C.white} />
    <rect x="28" y="52" width="38" height="38" rx="9" fill={C.v} /><circle cx="40" cy="68" r="4" fill={C.ink} /><circle cx="54" cy="68" r="4" fill={C.ink} /><rect x="39" y="76" width="16" height="4" rx="2" fill={C.ink} />
    <path d="M140 80c10-18 24-6 32-22" stroke={C.coral} strokeWidth="6" strokeLinecap="round" fill="none" /><circle cx="172" cy="56" r="6" fill={C.coral} />
  </g>
}
function Carpentry() {
  return <g>
    <rect x="22" y="74" width="156" height="16" rx="4" fill="#d9a066" /><rect x="22" y="74" width="156" height="5" rx="2" fill="#e9b97f" />
    <path d="M34 82h30M92 84h40" stroke="#b77d45" strokeWidth="2" strokeLinecap="round" />
    <rect x="94" y="22" width="14" height="52" rx="5" transform="rotate(28 101 48)" fill="#b77d45" />
    <path d="M70 18h42a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6H70z" transform="rotate(28 94 29)" fill={C.v} />
    <path d="M134 40l30 14-6 12-30-14z" fill={C.mint} /><path d="M137 46l5 2M144 50l5 2M151 54l5 2" stroke={C.ink} strokeWidth="2" strokeLinecap="round" />
  </g>
}
function Appliance() {
  return <g>
    <rect x="56" y="12" width="88" height="82" rx="12" fill={C.v} /><rect x="56" y="12" width="88" height="20" rx="12" fill={C.v2} />
    <circle cx="72" cy="22" r="4" fill={C.ink} /><rect x="104" y="19" width="30" height="6" rx="3" fill={C.ink} opacity=".6" />
    <circle cx="100" cy="62" r="26" fill={C.ink} /><circle cx="100" cy="62" r="20" fill={C.sky} />
    <path d="M84 64c6-8 10 6 16-2s10 6 16-2" stroke={C.white} strokeWidth="3" strokeLinecap="round" fill="none" />
    <circle cx="28" cy="70" r="10" fill={C.mint} opacity=".7" /><circle cx="172" cy="40" r="8" fill={C.sun} opacity=".8" />
  </g>
}
function Purifier() {
  return <g>
    <rect x="62" y="14" width="76" height="76" rx="16" fill={C.mint} /><rect x="62" y="14" width="76" height="24" rx="16" fill="#7fe0c6" />
    <rect x="74" y="48" width="52" height="30" rx="8" fill={C.white} opacity=".9" />
    <path d="M100 52c-6 8-8 12-8 16a8 8 0 0 0 16 0c0-4-2-8-8-16z" fill={C.sky} />
    <rect x="92" y="80" width="16" height="10" rx="3" fill={C.ink} />
    <circle cx="30" cy="40" r="6" fill={C.sky} /><circle cx="168" cy="64" r="8" fill={C.sky} opacity=".7" /><circle cx="160" cy="28" r="4" fill={C.v2} />
  </g>
}
const ART: Record<string, () => React.JSX.Element> = { plumbing: Plumbing, electrical: Electrical, carpentry: Carpentry, 'appliance-repair': Appliance, 'water-purifier': Purifier }
const BG: Record<string, string> = { plumbing: '#e6f1ff', electrical: '#fff4d6', carpentry: '#fbe9d6', 'appliance-repair': '#ece8ff', 'water-purifier': '#dcf6ee' }

export function CatArt({ slug, className = '' }: { slug: string; className?: string }) {
  const A = ART[slug] ?? Plumbing
  return <svg className={`catart ${className}`} viewBox="0 0 200 100" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice"><rect width="200" height="100" fill={BG[slug] ?? '#eee'} /><A /></svg>
}
