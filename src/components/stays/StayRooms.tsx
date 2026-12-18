import { useCallback, useEffect, useRef, useState, type ReactNode, type UIEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { BedDouble, CalendarDays, CheckCircle2, ChevronDown, ChevronUp, Clock, Info, Loader2, Navigation, RefreshCw, Smartphone, Users, X } from 'lucide-react'
import { MessageIcon } from '@/components/ui/MessageIcon'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/I18nContext'
import {
  NO_DEPOSIT_TERMS,
  RoomAvailability,
  StayBooking,
  StayTerms,
  addDays,
  awaitingDeposit,
  checkStayPayment,
  fetchAvailability,
  fetchMyBookingsAt,
  fetchStayBooking,
  fetchStayTerms,
  formatStayRange,
  requestStayBooking,
  stayErrorMessage,
  stayQuote,
  stayRef,
  todayISO,
} from '@/lib/stays'
import { DayStrip, StayBookingCard, Stepper, formatFcfa, guestsLabel, nightsLabel, useStayBase } from './StayUI'
import { DepositDialog } from './DepositDialog'
import { savePendingAction } from '@/lib/pendingAction'

/** Room types shown before "Show all". */
const PREVIEW = 3

export interface StaySearch {
  checkIn: string
  nights: number
  guests: number
}

/** Dates and party size from the URL (Home → Stays hands them over). */
export function readStaySearch(params: URLSearchParams): StaySearch {
  const inParam = params.get('checkIn')
  return {
    checkIn: inParam && inParam >= todayISO() ? inParam : todayISO(),
    nights: Math.min(30, Math.max(1, Number(params.get('nights')) || 1)),
    guests: Math.min(20, Math.max(1, Number(params.get('guests')) || 1)),
  }
}

/**
 * What the stay page's bottom bar shows. The bar is the one place the guest
 * books from: "Choose a room" until a room is open, then that room's total and
 * "Book now", then "View booking" once it is made.
 */
export type StayBar =
  | { kind: 'browse'; fromPrice: number | null }
  | { kind: 'book'; roomName: string; nights: number; total: number; label: string; submitting: boolean; submit: () => void }
  | { kind: 'booked'; bookingId: string }

/**
 * The stay page's Rooms section: each room type with its price and what's free
 * for the guest's dates. Select opens booking right inside that card (note,
 * total, deposit and the request button) without leaving the page.
 */
export function StayRooms({
  propertyId,
  search,
  onSearchChange,
  onMessageHost,
  isOwner,
  directions,
  onBarChange,
  initialRoom,
  initialNote,
}: {
  propertyId: string
  search: StaySearch
  onSearchChange: (next: StaySearch) => void
  onMessageHost?: () => void
  isOwner: boolean
  /** Where "Get directions" points: "lat,lng" or an address. */
  directions?: string
  /** When given, the booking action moves to the page's bottom bar (see StayBar). */
  onBarChange?: (bar: StayBar) => void
  /** Back from sign-in: the room to reopen and the message the guest had typed. */
  initialRoom?: string
  initialNote?: string
}) {
  const { t, currentLanguage } = useLanguage()
  const locale = currentLanguage === 'fr' ? 'fr-FR' : 'en-GB'
  const [rooms, setRooms] = useState<RoomAvailability[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [showAll, setShowAll] = useState(false)
  // The room type whose card is open for booking (one at a time).
  const [open, setOpen] = useState<string | null>(null)
  // A full or too-small room can still be opened to look at, without booking.
  const [peek, setPeek] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const checkOut = addDays(search.checkIn, search.nights)
  const { user } = useAuth()
  const navigate = useNavigate()
  const base = useStayBase()
  // The guest's own bookings here, so the code is one tap away when they come back.
  const [mine, setMine] = useState<StayBooking[]>([])
  useEffect(() => {
    if (!user?.id || isOwner) {
      setMine([])
      return
    }
    let active = true
    fetchMyBookingsAt(propertyId, user.id)
      .then((list) => active && setMine(list))
      .catch(() => active && setMine([]))
    return () => {
      active = false
    }
  }, [propertyId, user?.id, isOwner, reload])

  useEffect(() => {
    let active = true
    setError(null)
    fetchAvailability(propertyId, search.checkIn, checkOut)
      .then((list) => active && setRooms(list))
      .catch((e) => active && setError(stayErrorMessage(e, t('stays.errors.load'))))
    return () => {
      active = false
    }
  }, [propertyId, search.checkIn, checkOut, t, reload])

  // Back from sign-in: reopen the room they were booking, if it is still free.
  const resumed = useRef(false)
  useEffect(() => {
    if (resumed.current || !initialRoom || rooms === null || isOwner) return
    resumed.current = true
    const r = rooms.find((x) => x.room_type_id === initialRoom)
    if (r && r.available_rooms > 0 && r.max_guests >= search.guests) setOpen(initialRoom)
  }, [initialRoom, rooms, isOwner, search.guests])

  // New dates or party: an open card that no longer fits closes.
  useEffect(() => {
    if (!open || rooms === null) return
    const r = rooms.find((x) => x.room_type_id === open)
    if (!r || r.available_rooms <= 0 || r.max_guests < search.guests) setOpen(null)
  }, [rooms, open, search.guests])

  const maxGuests = Math.max(1, ...(rooms || []).map((r) => r.max_guests))
  // Room types that fit these dates and this party first; the first few are shown.
  const fits = (r: RoomAvailability) => r.available_rooms > 0 && r.max_guests >= search.guests
  const ordered = [...(rooms || [])].sort((a, b) => Number(fits(b)) - Number(fits(a)) || a.nightly_price - b.nightly_price)
  // The open card stays in the list even when it sits past the preview.
  const visible = showAll ? ordered : ordered.filter((r, i) => i < PREVIEW || r.room_type_id === open)
  const set = (patch: Partial<StaySearch>) => onSearchChange({ ...search, ...patch })
  // Cheapest room that fits these dates and this party (any room if none fits).
  const priced = (rooms || []).filter(fits)
  const fromPrice = rooms && rooms.length ? Math.min(...(priced.length ? priced : rooms).map((r) => r.nightly_price)) : null
  useEffect(() => {
    if (onBarChange && !open) onBarChange({ kind: 'browse', fromPrice })
  }, [onBarChange, open, fromPrice])

  return (
    <section className="pd-card stay-rooms" id="stay-rooms" aria-labelledby="stay-rooms-title">
      {/* Hidden while a room card is open: that card shows the booking just made. */}
      {mine.length > 0 && !open && (
        <div className="stay-mine">
          <h3>{t('stays.code.yourBooking')}</h3>
          {mine.map((b) => (
            <StayBookingCard
              key={b.id}
              booking={b}
              t={t}
              locale={locale}
              perspective="guest"
              onOpen={() => navigate(`${base}/stays/my?booking=${b.id}`)}
              actions={[{ key: 'open', label: t('stays.receipt.viewBooking'), tone: 'secondary', onClick: () => navigate(`${base}/stays/my?booking=${b.id}`) }]}
            />
          ))}
        </div>
      )}
      <h3 id="stay-rooms-title">{t('stays.roomsTitle')}</h3>

      {/* The search these prices are for, editable in place. */}
      <div className="stay-rooms-search">
        <span className="stay-rooms-search-item">
          <CalendarDays size={16} aria-hidden="true" />
          {formatStayRange(search.checkIn, checkOut, locale)} · {nightsLabel(t, search.nights)}
        </span>
        <span className="stay-rooms-search-item">
          <Users size={16} aria-hidden="true" />
          {guestsLabel(t, search.guests)}
        </span>
        <button type="button" className="stay-rooms-change" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
          {editing ? t('common.done', 'Done') : t('stays.changeSearch')}
        </button>
      </div>
      {editing && (
        <div className="stay-rooms-editor">
          <DayStrip start={todayISO()} days={60} value={search.checkIn} onChange={(d) => set({ checkIn: d })} locale={locale} label={t('stays.checkIn')} />
          <div className="stay-row">
            <div className="stay-row-title">{nightsLabel(t, search.nights)}</div>
            <Stepper value={search.nights} min={1} max={30} onChange={(n) => set({ nights: n })} label={t('stays.block.nights')} />
          </div>
          <div className="stay-row">
            <div className="stay-row-title">{guestsLabel(t, search.guests)}</div>
            <Stepper value={search.guests} min={1} max={Math.min(20, Math.max(maxGuests, search.guests))} onChange={(n) => set({ guests: n })} label={t('stays.guests')} />
          </div>
        </div>
      )}

      {error ? (
        <p className="stay-error" role="alert">{error}</p>
      ) : rooms === null ? (
        <p className="stay-rooms-quiet" aria-live="polite">{t('stays.loadingRooms')}</p>
      ) : rooms.length === 0 ? (
        <div className="stay-rooms-quiet">
          <p>{t('stays.noRoomsYet')}</p>
          {onMessageHost && !isOwner && (
            <button type="button" className="stay-rooms-change" onClick={onMessageHost}>
              <MessageIcon size={15} aria-hidden="true" /> {t('stays.messageHost')}
            </button>
          )}
        </div>
      ) : (
        <ul className="stay-rooms-list" role={isOwner ? undefined : 'radiogroup'} aria-labelledby="stay-rooms-title">
          {visible.map((r) => {
            const blocked = r.available_rooms <= 0 || r.max_guests < search.guests
            const selected = open === r.room_type_id
            const expanded = selected || peek === r.room_type_id
            return (
              <RoomRow
                key={r.room_type_id}
                room={r}
                search={search}
                blocked={blocked}
                selected={selected}
                expanded={expanded}
                selectable={!isOwner && !blocked}
                onToggle={() => {
                  // One room open at a time: picking a room closes the others.
                  if (!isOwner && !blocked) {
                    setPeek(null)
                    setOpen(selected ? null : r.room_type_id)
                  } else {
                    setPeek(expanded ? null : r.room_type_id)
                  }
                }}
              >
                {selected && (
                  <RoomBooking
                    room={r}
                    propertyId={propertyId}
                    initialNote={r.room_type_id === initialRoom ? initialNote : undefined}
                    search={search}
                    checkOut={checkOut}
                    locale={locale}
                    directions={directions}
                    onMessageHost={isOwner ? undefined : onMessageHost}
                    onClose={() => setOpen(null)}
                    onStale={() => setReload((n) => n + 1)}
                    onBarChange={onBarChange}
                  />
                )}
              </RoomRow>
            )
          })}
        </ul>
      )}
      {!showAll && ordered.length > PREVIEW && (
        <button type="button" className="stay-rooms-more" onClick={() => setShowAll(true)}>
          {t('stays.showAllRooms', { count: ordered.length })}
        </button>
      )}
    </section>
  )
}

/**
 * One room type. Closed, it is a compact row (photo, name, sleeps, price, how
 * many are left, a radio) so every room fits on a screen to compare. Opened,
 * it shows full-width photos, the full details and, when the room can be
 * booked, the booking itself.
 */
function RoomRow({
  room: r,
  search,
  blocked,
  selected,
  expanded,
  selectable,
  onToggle,
  children,
}: {
  room: RoomAvailability
  search: StaySearch
  blocked: boolean
  selected: boolean
  expanded: boolean
  selectable: boolean
  onToggle: () => void
  children?: ReactNode
}) {
  const { t } = useLanguage()
  const full = r.available_rooms <= 0
  const status = full
    ? t('stays.fullForDates')
    : r.max_guests < search.guests
      ? t('stays.tooManyGuests', { count: r.max_guests })
      : t('stays.roomsLeft', { count: r.available_rooms })
  const statusClass = blocked ? 'muted' : r.available_rooms <= 2 ? 'low' : 'ok'
  const thumb = r.images?.[0]
  const facts = [t('stays.sleeps', { count: r.max_guests }), r.beds].filter(Boolean).join(' · ')
  const detailsId = `stay-room-${r.room_type_id}`

  return (
    <li className={`stay-room-row${selected ? ' is-selected' : ''}${blocked ? ' is-blocked' : ''}`}>
      <button
        type="button"
        className="stay-room-head"
        onClick={onToggle}
        role={selectable ? 'radio' : undefined}
        aria-checked={selectable ? selected : undefined}
        aria-expanded={selectable ? undefined : expanded}
        aria-controls={expanded ? detailsId : undefined}
        aria-label={`${r.name}, ${formatFcfa(r.nightly_price)} / ${t('stays.perNight')}, ${status}`}
        title={selectable ? t('stays.selectThisRoom') : expanded ? t('stays.rooms.hideDetails') : t('stays.rooms.showDetails')}
      >
        <span className="stay-room-thumb" aria-hidden="true">
          {thumb ? <img src={thumb} alt="" loading="lazy" /> : <BedDouble size={24} />}
        </span>
        <span className="stay-room-info">
          <span className="stay-room-name">{r.name}</span>
          {!!facts && <span className="stay-room-facts">{facts}</span>}
          <span className="stay-room-price">
            <strong>{formatFcfa(r.nightly_price)}</strong>
            <small> / {t('stays.perNight')}</small>
            <span className={`stay-left stay-left--${statusClass}`}> · {status}</span>
          </span>
        </span>
        {selectable ? (
          // Radio: the room the bottom bar will book.
          <span className="stay-room-radio" aria-hidden="true" />
        ) : expanded ? (
          <ChevronUp size={20} aria-hidden="true" />
        ) : (
          <ChevronDown size={20} aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div className="stay-room-details" id={detailsId}>
          {!!r.images?.length && <RoomPhotos name={r.name} images={r.images} />}
          <span className="stay-row-sub">
            <BedDouble size={16} aria-hidden="true" />
            {facts}
          </span>
          {r.description && <p className="stay-room-desc">{r.description}</p>}
          {search.nights > 1 && !blocked && (
            <span className="stay-row-sub">{t('stays.totalFor', { total: formatFcfa(r.nightly_price * search.nights), nights: nightsLabel(t, search.nights) })}</span>
          )}
          {blocked && <span className="stay-room-blocked">{status}</span>}
          {children}
        </div>
      )}
    </li>
  )
}

/** Full-width room photos, one per swipe, with a "2 / 5" counter. */
function RoomPhotos({ name, images }: { name: string; images: string[] }) {
  const { t } = useLanguage()
  const [index, setIndex] = useState(0)
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (el.clientWidth) setIndex(Math.round(el.scrollLeft / el.clientWidth))
  }
  return (
    <div className="stay-room-photos" role="group" aria-label={t('stays.rooms.photosOf', { name })}>
      <div className="stay-room-photos-track" onScroll={onScroll} tabIndex={0}>
        {images.map((src, i) => (
          <img key={src} src={src} alt={t('stays.rooms.photoAlt', { name, n: i + 1 })} loading="lazy" />
        ))}
      </div>
      {images.length > 1 && (
        <span className="stay-room-photos-count" aria-hidden="true">
          {t('propertyDetails.photoCounter', { current: Math.min(index + 1, images.length), total: images.length })}
        </span>
      )}
    </div>
  )
}

/**
 * Booking inside an open room card. A free room is booked straight away:
 * with a deposit the room is held while the guest pays, then confirmed.
 * Either way the guest is reminded to message the host.
 */
function RoomBooking({
  room,
  propertyId,
  initialNote,
  search,
  checkOut,
  locale,
  directions,
  onMessageHost,
  onClose,
  onStale,
  onBarChange,
}: {
  room: RoomAvailability
  propertyId: string
  initialNote?: string
  search: StaySearch
  checkOut: string
  locale: string
  directions?: string
  onMessageHost?: () => void
  onClose: () => void
  onStale: () => void
  onBarChange?: (bar: StayBar) => void
}) {
  const { t } = useLanguage()
  const { user } = useAuth()
  const navigate = useNavigate()
  const base = useStayBase()
  const [terms, setTerms] = useState<StayTerms>(NO_DEPOSIT_TERMS)
  const [note, setNote] = useState(initialNote ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  // Once booked the card turns into a receipt that follows the booking's state.
  const [booking, setBooking] = useState<StayBooking | null>(null)
  const [paying, setPaying] = useState(false)
  const [sentPayment, setSentPayment] = useState(false)
  const [checking, setChecking] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetchStayTerms().then(setTerms)
  }, [])
  // Bring the opened panel into view and move focus to it for keyboard users.
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [])

  const quote = stayQuote(terms, room.nightly_price, search.nights)

  const submit = async () => {
    if (!user) {
      // Keep the room, dates, party and message through sign-in; they come back to this card.
      savePendingAction({
        kind: 'stay',
        propertyId,
        roomTypeId: room.room_type_id,
        roomName: room.name,
        checkIn: search.checkIn,
        nights: search.nights,
        guests: search.guests,
        note: note.trim(),
        total: quote.total,
      })
      navigate('/auth/login')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const id = await requestStayBooking({ roomTypeId: room.room_type_id, checkIn: search.checkIn, checkOut, guests: search.guests, note: note.trim() })
      const created = await fetchStayBooking(id)
      setBooking(created)
      onStale()
      if (awaitingDeposit(created)) setPaying(true)
    } catch (e) {
      setError(stayErrorMessage(e, t('stays.errors.generic')))
      onStale()
    } finally {
      setSubmitting(false)
    }
  }

  const label = !user ? t('stays.signInToBook') : quote.deposit > 0 ? t('stays.instant.bookAndPay') : t('stays.instant.bookNow')
  // The bottom bar calls the latest submit (it reads the note typed here).
  const submitRef = useRef(submit)
  submitRef.current = submit
  const submitFromBar = useCallback(() => submitRef.current(), [])
  useEffect(() => {
    if (!onBarChange) return
    if (booking) onBarChange({ kind: 'booked', bookingId: booking.id })
    else onBarChange({ kind: 'book', roomName: room.name, nights: search.nights, total: quote.total, label, submitting, submit: submitFromBar })
  }, [onBarChange, booking?.id, room.name, search.nights, quote.total, label, submitting, submitFromBar])

  const checkPayment = async () => {
    if (!booking) return
    setChecking(true)
    setError(null)
    try {
      const result = await checkStayPayment(booking.id)
      setInfo(result.status === 'successful' ? null : result.message)
      setBooking(await fetchStayBooking(booking.id))
    } catch (e) {
      setError(stayErrorMessage(e, t('stays.errors.generic')))
    } finally {
      setChecking(false)
    }
  }

  // Focus the receipt so screen readers announce it.
  useEffect(() => {
    if (booking) ref.current?.focus({ preventScroll: true })
  }, [booking?.id, booking?.payment_status, booking?.status])

  if (booking) {
    const held = awaitingDeposit(booking)
    // Requests made before instant booking (or while the database still runs the old flow).
    const request = booking.status === 'pending'
    const rest = Number(booking.total_amount) - Number(booking.deposit_amount)
    const due = booking.payment_due_at
      ? new Date(booking.payment_due_at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      : ''
    const title = request ? t('stays.requestSent') : held ? t('stays.instant.heldTitle') : t('stays.instant.bookedTitle')
    const body = request
      ? t('stays.receipt.body')
      : held
        ? t('stays.instant.heldBody', { amount: formatFcfa(booking.deposit_amount), time: due })
        : booking.payment_status === 'paid' || booking.payment_status === 'released'
          ? rest > 0 ? t('stays.instant.bookedPaid', { rest: formatFcfa(rest) }) : t('stays.instant.bookedPaidFull')
          : t('stays.instant.bookedNoDeposit')
    return (
      <div
        className={`stay-rooms-book stay-confirm${held ? ' is-held' : ''}`}
        id={`stay-book-${room.room_type_id}`}
        ref={ref}
        tabIndex={-1}
        role="status"
        aria-live="polite"
      >
        <div className="stay-confirm-head">
          {held ? <Clock size={28} aria-hidden="true" /> : <CheckCircle2 size={28} aria-hidden="true" />}
          <div>
            <strong>{title}</strong>
            <span>{body}</span>
          </div>
        </div>

        <div className="stay-confirm-ref">
          <span>{t('stays.receipt.bookingId')}</span>
          <strong>{stayRef(booking)}</strong>
        </div>
        {booking.booking_code && !held && <p className="stay-policy" style={{ margin: '-6px 0 0', fontSize: 12 }}>{t('stays.code.showHost')}</p>}

        <dl className="stay-rooms-book-sum">
          <div className="is-sub"><dt>{t('stays.detail.room')}</dt><dd>{room.name}</dd></div>
          <div className="is-sub"><dt>{t('stays.detail.dates')}</dt><dd>{formatStayRange(booking.check_in, booking.check_out, locale)}</dd></div>
          <div className="is-sub"><dt>{t('stays.receipt.stay')}</dt><dd>{nightsLabel(t, search.nights)} · {guestsLabel(t, booking.guests)}</dd></div>
          <div><dt>{t('stays.receipt.total')}</dt><dd>{formatFcfa(booking.total_amount)}</dd></div>
          {/* Older bookings paid only a deposit; full payments need no extra line. */}
          {Number(booking.deposit_amount) > 0 && Number(booking.deposit_amount) < Number(booking.total_amount) && (
            <div className="is-sub"><dt>{t('stays.deposit.afterAccept')}</dt><dd>{formatFcfa(booking.deposit_amount)}</dd></div>
          )}
          {booking.guest_note && (
            <div className="is-sub stay-confirm-note"><dt>{t('stays.noteLabel')}</dt><dd>{booking.guest_note}</dd></div>
          )}
        </dl>

        {error && <p className="stay-error" role="alert">{error}</p>}
        {info && <p className="stay-rooms-book-note"><Info size={14} aria-hidden="true" /><span>{info}</span></p>}

        {held && (
          <div className="stay-confirm-actions">
            <button type="button" className="stay-rooms-select" onClick={() => setPaying(true)}>
              <Smartphone size={16} aria-hidden="true" /> {t('stays.instant.payDeposit', { amount: formatFcfa(booking.deposit_amount) })}
            </button>
            {sentPayment && (
              <button type="button" className="stay-confirm-directions" onClick={checkPayment} disabled={checking} aria-busy={checking}>
                {checking ? <Loader2 size={16} className="stay-rooms-spin" aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
                {t('stays.deposit.check')}
              </button>
            )}
          </div>
        )}

        {/* Free on the calendar is not a promise the host has seen it: ask them to confirm. */}
        {!request && onMessageHost && (
          <div className="stay-confirm-remind">
            <MessageIcon size={18} aria-hidden="true" />
            <div>
              <strong>{t('stays.instant.confirmTitle')}</strong>
              <span>{t('stays.instant.confirmBody')}</span>
            </div>
            <button type="button" onClick={onMessageHost}>{t('stays.messageHost')}</button>
          </div>
        )}

        <div className="stay-confirm-actions">
          {/* With the bottom bar in use, "View booking" lives there. */}
          {!onBarChange && (
            <button
              type="button"
              className={held ? 'stay-confirm-directions' : 'stay-rooms-select'}
              onClick={() => navigate(`${base}/stays/my?booking=${booking.id}`)}
            >
              {t('stays.receipt.viewBooking')}
            </button>
          )}
          {directions && (
            <a
              className="stay-confirm-directions"
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(directions)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation size={16} aria-hidden="true" /> {t('stays.receipt.directions')}
            </a>
          )}
        </div>

        {paying && held && (
          <DepositDialog
            booking={booking}
            defaultPhone={(user as { phone?: string | null } | null)?.phone}
            onClose={() => setPaying(false)}
            onSent={(message) => {
              setPaying(false)
              setSentPayment(true)
              setInfo(message || t('stays.instant.paymentPending'))
            }}
            onPaid={async () => {
              setPaying(false)
              setSentPayment(false)
              setInfo(null)
              try {
                setBooking(await fetchStayBooking(booking.id))
              } catch {
                /* the receipt keeps its last state; Check payment refreshes it */
              }
              onStale()
            }}
          />
        )}
      </div>
    )
  }

  return (
    <div
      className="stay-rooms-book"
      id={`stay-book-${room.room_type_id}`}
      ref={ref}
      tabIndex={-1}
      role="region"
      aria-label={t('stays.bookRoomLabel', { name: room.name })}
    >
      <div className="stay-rooms-book-head">
        <span>
          <strong>{formatStayRange(search.checkIn, checkOut, locale)}</strong>
          <span>{nightsLabel(t, search.nights)} · {guestsLabel(t, search.guests)}</span>
        </span>
        <button type="button" className="stay-rooms-book-close" onClick={onClose} aria-label={t('common.close', 'Close')}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <label className="stay-rooms-book-field">
        {t('stays.noteLabel')}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('stays.notePlaceholder')} maxLength={500} />
      </label>

      <dl className="stay-rooms-book-sum">
        <div className="is-line">
          <dt>{t('stays.nightsTimesPrice', { nights: search.nights, price: formatFcfa(room.nightly_price) })}</dt>
          <dd>{formatFcfa(quote.total)}</dd>
        </div>
        <div className="is-total"><dt>{t('stays.receipt.total')}</dt><dd>{formatFcfa(quote.total)}</dd></div>
        {quote.atProperty > 0 && (
          <>
            <div className="is-sub"><dt>{t('stays.deposit.afterAccept')}</dt><dd>{formatFcfa(quote.deposit)}</dd></div>
            <div className="is-sub"><dt>{t('stays.deposit.atProperty')}</dt><dd>{formatFcfa(quote.atProperty)}</dd></div>
          </>
        )}
      </dl>

      {error && <p className="stay-error" role="alert">{error}</p>}

      {!onBarChange && (
        <button type="button" className="stay-rooms-select stay-rooms-book-go" onClick={submit} disabled={submitting} aria-busy={submitting}>
          {submitting && <Loader2 size={16} className="stay-rooms-spin" aria-hidden="true" />}
          {label}
        </button>
      )}

      {quote.deposit > 0 && (
        <p className="stay-rooms-book-note">
          <Info size={14} aria-hidden="true" />
          <span>
            {`${t('stays.deposit.bookNote')} ${terms.free_cancel_days > 0 ? t('stays.deposit.policy', { days: terms.free_cancel_days, late: terms.late_refund_bps / 100 }) : t('stays.deposit.policyNone', { late: terms.late_refund_bps / 100 })}`}
          </span>
        </p>
      )}
      <p className="stay-rooms-book-note">
        <MessageIcon size={14} aria-hidden="true" />
        <span>{t('stays.instant.beforeBook')}</span>
      </p>
    </div>
  )
}
