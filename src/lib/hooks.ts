import { useCallback, useEffect, useState } from 'react'
import { friendlyError } from './supabase'

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(() => {
    setLoading(true)
    fn().then(d => { setData(d); setError(null) }).catch(e => setError(friendlyError(e))).finally(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { run() }, [run])
  return { data, error, loading, reload: run }
}

const SITE = (import.meta.env.VITE_SITE_URL as string | undefined) ?? ''
/** Per-page title, description, canonical, and optional JSON-LD (client-side; see docs for pre-render caveat). */
export function usePageMeta(title: string, description: string, jsonLd?: object) {
  useEffect(() => {
    document.title = title.includes('NammaFix') ? title : `${title} | NammaFix`
    let m = document.querySelector('meta[name="description"]')
    if (!m) { m = document.createElement('meta'); m.setAttribute('name', 'description'); document.head.appendChild(m) }
    m.setAttribute('content', description)
    let c = document.querySelector('link[rel="canonical"]')
    if (!c) { c = document.createElement('link'); c.setAttribute('rel', 'canonical'); document.head.appendChild(c) }
    if (SITE) c.setAttribute('href', SITE + window.location.pathname)
    const old = document.getElementById('ld-json'); old?.remove()
    if (jsonLd) { const s = document.createElement('script'); s.id = 'ld-json'; s.type = 'application/ld+json'; s.text = JSON.stringify(jsonLd); document.head.appendChild(s) }
  }, [title, description, jsonLd])
}

export const inr = (n: number | null | undefined) => (n == null ? '—' : '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 }))
export const fmtDate = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }) : '—')
