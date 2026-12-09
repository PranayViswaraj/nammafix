import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
type Session = { user: { id: string; email?: string | null } }
import { isConfigured, supabase } from './supabase'
import type { Role } from './types'

interface AuthState { session: Session | null; roles: Role[]; profile: { full_name: string; phone: string | null; marketing_consent: boolean; public_id: string; date_of_birth: string | null; gender: string | null; auth_provider: string } | null; loading: boolean; refresh: () => Promise<void> }
const Ctx = createContext<AuthState>({ session: null, roles: [], profile: null, loading: true, refresh: async () => {} })
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [roles, setRoles] = useState<Role[]>([])
  const [profile, setProfile] = useState<AuthState['profile']>(null)
  const [loading, setLoading] = useState(true)

  async function load(s: Session | null) {
    if (!s) { setRoles([]); setProfile(null); return }
    // Roles come from the database (RLS-protected), never from client-editable metadata.
    const [r, p] = await Promise.all([
      supabase.from('user_roles').select('role').eq('user_id', s.user.id),
      supabase.from('profiles').select('full_name,phone,marketing_consent,public_id,date_of_birth,gender,auth_provider').eq('id', s.user.id).maybeSingle(),
    ])
    setRoles((r.data ?? []).map(x => x.role as Role))
    setProfile(p.data)
  }

  useEffect(() => {
    if (!isConfigured) { setLoading(false); return }
    supabase.auth.getSession().then(async ({ data }) => { setSession(data.session); await load(data.session); setLoading(false) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); setTimeout(() => { load(s) }, 0) })
    return () => sub.subscription.unsubscribe()
  }, [])

  return <Ctx.Provider value={{ session, roles, profile, loading, refresh: () => load(session) }}>{children}</Ctx.Provider>
}
