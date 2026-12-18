import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { AlertTriangle, ChevronRight, FileText, Shield } from 'lucide-react'
import './EULAGate.css'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/I18nContext'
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
    // The backdrop is not a button: the sheet only closes by accepting or signing out.
    <div className="eula-overlay">
      <div className="eula-sheet" role="dialog" aria-modal="true" aria-labelledby="eula-title">
        <div className="eula-grabber" aria-hidden="true" />
        <div className="eula-scroll">
          <div className="eula-icon" aria-hidden="true">
            <AlertTriangle size={22} />
          </div>
          <h2 id="eula-title" className="eula-title">{t('eula.title')}</h2>
          {outdated && (
            <p className="eula-body">{t('eula.updated', { date: termsEffectiveLabel(currentLanguage || 'en') })}</p>
          )}
          <p className="eula-body">{t('eula.body')}</p>
          <p className="eula-body">{t('moderation.zeroTolerance')}</p>

          {/* The pages open in a new tab, so the sheet stays where it is. */}
          <div className="eula-links">
            <a className="eula-link" href="/terms" target="_blank" rel="noreferrer">
              <FileText size={18} aria-hidden="true" />
              <span>{t('signup.termsOfService')}</span>
              <ChevronRight size={18} aria-hidden="true" />
            </a>
            <a className="eula-link" href="/privacy" target="_blank" rel="noreferrer">
              <Shield size={18} aria-hidden="true" />
              <span>{t('signup.privacyPolicy')}</span>
              <ChevronRight size={18} aria-hidden="true" />
            </a>
          </div>

          <label className="eula-check">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            <span>{t('eula.agreement')}</span>
          </label>

          {error ? <div className="eula-error" role="alert">{error}</div> : null}
        </div>

        <button
          type="button"
          className="eula-accept"
          onClick={handleAccept}
          disabled={!accepted || submitting}
          aria-busy={submitting}
        >
          {submitting ? t('moderation.submitting') : t('eula.acceptToContinue')}
        </button>
        <button type="button" className="eula-signout" onClick={() => signOut()} disabled={submitting}>
          {t('auth.signOut')}
        </button>
      </div>
    </div>
  )
}
