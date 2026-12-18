import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { useSignInPrompt } from '@/hooks/useSignInPrompt'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ChevronLeft,
  MapPin,
  BedDouble,
  Bath,
  Share2,
  Heart,
  Info,
  X,
  CheckCircle2,
  User as UserIcon,
  ChevronRight,
  Star,
  ShieldCheck,
  Play,
  BadgeCheck,
  Ruler,
  Building2,
  Navigation,
  Phone,
  FileText,
} from 'lucide-react'
import { MessageIcon } from '@/components/ui/MessageIcon'
import { useThemeMode } from '@/contexts/ThemeContext'
import { useLanguage } from '@/contexts/I18nContext'
import { getColors } from '@/constants/Colors'
import { useProperty, useSimilarProperties } from '@/hooks/useProperties'
import { StayRooms, readStaySearch, type StayBar, type StaySearch } from '@/components/stays/StayRooms'
import { amenityIcon, formatFcfa, nightsLabel, useStayBase } from '@/components/stays/StayUI'
import { useGeocoding } from '@/hooks/useGeocoding'
import MapView from '@/components/MapView'
import { useSavedIds } from '@/hooks/useSavedProperties'
import { savePendingAction } from '@/lib/pendingAction'
import { useDialog } from '@/contexts/DialogContext'
import VerifiedBadge from '@/components/listing/VerifiedBadge'
import {
  advanceLabel,
  advanceRange,
  cleanTitle,
  fcfa,
  maskContacts,
  moveInFrom,
  propertyTypeLabel,
  rentPrices as rentPricesFor,
  shortLocation,
  typeDiffersFromTitle,
} from '@/components/listing/listingFormat'
import { usePropertyReviews } from '@/hooks/usePropertyReviews'
import {
  formatLastVerified,
  isAvailabilityStale,
  usePropertyAvailability,
} from '@/hooks/usePropertyAvailability'
import { useAuth } from '@/contexts/AuthContext'
import { useShare } from '@/hooks/useShare'
import ModerationActions from '@/components/moderation/ModerationActions'
import { useReservations, usePropertyReservation } from '@/hooks/useReservations'
import { useFapshiPayment } from '@/hooks/useFapshiPayment'
import { formatPrice, calculateRentPrices, createPropertyUrl } from '@/utils/shareUtils'
import { generatePropertyStructuredData, getCanonicalBaseUrl } from '@/utils/seoUtils'
import { getPaymentStatus } from '@/lib/fapshi'
import { isVideoUrl, separateMedia } from '@/utils/videoUtils'
import PropertyCard from '@/components/PropertyCard'
import VideoThumbnail from '@/components/VideoThumbnail'
import ReservationModal, { PAYMENT_MIN_WAIT_SECONDS } from '@/components/ReservationModal'
import VideoPlayer from '@/components/VideoPlayer'
import VisitDateSheet, { type VisitChoice } from '@/components/VisitDateSheet'
import ListingQuestions from '@/components/listing/ListingQuestions'
import { VISIT_SLOTS, slotRange } from '@/lib/visitSlots'
import SEO from '@/components/SEO'
import './PropertyDetail.css'
import { PropertyDetailSkeleton, ListItemSkeleton } from '@/components/skeletons'

type PaymentMethod = 'mtn' | 'orange'

// Category tiers (Budget, Standard, Premium, Luxury) with fixed tones: never a red or green fill, which read as errors or success.
const STANDING_TONES: Record<string, { color: string; backgroundColor: string }> = {
  budget: { color: '#374151', backgroundColor: '#F3F4F6' },
  standard: { color: '#374151', backgroundColor: '#F3F4F6' },
  premium: { color: '#5B21B6', backgroundColor: '#EDE9FE' },
  luxury: { color: '#92400E', backgroundColor: '#FEF3C7' },
}

