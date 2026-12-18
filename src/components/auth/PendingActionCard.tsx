import { useState } from 'react'
import { CalendarDays, X } from 'lucide-react'
import { useLanguage } from '@/contexts/I18nContext'
import { type PendingAction, clearPendingAction, peekPendingAction } from '@/lib/pendingAction'
import { addDays, formatStayRange } from '@/lib/stays'
import { formatFcfa } from '@/components/stays/StayUI'
import './PendingActionCard.css'

/** Reads the booking a guest left to sign in, if any. */
export function usePendingAction() {
  const [action, setAction] = useState<PendingAction | null>(() => peekPendingAction())
  const discard = () => {
    clearPendingAction()
    setAction(null)
  }
  return { action, discard }
}

/**
 * Top of the sign-in and sign-up pages: what the guest is signing in for, and
 * that their choice is kept. The × drops it, for someone who changed their mind.
 */
export default function PendingActionCard({ action, onDiscard }: { action: PendingAction | null; onDiscard: () => void }) {
  const { t, currentLanguage } = useLanguage()
  if (!action) return null

  const locale = currentLanguage === 'fr' ? 'fr-FR' : 'en-GB'
  const text =
    action.kind === 'stay'
      ? t('pendingAction.stay', {
          room: action.roomName,
          dates: formatStayRange(action.checkIn, addDays(action.checkIn, action.nights), locale),
          total: formatFcfa(action.total),
        })
      : t('pendingAction.visit', { title: action.title, fee: formatFcfa(action.fee) })

  return (
    <div className="pending-action-card" role="status" aria-live="polite">
      <CalendarDays size={18} aria-hidden="true" />
      <p>
        {text} <strong>{t('pendingAction.saved')}</strong>
      </p>
      <button type="button" onClick={onDiscard} aria-label={t('pendingAction.discard')}>
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  )
}
