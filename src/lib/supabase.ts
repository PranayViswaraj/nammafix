import { createClient } from '@supabase/supabase-js'
import { API_URL, api } from './api'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** The app talks to the FastAPI backend when VITE_API_URL is set; otherwise to Supabase directly (if configured). */
export const usingApi = Boolean(API_URL)
export const isConfigured = usingApi || Boolean(url && key)
// Placeholder values keep the app renderable (and show a clear banner) when env vars are missing.
const direct = createClient(url || 'http://localhost:54321', key || 'missing-anon-key')
// The API client mirrors the part of the Supabase client the pages use.
export const supabase = (usingApi ? api : direct) as unknown as typeof direct

/** Turn database/API errors into short, safe, human messages. */
export function friendlyError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e)
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Network problem. Please check your connection and try again.'
  if (/row-level security|permission denied/i.test(m)) return 'You do not have permission to do that.'
  if (/duplicate key/i.test(m)) return 'This record already exists.'
  if (/JWT|not authenticated/i.test(m)) return 'Please log in again.'
  return m.length > 200 ? 'Something went wrong. Please try again.' : m
}

export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(friendlyError(error))
  return data as T
}
