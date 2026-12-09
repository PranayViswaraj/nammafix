export type Role = 'CUSTOMER' | 'TECHNICIAN' | 'ADMIN'
export type BookingStatus = 'PENDING_ASSIGNMENT' | 'ASSIGNED' | 'ARRIVED' | 'ESTIMATE_PENDING' | 'ESTIMATE_APPROVED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'
export interface Category { id: string; slug: string; name: string; description: string | null; sort_order: number; active: boolean }
export interface Service { id: string; category_id: string; slug: string; name: string; description: string | null; booking_type: 'FIXED_PRICE' | 'INSPECTION'; price: number | null; inspection_fee: number | null; duration_minutes: number; active: boolean; includes?: string[]; excludes?: string[]; prep_notes?: string[]; warranty_note?: string | null }
export interface Area { id: string; city_id: string; locality: string; pincode: string | null; enabled: boolean }
export interface Address { id: string; label: string; line1: string; line2: string | null; landmark: string | null; area_id: string; pincode: string | null; is_default: boolean; service_areas?: { locality: string; enabled: boolean } }
export interface Booking {
  id: string; reference: string; status: BookingStatus; booking_type: 'FIXED_PRICE' | 'INSPECTION'; scheduled_start: string; description: string | null
  quoted_price: number; final_amount: number | null; technician_id: string | null; customer_id: string; address_snapshot: Record<string, string | null>
  photo_paths: string[]; created_at: string; reschedule_count?: number; services?: { name: string }
  customer?: { full_name: string; phone: string | null } | null; technician?: { full_name: string } | null
}
export interface Estimate { id: string; version: number; status: string; labour: number; materials: number; additional: number; tax: number; total: number; valid_until: string; notes: string | null; created_at: string }
