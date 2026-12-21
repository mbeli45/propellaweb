import React, { useEffect, useMemo, useState } from 'react'
import { Check, Home as HomeIcon, X } from 'lucide-react'
import { useLanguage } from '@/contexts/I18nContext'
import { useBottomSheet } from '@/contexts/BottomSheetContext'
import { VISIT_SLOTS, VisitSlotKey, isoDay, slotRange, visitDays } from '@/lib/visitSlots'
import { VisitRefundPolicy } from '@/components/refunds/RefundPolicy'
import './VisitDateSheet.css'

export interface VisitChoice {
  /** YYYY-MM-DD */
  date: string
  slot: VisitSlotKey
}

/**
 * Step 1 of booking a site visit: which day and which part of the day. Payment
 * (step 2) only opens once both are chosen, so a paid visit always has a date
 * the agent can plan around. Also used to suggest another time for a booked visit.
 */
export default function VisitDateSheet({
  title,
  place,
  photo,
  fee,
  initial,
  onClose,
  onContinue,
  mode = 'book',
  busy = false,
}: {
  title: string
  place?: string
  photo?: string
  /** Already formatted, e.g. "10 000 FCFA". Only shown when booking. */
  fee?: string
  /** book: step 1 before paying. suggest: propose another time for a booked visit. */
  mode?: 'book' | 'suggest'
  busy?: boolean
  initial?: VisitChoice | null
  onClose: () => void
  onContinue: (choice: VisitChoice) => void
}) {
  const { t, currentLanguage } = useLanguage()
  const { setBottomSheetOpen } = useBottomSheet()
  const locale = currentLanguage === 'fr' ? 'fr-FR' : 'en-GB'
  // Two weeks ahead, scrolled sideways so the sheet stays short.
  const days = useMemo(() => visitDays(14), [])
  // Pre-select only a day that is on offer (a proposed day may be today or past).
  const [date, setDate] = useState<string | null>(
    initial?.date && days.some((d) => isoDay(d) === initial.date) ? initial.date : null,
  )
  const [slot, setSlot] = useState<VisitSlotKey | null>(initial?.slot ?? null)
  const ready = !!date && !!slot

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    setBottomSheetOpen(window.innerWidth <= 768)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = 'unset'
      setBottomSheetOpen(false)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose, setBottomSheetOpen])

  const heading = mode === 'book' ? t('visitBooking.whenTitle') : t('visitTime.suggestTitle')

  return (
    <div className="vds-overlay" onClick={onClose}>
      <div
        className="vds-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vds-heading"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Which listing this visit is for. */}
        <div className="vds-listing">
          <div className="vds-thumb">
            {photo ? <img src={photo} alt="" /> : <HomeIcon size={22} aria-hidden="true" />}
          </div>
          <div className="vds-listing-text">
            <p className="vds-listing-title">{title}</p>
            {!!place && <p className="vds-listing-place">{place}</p>}
          </div>
          <button type="button" className="vds-close" onClick={onClose} aria-label={t('common.close')}>
            <X size={22} />
          </button>
        </div>

        <div className="vds-scroll">
          {mode === 'book' && <p className="vds-step">{t('visitBooking.step1')}</p>}
          <h2 id="vds-heading" className="vds-heading">{heading}</h2>

          <div className="vds-days" role="radiogroup" aria-label={t('visitBooking.day')}>
            {days.map((d) => {
              const key = isoDay(d)
              const on = date === key
              return (
                <button
                  type="button"
                  key={key}
                  role="radio"
                  aria-checked={on}
                  aria-label={d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
                  className={`vds-day${on ? ' on' : ''}`}
                  onClick={() => setDate(key)}
                >
                  <span className="vds-day-name">{d.toLocaleDateString(locale, { weekday: 'short' })}</span>
                  <span className="vds-day-num">{d.getDate()}</span>
                  <span className="vds-day-month">{d.toLocaleDateString(locale, { month: 'short' })}</span>
                </button>
              )
            })}
          </div>

          <p className="vds-label" id="vds-time">{t('visitBooking.time')}</p>
          <div className="vds-slots" role="radiogroup" aria-labelledby="vds-time">
            {VISIT_SLOTS.map((s) => {
              const on = slot === s.key
              return (
                <button
                  type="button"
                  key={s.key}
                  role="radio"
                  aria-checked={on}
                  className={`vds-slot${on ? ' on' : ''}`}
                  onClick={() => setSlot(s.key)}
                >
                  {on && <Check size={14} aria-hidden="true" />}
                  {t(`visitBooking.slots.${s.key}`)} {slotRange(s)}
                </button>
              )
            })}
          </div>
          <p className="vds-hint">{t('visitBooking.agreeHour')}</p>

          {/* The fee and what it is for, in the wording used across the site. */}
          {mode === 'book' && !!fee && (
            <div className="vds-fee">
              <div className="vds-fee-row">
                <span>{t('propertyDetails.visitFee')}</span>
                <strong>{fee}</strong>
              </div>
              <p>{t('propertyDetails.visitCardBody')}</p>
              <p>{t('propertyDetails.feeNote')}</p>
            </div>
          )}
          {mode === 'book' && !!fee && <VisitRefundPolicy />}
        </div>

        <div className="vds-footer">
          <button
            type="button"
            className="vds-primary"
            disabled={!ready || busy}
            aria-busy={busy}
            onClick={() => ready && onContinue({ date: date!, slot: slot! })}
          >
            {busy ? t('buttons.processing') : mode === 'book' ? t('visitBooking.continue') : t('visitTime.send')}
          </button>
          <p className="vds-next">
            {!ready ? t('visitBooking.pickBoth') : mode === 'book' ? t('visitBooking.nextPay') : t('visitTime.sendNote')}
          </p>
        </div>
      </div>
    </div>
  )
}
