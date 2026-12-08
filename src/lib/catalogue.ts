import { isConfigured, supabase } from './supabase'
import { inr, useAsync } from './hooks'
import type { Area, Category, Service } from './types'

export function useCatalogue() {
  return useAsync(async () => {
    const empty = { categories: [] as Category[], services: [] as Service[], areas: [] as Area[] }
    if (!isConfigured) return empty // preview mode: nothing is claimed as live
    try {
      const [c, s, a] = await Promise.all([
        supabase.from('service_categories').select('*').eq('active', true).order('sort_order'),
        supabase.from('services').select('*').eq('active', true).order('name'),
        supabase.from('service_areas').select('*').eq('enabled', true).order('locality'),
      ])
      return { categories: (c.data ?? []) as Category[], services: (s.data ?? []) as Service[], areas: (a.data ?? []) as Area[] }
    } catch { return empty }
  })
}
export const priceLabel = (s: Service) => s.booking_type === 'FIXED_PRICE' ? `${inr(s.price)} fixed price` : `Inspection ${inr(s.inspection_fee)} · quote after visit`
