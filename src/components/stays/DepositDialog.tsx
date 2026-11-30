import { useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/contexts/I18nContext'
import ReservationModal, { PAYMENT_MIN_WAIT_SECONDS } from '@/components/ReservationModal'
import { StayBooking, checkStayPayment, guessService, payStayDeposit, stayErrorMessage } from '@/lib/stays'

const POLL_INTERVAL_MS = 3000
const POLL_MAX_ATTEMPTS = 100 // ~5 minutes
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms))
type Method = 'mtn' | 'orange'

/**
 * Guest pays for the stay with the same mobile-money modal as property
 * reservations; only the payment calls differ (stay-payment edge function).
 *   onPaid:  the payment was received.
 *   onSent:  closed while the payment was still pending.
 *   onClose: closed before anything was sent.
 */
export function DepositDialog({
  booking,
  defaultPhone,
  onClose,
  onSent,
  onPaid,
}: {
  booking: StayBooking
  defaultPhone?: string | null
  onClose: () => void
  onSent: (message: string) => void
  onPaid?: () => void
}) {
  const { t } = useLanguage()
  const initialPhone = (defaultPhone || '').replace(/^\+?237/, '')
  const [phone, setPhone] = useState(initialPhone)
  const [method, setMethod] = useState<Method | null>(initialPhone ? (guessService(initialPhone) === 'ORANGE' ? 'orange' : 'mtn') : null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)
  // Set when the modal closes mid-wait: stop polling quietly.
  const abandoned = useRef(false)

  useEffect(() => () => {
    abandoned.current = true
  }, [])

  useEffect(() => {
    if (!startedAt) {
      setElapsed(0)
      return
    }
    const tick = () => setElapsed(Math.floor((Date.now() - startedAt) / 1000))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [startedAt])

  const locked = startedAt !== null && elapsed < PAYMENT_MIN_WAIT_SECONDS

  const close = () => {
    if (locked) return
    abandoned.current = true
    if (startedAt !== null) onSent(t('stays.instant.paymentPending'))
    else onClose()
  }

  const pay = async () => {
    // A second click while a request is out would charge the guest twice.
    if (loading) return
    const digits = phone.replace(/\D/g, '').replace(/^237/, '')
    if (!method || !/^[69]\d{8}$/.test(digits)) {
      setMessage(t('stays.deposit.invalidPhone'))
      return
    }
    abandoned.current = false
    setLoading(true)
    setMessage(t('buttons.processing'))
    try {
      await payStayDeposit(booking.id, digits, method === 'orange' ? 'ORANGE' : 'MTN')
    } catch (e) {
      const text = stayErrorMessage(e, t('stays.errors.generic'))
      // A request is already out for this booking: wait for it instead of sending another.
      if (!/already in progress/i.test(text)) {
        setMessage(text)
        setLoading(false)
        return
      }
    }
    setMessage(null)
    const started = Date.now()
    setStartedAt(started)

    let status = 'pending'
    for (let attempt = 0; attempt < POLL_MAX_ATTEMPTS; attempt++) {
      await sleep(POLL_INTERVAL_MS)
      if (abandoned.current) return
      try {
        status = (await checkStayPayment(booking.id)).status
      } catch {
        continue // Network blip: keep waiting rather than giving up.
      }
      if (abandoned.current) return
      if (status === 'successful') break
      // Early failures often mean the prompt hasn't been approved yet.
      if (status === 'failed' && Date.now() - started >= PAYMENT_MIN_WAIT_SECONDS * 1000) break
    }
    setStartedAt(null)

    if (status === 'successful') {
      setMessage(t('stays.deposit.paid'))
      setTimeout(() => {
        if (!abandoned.current) (onPaid ? onPaid() : onSent(t('stays.deposit.paid')))
      }, 1500)
    } else if (status === 'failed') {
      setMessage(t('verification.paymentFailedOrExpired'))
      setLoading(false)
    } else {
      // Still pending: don't call it failed, the webhook can still confirm it.
      setMessage(t('verification.paymentTimeout'))
      setLoading(false)
    }
  }

  return (
    <ReservationModal
      visible
      onClose={close}
      onConfirm={pay}
      totalFee={Number(booking.deposit_amount) || 0}
      propertyTitle={[booking.property?.title, booking.room_type?.name].filter(Boolean).join(' · ')}
      selectedPaymentMethod={method}
      onPaymentMethodSelect={setMethod}
      phoneNumber={phone}
      onPhoneNumberChange={(v) => {
        setPhone(v)
        const d = v.replace(/\D/g, '')
        if (d.length >= 3) setMethod(guessService(d) === 'ORANGE' ? 'orange' : 'mtn')
      }}
      loading={loading}
      message={message}
      paymentElapsed={startedAt !== null ? elapsed : null}
      closeLocked={locked}
      title={t('stays.deposit.sheetTitle')}
      amountLabel={t('stays.deposit.total')}
      note={t('stays.deposit.sheetBody')}
    />
  )
}
