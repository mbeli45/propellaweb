import React, { useCallback, useEffect, useState } from 'react'
import { HelpCircle } from 'lucide-react'
import { useLanguage } from '@/contexts/I18nContext'
import { useDialog } from '@/contexts/DialogContext'
import {
  ANSWER_KEYS,
  AnswerKey,
  OwnerQuestion,
  answerListingQuestion,
  fetchOpenOwnerQuestions,
  notifyOwnerQuestionsChanged,
} from '@/lib/listingQuestions'
import './ListingQuestions.css'

/** How often the list checks for new questions while the page is visible. */
const POLL_MS = 60_000

/**
 * Agent side of pre-visit questions: each unanswered question with three
 * one-click answers. Nothing to type, so no contact details or side deals.
 * Renders nothing when there is nothing to answer.
 */
export default function OwnerQuestions({ ownerId }: { ownerId: string }) {
  const { t } = useLanguage()
  const { alert } = useDialog()
  const [questions, setQuestions] = useState<OwnerQuestion[]>([])
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!ownerId) return
    try {
      setQuestions(await fetchOpenOwnerQuestions(ownerId))
      // Keep the Bookings badge in step with the list.
      notifyOwnerQuestionsChanged()
    } catch {
      setQuestions([])
    }
  }, [ownerId])

  // New questions show up when the tab comes back into view, and once a minute.
  useEffect(() => {
    load()
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(onVisible, POLL_MS)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [load])

  const answer = async (q: OwnerQuestion, a: AnswerKey) => {
    setBusy(q.id)
    try {
      await answerListingQuestion(q.id, a)
      setQuestions((list) => list.filter((x) => x.id !== q.id))
      notifyOwnerQuestionsChanged()
    } catch (e: any) {
      alert(e?.message || t('listingQuestions.failed'), 'error', t('listingQuestions.title'))
    } finally {
      setBusy(null)
    }
  }

  if (questions.length === 0) return null

  return (
    <section className="lq-owner" aria-labelledby="lq-owner-title">
      <div className="lq-owner-head">
        <HelpCircle size={18} aria-hidden="true" />
        <h2 id="lq-owner-title">{t('listingQuestions.ownerTitle')}</h2>
        <span className="lq-count">{questions.length}</span>
      </div>
      <p className="lq-sub">{t('listingQuestions.ownerHint')}</p>
      {questions.map((q) => (
        <div key={q.id} className="lq-card">
          <p className="lq-card-listing">{q.property?.title || t('listingQuestions.yourListing')}</p>
          <p className="lq-card-question">{t(`listingQuestions.q.${q.question}`)}</p>
          <p className="lq-card-asker">
            {t('listingQuestions.askedBy', { name: q.asker?.full_name || t('listingQuestions.aVisitor') })}
          </p>
          <div className="lq-answers">
            {ANSWER_KEYS.map((a) => (
              <button
                type="button"
                key={a}
                className={`lq-answer${a === 'at_visit' ? ' lq-answer--secondary' : ''}`}
                onClick={() => answer(q, a)}
                disabled={!!busy}
                aria-busy={busy === q.id}
              >
                {t(`listingQuestions.a.${a}`)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}
