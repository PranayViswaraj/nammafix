import { isConfigured, supabase } from './supabase'
import { useAsync } from './hooks'

export interface PublicStats { localities_open: number; localities_total: number; services_live: number; categories_live: number; technicians_active: number }
export interface Locality { id: string; locality: string; enabled: boolean }

// The 10 localities seeded for Chennai. Used only as the placeholder layout when the backend is not connected
// (all shown as NOT open). Real status always comes from the database.
export const PLANNED_LOCALITIES = ['Adyar', 'Anna Nagar', 'Guindy', 'Kodambakkam', 'Mylapore', 'Porur', 'Sholinganallur', 'T. Nagar', 'Tambaram', 'Velachery']

/** Real, aggregate figures from the database. `live` is false when the backend isn't connected (then nothing is claimed). */
export function usePublicStats() {
  return useAsync(async () => {
    if (!isConfigured) return { live: false, stats: null as PublicStats | null, coverage: PLANNED_LOCALITIES.map((l, i) => ({ id: String(i), locality: l, enabled: false })) as Locality[] }
    try {
      const [s, c] = await Promise.all([supabase.rpc('public_stats'), supabase.rpc('public_coverage')])
      if (s.error || c.error) throw new Error('unavailable')
      return { live: true, stats: s.data as PublicStats, coverage: (c.data ?? []) as Locality[] }
    } catch {
      return { live: false, stats: null as PublicStats | null, coverage: PLANNED_LOCALITIES.map((l, i) => ({ id: String(i), locality: l, enabled: false })) as Locality[] }
    }
  })
}
