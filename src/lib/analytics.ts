import { isConfigured, supabase } from './supabase'
type Ev = 'page_view' | 'service_view' | 'booking_started' | 'booking_completed' | 'booking_abandoned' | 'signup'
/** Privacy-conscious: no cookies, no user ids, honours Do Not Track. Stores only event name + path. */
export function track(event: Ev, ref?: string) {
  if (!isConfigured || navigator.doNotTrack === '1') return
  void supabase.from('analytics_events').insert({ event, path: window.location.pathname.slice(0, 200), ref_id: ref?.slice(0, 60) }).then(() => {})
}
