/**
 * What a guest was doing when they were asked to sign in, so it survives the
 * sign-in (and sign-up, email code or Google/Apple round trip) and they land
 * back on it instead of on Home with everything lost.
 */
export type PendingAction =
  | {
      kind: 'stay'
      propertyId: string
      roomTypeId: string
      roomName: string
      checkIn: string
      nights: number
      guests: number
      note: string
      total: number
      savedAt: number
    }
  | {
      kind: 'visit'
      propertyId: string
      title: string
      fee: number
      savedAt: number
    }

const KEY = 'pending-auth-action'
/** An abandoned sign-in should not reopen a booking hours later. */
const MAX_AGE_MS = 30 * 60 * 1000

type NewAction =
  | Omit<Extract<PendingAction, { kind: 'stay' }>, 'savedAt'>
  | Omit<Extract<PendingAction, { kind: 'visit' }>, 'savedAt'>

let cached: PendingAction | null | undefined

export function savePendingAction(action: NewAction) {
  cached = { ...action, savedAt: Date.now() } as PendingAction
  try {
    localStorage.setItem(KEY, JSON.stringify(cached))
  } catch {
    // Kept in memory for this tab even if storage fails.
  }
}

/** The saved action, if any and still fresh, without removing it. */
export function peekPendingAction(): PendingAction | null {
  if (cached === undefined) {
    try {
      const raw = localStorage.getItem(KEY)
      cached = raw ? (JSON.parse(raw) as PendingAction) : null
    } catch {
      cached = null
    }
  }
  if (cached && Date.now() - cached.savedAt > MAX_AGE_MS) {
    clearPendingAction()
    return null
  }
  return cached ?? null
}

export function clearPendingAction() {
  cached = null
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing to clean up if storage is unavailable.
  }
}

/** Removes and returns the saved action: it is resumed once. */
export function takePendingAction(): PendingAction | null {
  const action = peekPendingAction()
  if (action) clearPendingAction()
  return action
}

/** The listing page to reopen for a saved action, with the guest's choices filled in. */
export function pendingActionPath(action: PendingAction): string {
  if (action.kind === 'visit') return `/property/${action.propertyId}?action=book`
  const q = new URLSearchParams({
    checkIn: action.checkIn,
    nights: String(action.nights),
    guests: String(action.guests),
    room: action.roomTypeId,
  })
  if (action.note) q.set('note', action.note)
  return `/property/${action.propertyId}?${q.toString()}`
}

/**
 * Where a home seeker goes once signed in: Home, then straight on to the
 * listing they were booking, when there is one. Home stays underneath so Back
 * from the listing lands somewhere sensible.
 */
export function routeSignedInSeeker(navigate: (to: string, opts?: { replace?: boolean }) => void) {
  const action = takePendingAction()
  navigate('/user', { replace: true })
  if (action) navigate(pendingActionPath(action))
}
