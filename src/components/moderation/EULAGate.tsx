import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { AlertTriangle } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/I18nContext'
import { useThemeMode } from '@/contexts/ThemeContext'
import { getColors } from '@/constants/Colors'
import { fetchAcceptedTermsVersion, isOutdatedTerms } from '@/lib/termsAcceptance'
import { TERMS_VERSION, termsEffectiveLabel } from '@/content/terms'

/**
 * App Store guideline 1.2: existing users must accept the updated Terms of Use
 * (EULA) before continuing. Renders a blocking modal for signed-in users whose
 * profile has no eula_accepted_at timestamp, or who accepted an older version
 * than TERMS_VERSION (src/content/terms.ts).
 */
export default function EULAGate() {
  const { user, acceptEula, signOut } = useAuth()
  const { t, currentLanguage } = useLanguage()
  const { colorScheme } = useThemeMode()
  const Colors = useMemo(() => getColors(colorScheme), [colorScheme])
  const [accepted, setAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const neverAccepted = !!user && !((user as any).eula_accepted_at)
  // Accepted before, but an older version: ask again after the terms change.
  const [acceptedVersion, setAcceptedVersion] = useState<string | null>(null)
  useEffect(() => {
    setAcceptedVersion(null)
    if (!user?.id || neverAccepted) return
    let active = true
    fetchAcceptedTermsVersion(user.id).then((v) => { if (active) setAcceptedVersion(v) })
    return () => { active = false }
  }, [user?.id, neverAccepted])
  const outdated = !neverAccepted && isOutdatedTerms(acceptedVersion)
  const needsAcceptance = neverAccepted || outdated

  // Accepted on the sign-up form, but the profile couldn't be written then:
  // with email confirmation there is no session until the email is verified.
  // Carry that acceptance over on first sign-in instead of asking again.
  const [checkingSignup, setCheckingSignup] = useState(true)
  useEffect(() => {
    // Only for a first acceptance: an old sign-up tick doesn't cover newer terms.
    if (!neverAccepted) { setCheckingSignup(false); return }
    let active = true
    setCheckingSignup(true)
    supabase.auth.getSession()
      .then(async ({ data }) => {
        if (data.session?.user?.user_metadata?.eula_accepted_at) await acceptEula()
      })
      .catch(() => {})
      .finally(() => { if (active) setCheckingSignup(false) })
    return () => { active = false }
  }, [neverAccepted, acceptEula])

  const handleAccept = useCallback(async () => {
    if (!accepted || submitting) return
    try {
      setSubmitting(true)
      setError(null)
      await acceptEula()
      setAcceptedVersion(TERMS_VERSION)
    } catch (e: any) {
      setError(e?.message || t('eula.mustAccept'))
    } finally {
      setSubmitting(false)
    }
  }, [accepted, submitting, acceptEula, t])

  if (!needsAcceptance || checkingSignup) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          backgroundColor: Colors.white,
          borderRadius: '16px',
          width: '100%',
          maxWidth: '480px',
          padding: '24px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <AlertTriangle size={22} color={Colors.primary[600]} />
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: Colors.neutral[900], margin: 0 }}>
            {t('eula.title')}
          </h2>
        </div>

        <div style={{ maxHeight: '240px', overflowY: 'auto', marginBottom: '12px' }}>
          {outdated && (
            <p style={{ fontSize: '14px', color: Colors.neutral[900], fontWeight: 600, lineHeight: '20px', marginTop: 0 }}>
              {t('eula.updated', { date: termsEffectiveLabel(currentLanguage || 'en') })}
            </p>
          )}
          <p style={{ fontSize: '14px', color: Colors.neutral[700], lineHeight: '20px', marginTop: 0 }}>
            {t('eula.body')}
          </p>
          <p style={{ fontSize: '14px', color: Colors.neutral[700], lineHeight: '20px' }}>
            {t('moderation.zeroTolerance')}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
          <a
            href="/terms"
            target="_blank"
            rel="noreferrer"
            style={{
              fontSize: '13px',
              padding: '6px 10px',
              backgroundColor: Colors.primary[50],
              color: Colors.primary[600],
              borderRadius: '8px',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            {t('signup.termsOfService')}
          </a>
          <a
            href="/privacy"
            target="_blank"
            rel="noreferrer"
            style={{
              fontSize: '13px',
              padding: '6px 10px',
              backgroundColor: Colors.primary[50],
              color: Colors.primary[600],
              borderRadius: '8px',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            {t('signup.privacyPolicy')}
          </a>
        </div>

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', marginBottom: '12px' }}>
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            style={{ width: '18px', height: '18px', marginTop: '2px', accentColor: Colors.primary[600], cursor: 'pointer' }}
          />
          <span style={{ fontSize: '13px', color: Colors.neutral[800], lineHeight: '18px' }}>
            {t('eula.agreement')}
          </span>
        </label>

        {error ? (
          <div style={{ color: Colors.error[600], fontSize: '13px', marginBottom: '12px' }}>{error}</div>
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
          <button
            type="button"
            onClick={() => signOut()}
            disabled={submitting}
            style={{
              padding: '10px 18px',
              borderRadius: '10px',
              backgroundColor: Colors.neutral[100],
              color: Colors.neutral[700],
              fontWeight: 600,
              border: 'none',
              cursor: 'pointer',
            }}
          >
            {t('auth.signOut')}
          </button>
          <button
            type="button"
            onClick={handleAccept}
            disabled={!accepted || submitting}
            style={{
              flex: 1,
              padding: '10px 18px',
              borderRadius: '10px',
              backgroundColor: !accepted || submitting ? Colors.neutral[300] : Colors.primary[600],
              color: Colors.white,
              fontWeight: 700,
              border: 'none',
              cursor: !accepted || submitting ? 'not-allowed' : 'pointer',
            }}
          >
            {submitting ? t('moderation.submitting') : t('eula.acceptToContinue')}
          </button>
        </div>
      </div>
    </div>
  )
}
