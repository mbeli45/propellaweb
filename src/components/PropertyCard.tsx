import React, { useCallback, useMemo } from 'react'
import type { StayFit } from '@/hooks/useStayAvailability'
import { useNavigate } from 'react-router-dom'
import { MapPin, BedDouble, Bath, Ruler, Share2, Edit, Trash2, Play, ShieldCheck, Heart, Home as HomeIcon } from 'lucide-react'
import { useLanguage } from '@/contexts/I18nContext'
import { useDialog } from '@/contexts/DialogContext'
import { useShare } from '@/hooks/useShare'
import { isVideoUrl } from '@/utils/videoUtils'
import { formatLastVerified, isAvailabilityStale } from '@/hooks/usePropertyAvailability'
import { useAuth } from '@/contexts/AuthContext'
import { isReservedByViewer } from '@/lib/propertyVisibility'
import { AMENITY_ICONS } from '@/components/stays/StayUI'
import { useSavedIds } from '@/hooks/useSavedProperties'
import { useSignInPrompt } from '@/hooks/useSignInPrompt'
import ModerationActions from '@/components/moderation/ModerationActions'
import VerifiedBadge from '@/components/listing/VerifiedBadge'
import {
  advanceLabel,
  advanceRange,
  cleanTitle,
  fcfa,
  moveInFrom,
  propertyTypeLabel,
  rentPrices,
  shortLocation,
  specParts,
} from '@/components/listing/listingFormat'
import './PropertyCard.css'
import VideoThumbnail from './VideoThumbnail'

export interface PropertyData {
  id: string
  title: string
  price: number
  location: string
  town?: string // Town/city where property is located (e.g., Yaoundé, Douala, Buea)
  image: string
  images?: string[]
  type: 'rent' | 'sale' | 'stay'
  property_type?: string | null
  bedrooms?: number
  bathrooms?: number
  area?: number
  kitchen?: number
  latitude?: number
  longitude?: number
  category: 'budget' | 'standard' | 'premium' | 'luxury'
  /** Owner is a verified agent (profiles.is_verified_agent). */
  isVerified?: boolean
  /** The listing itself passed document verification (verification_status = 'approved'). */
  listingVerified?: boolean
  description?: string
  amenities?: string[]
  reservationFee?: number
  advance_months_min?: number
  advance_months_max?: number
  rent_period?: 'monthly' | 'yearly' | null
  /** Sale listings: the seller's land title status, as they state it. */
  land_title?: 'titre_foncier' | 'in_progress' | 'none' | string | null
  /** Stays only. */
  stay_kind?: string | null
  check_in_time?: string | null
  check_out_time?: string | null
  owner_review_pending?: boolean;
  status?: string
  /** Set by trigger when someone books a visit; only that user still sees the listing. */
  reserved_by?: string
  /** Last time the owner confirmed the listing is still on the market. */
  availability_confirmed_at?: string | null
  owner_id: string
  owner?: {
    id: string
    full_name?: string
    avatar_url?: string
    phone?: string
    email?: string
    role?: string
    is_verified_agent?: boolean
  }
}

export type CardVariant = 'card' | 'list'

interface PropertyCardProps {
  property: PropertyData
  /** Big photo card (default) or a compact row for lists and results. */
  variant?: CardVariant
  horizontal?: boolean
  isOwner?: boolean
  onEdit?: () => void
  onDelete?: () => void
  onShare?: () => void
  onRemoveSaved?: () => void // Shown on the Saved properties page to unsave
  /** Owner-only: re-confirm the listing is still on the market. */
  onConfirmAvailability?: () => void
  confirmingAvailability?: boolean
  onClick?: () => void
  source?: string
  /** Stays on Home: what's free for the guest's dates (price and rooms left). */
  stayFit?: StayFit | null
}

/**
 * A listing in the fixed order used across Propella: price, money line,
 * title, place, specs. Same design as the app's card, as a big photo card
 * or a compact list row.
 */
