import { useCallback, useEffect, useState } from 'react'
import { countOpenOwnerQuestions, onOwnerQuestionsChanged } from '@/lib/listingQuestions'

/** How often the badge checks for new questions while the page is visible. */
const POLL_MS = 60_000

/**
 * Unanswered visitor questions on the agent's listings, for the Bookings
 * badge. Refreshes on mount, when the tab comes back into view, every minute
 * while it is visible, and after the agent answers a question. Fails soft to 0.
 */
export function useOpenQuestionCount(ownerId: string | undefined, enabled: boolean) {
  const [count, setCount] = useState(0)

  const refresh = useCallback(async () => {
    if (!ownerId || !enabled) { setCount(0); return }
    try {
      setCount(await countOpenOwnerQuestions(ownerId))
    } catch {
      setCount(0)
    }
  }, [ownerId, enabled])

  useEffect(() => {
    refresh()
    const unsubscribe = onOwnerQuestionsChanged(refresh)
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(onVisible, POLL_MS)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [refresh])

  return count
}
