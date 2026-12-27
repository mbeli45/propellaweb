import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BedDouble, CalendarDays, History, RefreshCw, Smartphone, X } from 'lucide-react'
import { useMarket } from '@/contexts/MarketContext'
import { MessageIcon } from '@/components/ui/MessageIcon'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/I18nContext'
import { ListItemSkeleton } from '@/components/skeletons'
import { EmptyState, ReservationSectionView } from '@/components/reservations/ReservationUI'
import type { CardAction } from '@/components/reservations/ReservationUI'
import { StayBookingCard, formatFcfa, useStayBase } from '@/components/stays/StayUI'
import { DepositDialog } from '@/components/stays/DepositDialog'
import {
  NO_DEPOSIT_TERMS,
  StayBooking,
  StayTerms,
  cancelStayBooking,
  checkStayPayment,
  displayStatus,
  fetchMyStays,
  fetchStayTerms,
  guestCancellation,
  nightsBetween,
  stayDb,
  stayErrorMessage,
  todayISO,
} from '@/lib/stays'
import { StayRefundPolicy } from '@/components/refunds/RefundPolicy'

const ACTIVE = ['pending', 'awaiting_payment', 'confirmed', 'staying']

/** The guest's stays: used by My stays and by the Stays side of My bookings. */
export function MyStaysList({ onCount }: { onCount?: (count: number) => void }) {
  // "Browse stays" opens Home on the Stays side.
  const { setMarket } = useMarket()
  const { user } = useAuth()
  const { t, currentLanguage } = useLanguage()
  const navigate = useNavigate()
  const base = useStayBase()
  const [params, setParams] = useSearchParams()
  const locale = currentLanguage === 'fr' ? 'fr-FR' : 'en-GB'
  const [bookings, setBookings] = useState<StayBooking[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [paying, setPaying] = useState<StayBooking | null>(null)
  const [terms, setTerms] = useState<StayTerms>(NO_DEPOSIT_TERMS)
  const sent = params.get('sent') === '1'
  const focusId = params.get('booking')
  const payNow = params.get('pay') === '1'

  const load = useCallback(async () => {
    if (!user?.id) return
    try {
      setBookings(await fetchMyStays(user.id))
    } catch (e) {
      setBookings((b) => b || [])
      setError(stayErrorMessage(e, t('stays.errors.generic')))
    }
  }, [user?.id, t])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (bookings) onCount?.(bookings.length)
  }, [bookings, onCount])
  // A payment can be confirmed in the background (payments-reconcile, the
  // webhook) after the payment dialog has given up: refresh when it lands.
  useEffect(() => {
    if (!user?.id) return
    const channel = stayDb
      .channel(`my_stays_${user.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'stay_bookings', filter: `guest_id=eq.${user.id}` }, () => load())
      .subscribe()
    return () => {
      stayDb.removeChannel(channel)
    }
  }, [user?.id, load])
  useEffect(() => {
    fetchStayTerms().then(setTerms)
  }, [])
  // Arriving from a booking confirmation: bring that booking into view.
  useEffect(() => {
    if (!focusId || !bookings) return
    document.getElementById(`stay-${focusId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [focusId, bookings])
  // Straight from booking: open the deposit sheet for the room being held.
  useEffect(() => {
    if (!payNow || !focusId || !bookings) return
    const b = bookings.find((x) => x.id === focusId)
    if (b && displayStatus(b) === 'awaiting_payment') setPaying(b)
    setParams((p) => { p.delete('pay'); return p }, { replace: true })
  }, [payNow, focusId, bookings, setParams])

  const { upcoming, past } = useMemo(() => {
    const today = todayISO()
    const list = bookings || []
    const active = (b: StayBooking) => ACTIVE.includes(displayStatus(b)) && b.check_out > today
    return {
      upcoming: list.filter(active).sort((a, b) => a.check_in.localeCompare(b.check_in)),
      past: list.filter((b) => !active(b)),
    }
  }, [bookings])

  const cancelBody = (b: StayBooking) => {
    const c = guestCancellation(b, terms)
    if (!c) return t('stays.cancelConfirmBody')
    const amount = formatFcfa(c.refund)
    const money = c.early
      ? t('stays.deposit.cancelRefund', { amount, fee: formatFcfa(c.fee) })
      : c.refund > 0
        ? t('stays.deposit.cancelKeep', { amount, host: formatFcfa(c.host), days: terms.free_cancel_days })
        : t('stays.deposit.cancelNone', { days: terms.free_cancel_days })
    return `${t('stays.cancelConfirmBody')} ${money}`
  }

  const checkPayment = async (b: StayBooking) => {
    setBusy(`${b.id}:check`)
    setError(null)
    try {
      const result = await checkStayPayment(b.id)
      setInfo(result.status === 'successful' ? t('stays.deposit.paid') : result.message)
      await load()
    } catch (e) {
      setError(stayErrorMessage(e, t('stays.errors.generic')))
    } finally {
      setBusy(null)
    }
  }

  const cancel = async (b: StayBooking) => {
    if (!window.confirm(`${t('stays.cancelConfirmTitle')}\n${cancelBody(b)}`)) return
    setBusy(b.id)
    setError(null)
    try {
      await cancelStayBooking(b.id)
      await load()
    } catch (e) {
      setError(stayErrorMessage(e, t('stays.errors.generic')))
    } finally {
      setBusy(null)
    }
  }

  // Until the guest arrives, each card says what a cancellation would return.
  const refundFooter = (b: StayBooking) =>
    ['pending', 'awaiting_payment', 'confirmed'].includes(displayStatus(b)) && !b.checked_in_at && ['paid', 'due'].includes(b.payment_status) ? (
      <StayRefundPolicy compact paid={Number(b.deposit_amount || b.total_amount || 0)} fee={Number(b.commission_amount || 0)} checkIn={b.check_in} terms={terms} />
    ) : null

  const actionsFor = (b: StayBooking): CardAction[] => {
    const status = displayStatus(b)
    const list: CardAction[] = []
    if (status === 'awaiting_payment') {
      list.push({ key: 'pay', label: t('stays.deposit.payNow'), icon: Smartphone, tone: 'primary', onClick: () => setPaying(b) })
      list.push({ key: 'check', label: t('stays.deposit.check'), icon: RefreshCw, tone: 'secondary', onClick: () => checkPayment(b), busy: busy === `${b.id}:check` })
    }
    if (b.property?.owner_id && ['pending', 'confirmed', 'staying'].includes(status)) {
      list.push({ key: 'msg', label: t('stays.messageHost'), icon: MessageIcon, tone: 'secondary', onClick: () => navigate(`/chat/${b.property!.owner_id}?propertyId=${b.property_id}`) })
    }
    if (['pending', 'awaiting_payment', 'confirmed'].includes(status)) {
      list.push({ key: 'cancel', label: t('stays.cancel'), icon: X, tone: 'danger', onClick: () => cancel(b), busy: busy === b.id })
    }
    return list
  }

  // The details page lives at /property/:id (the guest and user layouts have no nested route for it).
  const open = (b: StayBooking) => navigate(`/property/${b.property_id}`)

  return (
    <>
      {sent && (
        <p className="stay-success" role="status" style={{ marginTop: 12 }}>
          {t('stays.requestSent')} — {t('stays.requestSentBody')}{' '}
          <button type="button" className="rsv-back" style={{ display: 'inline' }} onClick={() => setParams((p) => { p.delete('sent'); return p })} aria-label={t('common.close')}>
            ×
          </button>
        </p>
      )}
      {error && <p className="rsv-error" role="alert">{error}</p>}
      {info && <p className="stay-success" role="status" style={{ marginTop: 12 }}>{info}</p>}
      {bookings === null ? (
        <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          <ListItemSkeleton />
          <ListItemSkeleton />
        </div>
      ) : bookings.length === 0 ? (
        <EmptyState icon={BedDouble} title={t('stays.my.empty')} body={t('stays.my.emptyBody')} action={{ label: t('stays.my.browse'), onClick: () => { setMarket('stays'); navigate(base || '/') } }} />
      ) : (
        <>
          {upcoming.length > 0 && (
            <ReservationSectionView icon={CalendarDays} title={t('stays.my.upcoming')} meta={String(upcoming.length)}>
              {/* A free room on the calendar isn't a promise the host has seen it. */}
              <p className="stay-rooms-book-note" style={{ marginBottom: 4 }}>
                <MessageIcon size={14} aria-hidden="true" />
                <span>{t('stays.instant.confirmBody')}</span>
              </p>
              {upcoming.map((b) => (
                <StayBookingCard key={b.id} booking={b} t={t} locale={locale} perspective="guest" actions={actionsFor(b)} footer={refundFooter(b)} onOpen={() => open(b)} highlight={b.id === focusId} />
              ))}
            </ReservationSectionView>
          )}
          {past.length > 0 && (
            <ReservationSectionView icon={History} title={t('stays.my.past')} meta={String(past.length)}>
              {past.map((b) => (
                <StayBookingCard key={b.id} booking={b} t={t} locale={locale} perspective="guest" onOpen={() => open(b)} highlight={b.id === focusId} />
              ))}
            </ReservationSectionView>
          )}
        </>
      )}
      {paying && (
        <DepositDialog
          booking={paying}
          defaultPhone={(user as { phone?: string | null } | null)?.phone}
          onClose={() => setPaying(null)}
          onSent={(message) => {
            setPaying(null)
            setInfo(message)
            load()
          }}
          onPaid={() => {
            setPaying(null)
            setInfo(null)
            load()
          }}
        />
      )}
    </>
  )
}
