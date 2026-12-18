import React from 'react'
import { Shield, ShieldCheck } from 'lucide-react'
import { useLanguage } from '@/contexts/I18nContext'
import { AVAILABILITY_STALE_DAYS, daysSinceConfirmed } from '@/hooks/usePropertyAvailability'

type Tone = 'verified' | 'old' | 'none'

/**
 * When the listing was last checked as still on the market, in one of three
 * looks that do not depend on reading the words: green for recent, grey with a
 * date once it is older than a fortnight, grey outline for never.
 */
export function verifiedState(confirmedAt: string | null | undefined, t: (k: string, o?: any) => string, locale: string) {
  const days = daysSinceConfirmed(confirmedAt)
  if (days === null) return { tone: 'none' as Tone, label: t('listing.badge.notVerified') }
  if (days < AVAILABILITY_STALE_DAYS) {
    const label = days <= 0
      ? t('listing.badge.today')
      : days === 1
        ? t('listing.badge.yesterday')
        : t('listing.badge.daysAgo', { days })
    return { tone: 'verified' as Tone, label }
  }
  const date = new Date(confirmedAt as string).toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
  return { tone: 'old' as Tone, label: t('listing.badge.checkedOn', { date }) }
}

export default function VerifiedBadge({
  confirmedAt,
  onPhoto = false,
  compact = false,
}: {
  confirmedAt: string | null | undefined
  /** Drawn over a photo: dark pill, light text. */
  onPhoto?: boolean
  /** Short label for small cards ("Verified" / "Not verified"). */
  compact?: boolean
}) {
  const { t, currentLanguage } = useLanguage()
  const { tone, label } = verifiedState(confirmedAt, t, currentLanguage)
  const text = compact
    ? tone === 'verified' ? t('listing.badge.verified') : tone === 'old' ? t('listing.badge.checked') : t('listing.badge.notVerified')
    : label
  const Icon = tone === 'none' ? Shield : ShieldCheck

  const palette = onPhoto
    ? {
        bg: tone === 'verified' ? 'rgba(4, 120, 87, 0.92)' : 'rgba(0, 0, 0, 0.7)',
        fg: '#FFFFFF',
        icon: tone === 'verified' ? '#FFFFFF' : '#D1D5DB',
      }
    : tone === 'verified'
      ? { bg: '#D1FAE5', fg: '#065F46', icon: '#047857' }
      : { bg: '#F3F4F6', fg: '#4B5563', icon: '#4B5563' }

  return (
    <span
      title={label}
      aria-label={label}
      role="img"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 4,
        minHeight: 22,
        padding: '0 8px',
        borderRadius: 6,
        maxWidth: '100%',
        backgroundColor: palette.bg,
        color: palette.fg,
        fontSize: 12,
        lineHeight: '16px',
        fontWeight: 600,
      }}
    >
      <Icon size={12} color={palette.icon} aria-hidden="true" style={{ flexShrink: 0 }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{text}</span>
    </span>
  )
}
