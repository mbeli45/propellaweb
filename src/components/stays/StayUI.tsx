import { isListerRole } from '@/lib/identity'
import { createPortal } from 'react-dom'
import React from 'react'
import { BedDouble, CalendarDays, Minus, Plus, Users } from 'lucide-react'
/** The app's translate function (I18nContext). */
type TFunction = (key: string, options?: any) => string
import { useAuth } from '@/contexts/AuthContext'
import { CardButton, StatusPill, statusTone } from '@/components/reservations/ReservationUI'
import type { CardAction } from '@/components/reservations/ReservationUI'
import {
  StayBooking,
  addDays,
  displayStatus,
  formatStayRange,
  fromISODate,
  hostDepositShare,
  nightsBetween,
  stayRef,
} from '@/lib/stays'
import './Stays.css'
import { CheckCircle2, Coffee, ParkingSquare, ShieldCheck, ShowerHead, Snowflake, Tv, Utensils, Wifi, Zap, createLucideIcon } from 'lucide-react'

// Lucide icons newer than this project's lucide-react (0.294). Same drawings as
// the mobile app's lucide-react-native, so both show identical amenity icons.
const WavesLadder = createLucideIcon('WavesLadder', [
  ['path', { d: 'M19 5a2 2 0 0 0-2 2v11', key: 's41o68' }],
  ['path', { d: 'M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1', key: 'rd2r6e' }],
  ['path', { d: 'M7 13h10', key: '1rwob1' }],
  ['path', { d: 'M7 9h10', key: '12czzb' }],
  ['path', { d: 'M9 5a2 2 0 0 0-2 2v11', key: 'x0q4gh' }],
])
const WashingMachine = createLucideIcon('WashingMachine', [
  ['path', { d: 'M3 6h3', key: '155dbl' }],
  ['path', { d: 'M17 6h.01', key: 'e2y6kg' }],
  ['rect', { width: '18', height: '20', x: '3', y: '2', rx: '2', key: 'od3kk9' }],
  ['circle', { cx: '12', cy: '13', r: '5', key: 'nlbqau' }],
  ['path', { d: 'M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5', key: '17lach' }],
])
const CookingPot = createLucideIcon('CookingPot', [
  ['path', { d: 'M2 12h20', key: '9i4pu4' }],
  ['path', { d: 'M20 12v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8', key: 'u0tga0' }],
  ['path', { d: 'm4 8 16-4', key: '16g0ng' }],
  ['path', { d: 'm8.86 6.78-.45-1.81a2 2 0 0 1 1.45-2.43l1.94-.48a2 2 0 0 1 2.43 1.46l.45 1.8', key: '12cejc' }],
])

export const formatFcfa = (amount: number | null | undefined) =>
  `${Math.round(Number(amount || 0)).toLocaleString('fr-FR').replace(/ | /g, ' ')} FCFA`

export const nightsLabel = (t: TFunction, count: number) =>
  t(count === 1 ? 'stays.nights_one' : 'stays.nights_other', { count })
export const guestsLabel = (t: TFunction, count: number) =>
  t(count === 1 ? 'stays.guests_one' : 'stays.guests_other', { count })

/** Stays live inside the role's layout: /agent/stays… or /user/stays…; guests use /stays… */
export function useStayBase() {
  const { user } = useAuth()
  if (!user) return ''
  return isListerRole(user.role) ? '/agent' : '/user'
}

/** Map stay statuses onto the shared status tones. */
export const toneStatus = (status: string) =>
  ({ staying: 'confirmed', declined: 'cancelled', expired: 'completed', awaiting_payment: 'pending' } as Record<string, string>)[status] || status

