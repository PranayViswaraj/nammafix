import { toast } from './Extras2'
import { useState, type ReactNode } from 'react'
import { friendlyError } from '../lib/supabase'
import type { BookingStatus } from '../lib/types'

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'ok' | 'info'; children: ReactNode }) {
  return <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>
}
export function Loading({ error }: { error?: string | null }) { return error ? <Alert>{error}</Alert> : <div className="skel" role="status" aria-label="Loading"><i /><i /><i /></div> }

const STATUS: Record<BookingStatus, [string, string]> = {
  PENDING_ASSIGNMENT: ['Finding technician', 'yellow'], ASSIGNED: ['Technician assigned', 'blue'], ARRIVED: ['Technician arrived', 'blue'],
  ESTIMATE_PENDING: ['Estimate awaiting approval', 'yellow'], ESTIMATE_APPROVED: ['Estimate approved', 'green'], IN_PROGRESS: ['Work in progress', 'blue'],
  COMPLETED: ['Completed', 'green'], CANCELLED: ['Cancelled', 'red'],
}
export const StatusBadge = ({ status }: { status: BookingStatus }) => <span className={`badge ${STATUS[status][1]}`}>{STATUS[status][0]}</span>

/** Runs an async action with busy/error/success state. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  async function run<T>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> {
    setBusy(true); setError(null); setDone(null)
    try { const r = await fn(); if (okMsg) { setDone(okMsg); toast(okMsg) } return r }
    catch (e) { setError(friendlyError(e)); return undefined }
    finally { setBusy(false) }
  }
  const msg = <>{error && <Alert>{error}</Alert>}</>
  return { busy, error, done, run, msg }
}