export default function PropertyDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  // The feed's "Book Site Visit" button deep-links here rather than
  // duplicating the reservation modal inside the feed.
  const requestedAction = searchParams.get('action')
  const handledDeepLinkAction = useRef(false)
  const { colorScheme } = useThemeMode()
  const { t, currentLanguage } = useLanguage()
  const Colors = getColors(colorScheme)
  const { user } = useAuth()
  const { isSharing, shareProperty } = useShare()
  const { processDirectPayment, loading: paymentLoading } = useFapshiPayment()
  const { createReservation, updateReservationPayment, loading: reservationLoading } = useReservations(user?.id || '')
  const { hasActiveBooking } = usePropertyReservation(user?.id || '', id || '')

  const { property, loading, error } = useProperty(id || '')
  // Coordinate for the embedded map: saved coordinates, else geocode the location.
  const { geocodeLocation } = useGeocoding()
  const [mapCoordinate, setMapCoordinate] = useState<[number, number] | null>(null)
  useEffect(() => {
    if (!property) return
    const lat = Number(property.latitude)
    const lng = Number(property.longitude)
    if (property.latitude != null && property.longitude != null && Number.isFinite(lat) && Number.isFinite(lng)) {
      setMapCoordinate([lng, lat])
      return
    }
    let active = true
    const query = property.town ? `${property.town}, ${property.location}` : property.location
    if (query) {
      geocodeLocation(query).then((coords) => {
        if (active && coords && Array.isArray(coords) && coords.length === 2) setMapCoordinate(coords as [number, number])
      })
    }
    return () => {
      active = false
    }
  }, [property?.id, property?.latitude, property?.longitude, property?.location, property?.town, geocodeLocation])
  const noMapMarkers = useMemo(() => [], [])
  const { properties: similarProperties } = useSimilarProperties(
    id || '',
    property?.category || 'standard',
    // No fallback type: asking before the listing loads fetched rentals for a stay.
    property?.type,
    3,
    property?.town || undefined
  )

  const { isSaved: isSavedId, toggle: toggleSavedId } = useSavedIds(user?.id)
  const isSaved = !!id && isSavedId(id)
  const { alert: showDialog } = useDialog()
  // Description: five lines until "Read more"; amenities: six until "Show all".
  const [descriptionOpen, setDescriptionOpen] = useState(false)
  const [amenitiesOpen, setAmenitiesOpen] = useState(false)
  const promptSignIn = useSignInPrompt()
  const { reviews: propertyReviews, averageRating, totalReviews: reviewsCount, loading: reviewsLoading } =
    usePropertyReviews(id || '')
  const isPropertyOwner = !!user?.id && user.id === property?.owner_id
  const {
    confirmedAt: availabilityConfirmedAt,
    confirming: confirmingAvailability,
    confirmAvailability,
  } = usePropertyAvailability(id, property?.owner_id, property?.availability_confirmed_at)
  const [currentMediaIndex, setCurrentMediaIndex] = useState(0)
  const [showReservationModal, setShowReservationModal] = useState(false)
  // Step 1 of a site visit: the day and part of the day, chosen before paying.
  const [showVisitDate, setShowVisitDate] = useState(false)
  const [visitChoice, setVisitChoice] = useState<VisitChoice | null>(null)
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethod | null>(null)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [waitingForPayment, setWaitingForPayment] = useState(false)
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null)
  const [paymentStartedAt, setPaymentStartedAt] = useState<number | null>(null)
  const [paymentElapsed, setPaymentElapsed] = useState(0)
  // Set when the customer closes the modal after the minimum wait: stop
  // polling quietly and leave the reservation pending for the webhook.
  const paymentAbandonedRef = useRef(false)

  useEffect(() => {
    if (!paymentStartedAt) {
      setPaymentElapsed(0)
      return
    }
    const tick = () => setPaymentElapsed(Math.floor((Date.now() - paymentStartedAt) / 1000))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [paymentStartedAt])
  const [saveError, setSaveError] = useState<string | null>(null)
  const videoThumbnails: Record<string, string> = {}
  const [playingVideo, setPlayingVideo] = useState<string | null>(null)

  const allMedia = useMemo(() => {
    if (!property) return []
    const media = property.images && property.images.length > 0 
      ? property.images 
      : property.image 
        ? [property.image] 
        : []
    
    // Separate videos and images, videos first
    const { videos, images } = separateMedia(media)
    return [...videos, ...images]
  }, [property])

  const { videos, images } = useMemo(() => {
    return separateMedia(allMedia)
  }, [allMedia])

  const rentPrices = useMemo(() => {
    if (!property || property.type !== 'rent') return null
    return calculateRentPrices(property.price, property.rent_period)
  }, [property])

  const { totalFee } = useMemo(() => {
    const fee = property?.reservationFee || 5000
    return {
      totalFee: fee
    }
  }, [property?.reservationFee])

  const handleShare = async () => {
    if (property) {
      await shareProperty(property)
    }
  }

  const handleReserve = useCallback(() => {
    if (!user) {
      // Remember the visit so sign-in brings the guest back here with the booking open.
      if (id) savePendingAction({ kind: 'visit', propertyId: id, title: property?.title || '', fee: totalFee })
      navigate('/auth/login')
      return
    }
    // Pick the day and time first; payment opens from that sheet.
    setShowVisitDate(true)
  }, [user, navigate, id, property?.title, totalFee])

  // Stable so the sheet's Escape listener isn't re-added on every render.
  const closeVisitDate = useCallback(() => setShowVisitDate(false), [])

  const handleToggleSaved = useCallback(async () => {
    if (!user) {
      promptSignIn(t('auth.signInPromptSave'))
      return
    }
    if (!id) return
    const result = await toggleSavedId(id)
    if (!result.ok && 'error' in result && result.error) {
      setSaveError(t('saved.saveFailed'))
      setTimeout(() => setSaveError(null), 4000)
    }
  }, [user, promptSignIn, toggleSavedId, id, t])

  const handleConfirmAvailability = useCallback(async () => {
    const result = await confirmAvailability()
    if (!result.ok) {
      setSaveError(
        result.reason === 'missing_media'
          ? t('availability.confirmNeedsPhoto', 'Add at least one photo to this listing before confirming it.')
          : t('availability.confirmFailed', 'Could not confirm availability. Please try again.')
      )
      setTimeout(() => setSaveError(null), 4000)
    }
  }, [confirmAvailability, t])

  // Open the reservation modal once the property has loaded.
  useEffect(() => {
    if (handledDeepLinkAction.current || requestedAction !== 'book' || !property) return
    handledDeepLinkAction.current = true
    handleReserve()
  }, [requestedAction, property, handleReserve])

  const paymentLocked = paymentStartedAt !== null && paymentElapsed < PAYMENT_MIN_WAIT_SECONDS

  const closeModal = useCallback(() => {
    // Keep the modal open while the customer is still expected to approve.
    if (paymentLocked) return
    if (paymentStartedAt !== null) paymentAbandonedRef.current = true
    setShowReservationModal(false)
    setSelectedPaymentMethod(null)
    setPhoneNumber('')
    setPaymentMessage(null)
    setWaitingForPayment(false)
    setPaymentStartedAt(null)
  }, [paymentLocked, paymentStartedAt])

  const handlePaymentMethodSelect = useCallback((method: PaymentMethod) => {
    setSelectedPaymentMethod(method)
  }, [])

  const handleConfirmReservation = async () => {
    // A second click while a request is out would charge the customer twice.
    if (waitingForPayment) return
    paymentAbandonedRef.current = false
    if (!selectedPaymentMethod || !phoneNumber) {
      setPaymentMessage(t('propertyDetails.pleaseSelectPaymentAndPhone'))
      return
    }
    if (!user || !property) {
      setPaymentMessage(t('property.mustBeLoggedIn'))
      return
    }
    // Pre-insert a `pending` reservation BEFORE initiating MeSomb so the row
    // exists even if the client crashes / closes / loses connection between
    // payment confirmation and our follow-up update. The poll loop below
    // promotes it to `confirmed`; failed outcomes flip it to `cancelled`.
    let pendingReservationId: string | null = null

    // The day and slot the visitor picked in step 1.
    const slot = VISIT_SLOTS.find((x) => x.key === visitChoice?.slot)
    if (!visitChoice || !slot) {
      setPaymentMessage(t('visitBooking.pickBoth'))
      return
    }

    try {
      setWaitingForPayment(true)
      setPaymentMessage(t('buttons.processing'))

      const pendingReservation = await createReservation(
        property.id,
        visitChoice.date,
        `${slot.start}:00`,
        {
          referral_deal_id: searchParams.get('deal') || undefined,
          status: 'pending',
          amount: totalFee,
          payment_status: 'initiated',
        },
      )
      pendingReservationId = pendingReservation?.id ?? null
      if (!pendingReservationId) {
        throw new Error('Failed to create pending reservation')
      }

      // Pass reservation id as externalId so MeSomb echoes it back as `reference`
      // on the webhook payload for later server-side reconciliation.
      const { transId } = await processDirectPayment(
        totalFee,
        user.id,
        phoneNumber,
        {
          message: `Reservation for ${property.title}`,
          externalId: pendingReservationId,
          name: user.full_name || undefined,
          email: user.email || undefined,
          medium: selectedPaymentMethod === 'orange' ? 'orange money' : 'mobile money',
        },
      )

      setPaymentMessage(null)
      const startedAt = Date.now()
      setPaymentStartedAt(startedAt)

      // Poll up to ~5 minutes (100 × 3 s). PIN entry on Cameroon mobile
      // networks routinely takes 30–90 s — the previous 30 s window was the
      // root cause of payments that were taken but never bookable.
      let status: string | null = null
      const POLL_INTERVAL_MS = 3000
      const POLL_MAX_ATTEMPTS = 100
      for (let attempts = 0; attempts < POLL_MAX_ATTEMPTS; attempts++) {
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
        // Closed after the minimum wait: the reservation stays pending and is
        // finalised by the payment webhook.
        if (paymentAbandonedRef.current) return
        try {
          const result = await getPaymentStatus(transId)
          status = result.status
        } catch (err) {
          // Transient network: keep polling.
          console.warn('Error checking payment status, retrying:', err)
          continue
        }
        if (status === 'SUCCESSFUL') break
        if (status === 'FAILED' || status === 'EXPIRED') {
          // An early failure often just means the prompt hasn't been seen or
          // approved yet (the customer may be dialling the USSD code). Keep
          // waiting until the minimum window has passed.
          if (Date.now() - startedAt < PAYMENT_MIN_WAIT_SECONDS * 1000) continue
          break
        }
      }
      setPaymentStartedAt(null)

      if (status === 'SUCCESSFUL') {
        await updateReservationPayment(pendingReservationId, property.id, 'confirmed', {
          transaction_id: transId,
        })
        setPaymentMessage(t('reservations.reservationCreated'))
        setTimeout(() => {
          closeModal()
          // A visit booked from a client deal link returns to that deal.
          const dealId = searchParams.get('deal')
          navigate(dealId ? `/user/deals/${dealId}` : '/user/reservations')
        }, 2000)
      } else if (status === 'FAILED' || status === 'EXPIRED') {
        await updateReservationPayment(pendingReservationId, property.id, 'failed', {
          transaction_id: transId,
        })
        setPaymentMessage(t('wallet.paymentFailed'))
        setWaitingForPayment(false)
      } else {
        // Polling exceeded — leave the row `pending`. The user sees it in their
        // bookings; the eventual MeSomb webhook (or a manual status check) can
        // finalise it. Don't mark it failed: MeSomb may still confirm async.
        setPaymentMessage(t('wallet.paymentTimeout'))
        setWaitingForPayment(false)
      }
    } catch (error: any) {
      console.error('Reservation error:', error)
      // Initiation itself failed — clean up the pending row so the property
      // doesn't stay locked as `reserved`.
      if (pendingReservationId) {
        try {
          await updateReservationPayment(pendingReservationId, property.id, 'failed')
        } catch (cleanupErr) {
          console.warn('Failed to roll back pending reservation:', cleanupErr)
        }
      }
      setPaymentMessage(error.message || t('reservations.reservationCreationFailed'))
      setWaitingForPayment(false)
      setPaymentStartedAt(null)
    }
  }

  // Opens our map focused on this listing: its saved coordinates when set,
  // otherwise its location is geocoded by the map page.
  const openInMaps = () => {
    if (!property) return
    const hasCoords = typeof property.latitude === 'number' && typeof property.longitude === 'number'
    const params = new URLSearchParams(
      hasCoords
        ? { focusLat: String(property.latitude), focusLng: String(property.longitude) }
        : { focusQuery: property.town ? `${property.town}, ${property.location}` : property.location },
    )
    navigate(`${user ? '/user/map' : '/guest/map'}?${params.toString()}`)
  }

  // Generate structured data for SEO - MUST be before early returns
  const structuredData = useMemo(() => {
    if (!property) return undefined
    return generatePropertyStructuredData(property, rentPrices || undefined)
  }, [property, rentPrices])

  const isOwner = user?.id === property?.owner_id
  // Dates and party size picked on Home → Stays carry on to the booking page.
  const stayQuery = (() => {
    const q = new URLSearchParams()
    for (const key of ['checkIn', 'nights', 'guests']) { const v = searchParams.get(key); if (v) q.set(key, v) }
    const str = q.toString()
    return str ? `?${str}` : ''
  })()
  const staySearch = readStaySearch(searchParams)
  // Back from sign-in with a stay half-booked: the room to reopen and the guest's message.
  const resumeRoom = searchParams.get('room') || undefined
  const resumeNote = searchParams.get('note') || undefined
  const [stayBar, setStayBar] = useState<StayBar>({ kind: 'browse', fromPrice: null })
  const stayBase = useStayBase()
  // Changing dates in the Rooms section updates the URL, so back/forward and
  // the booking page keep the same search.
  const setStaySearch = (next: StaySearch) =>
    setSearchParams(
      (prev) => {
        const q = new URLSearchParams(prev)
        q.set('checkIn', next.checkIn)
        q.set('nights', String(next.nights))
        q.set('guests', String(next.guests))
        return q
      },
      { replace: true },
    )
  const scrollToRooms = () => document.getElementById('stay-rooms')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  // "Tue 16 Dec · 08:00–12:00" for the payment step.
  const visitSummary = (() => {
    const slot = VISIT_SLOTS.find((x) => x.key === visitChoice?.slot)
    if (!visitChoice || !slot) return undefined
    const [y, m, d] = visitChoice.date.split('-').map(Number)
    const day = new Date(y, m - 1, d).toLocaleDateString(currentLanguage === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    return `${day} · ${slotRange(slot)}`
  })()

  if (loading) {
    return <PropertyDetailSkeleton />
  }

  if (error || !property) {
    return (
      <div style={{ 
        padding: '40px', 
        textAlign: 'center', 
        color: Colors.error[600] 
      }}>
        {error || t('property.notFound')}
      </div>
    )
  }

  // Get current language from i18n
  const currentLang = typeof window !== 'undefined' 
    ? localStorage.getItem('user-language') || 'en'
    : 'en'
  
  // Language-aware SEO content
  const seoTitle = property 
    ? `${property.title} - ${formatPrice(property.type === 'rent' && rentPrices ? rentPrices.monthlyPrice : property.price)} | Propella`
    : currentLang === 'fr' ? 'Propriété | Propella' : 'Property | Propella'
  
  const seoDescription = property 
    ? currentLang === 'fr'
      ? `${property.title} à ${property.location}, Cameroun. ${property.type === 'rent' ? 'Location' : 'Vente'} - ${formatPrice(property.type === 'rent' && rentPrices ? rentPrices.monthlyPrice : property.price)}. ${property.description ? property.description.substring(0, 120) : ''}`
      : `${property.title} in ${property.location}, Cameroon. ${property.type === 'rent' ? 'For Rent' : 'For Sale'} - ${formatPrice(property.type === 'rent' && rentPrices ? rentPrices.monthlyPrice : property.price)}. ${property.description ? property.description.substring(0, 120) : ''}`
    : currentLang === 'fr' 
      ? 'Découvrez cette propriété sur Propella'
      : 'Discover this property on Propella'
  
  const seoKeywords = property
    ? currentLang === 'fr'
      ? `${property.title}, ${property.location}, immobilier Cameroun, ${property.type === 'rent' ? 'location' : 'vente'} ${property.category}, Propella`
      : `${property.title}, ${property.location}, real estate Cameroon, ${property.type === 'rent' ? 'rent' : 'sale'} ${property.category}, Propella`
    : undefined
  
  const baseUrl = getCanonicalBaseUrl()
  
  // Get the first media (image or video thumbnail) for SEO
  const getFirstMediaUrl = () => {
    if (!property) return '/app-icon.png'
    
    const firstMedia = property.images?.[0] || property.image
    if (!firstMedia) return '/app-icon.png'
    
    // If it's already a full URL (Cloudflare, etc.), use it directly
    if (firstMedia.startsWith('http://') || firstMedia.startsWith('https://')) {
      return firstMedia
    }
    
    // If it's a relative URL, make it absolute
    return `${baseUrl}${firstMedia.startsWith('/') ? firstMedia : '/' + firstMedia}`
  }
  
  const seoImage = getFirstMediaUrl()
  const seoUrl = property ? createPropertyUrl(property) : undefined

  // Facts used by the header block and the bottom bar.
  const isStay = property.type === 'stay'
  const isRent = property.type === 'rent'
  const { yearlyPrice, monthlyPrice } = isRent ? rentPricesFor(property) : { monthlyPrice: 0, yearlyPrice: 0 }
  const mainPrice = isRent ? monthlyPrice : property.price
  const advance = isRent ? advanceRange(property) : null
  const moveIn = moveInFrom(property)
  const standing = property.category ? STANDING_TONES[property.category] : null
  const descriptionText = maskContacts(property.description || '', t('listing.contactHidden'))
  const descriptionLong = descriptionText.length > 320 || descriptionText.split('\n').length > 6
  const fullAddress = [property.location, property.town].filter(Boolean).join(', ')
  const costRows: { key: string; label: string; value: string; tone: 'strong' | 'warn' | 'muted' }[] = isRent
    ? [
        {
          key: 'advance',
          label: t('listing.advance'),
          value: !advance ? t('listing.askLandlord') : advance.valid ? advanceLabel(t, advance) : t('listing.notConfirmed'),
          tone: advance && !advance.valid ? 'warn' : advance ? 'strong' : 'muted',
        },
        ...(moveIn ? [{ key: 'upfront', label: t('listing.advanceToPay'), value: t('listing.fromAmount', { amount: fcfa(moveIn) }), tone: 'strong' as const }] : []),
        { key: 'caution', label: t('listing.caution'), value: t('listing.askLandlord'), tone: 'muted' },
        { key: 'agency', label: t('listing.agencyFee'), value: t('listing.notListed'), tone: 'muted' },
        { key: 'visit', label: t('propertyDetails.visitFee'), value: fcfa(totalFee), tone: 'strong' },
      ]
    : [{ key: 'visit', label: t('propertyDetails.visitFee'), value: fcfa(totalFee), tone: 'strong' }]

  // Chat with the owner: free for a stay's host, and for rent or sale only
  // once a site visit is booked. The paid visit is what opens contact.
  const openOwnerChat = () => navigate(`/chat/${property.owner?.id || property.owner_id}?propertyId=${property.id}`)

  const showFeeInfo = () => {
    showDialog(
      [t('propertyDetails.visitCardBody'), t('propertyDetails.feeNote'), t('listing.feeInfoPay')].join('\n\n'),
      'info',
      t('listing.feeInfoTitle', { amount: fcfa(totalFee) }),
    )
  }

  const translateUrl = `https://translate.google.com/?sl=auto&tl=${currentLanguage === 'fr' ? 'fr' : 'en'}&op=translate&text=${encodeURIComponent(descriptionText.slice(0, 3000))}`

  return (
    <>
      <SEO
        title={seoTitle}
        description={seoDescription}
        keywords={seoKeywords}
        image={seoImage}
        url={seoUrl}
        type="article"
        structuredData={structuredData}
      />
      <div className="property-detail" style={{ backgroundColor: Colors.white, minHeight: '100vh', paddingBottom: '100px' }}>
      {/* Top bar: back, the listing title, share, save and the more menu. */}
      <div className="property-header pd-topbar">
        <button type="button" className="pd-top-btn" onClick={() => navigate(-1)} aria-label={t('common.back')}>
          <ChevronLeft size={24} aria-hidden="true" />
        </button>
        <h1 className="pd-topbar-title">{cleanTitle(property.title)}</h1>
        <button
          type="button"
          className="pd-top-btn"
          onClick={handleShare}
          disabled={isSharing}
          aria-label={t('listing.share')}
        >
          <Share2 size={20} aria-hidden="true" />
        </button>
        {!isOwner && (
          <button
            type="button"
            className={`pd-top-btn${isSaved ? ' is-saved' : ''}`}
            onClick={handleToggleSaved}
            aria-label={isSaved ? t('saved.removeFromSaved') : t('saved.addToSaved')}
            aria-pressed={isSaved}
            title={isSaved ? t('saved.removeFromSaved') : t('saved.addToSaved')}
          >
            <Heart size={20} fill={isSaved ? 'currentColor' : 'transparent'} aria-hidden="true" />
          </button>
        )}
        {!isOwner && property?.owner_id ? (
          <ModerationActions
            targetUserId={property.owner_id}
            contentType="property"
            contentId={property.id}
            size="compact"
            onBlocked={() => navigate(-1)}
          />
        ) : null}
      </div>

      {/* Media Gallery (Videos + Images) */}
      {allMedia.length > 0 && (
        <div className="property-images" data-media-count={allMedia.length}>
          <div className="main-image-container">
            {playingVideo === allMedia[currentMediaIndex] ? (
              <VideoPlayer
                src={allMedia[currentMediaIndex]}
                thumbnail={videoThumbnails[allMedia[currentMediaIndex]]}
                autoPlay
                controls
                onClose={() => setPlayingVideo(null)}
                className="main-video"
              />
            ) : isVideoUrl(allMedia[currentMediaIndex]) ? (
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  cursor: 'pointer',
                }}
                onClick={() => setPlayingVideo(allMedia[currentMediaIndex])}
              >
                {videoThumbnails[allMedia[currentMediaIndex]] ? (
                  <img
                    src={videoThumbnails[allMedia[currentMediaIndex]]}
                    alt={property.title}
                    className="main-image"
                    loading="eager"
                    decoding="async"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                ) : (
                  <VideoThumbnail src={allMedia[currentMediaIndex]}
                    alt="Property video"
                    className="main-image"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                )}
                <div
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    backgroundColor: 'rgba(0, 0, 0, 0.6)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'transform 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translate(-50%, -50%) scale(1.1)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translate(-50%, -50%) scale(1)'
                  }}
                >
                  <Play size={32} color="#FFFFFF" fill="#FFFFFF" />
                </div>
              </div>
            ) : (
              <img
                src={allMedia[currentMediaIndex]}
                alt={property.title}
                className="main-image"
                loading="eager"
                decoding="async"
              />
            )}
            {allMedia.length > 1 && (
              <>
                <button
                  className="image-nav prev"
                  onClick={() => {
                    setCurrentMediaIndex((prev) => 
                      prev > 0 ? prev - 1 : allMedia.length - 1
                    )
                    setPlayingVideo(null)
                  }}
                >
                  ←
                </button>
                <button
                  className="image-nav next"
                  onClick={() => {
                    setCurrentMediaIndex((prev) => 
                      prev < allMedia.length - 1 ? prev + 1 : 0
                    )
                    setPlayingVideo(null)
                  }}
                >
                  →
                </button>
                <div className="image-indicator">
                  {currentMediaIndex + 1} / {allMedia.length}
                </div>
              </>
            )}
            {property.listingVerified && (
              <span className="detail-verified-pill">
                <BadgeCheck size={14} aria-hidden="true" />
                {t('propertyDetails.verifiedListing')}
              </span>
            )}
          </div>
          {allMedia.length > 1 && (
            <div className="thumbnail-container hidden-scrollbar">
              {allMedia.map((media, idx) => {
                const isVideo = isVideoUrl(media)
                const thumbnail = isVideo ? videoThumbnails[media] : media
                return (
                  <button
                    key={idx}
                    onClick={() => {
                      setCurrentMediaIndex(idx)
                      setPlayingVideo(null)
                    }}
                    className={`thumbnail ${currentMediaIndex === idx ? 'active' : ''}`}
                    style={{ position: 'relative' }}
                    aria-label={t('propertyDetails.showPhoto', { n: idx + 1, total: allMedia.length })}
                  >
                    {idx === 4 && allMedia.length > 5 && (
                      <span className="thumbnail-more" aria-hidden="true">+{allMedia.length - 5}</span>
                    )}
                    {isVideo && !thumbnail ? (
                      <VideoThumbnail src={media}
                        alt="Property video"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                    ) : (
                      <img
                        src={thumbnail || media}
                        alt={`${property.title} ${idx + 1}`}
                        loading="lazy"
                        decoding="async"
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                        }}
                      />
                    )}
                    {isVideo && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '50%',
                          left: '50%',
                          transform: 'translate(-50%, -50%)',
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          backgroundColor: 'rgba(0, 0, 0, 0.6)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Play size={12} color="#FFFFFF" fill="#FFFFFF" />
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      <section className="property-summary">
        {/* Tags: the deal, the standing tier, and when the listing was last checked. */}
        <div className="pd-tag-row">
          <span className="pd-tag" style={{ color: '#003B8A', backgroundColor: '#E8F0FF' }}>
            {isStay
              ? (property.stay_kind ? t(`stays.kinds.${property.stay_kind}`) : t('stays.typeLabel'))
              : isRent ? t('listing.forRent') : t('listing.forSale')}
          </span>
          {standing && (
            <span className="pd-tag" style={standing}>{t(`listing.standing.${property.category}`)}</span>
          )}
          <VerifiedBadge confirmedAt={availabilityConfirmedAt} />
        </div>

        <h2 className="pd-title">{cleanTitle(property.title)}</h2>
        <div className="pd-location">
          <MapPin size={16} aria-hidden="true" />
          <span>{shortLocation(property) || property.location}</span>
          <button type="button" className="pd-link" onClick={openInMaps}>{t('propertyDetails.viewOnMap')}</button>
        </div>
        {averageRating !== null && reviewsCount > 0 ? (
          <div className="pd-rating">
            <Star size={15} color="#F59E0B" fill="#F59E0B" aria-hidden="true" />
            <strong>{averageRating.toFixed(1)}</strong>
            <span>· {t('propertyDetails.reviewsCount', { count: reviewsCount })}</span>
          </div>
        ) : !reviewsLoading ? (
          <div className="pd-rating pd-rating--none">
            <Star size={15} aria-hidden="true" />
            <span>{t('listing.noReviewsYet')}</span>
          </div>
        ) : null}

        {/* Price card: the price, then what it costs to move in. Missing or
            impossible terms are said plainly instead of guessed. */}
        <div className="pd-price-card">
          {isStay ? (
            <>
              <div className="pd-price-line">
                <span className="pd-price-big">{t('listing.fromPrice', { price: fcfa(property.price) })}</span>
                <span className="pd-price-period"> / {t('listing.perNight')}</span>
              </div>
              {(property.check_in_time || property.check_out_time) && (
                <div className="pd-price-sub">
                  {[
                    property.check_in_time && t('stays.checkInFrom', { time: property.check_in_time.slice(0, 5) }),
                    property.check_out_time && t('stays.checkOutBy', { time: property.check_out_time.slice(0, 5) }),
                  ].filter(Boolean).join(' · ')}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="pd-price-line">
                <span className="pd-price-big">{fcfa(mainPrice)}</span>
                {isRent && <span className="pd-price-period"> / {t('listing.perMonth')}</span>}
              </div>
              {isRent && yearlyPrice > 0 && (
                <div className="pd-price-sub">{t('listing.perYear', { amount: fcfa(yearlyPrice) })}</div>
              )}
              {!isRent && !!property.area && !!property.price && (
                <div className="pd-price-sub">{t('listing.perSqm', { amount: fcfa(property.price / property.area) })}</div>
              )}
              {/* Sale listings: land title as the seller states it (not checked by us). */}
              {property.type === 'sale' && !!property.land_title && (
                <div className="pd-land-title">
                  <FileText
                    size={16}
                    color={property.land_title === 'titre_foncier' ? Colors.success[600] : Colors.neutral[600]}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="pd-land-title-text">{t(`landTitle.status.${property.land_title}`)}</div>
                    <div className="pd-land-title-note">{t('landTitle.statedBySeller')}</div>
                  </div>
                </div>
              )}
              <div className="pd-divider" />
              {isRent && <div className="pd-cost-title">{t('listing.moveInCost')}</div>}
              {costRows.map((row) => (
                <div key={row.key} className="pd-cost-row">
                  <span className="pd-cost-label">{row.label}</span>
                  <span className={`pd-cost-value pd-cost-value--${row.tone}`}>{row.value}</span>
                </div>
              ))}
            </>
          )}
          {/* The owner sees when the listing was last confirmed and can refresh it. */}
          {isPropertyOwner && (
            <>
              <div className="pd-divider" />
              <div className="pd-availability">
                <ShieldCheck
                  size={16}
                  color={isAvailabilityStale(availabilityConfirmedAt) ? Colors.warning[600] : Colors.success[600]}
                  aria-hidden="true"
                />
                <span>{formatLastVerified(availabilityConfirmedAt, t, currentLanguage)}</span>
                <button
                  type="button"
                  className="pd-confirm-btn"
                  onClick={handleConfirmAvailability}
                  disabled={confirmingAvailability}
                >
                  {confirmingAvailability
                    ? t('common.loading')
                    : t('availability.confirmStillAvailable', 'Confirm still available')}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Four facts in one row; a dash when the owner did not give one. */}
        {!isStay && (
          <>
            <div className="pd-stat-row">
              {[
                { key: 'bed', Icon: BedDouble, value: property.bedrooms ? String(property.bedrooms) : '–', label: t('propertyDetails.bedrooms') },
                { key: 'bath', Icon: Bath, value: property.bathrooms ? String(property.bathrooms) : '–', label: t('propertyDetails.bathrooms') },
                { key: 'area', Icon: Ruler, value: property.area ? `${property.area} m²` : '–', label: t('propertyDetails.area') },
                { key: 'type', Icon: Building2, value: propertyTypeLabel(t, property.property_type) || '–', label: t('listing.type') },
              ].map(({ key, Icon, value, label }) => (
                <div
                  key={key}
                  className="pd-stat"
                  role="group"
                  aria-label={`${label}: ${value === '–' ? t('listing.notGiven') : value}`}
                >
                  <Icon size={20} aria-hidden="true" />
                  <strong>{value}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            {typeDiffersFromTitle(property.title, property.property_type) && (
              <div className="pd-warn-row">
                <Info size={14} aria-hidden="true" />
                <span>{t('listing.typeDiffers')}</span>
              </div>
            )}
          </>
        )}

      {/* Bottom bar. Stays: room choice and total. Rent and sale: the price (not
          the visit fee) on the left, the paid visit on the right. */}
      <div className="property-bottom-bar pd-bottom-bar">
        {isStay ? (
          <>
            {!isOwner && stayBar.kind !== 'booked' && (
              <div className="pd-bottom-summary">
                <span>{stayBar.kind === 'book' ? `${stayBar.roomName} · ${nightsLabel(t, stayBar.nights)}` : t('listing.fromLabel')}</span>
                <strong>
                  {stayBar.kind === 'book'
                    ? formatFcfa(stayBar.total)
                    : formatFcfa(stayBar.fromPrice ?? property.price)}
                </strong>
              </div>
            )}
            <button
              type="button"
              className="pd-bar-btn"
              onClick={() => {
                if (isOwner) navigate(`/agent/stays/manage/${property.id}`)
                else if (stayBar.kind === 'book') stayBar.submit()
                else if (stayBar.kind === 'booked') navigate(`${stayBase}/stays/my?booking=${stayBar.bookingId}`)
                else scrollToRooms()
              }}
              disabled={!isOwner && stayBar.kind === 'book' && stayBar.submitting}
              aria-busy={!isOwner && stayBar.kind === 'book' && stayBar.submitting}
            >
              {isOwner
                ? t('stays.manageAvailability')
                : stayBar.kind === 'book'
                  ? stayBar.label
                  : stayBar.kind === 'booked'
                    ? t('stays.receipt.viewBooking')
                    : t('stays.chooseRoom')}
            </button>
          </>
        ) : (
          <>
            <div className="pd-bottom-summary">
              <strong>
                {fcfa(mainPrice)}
                {isRent && <span className="pd-bar-period"> /{t('listing.perMonthShort')}</span>}
              </strong>
              {!isOwner && !hasActiveBooking && (
                <button
                  type="button"
                  className="pd-fee-link"
                  onClick={showFeeInfo}
                  aria-label={t('listing.feeInfoTitle', { amount: fcfa(totalFee) })}
                >
                  <span>{t('listing.visitFeeLine', { amount: fcfa(totalFee) })}</span>
                  <Info size={13} aria-hidden="true" />
                </button>
              )}
            </div>
            {isOwner ? (
              <button type="button" className="pd-bar-btn" onClick={() => navigate(`/property/edit/${property.id}`)}>
                {t('listing.editListing')}
              </button>
            ) : hasActiveBooking ? (
              <button type="button" className="pd-bar-btn" onClick={openOwnerChat}>
                <MessageIcon size={18} aria-hidden="true" />
                {t('propertyDetails.messageAgent')}
              </button>
            ) : (
              <button
                type="button"
                className="pd-bar-btn"
                onClick={handleReserve}
                disabled={reservationLoading}
                aria-busy={reservationLoading}
              >
                {t('listing.bookVisit')}
              </button>
            )}
          </>
        )}
      </div>

      </section>

      {/* Property Info */}
      <div className="property-content">
        {/* Description. Phone numbers and emails typed into the text are hidden: questions go through the app. */}
        <div className="pd-card pd-description">
          <h3>{t('propertyDetails.description')}</h3>
          <p className={descriptionOpen || !descriptionLong ? undefined : 'pd-clamp'}>
            {descriptionText || t('property.noDescription')}
          </p>
          {!!descriptionText && (
            <div className="pd-link-row">
              {descriptionLong && (
                <button type="button" className="pd-link" onClick={() => setDescriptionOpen((v) => !v)} aria-expanded={descriptionOpen}>
                  {descriptionOpen ? t('listing.showLess') : t('listing.readMore')}
                </button>
              )}
              <a className="pd-link" href={translateUrl} target="_blank" rel="noopener noreferrer">
                {t('listing.translate')}
              </a>
            </div>
          )}
        </div>

        {/* Stays: the rooms, priced for the guest's dates, before amenities. */}
        {property.type === 'stay' && (
          <StayRooms
            propertyId={property.id}
            initialRoom={resumeRoom}
            initialNote={resumeNote}
            search={staySearch}
            onSearchChange={setStaySearch}
            onMessageHost={() => navigate(`/chat/${property.owner_id}?propertyId=${property.id}`)}
            isOwner={isOwner}
            onBarChange={setStayBar}
            directions={
              mapCoordinate
                ? `${mapCoordinate[1]},${mapCoordinate[0]}`
                : [property.location, property.town].filter(Boolean).join(', ') || undefined
            }
          />
        )}

        {/* Amenities */}
        {property.amenities && property.amenities.length > 0 && (
          <div className="pd-card">
            <h3>{t('propertyDetails.amenities')}</h3>
            <div className="pd-amenities">
              {(amenitiesOpen ? property.amenities : property.amenities.slice(0, 6)).map((amenity, index) => (
                <div key={index} className="pd-amenity">
                  {(() => { const Icon = amenityIcon(amenity); return <Icon size={18} aria-hidden="true" /> })()}
                  {/* Stay amenities are stored as keys ("wifi"); older ones are free text. */}
                  <span>{t(`stays.amenities.${amenity}`, amenity)}</span>
                </div>
              ))}
            </div>
            {property.amenities.length > 6 && (
              <button type="button" className="pd-link pd-more-link" onClick={() => setAmenitiesOpen((v) => !v)} aria-expanded={amenitiesOpen}>
                {amenitiesOpen ? t('listing.showLess') : t('listing.showAllAmenities', { n: property.amenities.length })}
              </button>
            )}
          </div>
        )}

        {/* Location map (our Mapbox map); open the full map for more */}
        {mapCoordinate && (
          <div className="pd-card">
            <h3>{t('propertyDetails.location')}</h3>
            {!!fullAddress && (
              <div className="pd-full-address">
                <MapPin size={16} aria-hidden="true" />
                <span>{fullAddress}</span>
              </div>
            )}
            <div className="pd-inline-map">
              <MapView markers={noMapMarkers} focus={mapCoordinate} scrollZoom={false} />
            </div>
            <button
              type="button"
              className="pd-link"
              style={{ marginTop: 12, display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
              onClick={openInMaps}
            >
              <Navigation size={16} aria-hidden="true" />
              {t('propertyDetails.openFullMap')}
            </button>
          </div>
        )}

        {/* Agent: who lists this property. Contact opens once a visit is booked. */}
        {property.owner && (
          <div className="pd-card">
            <h3>
              {isStay
                ? t('stays.yourHost')
                : property.owner.role === 'landlord'
                  ? t('propertyDetails.roleLandlord')
                  : property.owner.role === 'agent' || property.owner.is_verified_agent
                    ? t('propertyDetails.roleAgent')
                    : t('propertyDetails.propertyAgent')}
            </h3>
            <button type="button" className="pd-owner-row" onClick={() => navigate(`/agents/${property.owner?.id}`)}>
              {property.owner.avatar_url ? (
                <img src={property.owner.avatar_url} alt="" className="pd-owner-avatar" loading="lazy" />
              ) : (
                <span className="pd-owner-avatar"><UserIcon size={24} color={Colors.neutral[500]} aria-hidden="true" /></span>
              )}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="pd-owner-name">
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {property.owner.full_name || t('property.owner')}
                  </span>
                  {property.owner.is_verified_agent && <BadgeCheck size={17} aria-label={t('agentProfile.verifiedAgent')} />}
                </span>
                <span className="pd-owner-role" style={{ display: 'block' }}>
                  {property.owner.is_verified_agent
                    ? t('agentProfile.verifiedAgent')
                    : property.owner.role === 'agent'
                      ? t('propertyDetails.roleAgent')
                      : property.owner.role === 'landlord'
                        ? t('propertyDetails.roleLandlord')
                        : property.owner.role === 'host'
                          ? t('signup.host')
                          : t('property.owner')}
                </span>
              </span>
              <ChevronRight size={18} color={Colors.neutral[400]} aria-hidden="true" />
            </button>
            {!isOwner && (
              hasActiveBooking || property.type === 'stay' ? (
                <div className="pd-owner-actions">
                  <button type="button" className="pd-btn pd-btn-secondary" onClick={openOwnerChat}>
                    <MessageIcon size={18} aria-hidden="true" />
                    {property.type === 'stay' ? t('stays.messageHost') : t('propertyDetails.messageAgent')}
                  </button>
                </div>
              ) : (
                // Before a paid visit: no chat, but fixed questions with fixed answers.
                <>
                  <p className="pd-hint">{t('propertyDetails.bookToContact')}</p>
                  <ListingQuestions
                    propertyId={property.id}
                    userId={user?.id}
                    availabilityConfirmedAt={availabilityConfirmedAt}
                  />
                </>
              )
            )}
          </div>
        )}

        {/* Reviews: the section shows once there is a review; before that a short
            "no reviews yet" line sits under the title instead of a big empty block. */}
        {(reviewsLoading || propertyReviews.length > 0) && (
        <div>
          <h3 style={{
            fontSize: '20px',
            fontWeight: '600',
            color: Colors.neutral[900],
            marginBottom: '16px'
          }}>
            {t('propertyDetails.reviews', 'Reviews')}
            {reviewsCount > 0 ? ` (${reviewsCount})` : ''}
          </h3>

          {reviewsLoading ? (
            <ListItemSkeleton count={2} leading="avatar" lines={3} flush />
          ) : (
            <>
              {averageRating !== null && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                  <Star size={18} color="#F59E0B" fill="#F59E0B" />
                  <span style={{ fontSize: '16px', fontWeight: 600, color: Colors.neutral[900] }}>
                    {averageRating.toFixed(1)}
                  </span>
                </div>
              )}

              <div className="detail-reviews-grid">
                {propertyReviews.slice(0, 5).map((review) => (
                  <div
                    key={review.id}
                    style={{
                      border: `1px solid ${Colors.neutral[200]}`,
                      borderRadius: '12px',
                      padding: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontWeight: 600, color: Colors.neutral[900] }}>
                        {review.user?.full_name || t('common.anonymous', 'Anonymous')}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: Colors.neutral[600], fontSize: '13px' }}>
                        <Star size={14} color="#F59E0B" fill="#F59E0B" />
                        {review.rating}
                      </span>
                    </div>
                    {review.comment && (
                      <p style={{ color: Colors.neutral[700], fontSize: '14px', margin: 0 }}>{review.comment}</p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        )}

      </div>

      {/* Similar Properties: full width under both columns */}
      {similarProperties.length > 0 && (
        <div className="property-similar">
          <div style={{ position: 'relative' }}>
            <h3 style={{ 
              fontSize: '20px', 
              fontWeight: '600', 
              color: Colors.neutral[900],
              marginBottom: '16px'
            }}>
              {property.type === 'stay' ? t('stays.similarStays') : t('property.similarProperties')}
            </h3>

            {/* Scroll Left Button - Desktop Only */}
            <button
              onClick={() => {
                const container = document.getElementById('similar-properties-scroll-container')
                if (container) {
                  container.scrollBy({ left: -340, behavior: 'smooth' })
                }
              }}
              className="horizontal-scroll-arrow left"
              style={{
                position: 'absolute',
                left: '0',
                top: '50%',
                transform: 'translateY(-50%)',
                zIndex: 10,
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                backgroundColor: Colors.white,
                border: `1px solid ${Colors.neutral[200]}`,
                display: 'none',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = Colors.neutral[50]
                e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = Colors.white
                e.currentTarget.style.transform = 'translateY(-50%) scale(1)'
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={Colors.neutral[700]} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6"></polyline>
              </svg>
            </button>

            <div id="similar-properties-scroll-container" className="property-grid horizontal-scroll">
              {similarProperties.map((prop) => (
                <PropertyCard
                  key={prop.id}
                  property={prop}
                  // Keep the guest's dates and party size when hopping between stays.
                  onClick={property.type === 'stay'
                    ? () => navigate(`/property/${prop.id}?checkIn=${staySearch.checkIn}&nights=${staySearch.nights}&guests=${staySearch.guests}`)
                    : undefined}
                />
              ))}
            </div>

            {/* Scroll Right Button - Desktop Only */}
            <button
              onClick={() => {
                const container = document.getElementById('similar-properties-scroll-container')
                if (container) {
                  container.scrollBy({ left: 340, behavior: 'smooth' })
                }
              }}
              className="horizontal-scroll-arrow right"
              style={{
                position: 'absolute',
                right: '0',
                top: '50%',
                transform: 'translateY(-50%)',
                zIndex: 10,
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                backgroundColor: Colors.white,
                border: `1px solid ${Colors.neutral[200]}`,
                display: 'none',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = Colors.neutral[50]
                e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = Colors.white
                e.currentTarget.style.transform = 'translateY(-50%) scale(1)'
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={Colors.neutral[700]} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </button>
          </div>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          style={{
            position: 'fixed',
            bottom: '96px',
            left: '50%',
            transform: 'translateX(-50%)',
            maxWidth: '90vw',
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: Colors.error[600],
            color: Colors.white,
            fontSize: '14px',
            fontWeight: 500,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2)',
            zIndex: 200
          }}
        >
          {saveError}
        </div>
      )}

      {/* Site visit, step 1: day and time. */}
      {showVisitDate && (
        <VisitDateSheet
          title={property.title}
          place={property.location || undefined}
          photo={images[0]}
          fee={formatPrice(totalFee)}
          initial={visitChoice}
          onClose={closeVisitDate}
          onContinue={(choice) => {
            setVisitChoice(choice)
            setShowVisitDate(false)
            // Step 2: pay.
            setShowReservationModal(true)
          }}
        />
      )}

      {/* Reservation Modal */}
      <ReservationModal
        summary={visitSummary}
        visible={showReservationModal}
        onClose={closeModal}
        onConfirm={handleConfirmReservation}
        totalFee={totalFee}
        propertyTitle={property.title}
        selectedPaymentMethod={selectedPaymentMethod}
        onPaymentMethodSelect={handlePaymentMethodSelect}
        phoneNumber={phoneNumber}
        onPhoneNumberChange={setPhoneNumber}
        loading={waitingForPayment}
        message={paymentMessage}
        paymentElapsed={paymentStartedAt !== null ? paymentElapsed : null}
        closeLocked={paymentLocked}
      />

      {/* The listing reference, for support: kept out of the header. */}
      <p className="pd-footer-id">{t('listing.listingId', { id: String(property.id).slice(0, 8).toUpperCase() })}</p>
      </div>
    </>
  )
}
