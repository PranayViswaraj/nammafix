import { useId } from 'react'

/** NammaFix mark: a roof over an "N" (home + our neighbourhood), in a gradient tile. */
export function LogoMark({ size = 36 }: { size?: number }) {
  const id = useId()
  return <svg className="lmark" width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="NammaFix">
    <defs>
      <linearGradient id={`${id}g`} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse"><stop stopColor="#a99bff" /><stop offset="1" stopColor="#5b49e0" /></linearGradient>
      <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".35" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /></linearGradient>
    </defs>
    <rect width="40" height="40" rx="11" fill={`url(#${id}g)`} />
    <rect width="40" height="40" rx="11" fill={`url(#${id}s)`} />
    <path className="roof" d="M8 16.5 20 7l12 9.5" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    <path className="nn" d="M13.5 32V19.5L26.5 32V19.5" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle className="spark" cx="26.5" cy="19.5" r="1.7" fill="#fff" />
  </svg>
}

export function Logo() {
  return <><LogoMark /><b>Namma<span>Fix</span></b></>
}