/** One line about the deposit for this booking, or null when no deposit applies. */
export function depositNote(b: StayBooking, perspective: 'guest' | 'host', t: TFunction, locale: string) {
  const deposit = Number(b.deposit_amount || 0)
  if (!deposit || b.payment_status === 'not_required') return null
  const amount = formatFcfa(deposit)
  const rest = formatFcfa(Number(b.total_amount) - deposit)
  const share = formatFcfa(hostDepositShare(b))
  const time = b.payment_due_at
    ? new Date(b.payment_due_at).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : ''
  type Tone = 'warning' | 'success' | 'neutral'
  // Refund lines show what the guest gets back (older refunds were for everything paid).
  const refund = formatFcfa(Number(b.refund_amount) || deposit)
  const line = (key: string, tone: Tone) => ({ text: t(`stays.deposit.${key}`, { amount: key.startsWith('guestRefund') ? refund : amount, rest, share, time }), tone })
  const paidKey = Number(b.total_amount) > deposit ? 'guestPaid' : 'guestPaidFull'
  switch (b.payment_status) {
    case 'due':
      return b.status !== 'confirmed' ? null : line(perspective === 'guest' ? 'guestDue' : 'hostDue', 'warning')
    case 'paid':
      return perspective === 'guest' ? line(paidKey, 'success') : line('hostPaid', 'success')
    case 'released':
      if (b.status === 'cancelled') return line(perspective === 'guest' ? 'guestKept' : 'hostReleased', 'neutral')
      return perspective === 'guest' ? line(paidKey, 'success') : line('hostReleased', 'success')
    case 'refund_due':
      return perspective === 'guest' ? line('guestRefundDue', 'warning') : line('hostRefund', 'neutral')
    case 'refunded':
      return perspective === 'guest' ? line('guestRefunded', 'neutral') : line('hostRefund', 'neutral')
    default:
      return null
  }
}

export function StayStatusPill({ booking, t }: { booking: StayBooking; t: TFunction }) {
  const status = displayStatus(booking)
  return <StatusPill tone={statusTone(toneStatus(status))} label={t(`stays.status.${status}`)} />
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="stay-stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`${label} −`}>
        <Minus size={18} />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`${label} +`}>
        <Plus size={18} />
      </button>
    </div>
  )
}

