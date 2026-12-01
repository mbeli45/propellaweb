import { useMemo } from 'react'
import type { StayFit } from '@/hooks/useStayAvailability'
import { useNavigate } from 'react-router-dom'
import { MapPin, BedDouble, Bath, Share2, Edit, Trash2, Play, ShieldCheck } from 'lucide-react'
import { useThemeMode } from '@/contexts/ThemeContext'
import { useLanguage } from '@/contexts/I18nContext'
import { getColors } from '@/constants/Colors'
import { calculateRentPrices, formatPrice as formatPriceUtil } from '@/utils/shareUtils'
import { useShare } from '@/hooks/useShare'
import { isVideoUrl } from '@/utils/videoUtils'
import { formatLastVerified, isAvailabilityStale } from '@/hooks/usePropertyAvailability'
import { useAuth } from '@/hooks/useAuth'
import { isReservedByViewer } from '@/lib/propertyVisibility'
import { AMENITY_ICONS } from '@/components/stays/StayUI'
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


interface PropertyCardProps {
  property: PropertyData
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

export default function PropertyCard({
  property,
  horizontal = false,
  isOwner = false,
  onEdit,
  onDelete,
  onShare,
  onRemoveSaved,
  onConfirmAvailability,
  confirmingAvailability = false,
  onClick,
  stayFit,
}: PropertyCardProps) {
  const { user } = useAuth()
  const { colorScheme } = useThemeMode()
  const { t, currentLanguage } = useLanguage()
  const Colors = getColors(colorScheme)
  const navigate = useNavigate()
  const { shareProperty } = useShare()

  const handleClick = () => {
    if (onClick) {
      onClick()
    } else {
      navigate(`/property/${property.id}`)
    }
  }

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (property.owner_review_pending) return
    if (onShare) {
      onShare()
    } else {
      await shareProperty(property)
    }
  }

  const displayMedia = useMemo(() => {
    const candidates = [
      ...(property.images || []),
      ...(property.image ? [property.image] : []),
    ]
    const firstImage = candidates.find((url) => url && !isVideoUrl(url))
    if (firstImage) return { url: firstImage, isVideo: false }
    const firstVideo = candidates.find((url) => url && isVideoUrl(url))
    if (firstVideo) return { url: firstVideo, isVideo: true }
    return { url: '/property-video-placeholder.svg', isVideo: false }
  }, [property.image, property.images])


