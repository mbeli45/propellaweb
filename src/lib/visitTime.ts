import { supabase } from '@/lib/supabase'

/**
 * Agreeing a site visit's time. The visitor proposes a day and slot when
 * booking; the agent confirms it or suggests another; the visitor accepts.
 * Backed by reservations.visit_confirmed_at / visit_proposed_by and the
 * confirm_visit_time / propose_visit_time functions (migration
 * 20261215090000_visit_time_confirmation).
 */
export type VisitTimeState =
  /** Both sides agree the day and slot. */
  | 'agreed'
  /** The visitor proposed it (at booking, or later); the agent has to confirm. */
  | 'awaitingAgent'
  /** The agent suggested another time; the visitor has to accept. */
  | 'awaitingVisitor'

/** Null for visits that are closed (completed, cancelled): nothing to agree. */
export function visitTimeState(reservation: any): VisitTimeState | null {
  if (!reservation || !['pending', 'confirmed'].includes(reservation.status)) return null
  if (reservation.visit_confirmed_at) return 'agreed'
  return reservation.visit_proposed_by === 'agent' ? 'awaitingVisitor' : 'awaitingAgent'
}

export async function confirmVisitTime(reservationId: string) {
  const { error } = await supabase.rpc('confirm_visit_time' as never, { p_reservation_id: reservationId } as never)
  if (error) throw error
}

/** `time` is the slot start, "08:00", "12:00" or "16:00". */
export async function proposeVisitTime(reservationId: string, date: string, time: string) {
  const { error } = await supabase.rpc(
    'propose_visit_time' as never,
    { p_reservation_id: reservationId, p_date: date, p_time: time } as never,
  )
  if (error) throw error
}
