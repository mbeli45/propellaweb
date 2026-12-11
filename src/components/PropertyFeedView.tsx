import { isListerRole } from '@/lib/identity'
import { useSignInPrompt } from '@/hooks/useSignInPrompt'
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useThemeMode } from '@/contexts/ThemeContext'
import { useLanguage } from '@/contexts/I18nContext'
import { getColors } from '@/constants/Colors'
import { PropertyData } from './PropertyCard'
import { formatPrice, calculateRentPrices } from '@/utils/shareUtils'
import { isVideoUrl, separateMedia } from '@/utils/videoUtils'
import { MapPin, BedDouble, Bath, Share2, Eye, ChevronUp, ChevronDown, LayoutGrid, Search, Heart, Play, Bookmark, CalendarCheck, ShieldCheck } from 'lucide-react'
import { MessageIcon } from '@/components/ui/MessageIcon'
import { useAuth } from '@/contexts/AuthContext'
import { useSavedProperty } from '@/hooks/useSavedProperties'
import { useShare } from '@/hooks/useShare'
import { usePropertyLike } from '@/hooks/usePropertyLikes'
import { isReservedByViewer } from '@/lib/propertyVisibility'
import { formatLastVerified, isAvailabilityStale } from '@/hooks/usePropertyAvailability'
import VideoPlayer from './VideoPlayer'
import './PropertyFeedView.css'

const SLIDE_TRANSITION = 'transform 0.22s cubic-bezier(0.2, 0, 0, 1)'
const RENDER_WINDOW = 2 // Only render properties within ±2 of current index

const ACTION_BUTTON_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '4px',
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  padding: 0
}

const ACTION_ICON_STYLE: React.CSSProperties = {
  width: '44px',
  height: '36px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.6))'
}

/** Top-row icons: search and grid, plain like the action rail. */
const TOP_ICON_STYLE: React.CSSProperties = {
  flexShrink: 0,
  width: '44px',
  height: '44px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'none',
  border: 'none',
  borderRadius: '50%',
  padding: 0,
  cursor: 'pointer',
  pointerEvents: 'auto',
  filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.6))'
}

const ACTION_LABEL_STYLE: React.CSSProperties = {
  fontSize: '11px',
  color: '#fff',
  fontWeight: 600,
  textShadow: '0 2px 6px rgba(0,0,0,0.9)'
}

/** View / Like / Save / Share for the active slide, TikTok style: plain icons. */
function FeedActionRail({ property }: { property: PropertyData }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { t } = useLanguage()
  const { isLiked, likeCount, toggleLike } = usePropertyLike(user?.id, property.id)
  const { isSaved, toggleSaved } = useSavedProperty(user?.id, property.id)
  const { shareProperty } = useShare()

  const promptSignIn = useSignInPrompt()
  const requireAuth = (message: string) => {
    if (user) return true
    promptSignIn(message)
    return false
  }
  const stop = { onMouseDown: (e: React.MouseEvent) => e.stopPropagation(), onTouchStart: (e: React.TouchEvent) => e.stopPropagation() }
  const saveLabel = isSaved ? t('saved.removeFromSaved', 'Remove from saved') : t('saved.addToSaved', 'Save property')

  return (
    <div style={{
      position: 'absolute',
      right: '8px',
      bottom: '160px',
      zIndex: 10,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '14px'
    }}>
      <button {...stop} onClick={(e) => { e.stopPropagation(); navigate(`/property/${property.id}`) }} style={ACTION_BUTTON_STYLE}>
        <span style={ACTION_ICON_STYLE}><Eye size={30} color="#fff" /></span>
        <span style={ACTION_LABEL_STYLE}>{t('feedView.viewDetails', 'View')}</span>
      </button>

      <button
        {...stop}
        onClick={(e) => { e.stopPropagation(); if (requireAuth(t('auth.signInPromptLike'))) toggleLike() }}
        style={ACTION_BUTTON_STYLE}
        aria-pressed={isLiked}
      >
        <span style={ACTION_ICON_STYLE}>
          <Heart size={30} color={isLiked ? '#FF3B5C' : '#fff'} fill={isLiked ? '#FF3B5C' : 'transparent'} />
        </span>
        <span style={ACTION_LABEL_STYLE}>{likeCount > 0 ? likeCount : t('feedView.like', 'Like')}</span>
      </button>

      <button
        {...stop}
        onClick={(e) => { e.stopPropagation(); if (requireAuth(t('auth.signInPromptSave'))) toggleSaved() }}
        style={ACTION_BUTTON_STYLE}
        aria-pressed={isSaved}
        aria-label={saveLabel}
        title={saveLabel}
      >
        <span style={ACTION_ICON_STYLE}>
          <Bookmark size={30} color={isSaved ? '#FFC93C' : '#fff'} fill={isSaved ? '#FFC93C' : 'transparent'} />
        </span>
        <span style={ACTION_LABEL_STYLE} aria-hidden="true">{isSaved ? t('feedView.saved', 'Saved') : t('feedView.save', 'Save')}</span>
      </button>

      <button {...stop} onClick={(e) => { e.stopPropagation(); shareProperty(property as any) }} style={ACTION_BUTTON_STYLE}>
        <span style={ACTION_ICON_STYLE}><Share2 size={30} color="#fff" /></span>
        <span style={ACTION_LABEL_STYLE}>{t('feedView.share', 'Share')}</span>
      </button>
    </div>
  )
}