  return (
    <div
      className={`property-card ${horizontal ? 'horizontal' : ''}`}
      onClick={handleClick}
      tabIndex={0}
      role="link"
      aria-label={property.title || t('propertyCard.untitledProperty')}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && event.key === 'Enter') handleClick()
      }}
      style={{
        backgroundColor: Colors.white,
        borderRadius: '16px',
        overflow: 'hidden',
        cursor: 'pointer',
        boxShadow: colorScheme === 'dark'
          ? '0 2px 8px rgba(0, 0, 0, 0.3)'
          : '0 2px 8px rgba(0, 0, 0, 0.08)',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
      }}
    >
      <div
        className="property-card-image-container"
        style={{
          position: 'relative',
          aspectRatio: '16 / 10',
          overflow: 'hidden',
        }}
      >
        {displayMedia.isVideo ? (
          <>
            <VideoThumbnail src={displayMedia.url} alt={property.title} className="property-card-image" />
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: horizontal ? '40px' : '52px',
                height: horizontal ? '40px' : '52px',
                borderRadius: '50%',
                backgroundColor: 'rgba(0, 0, 0, 0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2,
                pointerEvents: 'none',
              }}
            >
              <Play size={horizontal ? 18 : 24} color="#FFFFFF" fill="#FFFFFF" />
            </div>
          </>
        ) : (
          <img
            src={displayMedia.url}
            alt={property.title}
            className="property-card-image"
            loading="lazy"
            decoding="async"
            onError={(e) => {
              e.currentTarget.src = '/property-video-placeholder.svg'
            }}
          />
        )}
        {/* Gradient Overlay */}
        <div className="property-card-gradient-overlay" />

        {/* Watermark */}
        <div
          style={{
            position: 'absolute',
            bottom: '10px',
            right: '10px',
            opacity: 0.3,
            zIndex: 1,
            pointerEvents: 'none',
          }}
        >
          <img
            src="/watermark-logo.png"
            alt="Propella"
            style={{
              width: '40px',
              height: '40px',
            }}
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
        </div>
        <div
          className="property-card-actions"
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            zIndex: 3,
          }}
        >
          {/* Verified Badge - Only show for non-owners. Lives in the action row so
              it never overlaps the buttons, however many of them are rendered. */}
          {property.isVerified && !isOwner && (
            <div className="property-card-verified-badge">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M4.5 7L6.5 9L9.5 5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
          )}
          {isOwner && (
            <>
              {onEdit && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onEdit()
                  }}
                  style={{
                    backgroundColor: colorScheme === 'dark'
                      ? 'rgba(24, 24, 27, 0.9)'
                      : 'rgba(255, 255, 255, 0.9)',
                    border: 'none',
                    borderRadius: '20px',
                    padding: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: colorScheme === 'dark'
                      ? '0 1px 2px rgba(0, 0, 0, 0.3)'
                      : '0 1px 2px rgba(0, 0, 0, 0.1)',
                  }}
                  title={t('common.edit') || 'Edit'}
                >
                  <Edit size={18} color={Colors.primary[600]} />
                </button>
              )}
              {onDelete && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete()
                  }}
                  style={{
                    backgroundColor: colorScheme === 'dark'
                      ? 'rgba(24, 24, 27, 0.9)'
                      : 'rgba(255, 255, 255, 0.9)',
                    border: 'none',
                    borderRadius: '20px',
                    padding: '6px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: colorScheme === 'dark'
                      ? '0 1px 2px rgba(0, 0, 0, 0.3)'
                      : '0 1px 2px rgba(0, 0, 0, 0.1)',
                  }}
                  title={t('common.delete') || 'Delete'}
                >
                  <Trash2 size={18} color={Colors.error[600]} />
                </button>
              )}
            </>
          )}
          {onRemoveSaved && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                onRemoveSaved()
              }}
              style={{
                backgroundColor: colorScheme === 'dark'
                  ? 'rgba(24, 24, 27, 0.9)'
                  : 'rgba(255, 255, 255, 0.9)',
                border: 'none',
                borderRadius: '20px',
                padding: '6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: colorScheme === 'dark'
                  ? '0 1px 2px rgba(0, 0, 0, 0.3)'
                  : '0 1px 2px rgba(0, 0, 0, 0.1)',
              }}
              title={t('saved.removeFromSaved')}
              aria-label={t('saved.removeFromSaved')}
            >
              <Trash2 size={18} color={Colors.error[600]} />
            </button>
          )}
          <button
            aria-label={t('common.share', 'Share property')}
            disabled={property.owner_review_pending}
            title={property.owner_review_pending ? t('identity.listingInReview') : undefined}
            onClick={handleShare}
            style={{
              backgroundColor: colorScheme === 'dark'
                ? 'rgba(24, 24, 27, 0.9)'
                : 'rgba(255, 255, 255, 0.9)',
              border: 'none',
              borderRadius: '20px',
              padding: '6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: colorScheme === 'dark'
                ? '0 1px 2px rgba(0, 0, 0, 0.3)'
                : '0 1px 2px rgba(0, 0, 0, 0.1)',
            }}
          >
            <Share2 size={18} color={Colors.primary[600]} />
          </button>
        </div>

        {onConfirmAvailability && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              onConfirmAvailability()
            }}
            disabled={confirmingAvailability}
            style={{
              position: 'absolute',
              right: '12px',
              bottom: '10px',
              maxWidth: 'calc(100% - 24px)',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 8px',
              borderRadius: '999px',
              border: 'none',
              backgroundColor: isAvailabilityStale(property.availability_confirmed_at)
                ? '#B45309'
                : 'rgba(5, 150, 105, 0.92)',
              color: 'white',
              fontSize: horizontal ? '10px' : '11px',
              fontWeight: 600,
              cursor: confirmingAvailability ? 'default' : 'pointer',
              opacity: confirmingAvailability ? 0.6 : 1,
              zIndex: 4,
            }}
          >
            <ShieldCheck size={12} color="#fff" />
            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {isAvailabilityStale(property.availability_confirmed_at)
                ? t('availability.confirmStillAvailable', 'Confirm still available')
                : formatLastVerified(property.availability_confirmed_at, t, currentLanguage)}
            </span>
          </button>
        )}

        {/* Availability freshness - clients need to know the listing has been
            re-confirmed recently, not just that it was posted at some point. */}
        {!onConfirmAvailability && (
        <div
          style={{
            position: 'absolute',
            left: '12px',
            bottom: '10px',
            maxWidth: 'calc(100% - 24px)',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '3px 8px',
            borderRadius: '999px',
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            zIndex: 3,
          }}
        >
          <ShieldCheck
            size={12}
            color={isAvailabilityStale(property.availability_confirmed_at) ? '#FCD34D' : '#6EE7B7'}
          />
          <span
            style={{
              color: 'white',
              fontSize: horizontal ? '10px' : '11px',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {formatLastVerified(property.availability_confirmed_at, t, currentLanguage)}
          </span>
        </div>
        )}
      </div>

      <div
        className="property-card-info"
        style={{
          padding: horizontal ? '12px' : '20px',
        }}
      >
        {/* Badges Row */}
        <div
          className="property-card-badges"
        >
          {/* Status Badge - Only show for owner */}
          {isOwner && property.status && (
            <span
            >
              {property.owner_review_pending ? t('identity.listingInReview') : property.status.charAt(0).toUpperCase() + property.status.slice(1)}
            </span>
          )}

          {/* Category Badge */}
          <span
          >
            {(property.category || 'standard').charAt(0).toUpperCase() + (property.category || 'standard').slice(1)}
          </span>

          {/* Type Badge (For Rent/For Sale) */}
          <span
          >
            {property.type === 'stay' ? t('stays.typeLabel') : property.type === 'rent' ? t('property.forRent') : t('property.forSale')}
          </span>

          {/* This listing is hidden from everyone else - say why it is still
              here rather than leaving it looking un-booked. */}
          {isReservedByViewer(property, user?.id) && (
            <span
            >
              {t('propertyCard.bookedByYou', 'Booked by you')}
            </span>
          )}
        </div>


        {property.type === 'rent' ? (() => {
          const { monthlyPrice, yearlyPrice } = calculateRentPrices(property.price, property.rent_period)
          return (
            <>
              <div
                style={{
                  fontSize: horizontal ? '16px' : '20px',
                  fontWeight: '700',
                  color: Colors.primary[600],
                  marginBottom: '4px',
                }}
              >
                {formatPriceUtil(monthlyPrice)} / {t('propertyCard.month')}
              </div>
              <div
                style={{
                  fontSize: horizontal ? '12px' : '14px',
                  fontWeight: '500',
                  color: Colors.neutral[500],
                  marginBottom: '6px',
                }}
              >
                ({formatPriceUtil(yearlyPrice)} / {t('propertyCard.year')})
              </div>
              {(property.advance_months_min || property.advance_months_max) && (
                <div
                  style={{
                    fontSize: horizontal ? '11px' : '13px',
                    fontWeight: '500',
                    color: Colors.neutral[700],
                    marginBottom: '6px',
                    backgroundColor: Colors.neutral[50],
                    padding: '4px 8px',
                    borderRadius: '8px',
                    display: 'inline-block',
                  }}
                >
                  {t('propertyCard.advance')}: {property.advance_months_min || 6}–{property.advance_months_max || 12} {t('propertyCard.months')}
                </div>
              )}
            </>
          )
        })() : (
          <div
            style={{
              fontSize: horizontal ? '16px' : '20px',
              fontWeight: '700',
              color: Colors.primary[600],
              marginBottom: '4px',
            }}
          >
            {property.type === 'stay'
              ? t('stays.fromPerNight', { price: formatPriceUtil(stayFit?.fromPrice ?? property.price) })
              : formatPriceUtil(property.price)}
          </div>
        )}
        {property.type === 'stay' && stayFit && !stayFit.noRooms && (
          <div className={`pc-stay-fit pc-stay-fit--${stayFit.full ? 'full' : stayFit.roomsLeft <= 2 ? 'low' : 'ok'}`}>
            {stayFit.full ? t('stays.fullForDates') : t('stays.roomsLeftForDates', { count: stayFit.roomsLeft })}
          </div>
        )}

        <h3
          style={{
            fontSize: horizontal ? '14px' : '16px',
            fontWeight: '600',
            color: Colors.neutral[900],
            marginBottom: '6px',
            lineHeight: horizontal ? '18px' : '22px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {property.title || t('propertyCard.untitledProperty')}
        </h3>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            marginBottom: horizontal ? '8px' : '12px',
          }}
        >
          <MapPin size={14} color={Colors.neutral[500]} />
          <span
            style={{
              fontSize: horizontal ? '12px' : '14px',
              color: Colors.neutral[600],
              marginLeft: '6px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              flex: 1,
            }}
          >
            {property.town ? `${property.town}, ${property.location}` : (property.location || t('propertyCard.locationNotSpecified'))}
          </span>
        </div>

        <div
          className="property-card-features"
          style={{
            // Stays: rooms are chosen on the stay page, so no bed/bath/m² chips.
            display: property.type === 'stay' ? 'none' : 'flex',
            gap: horizontal ? '12px' : '20px',
            alignItems: 'center',
          }}
        >
          {property.bedrooms !== undefined && property.bedrooms !== null && property.bedrooms > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                backgroundColor: Colors.neutral[50],
                padding: horizontal ? '3px 6px' : '4px 8px',
                borderRadius: '12px',
                gap: '6px',
              }}
            >
              <BedDouble size={14} color={Colors.primary[700]} />
              <span
                style={{
                  fontSize: horizontal ? '11px' : '13px',
                  color: Colors.neutral[700],
                  fontWeight: '500',
                }}
              >
                {t(property.bedrooms === 1 ? 'propertyCard.bedOne' : 'propertyCard.bedMany', { count: property.bedrooms })}
              </span>
            </div>
          )}
          {property.bathrooms !== undefined && property.bathrooms !== null && property.bathrooms > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                backgroundColor: Colors.neutral[50],
                padding: horizontal ? '3px 6px' : '4px 8px',
                borderRadius: '12px',
                gap: '6px',
              }}
            >
              <Bath size={14} color={Colors.primary[700]} />
              <span
                style={{
                  fontSize: horizontal ? '11px' : '13px',
                  color: Colors.neutral[700],
                  fontWeight: '500',
                }}
              >
                {t(property.bathrooms === 1 ? 'propertyCard.bathOne' : 'propertyCard.bathMany', { count: property.bathrooms })}
              </span>
            </div>
          )}
          {property.area && property.area > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                backgroundColor: Colors.neutral[50],
                padding: horizontal ? '3px 6px' : '4px 8px',
                borderRadius: '12px',
              }}
            >
              <span
                style={{
                  fontSize: horizontal ? '11px' : '13px',
                  color: Colors.neutral[700],
                  fontWeight: '500',
                }}
              >
                {property.area} m²
              </span>
            </div>
          )}
        </div>

        {property.type === 'stay' && (() => {
          // Amenities we have an icon for; free-text ones on older listings stay on the stay page.
          const known = (property.amenities || []).filter((a) => AMENITY_ICONS[a])
          if (!known.length) return null
          const shown = known.slice(0, horizontal ? 3 : 4)
          return (
            <ul className="pc-amenities" aria-label={t('propertyDetails.amenities', 'Amenities')}>
              {shown.map((a) => {
                const Icon = AMENITY_ICONS[a]
                const label = t(`stays.amenities.${a}`, a)
                return (
                  <li key={a}>
                    <Icon size={14} aria-hidden="true" />
                    <span>{label}</span>
                  </li>
                )
              })}
              {known.length > shown.length && <li className="pc-amenities-more">+{known.length - shown.length}</li>}
            </ul>
          )
        })()}
      </div>
    </div>
  )
}
