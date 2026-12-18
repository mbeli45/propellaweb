import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarCheck, CalendarClock, Eye, HeartHandshake as Handshake, History, Home as HomeIcon, MapPin, Navigation } from 'lucide-react'
import { MessageIcon } from '@/components/ui/MessageIcon'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/I18nContext'
import { useAgentPropertyReservations } from '@/hooks/useReservations'
import { useReservationDeals, dealNeedsAction } from '@/hooks/useReservationDeals'
import { statusLabel as dealStatusLabel } from '@/lib/deals'
import SectionSwitch from '@/components/SectionSwitch'
import { ReservationCardSkeleton } from '@/components/skeletons'
import {
  Banner,
  CardAction,
  CardButton,
  DealStrip,
  ReservationCard,
  ReservationSectionView,
  ReservationToolbar,
  ReservationsHeader,
  ReservationsPage,
  formatFcfa,
  formatVisitSlot,
  groupReservations,
  isVisitToday,
  reservationRef,
  sectionOf,
} from '@/components/reservations/ReservationUI'
import VisitDateSheet, { type VisitChoice } from '@/components/VisitDateSheet'
import { VISIT_SLOTS, choiceFromReservation } from '@/lib/visitSlots'
import { confirmVisitTime, proposeVisitTime, visitTimeState } from '@/lib/visitTime'
import OwnerQuestions from '@/components/listing/OwnerQuestions'

const STATUS_FILTERS = ['confirmed', 'pending', 'completed', 'cancelled'] as const

