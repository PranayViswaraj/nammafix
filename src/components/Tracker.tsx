import { Icon, type IconName } from './icons'
import type { BookingStatus } from '../lib/types'

const FLOW_FIXED: [string, IconName, BookingStatus[]][] = [
  ['Booked', 'check', ['PENDING_ASSIGNMENT']], ['Assigned', 'userCheck', ['ASSIGNED']], ['Arrived', 'truck', ['ARRIVED']], ['In progress', 'wrench', ['IN_PROGRESS']], ['Completed', 'sparkle', ['COMPLETED']]]
const FLOW_INSP: [string, IconName, BookingStatus[]][] = [
  ['Booked', 'check', ['PENDING_ASSIGNMENT']], ['Assigned', 'userCheck', ['ASSIGNED']], ['Arrived', 'truck', ['ARRIVED']], ['Estimate', 'file', ['ESTIMATE_PENDING', 'ESTIMATE_APPROVED']], ['In progress', 'wrench', ['IN_PROGRESS']], ['Completed', 'sparkle', ['COMPLETED']]]

/** Visual progress for a booking, driven by real status. */
export function Tracker({ status, type }: { status: BookingStatus; type: 'FIXED_PRICE' | 'INSPECTION' }) {
  const flow = type === 'FIXED_PRICE' ? FLOW_FIXED : FLOW_INSP
  const idx = flow.findIndex(f => f[2].includes(status))
  const cancelled = status === 'CANCELLED'
  return <div className={`tracker ${cancelled ? 'cancelled' : ''}`} role="list" aria-label="Booking progress">
    {flow.map(([label, ic], i) => { const I = Icon[ic]; const state = cancelled ? '' : status === 'COMPLETED' || i < idx ? 'done' : i === idx ? 'now' : ''
      return <div role="listitem" key={label} className={`t ${state}`}><i>{state === 'done' ? <Icon.check /> : <I />}</i>{label}</div> })}</div>
}