interface PropertyFeedViewProps {
  properties: PropertyData[]
  loading?: boolean
  onLoadMore?: () => void
  hasMore?: boolean
  onSwitchToGrid?: () => void
  /** Left of the top row, e.g. the Properties | Stays switch. */
  header?: React.ReactNode
  /** Search icon: the host leaves the feed and focuses its search box. */
  onOpenSearch?: () => void
}

export default function PropertyFeedView({
  properties,
  loading = false,
  onLoadMore,
  hasMore = false,
  onSwitchToGrid,
  header,
  onOpenSearch
}: PropertyFeedViewProps) {
  const { colorScheme } = useThemeMode()
  const { t, currentLanguage } = useLanguage()
  const Colors = getColors(colorScheme)
  const navigate = useNavigate()
  const { user } = useAuth()

  const [currentPropertyIndex, setCurrentPropertyIndex] = useState(0)
  const [currentMediaIndex, setCurrentMediaIndex] = useState<{ [propertyId: string]: number }>({})
  const [loadedImages, setLoadedImages] = useState<Set<string>>(new Set())
  const containerRef = useRef<HTMLDivElement>(null)
  const [requestedVideo, setRequestedVideo] = useState<string | null>(null)
  const videoRefs = useRef<{ [key: string]: HTMLVideoElement | null }>({})
  const touchStartX = useRef<number>(0)
  const touchStartY = useRef<number>(0)
  const touchEndX = useRef<number>(0)
  const touchEndY = useRef<number>(0)
  const isTransitioning = useRef<boolean>(false)
  const isDragging = useRef<boolean>(false)
  const wheelTimeout = useRef<NodeJS.Timeout | null>(null)
  const wheelLocked = useRef(false)
  const isTouching = useRef(false)
  const wrapperRef = useRef<HTMLDivElement>(null)

  // Get media for a property (videos first, then images)
  const getPropertyMedia = useCallback((property: PropertyData) => {
    const allMedia = [...(property.images || [])]
    if (property.image && !allMedia.includes(property.image)) {
      allMedia.unshift(property.image)
    }
    const { videos, images } = separateMedia(allMedia)
    return [...videos, ...images]
  }, [])

  // Get current property and its media
  const currentProperty = properties[currentPropertyIndex]
  const currentPropertyMedia = currentProperty ? getPropertyMedia(currentProperty) : []
  const currentMediaIdx = currentProperty ? (currentMediaIndex[currentProperty.id] || 0) : 0
  const currentMediaUrl = currentPropertyMedia[currentMediaIdx] || currentProperty?.image || '/placeholder-property.jpg'
  const isCurrentVideo = isVideoUrl(currentMediaUrl)

  // Navigate to next property (vertical - swipe up)
  const goToNextProperty = useCallback(() => {
    if (isTransitioning.current || currentPropertyIndex >= properties.length - 1) {
      // Load more when at the end
      if (hasMore && onLoadMore && currentPropertyIndex >= properties.length - 2) {
        onLoadMore()
      }
      return
    }
    
    isTransitioning.current = true
    
    // Pause current video
    if (currentProperty && isCurrentVideo) {
      const video = videoRefs.current[`${currentProperty.id}-${currentMediaUrl}`]
      if (video) {
        video.pause()
      }
    }
    
    setCurrentPropertyIndex(prev => prev + 1)
    
    setTimeout(() => {
      isTransitioning.current = false
    }, 300)
  }, [currentPropertyIndex, properties.length, hasMore, onLoadMore, currentProperty, isCurrentVideo, currentMediaUrl])

  // Navigate to previous property (vertical - swipe down)
  const goToPreviousProperty = useCallback(() => {
    if (isTransitioning.current || currentPropertyIndex <= 0) return
    
    isTransitioning.current = true
    
    // Pause current video
    if (currentProperty && isCurrentVideo) {
      const video = videoRefs.current[`${currentProperty.id}-${currentMediaUrl}`]
      if (video) {
        video.pause()
      }
    }
    
    setCurrentPropertyIndex(prev => prev - 1)
    
    setTimeout(() => {
      isTransitioning.current = false
    }, 300)
  }, [currentPropertyIndex, currentProperty, isCurrentVideo, currentMediaUrl])

  // Navigate to next media in same property (horizontal - swipe left)
  const goToNextMedia = useCallback(() => {
    if (!currentProperty) return
    
    // Allow navigation even if transitioning to prevent blocking
    if (isTransitioning.current) {
      setTimeout(() => goToNextMedia(), 50)
      return
    }
    
    const media = getPropertyMedia(currentProperty)
    const currentIdx = currentMediaIndex[currentProperty.id] || 0
    
    if (currentIdx >= media.length - 1) return
    
    isTransitioning.current = true
    
    // Pause current video
    if (isCurrentVideo) {
      const video = videoRefs.current[`${currentProperty.id}-${currentMediaUrl}`]
      if (video) {
        video.pause()
      }
    }
    
    setCurrentMediaIndex(prev => ({
      ...prev,
      [currentProperty.id]: currentIdx + 1
    }))
    
    setTimeout(() => {
      isTransitioning.current = false
    }, 300)
  }, [currentProperty, currentMediaIndex, getPropertyMedia, isCurrentVideo, currentMediaUrl])

  // Navigate to previous media in same property (horizontal - swipe right)
  const goToPreviousMedia = useCallback(() => {
    if (!currentProperty || isTransitioning.current) return
    
    const currentIdx = currentMediaIndex[currentProperty.id] || 0
    
    if (currentIdx <= 0) return
    
    isTransitioning.current = true
    
    // Pause current video
    if (isCurrentVideo) {
      const video = videoRefs.current[`${currentProperty.id}-${currentMediaUrl}`]
      if (video) {
        video.pause()
      }
    }
    
    setCurrentMediaIndex(prev => ({
      ...prev,
      [currentProperty.id]: currentIdx - 1
    }))
    
    setTimeout(() => {
      isTransitioning.current = false
    }, 300)
  }, [currentProperty, currentMediaIndex, isCurrentVideo, currentMediaUrl])

  // During a vertical drag the slides follow the pointer (set on the element directly,
  // so no re-render per move). Past the first or last slide it only gives a little.
  const dragFollow = () => {
    const el = wrapperRef.current
    if (!el || isTransitioning.current) return
    const dx = touchEndX.current - touchStartX.current
    const dy = touchEndY.current - touchStartY.current
    if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(dx)) return
    const atEdge = (dy > 0 && currentPropertyIndex <= 0) || (dy < 0 && currentPropertyIndex >= properties.length - 1)
    el.style.transition = 'none'
    el.style.transform = `translateY(calc(-${currentPropertyIndex * 100}% + ${atEdge ? dy * 0.25 : dy}px))`
  }
  // Back to the slide React has; if the index changes, React's render moves it on.
  const settle = () => {
    const el = wrapperRef.current
    if (!el) return
    el.style.transition = SLIDE_TRANSITION
    el.style.transform = `translateY(-${currentPropertyIndex * 100}%)`
  }

  useEffect(() => {
    const up = () => {
      if (!isDragging.current) return
      isDragging.current = false
      handleSwipeEnd()
    }
    window.addEventListener('mouseup', up)
    return () => window.removeEventListener('mouseup', up)
  })

  // Touch handlers for 2D swipe detection
  const handleTouchStart = (e: React.TouchEvent) => {
    isTouching.current = true
    touchStartX.current = e.touches[0].clientX
    touchStartY.current = e.touches[0].clientY
    touchEndX.current = e.touches[0].clientX
    touchEndY.current = e.touches[0].clientY
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isTouching.current) return
    touchEndX.current = e.touches[0].clientX
    touchEndY.current = e.touches[0].clientY
    dragFollow()
  }

  // Only a touch that started on the feed counts. The action rail stops touchstart,
  // so tapping View used to replay the previous swipe when the finger lifted.
  const handleTouchEnd = () => {
    if (!isTouching.current) return
    isTouching.current = false
    handleSwipeEnd()
  }

  // Mouse handlers for desktop drag support
  const handleMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true
    touchStartX.current = e.clientX
    touchStartY.current = e.clientY
    touchEndX.current = e.clientX
    touchEndY.current = e.clientY
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return
    touchEndX.current = e.clientX
    touchEndY.current = e.clientY
    dragFollow()
  }

  const handleMouseUp = () => {
    if (!isDragging.current) return
    isDragging.current = false
    handleSwipeEnd()
  }

  const handleMouseLeave = () => {
    if (!isDragging.current) return
    isDragging.current = false
    settle()
  }

  const handleSwipeEnd = () => {
    settle()
    if (!containerRef.current) return

    const diffX = touchStartX.current - touchEndX.current
    const diffY = touchStartY.current - touchEndY.current
    const threshold = 40 // Threshold for swipe detection

    // Determine if horizontal or vertical swipe is dominant
    const absDiffX = Math.abs(diffX)
    const absDiffY = Math.abs(diffY)

    const hasMultipleMedia = currentPropertyMedia.length > 1

    if (hasMultipleMedia && absDiffX > threshold && absDiffX > absDiffY) {
      if (diffX > 0) {
        goToNextMedia()
      } else {
        goToPreviousMedia()
      }
    } else if (absDiffY > threshold && absDiffY > absDiffX) {
      if (diffY > 0) {
        goToNextProperty()
      } else {
        goToPreviousProperty()
      }
    }
  }

  // Keyboard navigation
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      const hasMultipleMedia = currentPropertyMedia.length > 1
      
      if (e.key === 'ArrowLeft' && hasMultipleMedia) {
        e.preventDefault()
        goToPreviousMedia()
      } else if (e.key === 'ArrowRight' && hasMultipleMedia) {
        e.preventDefault()
        goToNextMedia()
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        goToNextProperty()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        goToPreviousProperty()
      }
    }

    window.addEventListener('keydown', handleKeyPress)
    return () => window.removeEventListener('keydown', handleKeyPress)
  }, [goToNextMedia, goToPreviousMedia, goToNextProperty, goToPreviousProperty, currentPropertyMedia.length])

  // Mouse wheel scroll support (YouTube-style)
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (!containerRef.current) return
      
      const container = containerRef.current
      
      // Check if mouse is over the container
      const rect = container.getBoundingClientRect()
      const isOverContainer = (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      )
      
      if (!isOverContainer) return
      
      // Only handle vertical scrolling with sufficient delta
      const absDeltaY = Math.abs(e.deltaY)
      const absDeltaX = Math.abs(e.deltaX)
      
      if (absDeltaY > absDeltaX && absDeltaY > 10) {
        e.preventDefault()
        e.stopPropagation()
        
        // Move straight away on the first notch, then ignore the rest of the same
        // scroll (trackpads keep sending events) until it has been quiet briefly.
        if (!wheelLocked.current) {
          wheelLocked.current = true
          if (e.deltaY > 0) goToNextProperty()
          else goToPreviousProperty()
        }
        if (wheelTimeout.current) clearTimeout(wheelTimeout.current)
        wheelTimeout.current = setTimeout(() => {
          wheelLocked.current = false
        }, 180)
      }
    }

    // Attach to window to capture all wheel events when over the container
    window.addEventListener('wheel', handleWheel, { passive: false })
    
    return () => {
      window.removeEventListener('wheel', handleWheel)
      if (wheelTimeout.current) {
        clearTimeout(wheelTimeout.current)
      }
    }
  }, [goToNextProperty, goToPreviousProperty])

  // Each slide requires a fresh play action; leaving it unmounts the player.
  useEffect(() => { setRequestedVideo(null) }, [currentPropertyIndex, currentMediaIdx])

  // Reset media index when property changes
  useEffect(() => {
    if (currentProperty && currentMediaIndex[currentProperty.id] === undefined) {
      setCurrentMediaIndex(prev => ({
        ...prev,
        [currentProperty.id]: 0
      }))
    }
  }, [currentPropertyIndex, currentProperty])

  // Top row: Properties | Stays, then search and grid. Search takes the guest
  // to the grid with its search box focused.
  const topRow = (
      <div
        style={{
          position: 'absolute',
          top: '12px',
          left: '12px',
          right: '8px',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          minHeight: '44px'
        }}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
      >
        <div style={{ flex: 1, minWidth: 0 }}>{header}</div>
        {onOpenSearch && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onOpenSearch() }}
            style={TOP_ICON_STYLE}
            aria-label={t('feedView.search', 'Search')}
            title={t('feedView.search', 'Search')}
          >
            <Search size={26} color="#fff" />
          </button>
        )}
        {onSwitchToGrid && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onSwitchToGrid() }}
            style={TOP_ICON_STYLE}
            aria-label={t('home.modeBrowse', 'Browse')}
            title={t('home.modeBrowse', 'Browse')}
          >
            <LayoutGrid size={26} color="#fff" />
          </button>
        )}
      </div>
  )

  if (properties.length === 0 && !loading) {
    return (
      <div className="feed-empty-state" style={{ color: Colors.neutral[300], backgroundColor: Colors.neutral[900], position: 'relative' }}>
        {topRow}
        <p>{t('home.noPropertiesAvailable')}</p>
      </div>
    )
  }

  return (
    <div 
      className="property-feed-container"
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => { isTouching.current = false; settle() }}
      // A dragged photo would start the browser's own image drag and swallow the mouseup.
      onDragStart={(e) => e.preventDefault()}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      style={{ backgroundColor: Colors.neutral[900] }}
    >
      {topRow}

      {/* Vertical Swiping Container - Properties */}
      <div ref={wrapperRef} className="feed-properties-wrapper" style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        transform: `translateY(-${currentPropertyIndex * 100}%)`,
        transition: SLIDE_TRANSITION,
        willChange: 'transform'
      }}>
        {properties.map((property, propIndex) => {
          const isInWindow = Math.abs(propIndex - currentPropertyIndex) <= RENDER_WINDOW
          const isActive = propIndex === currentPropertyIndex
          const media = getPropertyMedia(property)
          const mediaIdx = currentMediaIndex[property.id] || 0
          const mediaUrl = media[mediaIdx] || property.image || '/placeholder-property.jpg'
          const isVideo = isVideoUrl(mediaUrl)

          if (!isInWindow) {
            return (
              <div
                key={property.id}
                style={{ width: '100%', height: '100%', flexShrink: 0, backgroundColor: '#000' }}
              />
            )
          }

          return (
            <div
              key={property.id}
              className="feed-property-item"
              style={{
                width: '100%',
                height: '100%',
                flexShrink: 0,
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              {/* Horizontal Swiping Container - Media within property */}
              <div className="feed-media-wrapper" style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                display: 'flex',
                transform: `translateX(-${mediaIdx * 100}%)`,
                transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
              }}>
                {media.map((mediaItem, mediaItemIndex) => {
                  const isMediaVideo = isVideoUrl(mediaItem)
                  const isCurrentMediaItem = isActive && mediaItemIndex === mediaIdx

                  return (
                    <div
                      key={`${property.id}-media-${mediaItemIndex}`}
                      className="feed-media-item"
                      style={{
                        width: '100%',
                        height: '100%',
                        flexShrink: 0,
                        position: 'relative',
                        overflow: 'hidden'
                      }}
                    >
                      {isMediaVideo ? (
                        isCurrentMediaItem ? (
                          requestedVideo === `${property.id}-${mediaItem}` ? <VideoPlayer
                            key={`${property.id}-${mediaItem}`}
                            src={mediaItem}
                            autoPlay
                            controls
                          /> : <button
                            type="button"
                            aria-label={t('property.playVideo', 'Play property video')}
                            onClick={(event) => { event.stopPropagation(); setRequestedVideo(`${property.id}-${mediaItem}`) }}
                            style={{width:'100%',height:'100%',background:'#111',border:0,display:'grid',placeContent:'center',cursor:'pointer'}}
                          >
                            <span style={{width:72,height:72,borderRadius:'50%',background:'rgba(0,0,0,0.45)',display:'flex',alignItems:'center',justifyContent:'center',filter:'drop-shadow(0 2px 6px rgba(0,0,0,0.5))'}}>
                              <Play size={34} color="#fff" fill="#fff" style={{marginLeft:4}} aria-hidden="true" />
                            </span>
                          </button>
                        ) : null
                      ) : (() => {
                        const imgKey = `${property.id}-${mediaItem}`
                        const isImgLoaded = loadedImages.has(imgKey)
                        return (
                          <>
                            {!isImgLoaded && (
                              <div style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: '#111'
                              }}>
                                <div className="feed-spinner" />
                              </div>
                            )}
                            <img
                              src={isCurrentMediaItem ? mediaItem : undefined}
                              alt={property.title || 'Property'}
                              fetchPriority={isCurrentMediaItem ? 'high' : 'auto'}
                              decoding="async"
                              onLoad={() => setLoadedImages(prev => {
                                const next = new Set(prev)
                                next.add(imgKey)
                                return next
                              })}
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                display: 'block',
                                opacity: isImgLoaded ? 1 : 0,
                                transition: 'opacity 0.3s ease'
                              }}
                            />
                          </>
                        )
                      })()}

                      {/* Gradient Overlay */}
                      <div 
                        className="feed-gradient-overlay"
                        style={{
                          position: 'absolute',
                          bottom: 0,
                          left: 0,
                          right: 0,
                          height: '60%',
                          background: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.7) 50%, transparent 100%)',
                          pointerEvents: 'none'
                        }}
                      />
                    </div>
                  )
                })}
              </div>

              {/* Media Progress Indicators - Show dots for multiple media */}
              {propIndex === currentPropertyIndex && media.length > 1 && (
                <div style={{
                  position: 'absolute',
                  top: '16px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  zIndex: 15,
                  display: 'flex',
                  gap: '6px',
                  padding: '8px 12px',
                  backgroundColor: 'rgba(0,0,0,0.3)',
                  borderRadius: '20px',
                  backdropFilter: 'blur(10px)'
                }}>
                  {media.map((_, idx) => (
                    <div
                      key={idx}
                      style={{
                        width: idx === mediaIdx ? '24px' : '6px',
                        height: '3px',
                        borderRadius: '2px',
                        backgroundColor: idx === mediaIdx ? Colors.white : 'rgba(255,255,255,0.4)',
                        transition: 'all 0.3s ease'
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Navigation Arrows for Large Screens - Only show when multiple media */}
              {propIndex === currentPropertyIndex && media.length > 1 && (
                <>
                  {/* Left Arrow */}
                  {mediaIdx > 0 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        goToPreviousMedia()
                      }}
                      style={{
                        position: 'absolute',
                        left: '20px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        zIndex: 15,
                        width: '48px',
                        height: '48px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(0,0,0,0.5)',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'none',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backdropFilter: 'blur(10px)',
                        transition: 'all 0.2s ease'
                      }}
                      className="feed-nav-arrow"
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.7)'
                        e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.5)'
                        e.currentTarget.style.transform = 'translateY(-50%) scale(1)'
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="15 18 9 12 15 6"></polyline>
                      </svg>
                    </button>
                  )}

                  {/* Right Arrow */}
                  {mediaIdx < media.length - 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        goToNextMedia()
                      }}
                      style={{
                        position: 'absolute',
                        right: '20px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        zIndex: 15,
                        width: '48px',
                        height: '48px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(0,0,0,0.5)',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'none',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backdropFilter: 'blur(10px)',
                        transition: 'all 0.2s ease'
                      }}
                      className="feed-nav-arrow"
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.7)'
                        e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.5)'
                        e.currentTarget.style.transform = 'translateY(-50%) scale(1)'
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6"></polyline>
                      </svg>
                    </button>
                  )}
                </>
              )}

              {/* Property overlay — only rendered for the active slide */}
              {propIndex === currentPropertyIndex && (
                <>
                  {/* Caption: full width. The action rail sits well above this
                      block, so only the text keeps clear of it. */}
                  <div
                    className="feed-content-static"
                    key={`property-overlay-${property.id}`}
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      zIndex: 10,
                      paddingLeft: '16px',
                      paddingRight: '16px',
                      paddingBottom: '70px',
                      pointerEvents: 'auto'
                    }}
                  >
                    {/* Swipe Up hint on first property */}
                    {propIndex === 0 && (
                      <div style={{
                        position: 'absolute',
                        top: '-60px',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '8px',
                        animation: 'pulse 2s ease-in-out infinite'
                      }}>
                        <span style={{
                          fontSize: '12px',
                          color: '#fff',
                          fontWeight: '600',
                          textShadow: '0 2px 6px rgba(0,0,0,0.9)',
                          textTransform: 'uppercase',
                          letterSpacing: '1px'
                        }}>
                          Swipe Up
                        </span>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))' }}>
                          <polyline points="6 9 12 15 18 9"></polyline>
                        </svg>
                      </div>
                    )}

                    {/* Property info — matches mobile's tightened caption */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: '64px' }}>
                      {/* Sits above the title so it reads before the listing itself. */}
                      <span
                        style={{
                          alignSelf: 'flex-start',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          maxWidth: '100%',
                          backgroundColor: 'rgba(0, 0, 0, 0.55)',
                          borderRadius: '999px',
                          padding: '3px 8px',
                          color: '#fff',
                          fontSize: '10px',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                      >
                        <ShieldCheck
                          size={12}
                          color={isAvailabilityStale(property.availability_confirmed_at) ? '#FCD34D' : '#6EE7B7'}
                        />
                        {formatLastVerified(property.availability_confirmed_at, t, currentLanguage)}
                      </span>

                      <h2 style={{
                        fontSize: '14px',
                        fontWeight: '700',
                        color: '#fff',
                        margin: 0,
                        textShadow: '0 2px 6px rgba(0,0,0,0.9)',
                        lineHeight: '1.35'
                      }}>
                        {property.title || t('property.untitledProperty')}
                      </h2>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <MapPin size={14} color="#fff" />
                        <span style={{ fontSize: '12px', color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}>
                          {property.location || t('property.locationNotSpecified')}
                        </span>
                      </div>

                      {property.type !== 'stay' && (property.bedrooms || property.bathrooms || property.area) && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          {property.bedrooms && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <BedDouble size={14} color="#fff" />
                              <span style={{ fontSize: '11px', color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}>
                                {property.bedrooms}
                              </span>
                            </div>
                          )}
                          {property.bathrooms && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Bath size={14} color="#fff" />
                              <span style={{ fontSize: '11px', color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}>
                                {property.bathrooms}
                              </span>
                            </div>
                          )}
                          {property.area && (
                            <span style={{ fontSize: '11px', color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}>
                              {property.area} m²
                            </span>
                          )}
                        </div>
                      )}

                      {property.type === 'rent' ? (() => {
                        const { monthlyPrice } = calculateRentPrices(property.price, property.rent_period)
                        return (
                          <span style={{ fontSize: '16px', fontWeight: '700', color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}>
                            {formatPrice(monthlyPrice)} / {t('propertyCard.month')}
                          </span>
                        )
                      })() : (
                        <span style={{ fontSize: '16px', fontWeight: '700', color: '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}>
                          {property.type === 'stay' ? t('stays.fromPerNight', { price: formatPrice(property.price) }) : formatPrice(property.price)}
                        </span>
                      )}
                    </div>

                    {/* A listing the viewer has already booked only stays in
                        their feed so they can reach the agent - booking it a
                        second time makes no sense. */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        navigate(
                          isReservedByViewer(property, user?.id)
                            ? `/chat/${property.owner_id}?propertyId=${property.id}`
                            : property.type === 'stay'
                              ? `${user ? (isListerRole(user.role) ? '/agent' : '/user') : ''}/stays/book/${property.id}`
                              : `/property/${property.id}?action=book`
                        )
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      style={{
                        width: '100%',
                        marginTop: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        padding: '11px 14px',
                        borderRadius: '999px',
                        border: 'none',
                        backgroundColor: '#004aad',
                        color: '#fff',
                        fontSize: '13px',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        cursor: 'pointer',
                        pointerEvents: 'auto'
                      }}
                    >
                      {isReservedByViewer(property, user?.id) ? (
                        <MessageIcon size={16} color="#fff" />
                      ) : (
                        <CalendarCheck size={16} color="#fff" />
                      )}
                      {isReservedByViewer(property, user?.id)
                        ? t('propertyDetails.messageAgent', 'Message the agent')
                        : property.type === 'stay'
                          ? t('stays.checkAvailability')
                          : t('propertyDetails.bookSiteVisit', 'Book Site Visit')}
                    </button>
                  </div>

                  {/* Right-side action buttons — TikTok style, matching mobile */}
                  <FeedActionRail property={property} />
                </>
              )}
            </div>
          )
        })}
      </div>

      {/* Vertical Navigation Arrows for Large Screens - Property Navigation */}
      <div className="feed-property-nav-arrows">
        {/* Up Arrow - Previous Property */}
        {currentPropertyIndex > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              goToPreviousProperty()
            }}
            style={{
              position: 'absolute',
              top: '30%',
              left: '20px',
              transform: 'translateY(-50%)',
              zIndex: 20,
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              backgroundColor: 'rgba(0,0,0,0.5)',
              border: 'none',
              cursor: 'pointer',
              display: 'none',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(10px)',
              transition: 'all 0.2s ease'
            }}
            className="feed-property-nav-arrow"
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.7)'
              e.currentTarget.style.transform = 'translateY(-50%) scale(1.1)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.5)'
              e.currentTarget.style.transform = 'translateY(-50%) scale(1)'
            }}
            title="Previous Property"
          >
            <ChevronUp size={24} color="white" strokeWidth={2.5} />
          </button>
        )}

        {/* Down Arrow - Next Property */}
        {currentPropertyIndex < properties.length - 1 && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              goToNextProperty()
            }}
            style={{
              position: 'absolute',
              // Clear of the listing details at the foot of the card.
              bottom: '45%',
              left: '20px',
              transform: 'translateY(50%)',
              zIndex: 20,
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              backgroundColor: 'rgba(0,0,0,0.5)',
              border: 'none',
              cursor: 'pointer',
              display: 'none',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(10px)',
              transition: 'all 0.2s ease'
            }}
            className="feed-property-nav-arrow"
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.7)'
              e.currentTarget.style.transform = 'translateY(50%) scale(1.1)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.5)'
              e.currentTarget.style.transform = 'translateY(50%) scale(1)'
            }}
            title="Next Property"
          >
            <ChevronDown size={24} color="white" strokeWidth={2.5} />
          </button>
        )}
      </div>

      {/* Loading indicator */}
      {loading && (
        <div className="feed-loading" style={{ color: Colors.white }}>
          <p>{t('common.loading')}...</p>
        </div>
      )}
    </div>
  )
}