export default function AgentReservations() {
  const { user } = useAuth()
  const { t, currentLanguage } = useLanguage()
  const navigate = useNavigate()
  const locale = currentLanguage === 'fr' ? 'fr-FR' : 'en-US'

  // The query joins each visitor's profile (name, email, phone, avatar), so no
  // per-reservation profile lookups are needed.
  const { reservations, loading, error, refetch } = useAgentPropertyReservations(user?.id || '')
  const reservationDeals = useReservationDeals(user?.id)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  // Agreeing the visit time: the visit being re-proposed, which action is busy, and the last error.
  const [suggesting, setSuggesting] = useState<any | null>(null)
  const [timeBusy, setTimeBusy] = useState<string | null>(null)
  const [timeError, setTimeError] = useState<string | null>(null)
  const closeSuggest = useCallback(() => setSuggesting(null), [])

  useEffect(() => {
    if (user?.id) refetch()
  }, [user?.id, refetch])

  const visibleReservations = useMemo(() => reservations.filter((reservation: any) => {
    const query = search.trim().toLocaleLowerCase()
    const matchesFilter =
      statusFilter === 'all' ||
      (statusFilter === 'today' ? sectionOf(reservation) === 'today' : reservation.status === statusFilter)
    return matchesFilter && (!query ||
      [
        reservation.property?.title,
        reservation.property?.location,
        reservation.user?.full_name,
        reservation.user?.email,
        reservation.user?.phone,
        reservation.id,
        reservationRef(reservation.id),
      ].some((value: string | undefined) => value?.toLocaleLowerCase().includes(query)))
  }), [reservations, statusFilter, search])

  const groups = useMemo(() => groupReservations(visibleReservations), [visibleReservations])

  const filterOptions = useMemo(() => [
    { key: 'all', label: t('reservations.filterAll'), count: reservations.length },
    { key: 'today', label: t('reservations.filterToday'), count: reservations.filter((r: any) => sectionOf(r) === 'today').length },
    ...STATUS_FILTERS.map(status => ({
      key: status,
      label: t(`reservations.${status}`),
      count: reservations.filter((r: any) => r.status === status).length,
    })),
  ], [reservations, t])

  const statusLabel = (status: string) => {
    const key = `reservations.${status}`
    const label = t(key)
    return label === key ? status.charAt(0).toUpperCase() + status.slice(1) : label
  }

  const paymentLabel = (reservation: any) => {
    if (reservation.payment_status === 'failed') return t('reservations.failed')
    if (reservation.payment_status === 'pending') return t('reservations.paymentPending')
    return t('reservations.paid')
  }

  const propertyIdOf = (reservation: any) => reservation.property?.id || reservation.property_id || null

  const handleDirections = (reservation: any) => {
    const location = reservation.property?.location
    if (!location) return
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`, '_blank', 'noopener')
  }

  const handleConfirmTime = async (reservation: any) => {
    setTimeBusy(reservation.id)
    setTimeError(null)
    try {
      await confirmVisitTime(reservation.id)
      await refetch()
    } catch (e: any) {
      setTimeError(e?.message || t('visitTime.failed'))
    } finally {
      setTimeBusy(null)
    }
  }

  const handleSuggestTime = async (choice: VisitChoice) => {
    const reservation = suggesting
    const slot = VISIT_SLOTS.find((x) => x.key === choice.slot)
    if (!reservation || !slot) return
    setTimeBusy(reservation.id)
    setTimeError(null)
    try {
      await proposeVisitTime(reservation.id, choice.date, `${slot.start}:00`)
      setSuggesting(null)
      await refetch()
    } catch (e: any) {
      setTimeError(e?.message || t('visitTime.failed'))
      setSuggesting(null)
    } finally {
      setTimeBusy(null)
    }
  }

  const openDeal = (reservationId?: string) =>
    navigate(reservationId ? `/agent/deals?reservation=${reservationId}` : '/agent/deals')

  const renderDeal = (reservation: any) => {
    const deal = reservationDeals.byReservation.get(reservation.id)
    if (!deal) return undefined
    const attention = !!user?.id && dealNeedsAction(deal, user.id)
    return (
      <DealStrip
        icon={Handshake}
        label={t('reservations.dealLabel')}
        status={dealStatusLabel(deal.status)}
        actionLabel={attention ? t('reservations.dealActionNeeded') : t('reservations.trackDeal')}
        attention={attention}
        onClick={() => openDeal(reservation.id)}
      />
    )
  }

  const renderCard = (reservation: any, variant: 'hero' | 'compact') => {
    const propertyId = propertyIdOf(reservation)
    const timeState = visitTimeState(reservation)
    const actions: CardAction[] = []
    // The visitor's proposed time needs the agent's answer first: confirm it,
    // or suggest another (the visitor then accepts it).
    if (timeState === 'awaitingAgent') {
      actions.push(
        {
          key: 'confirm-time',
          label: t('visitTime.confirm'),
          icon: CalendarCheck,
          tone: 'primary',
          onClick: () => handleConfirmTime(reservation),
          busy: timeBusy === reservation.id,
          disabled: !!timeBusy && timeBusy !== reservation.id,
        },
        {
          key: 'suggest-time',
          label: t('visitTime.suggest'),
          icon: CalendarClock,
          tone: 'secondary',
          onClick: () => setSuggesting(reservation),
          disabled: !!timeBusy,
        },
      )
    }
    if (reservation.user_id) {
      actions.push({
        key: 'message',
        label: t('agentReservations.messageVisitor'),
        icon: MessageIcon,
        tone: timeState === 'awaitingAgent' ? 'neutral' : variant === 'hero' ? 'primary' : 'secondary',
        onClick: () => navigate(`/agent/messages/${reservation.user_id}`),
      })
    }
    if (propertyId) {
      actions.push({ key: 'listing', label: t('reservations.viewDetails'), icon: Eye, tone: 'neutral', onClick: () => navigate(`/property/${propertyId}`) })
    }
    // Agents cannot complete a visit - the visitor does, and that is what
    // releases the agent's share of the fee - so explain rather than offer it.
    const hint =
      timeState === 'awaitingAgent'
        ? t('visitTime.agentHint')
        : timeState === 'awaitingVisitor'
          ? t('visitTime.waitingVisitor')
          : reservation.status === 'confirmed'
            ? t('agentReservations.completionHint')
            : reservation.status === 'pending'
              ? t('agentReservations.pendingHint')
              : undefined
    const scheduleLabel =
      timeState === 'agreed'
        ? t('visitTime.agreed')
        : timeState === 'awaitingAgent'
          ? t('visitTime.proposedByVisitor')
          : timeState === 'awaitingVisitor'
            ? t('visitTime.youSuggested')
            : t('reservations.scheduled')

    return (
      <ReservationCard
        key={reservation.id}
        reservation={reservation}
        variant={variant}
        statusLabel={statusLabel(reservation.status)}
        heroBadge={isVisitToday(reservation) ? t('reservations.heroToday') : t('reservations.heroDue')}
        person={{
          name: reservation.user?.full_name || t('reservations.unknownUser'),
          subtitle: reservation.user?.phone || reservation.user?.email || t('agentReservations.visitor'),
          avatarUrl: typeof reservation.user?.avatar_url === 'string' ? reservation.user.avatar_url : null,
        }}
        schedule={{ label: scheduleLabel, value: formatVisitSlot(reservation, locale) }}
        amount={{ label: paymentLabel(reservation), value: formatFcfa(reservation.amount) }}
        hint={hint}
        deal={renderDeal(reservation)}
        actions={actions}
        footerAction={variant === 'hero' && reservation.property?.location ? {
          key: 'directions',
          label: t('reservations.getDirections'),
          icon: Navigation,
          tone: 'ghost',
          onClick: () => handleDirections(reservation),
        } : undefined}
        onOpen={propertyId ? () => navigate(`/property/${propertyId}`) : undefined}
      />
    )
  }

  const showSkeleton = loading && reservations.length === 0

  return (
    <ReservationsPage label={t('agentReservations.pageTitle')}>
      <ReservationsHeader
        title={t('agentReservations.pageTitle')}
        onBack={(window.history.state?.idx ?? 0) > 0 ? () => navigate(-1) : undefined}
        backLabel={t('common.back')}
        count={reservations.length}
        subtitle={t('agentReservations.subtitle')}
      >
        {/* Deals share the Bookings tab; the badge counts deals waiting on the agent. */}
        <SectionSwitch
          label={t('navigation.bookings')}
          items={[
            { to: '/agent/reservations', label: t('navigation.bookings') },
            { to: '/agent/deals', label: t('reservations.dealsButton'), badge: reservationDeals.needsActionCount },
          ]}
        />
      </ReservationsHeader>

      {reservations.length > 0 && (
        <ReservationToolbar
          search={search}
          onSearch={setSearch}
          placeholder={t('reservations.searchPlaceholder')}
          options={filterOptions}
          value={statusFilter}
          onChange={setStatusFilter}
          label={t('agentReservations.pageTitle')}
        />
      )}

      {timeError && <p className="rsv-error" role="alert">{timeError}</p>}

      {/* Pre-visit questions from visitors, answered with one click. */}
      {!!user?.id && <OwnerQuestions ownerId={user.id} />}

      {reservationDeals.needsActionCount > 0 && (
        <Banner
          icon={Handshake}
          title={t('agentReservations.dealsTitle')}
          body={t('agentReservations.dealsBodyActive', { count: reservationDeals.activeCount })}
          attention={t('reservations.dealsNeedAction', { count: reservationDeals.needsActionCount })}
          primary={{ label: t('agentReservations.openDeals'), onClick: () => openDeal() }}
        />
      )}

      {showSkeleton ? (
        <div style={{ marginTop: 20 }}>
          <ReservationCardSkeleton count={3} />
        </div>
      ) : error && reservations.length === 0 ? (
        <p className="rsv-error" role="alert">{error}</p>
      ) : reservations.length === 0 ? (
        <div className="rsv-empty">
          <span className="rsv-empty-icon" aria-hidden="true"><CalendarClock size={40} strokeWidth={1.5} /></span>
          <h2>{t('agentReservations.emptyBookingsTitle')}</h2>
          <p>{t('agentReservations.emptyBookingsBody')}</p>
          <CardButton label={t('agentReservations.myListings')} icon={HomeIcon} tone="primary" onClick={() => navigate('/agent')} />
        </div>
      ) : visibleReservations.length === 0 ? (
        <div className="rsv-empty">
          <p>{t('reservations.noMatches')}</p>
          <CardButton label={t('reservations.filterAll')} tone="ghost" onClick={() => { setSearch(''); setStatusFilter('all') }} />
        </div>
      ) : (
        <>
          {groups.today.length > 0 && (
            <ReservationSectionView icon={MapPin} title={t('reservations.sectionToday')} live={t('reservations.liveToday')} hero>
              {groups.today.map((r: any) => renderCard(r, 'hero'))}
            </ReservationSectionView>
          )}
          {groups.upcoming.length > 0 && (
            <ReservationSectionView icon={CalendarClock} title={t('reservations.sectionUpcoming')} meta={t('reservations.sectionCount', { count: groups.upcoming.length })}>
              {groups.upcoming.map((r: any) => renderCard(r, 'compact'))}
            </ReservationSectionView>
          )}
          {groups.past.length > 0 && (
            <ReservationSectionView icon={History} title={t('reservations.sectionPast')} meta={t('reservations.sectionCount', { count: groups.past.length })}>
              {groups.past.map((r: any) => renderCard(r, 'compact'))}
            </ReservationSectionView>
          )}
        </>
      )}

      {/* Suggest another day and slot for a visit; the visitor then accepts it. */}
      {suggesting && (
        <VisitDateSheet
          mode="suggest"
          title={suggesting.property?.title || t('reservations.viewDetails')}
          place={suggesting.user?.full_name || undefined}
          photo={Array.isArray(suggesting.property?.images) ? suggesting.property.images[0] : undefined}
          initial={choiceFromReservation(suggesting)}
          busy={timeBusy === suggesting.id}
          onClose={closeSuggest}
          onContinue={handleSuggestTime}
        />
      )}
    </ReservationsPage>
  )
}