/** Horizontal strip of days to pick a date. */
export function DayStrip({ start, days, value, onChange, locale, label }: { start: string; days: number; value: string; onChange: (d: string) => void; locale: string; label: string }) {
  const list = Array.from({ length: days }, (_, i) => addDays(start, i))
  return (
    <div className="stay-days" role="radiogroup" aria-label={label}>
      {list.map((day) => {
        const d = fromISODate(day)
        const active = day === value
        return (
          <button
            key={day}
            type="button"
            role="radio"
            aria-checked={active}
            className={`stay-day${active ? ' is-active' : ''}`}
            onClick={() => onChange(day)}
            aria-label={d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
          >
            <span>{d.toLocaleDateString(locale, { weekday: 'short' })}</span>
            <strong>{d.getDate()}</strong>
            <span>{d.toLocaleDateString(locale, { month: 'short' })}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Booking card: status first, then who/where, dates, room and the next step. */
export function StayBookingCard({
  booking,
  t,
  locale,
  perspective,
  actions,
  onOpen,
  highlight = false,
  footer,
}: {
  booking: StayBooking
  t: TFunction
  locale: string
  perspective: 'guest' | 'host'
  actions?: CardAction[]
  onOpen?: () => void
  highlight?: boolean
  /** Shown above the actions, e.g. the refund rules. */
  footer?: React.ReactNode
}) {
  const nights = nightsBetween(booking.check_in, booking.check_out)
  const image = booking.property?.images?.[0]
  const status = displayStatus(booking)
  const deposit = depositNote(booking, perspective, t, locale)
  return (
    <article className={`rsv-card${highlight ? ' is-highlight' : ''}`} id={`stay-${booking.id}`}>
      <div className="rsv-body">
        <button type="button" className="rsv-compact-top" onClick={onOpen} disabled={!onOpen}>
          {perspective === 'guest' && (
            <span className="rsv-thumb">{image ? <img src={image} alt="" /> : <BedDouble size={28} aria-hidden="true" />}</span>
          )}
          <span className="rsv-info">
            <span className="rsv-pill-row">
              <StayStatusPill booking={booking} t={t} />
              <span className="rsv-ref">{stayRef(booking)}</span>
            </span>
            <span className="rsv-card-title">
              {perspective === 'host' ? booking.guest?.full_name || t('stays.detail.guest') : booking.property?.title || t('stays.title')}
            </span>
            {perspective === 'host' && booking.property?.title && <span className="rsv-inline-meta">{booking.property.title}</span>}
          </span>
        </button>
        <dl className="stay-facts">
          <div>
            <dt><CalendarDays size={14} aria-label={t('stays.detail.dates')} /></dt>
            <dd>{formatStayRange(booking.check_in, booking.check_out, locale)} · {nightsLabel(t, nights)}</dd>
          </div>
          <div>
            <dt><BedDouble size={14} aria-label={t('stays.detail.room')} /></dt>
            <dd>
              {booking.room_type?.name || ''}
              {perspective === 'host' && booking.room?.label ? ` · ${booking.room.label}` : ''}
            </dd>
          </div>
          <div>
            <dt><Users size={14} aria-label={t('stays.guests')} /></dt>
            <dd>{guestsLabel(t, booking.guests)}</dd>
            <strong>{formatFcfa(booking.total_amount)}</strong>
          </div>
        </dl>
        {status === 'pending' && perspective === 'host' && booking.expires_at && (
          <p className="stay-reply-by">
            {t('stays.hub.replyBy', {
              time: new Date(booking.expires_at).toLocaleString(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' }),
            })}
          </p>
        )}
        {/* The guest's booking code, once the room is theirs: shown to the host on arrival. */}
        {perspective === 'guest' && booking.booking_code && ['confirmed', 'staying'].includes(status) && (
          <div className="stay-code">
            <div className="stay-code-row">
              <span>{t('stays.code.label')}</span>
              <strong>{booking.booking_code}</strong>
            </div>
            <p>{booking.checked_in_at ? t('stays.code.arrived') : t('stays.code.showHost')}</p>
          </div>
        )}
        {perspective === 'host' && booking.checked_in_at && <p className="stay-deposit stay-deposit--success">{t('stays.code.hostArrived')}</p>}
        {deposit && <p className={`stay-deposit stay-deposit--${deposit.tone}`}>{deposit.text}</p>}
        {perspective === 'host' && booking.guest?.phone && <p className="stay-note">{booking.guest.phone}</p>}
        {booking.guest_note && <p className="stay-note">“{booking.guest_note}”</p>}
        {booking.host_note && perspective === 'guest' && <p className="stay-note">{booking.host_note}</p>}
        {footer}
        {!!actions?.length && (
          <div className="rsv-actions">
            {actions.map((a) => (
              <CardButton key={a.key} label={a.label} icon={a.icon} tone={a.tone} onClick={a.onClick} busy={a.busy} disabled={a.disabled} />
            ))}
          </div>
        )}
      </div>
    </article>
  )
}

/** Accessible modal used by the stay forms. */
export function StayDialog({
  title,
  onClose,
  children,
  footer,
  closeLabel,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  footer: React.ReactNode
  closeLabel: string
}) {
  const ref = React.useRef<HTMLElement>(null)
  React.useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.stay-dialog-close)')?.focus()
    return () => {
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [])
  // Portalled to <body> so it sits above the bottom navigation and sidebar,
  // whatever stacking context the page renders in.
  return createPortal(
    <div className="rsv-dialog-backdrop rsv-page stay-dialog-root" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section
        ref={ref}
        className="rsv-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div className="rsv-dialog-head">
          <h2>{title}</h2>
          <button type="button" className="rsv-back stay-dialog-close" onClick={onClose} aria-label={closeLabel}>
            ×
          </button>
        </div>
        {children}
        <div className="stay-dialog-foot">{footer}</div>
      </section>
    </div>,
    document.body,
  )
}

/** An icon per stay amenity key; free-text amenities on older listings get a check. */
export const AMENITY_ICONS: Record<string, typeof Wifi> = {
  wifi: Wifi,
  parking: ParkingSquare,
  air_conditioning: Snowflake,
  hot_water: ShowerHead,
  breakfast: Coffee,
  restaurant: Utensils,
  pool: WavesLadder,
  backup_power: Zap,
  tv: Tv,
  security: ShieldCheck,
  laundry: WashingMachine,
  kitchen: CookingPot,
}
export const amenityIcon = (key: string) => AMENITY_ICONS[key] || CheckCircle2
