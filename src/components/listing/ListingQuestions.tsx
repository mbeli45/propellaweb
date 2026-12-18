import React, { useCallback, useEffect, useState } from 'react'
import { ChevronRight, HelpCircle, ShieldCheck, X } from 'lucide-react'
import { useLanguage } from '@/contexts/I18nContext'
import { useDialog } from '@/contexts/DialogContext'
import { useBottomSheet } from '@/contexts/BottomSheetContext'
import { useSignInPrompt } from '@/hooks/useSignInPrompt'
import { daysSinceConfirmed, isAvailabilityStale } from '@/hooks/usePropertyAvailability'
import {
  ListingQuestion,
  MAX_QUESTIONS_PER_LISTING,
  QUESTION_KEYS,
  QuestionKey,
  askListingQuestion,
  fetchMyQuestions,
} from '@/lib/listingQuestions'
import './ListingQuestions.css'

/**
 * Pre-visit questions on a listing: the visitor picks a fixed question, the
 * agent answers Yes / No / "Ask me during the visit". No typing either way,
 * so nothing can be negotiated or exchanged off the site before the paid visit.
 * "Is it still available?" answers itself when the owner confirmed it recently.
 */
export default function ListingQuestions({
  propertyId,
  userId,
  availabilityConfirmedAt,
}: {
  propertyId: string
  /** Signed-in visitor; guests are asked to sign in. */
  userId?: string | null
  availabilityConfirmedAt?: string | null
}) {
  const { t } = useLanguage()
  const { alert } = useDialog()
  const { setBottomSheetOpen } = useBottomSheet()
  const promptSignIn = useSignInPrompt()
  const [asked, setAsked] = useState<ListingQuestion[]>([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<QuestionKey | null>(null)

  const load = useCallback(async () => {
    if (!userId) { setAsked([]); return }
    try {
      setAsked(await fetchMyQuestions(propertyId, userId))
    } catch {
      // Not available: show the button only.
      setAsked([])
    }
  }, [propertyId, userId])

  // An answer given while the visitor was away shows up when they come back to the tab.
  useEffect(() => {
    load()
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) return
    document.body.style.overflow = 'hidden'
    setBottomSheetOpen(window.innerWidth <= 768)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = 'unset'
      setBottomSheetOpen(false)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, close, setBottomSheetOpen])

  // A recent owner confirmation already answers "Is it still available?".
  const freshDays = !isAvailabilityStale(availabilityConfirmedAt) ? daysSinceConfirmed(availabilityConfirmedAt) : null
  const autoAvailable = freshDays !== null
  const askedKeys = new Set(asked.map((q) => q.question))
  const left = Math.max(0, MAX_QUESTIONS_PER_LISTING - asked.length)
  const options = QUESTION_KEYS.filter((k) => !askedKeys.has(k) && !(k === 'available' && autoAvailable))

  const openSheet = () => {
    if (!userId) {
      promptSignIn(t('listingQuestions.signIn'))
      return
    }
    setOpen(true)
  }

  const ask = async (key: QuestionKey) => {
    setBusy(key)
    try {
      await askListingQuestion(propertyId, key)
      await load()
      setOpen(false)
    } catch (e: any) {
      alert(e?.message || t('listingQuestions.failed'), 'error', t('listingQuestions.title'))
    } finally {
      setBusy(null)
    }
  }

  const availableLine = autoAvailable
    ? freshDays! <= 0
      ? t('listingQuestions.availableToday')
      : t('listingQuestions.availableDaysAgo', { days: freshDays })
    : null

  return (
    <div className="lq-wrap">
      {asked.length > 0 && (
        <ul className="lq-list">
          {asked.map((q) => (
            <li key={q.id} className="lq-item">
              <p className="lq-item-question">{t(`listingQuestions.q.${q.question}`)}</p>
              {q.answer ? (
                <p className="lq-item-answer">
                  <span>{t('listingQuestions.agent')} </span>
                  {t(`listingQuestions.a.${q.answer}`)}
                </p>
              ) : (
                <p className="lq-item-waiting">{t('listingQuestions.waiting')}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {left > 0 && options.length > 0 && (
        <button type="button" className="pd-btn pd-btn-neutral lq-ask" onClick={openSheet}>
          <HelpCircle size={16} aria-hidden="true" />
          {t('listingQuestions.ask')}
        </button>
      )}

      {open && (
        <div className="lq-overlay" onClick={close}>
          <div
            className="lq-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="lq-sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lq-sheet-head">
              <h2 id="lq-sheet-title">{t('listingQuestions.title')}</h2>
              <button type="button" className="lq-close" onClick={close} aria-label={t('common.close')}>
                <X size={22} />
              </button>
            </div>
            <p className="lq-sub">{t('listingQuestions.howItWorks', { n: left })}</p>

            {availableLine && (
              <div className="lq-auto">
                <ShieldCheck size={18} aria-hidden="true" />
                <span>{availableLine}</span>
              </div>
            )}

            {options.map((key) => (
              <button
                type="button"
                key={key}
                className="lq-option"
                onClick={() => ask(key)}
                disabled={!!busy}
                aria-busy={busy === key}
              >
                <span>{t(`listingQuestions.q.${key}`)}</span>
                {busy === key
                  ? <span className="lq-sending">{t('listingQuestions.sending')}</span>
                  : <ChevronRight size={18} aria-hidden="true" />}
              </button>
            ))}

            <p className="lq-note">{t('listingQuestions.note')}</p>
          </div>
        </div>
      )}
    </div>
  )
}
