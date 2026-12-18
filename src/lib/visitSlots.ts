/**
 * Site-visit time slots. A visit is booked for a day and a part of the day,
 * stored as the slot's start time in reservations.reservation_time, and the
 * agent agrees the exact hour in chat.
 */
export type VisitSlotKey = 'morning' | 'afternoon' | 'evening'

export const VISIT_SLOTS: { key: VisitSlotKey; start: string; end: string }[] = [
  { key: 'morning', start: '08:00', end: '12:00' },
  { key: 'afternoon', start: '12:00', end: '16:00' },
  { key: 'evening', start: '16:00', end: '18:00' },
]

/** The slot a stored time ("08:00:00") starts, if it is one of ours. */
export function slotForTime(time: string | null | undefined) {
  if (!time) return null
  const hhmm = String(time).slice(0, 5)
  return VISIT_SLOTS.find((s) => s.start === hhmm) ?? null
}

/** "08:00–12:00" for a slot. */
export const slotRange = (slot: { start: string; end: string }) => `${slot.start}–${slot.end}`

/** Local calendar day as YYYY-MM-DD (not toISOString, which shifts to UTC). */
export function isoDay(d: Date) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * The days a visit can be booked for: from tomorrow, so the agent has time to
 * see the request, for `count` days.
 */
export function visitDays(count = 7, from = new Date()): Date[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1 + i)
    return d
  })
}

/** A booked visit's current day and slot, to pre-fill "suggest another time". */
export function choiceFromReservation(reservation: any): { date: string; slot: VisitSlotKey } | null {
  const slot = slotForTime(reservation?.reservation_time)
  if (!slot || !reservation?.reservation_date) return null
  return { date: String(reservation.reservation_date).slice(0, 10), slot: slot.key }
}