export default function PropertyCard({
  property,
  variant = 'card',
  horizontal = false,
  isOwner = false,
  onEdit,
  onDelete,
  onShare,
  onRemoveSaved,
  onConfirmAvailability,
  confirmingAvailability = false,
  onClick,
  source,
  stayFit,
}: PropertyCardProps) {
  const { user } = useAuth()
  const { t, currentLanguage } = useLanguage()
  const { alert } = useDialog()
  const navigate = useNavigate()
  const { shareProperty } = useShare()
  const promptSignIn = useSignInPrompt()
  const { isSaved, toggle } = useSavedIds(user?.id)
  const isList = variant === 'list'
  const saved = !!onRemoveSaved || isSaved(property.id)
  const availabilityStale = isAvailabilityStale(property.availability_confirmed_at)
  // The "more" menu (report, block) for anyone except the owner.
  const canModerate = !isOwner && !!property.owner_id && (!user || user.id !== property.owner_id)
  const showActions = source !== 'agent_profile'
  const showHeart = showActions && !isOwner

  const handleClick = () => {
    if (onClick) onClick()
    else navigate(`/property/${property.id}`)
  }

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (property.owner_review_pending) return
    if (onShare) onShare()
    else await shareProperty(property)
  }

  const handleHeart = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (onRemoveSaved) {
      onRemoveSaved()
      return
    }
    if (!user) {
      promptSignIn(t('auth.signInPromptSave'))
      return
    }
    const result = await toggle(property.id)
    if (!result.ok && 'error' in result && result.error) alert(t('saved.saveFailed'), 'error', t('common.error'))
  }, [onRemoveSaved, user, promptSignIn, t, toggle, property.id, alert])

  // A photo first; a video's poster when there is no photo.
  const displayMedia = useMemo(() => {
    const candidates = [...(property.images || []), ...(property.image ? [property.image] : [])]
    const firstImage = candidates.find((url) => url && !isVideoUrl(url))
    if (firstImage) return { url: firstImage, isVideo: false }
    const firstVideo = candidates.find((url) => url && isVideoUrl(url))
    if (firstVideo) return { url: firstVideo, isVideo: true }
    return null
  }, [property.image, property.images])

  const hasVideo = useMemo(
    () => [...(property.images || []), property.image].some((url) => !!url && isVideoUrl(url)),
    [property.image, property.images],
  )

  // ---- Facts, in the fixed order: price, money line, title, place, specs ----
  const isStay = property.type === 'stay'
  const isRent = property.type === 'rent'
  const { monthlyPrice, yearlyPrice } = isRent ? rentPrices(property) : { monthlyPrice: 0, yearlyPrice: 0 }
  const mainPrice = isStay ? (stayFit?.fromPrice ?? property.price) : isRent ? monthlyPrice : property.price
  const period = isStay ? t('listing.perNight') : isRent ? t('listing.perMonth') : null
  const advance = isRent ? advanceRange(property) : null
  const moveIn = moveInFrom(property)
  const moneyLine = isRent
    ? moveIn && advance
      ? t('listing.moveInFrom', { amount: fcfa(moveIn), advance: advanceLabel(t, advance) })
      : yearlyPrice ? t('listing.perYear', { amount: fcfa(yearlyPrice) }) : ''
    : property.type === 'sale' && property.area && property.price
      ? t('listing.perSqm', { amount: fcfa(property.price / property.area) })
      : ''
  const stayLine = isStay && stayFit && !stayFit.noRooms
    ? {
        text: stayFit.full ? t('stays.fullForDates') : t('stays.roomsLeftForDates', { count: stayFit.roomsLeft }),
        tone: stayFit.full ? 'full' : stayFit.roomsLeft <= 2 ? 'low' : 'ok',
      }
    : null
  const typeTag = isStay
    ? (property.stay_kind ? t(`stays.kinds.${property.stay_kind}`) : t('stays.typeLabel'))
    : propertyTypeLabel(t, property.property_type)
  const dealTag = isStay ? null : isRent ? t('listing.forRent') : t('listing.forSale')
  const place = shortLocation(property) || t('propertyCard.locationNotSpecified')
  const displayTitle = cleanTitle(property.title) || t('propertyCard.untitledProperty')
  const specs = specParts(t, property)
  const reservedByMe = isReservedByViewer(property, user?.id)
  const statusLabel = isOwner && property.status
    ? property.owner_review_pending
      ? t('identity.listingInReview')
      : t(`propertyStatus.${property.status}`, property.status.charAt(0).toUpperCase() + property.status.slice(1))
    : null

  const media = displayMedia ? (
    displayMedia.isVideo ? (
      <VideoThumbnail src={displayMedia.url} alt="" className="pc-image" />
    ) : (
      <img
        src={displayMedia.url}
        alt=""
        className="pc-image"
        loading="lazy"
        decoding="async"
        onError={(e) => { e.currentTarget.style.visibility = 'hidden' }}
      />
    )
  ) : (
    // No photo yet: a neutral placeholder, never a stretched logo.
    <div className="pc-image pc-no-photo">
      <HomeIcon size={isList ? 28 : 40} aria-hidden="true" />
      <span>{t('listing.noPhoto')}</span>
    </div>
  )

  const heartButton = showHeart ? (
    <button
      type="button"
      className={`pc-icon-btn${isList ? ' pc-icon-btn--flat' : ''}${saved ? ' is-saved' : ''}`}
      onClick={handleHeart}
      aria-label={saved ? t('saved.removeFromSaved') : t('saved.addToSaved')}
      aria-pressed={saved}
    >
      <span className="pc-circle"><Heart size={isList ? 20 : 18} fill={saved ? 'currentColor' : 'none'} /></span>
    </button>
  ) : null

  const ownerButtons = isOwner && showActions ? (
    <>
      <button
        type="button"
        className="pc-icon-btn"
        onClick={handleShare}
        disabled={property.owner_review_pending}
        title={property.owner_review_pending ? t('identity.listingInReview') : undefined}
        aria-label={t('listing.share')}
      >
        <span className="pc-circle"><Share2 size={16} /></span>
      </button>
      {onEdit && (
        <button type="button" className="pc-icon-btn" onClick={(e) => { e.stopPropagation(); onEdit() }} aria-label={t('common.edit')}>
          <span className="pc-circle"><Edit size={16} /></span>
        </button>
      )}
      {onDelete && (
        <button type="button" className="pc-icon-btn pc-icon-btn--danger" onClick={(e) => { e.stopPropagation(); onDelete() }} aria-label={t('common.delete')}>
          <span className="pc-circle"><Trash2 size={16} /></span>
        </button>
      )}
    </>
  ) : null

  const moreButton = canModerate && showActions && !isList ? (
    // Stops the click reaching the card; the menu has share, report and block.
    <span className="pc-more" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <ModerationActions
        targetUserId={property.owner_id}
        targetUserName={property.owner?.full_name}
        contentType="property"
        contentId={property.id}
        size="compact"
        mode="menu"
        triggerClassName="pc-icon-btn"
        extraActions={property.owner_review_pending ? [] : [{
          key: 'share',
          label: t('listing.share'),
          Icon: Share2,
          onClick: () => { void (onShare ? onShare() : shareProperty(property)) },
        }]}
      />
    </span>
  ) : null

  const badge = onConfirmAvailability ? (
    <button
      type="button"
      className={`pc-confirm${availabilityStale ? ' is-stale' : ''}`}
      onClick={(e) => { e.stopPropagation(); onConfirmAvailability() }}
      disabled={confirmingAvailability}
    >
      <ShieldCheck size={12} aria-hidden="true" />
      <span>
        {availabilityStale
          ? t('availability.confirmStillAvailable', 'Confirm still available')
          : formatLastVerified(property.availability_confirmed_at, t, currentLanguage)}
      </span>
    </button>
  ) : showActions ? (
    <VerifiedBadge confirmedAt={property.availability_confirmed_at} onPhoto compact={isList} />
  ) : null

  const priceRow = (
    <p className="pc-price-row">
      <span className="pc-price">{isStay ? t('listing.fromPrice', { price: fcfa(mainPrice) }) : fcfa(mainPrice)}</span>
      {period ? <span className="pc-period"> / {period}</span> : null}
    </p>
  )

  const specsRow = isStay ? (() => {
    // Amenities we have an icon for; free-text ones stay on the stay page.
    const known = (property.amenities || []).filter((a) => AMENITY_ICONS[a])
    if (!known.length) return null
    const shown = known.slice(0, horizontal ? 3 : 4)
    return (
      <ul className="pc-specs" aria-label={t('propertyDetails.amenities', 'Amenities')}>
        {shown.map((a) => {
          const Icon = AMENITY_ICONS[a]
          return (
            <li key={a} className="pc-spec">
              <Icon size={14} aria-hidden="true" />
              <span>{t(`stays.amenities.${a}`, a)}</span>
            </li>
          )
        })}
        {known.length > shown.length && <li className="pc-spec">+{known.length - shown.length}</li>}
      </ul>
    )
  })() : specs.length > 0 ? (
    <ul className="pc-specs" aria-label={specs.join(', ')}>
      {!!property.bedrooms && <li className="pc-spec"><BedDouble size={14} aria-hidden="true" /><span>{specs[0]}</span></li>}
      {!!property.bathrooms && <li className="pc-spec"><Bath size={14} aria-hidden="true" /><span>{specs[property.bedrooms ? 1 : 0]}</span></li>}
      {!!property.area && <li className="pc-spec"><Ruler size={14} aria-hidden="true" /><span>{property.area} m²</span></li>}
    </ul>
  ) : null

  const label = [displayTitle, fcfa(mainPrice), place].filter(Boolean).join(', ')

  if (isList) {
    return (
      <div
        className="property-card pc-list"
        onClick={handleClick}
        onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === 'Enter') handleClick() }}
        tabIndex={0}
        role="link"
        aria-label={label}
      >
        <div className="pc-list-media">
          {media}
          {hasVideo && (
            <span className="pc-video-dot" aria-hidden="true"><Play size={10} fill="currentColor" /></span>
          )}
          {badge && <div className="pc-list-badge">{badge}</div>}
        </div>
        <div className="pc-list-body">
          <div className="pc-list-top">
            <div style={{ flex: 1, minWidth: 0 }}>{priceRow}</div>
            {heartButton}
            {ownerButtons}
          </div>
          <p className="pc-list-title">{displayTitle}</p>
          <p className="pc-list-place">{place}</p>
          <p className="pc-list-specs">
            {stayLine
              ? <span className={`pc-stay-fit pc-stay-fit--${stayLine.tone}`}>{stayLine.text}</span>
              : [typeTag, ...specs].filter(Boolean).join(' · ')}
          </p>
          {statusLabel && <span className="pc-tag pc-tag--status">{statusLabel}</span>}
          {reservedByMe && <span className="pc-tag pc-tag--booked">{t('propertyCard.bookedByYou', 'Booked by you')}</span>}
        </div>
      </div>
    )
  }

  return (
    <div
      className={`property-card pc-card${horizontal ? ' horizontal' : ''}`}
      onClick={handleClick}
      onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === 'Enter') handleClick() }}
      tabIndex={0}
      role="link"
      aria-label={label}
    >
      <div className="pc-media">
        {media}
        {/* Tags on the photo: what it is and the deal. */}
        <div className="pc-tags" aria-hidden="true">
          {typeTag && <span className="pc-photo-tag">{typeTag}</span>}
          {dealTag && <span className="pc-photo-tag">{dealTag}</span>}
        </div>
        {showActions && (
          <div className="pc-actions">
            {heartButton}
            {ownerButtons}
            {moreButton}
          </div>
        )}
        {badge && <div className="pc-badge">{badge}</div>}
        {hasVideo && (
          <span className="pc-video-chip" aria-hidden="true">
            <Play size={10} fill="currentColor" />
            {t('listing.video')}
          </span>
        )}
      </div>
      <div className="pc-body">
        {priceRow}
        {stayLine ? (
          <p className={`pc-money pc-stay-fit pc-stay-fit--${stayLine.tone}`}>{stayLine.text}</p>
        ) : (
          <p className="pc-money">{moneyLine}</p>
        )}
        <h3 className="pc-title">{displayTitle}</h3>
        <p className="pc-place">
          <MapPin size={14} aria-hidden="true" />
          <span>{place}</span>
        </p>
        {specsRow}
        {statusLabel && <span className="pc-tag pc-tag--status">{statusLabel}</span>}
        {reservedByMe && <span className="pc-tag pc-tag--booked">{t('propertyCard.bookedByYou', 'Booked by you')}</span>}
      </div>
    </div>
  )
}
