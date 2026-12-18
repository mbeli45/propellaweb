import PendingActionCard, { usePendingAction } from '@/components/auth/PendingActionCard'
import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useThemeMode } from '@/contexts/ThemeContext'
import { useLanguage } from '@/contexts/I18nContext'
import { LanguageToggle } from '@/components/auth/LanguageToggle'
import { getColors } from '@/constants/Colors'
import { ChevronLeft, Eye, EyeOff, CheckCircle, XCircle, User, Mail, Lock } from 'lucide-react'
import { Input } from '@/components/ui/Input'
import { IconButton } from '@mui/material'
import { Icon } from '@iconify/react'
import { signInWithGoogle } from '@/lib/googleAuth'
import { signInWithApple } from '@/lib/appleAuth'
import './Auth.css'
import './ChooseRole.css'

type UserType = 'normal' | 'agent' | 'landlord' | 'host'

export default function Signup() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [hidePassword, setHidePassword] = useState(true)
  // "List your hotel" links open sign-up with Host already chosen (?role=host).
  const [searchParams] = useSearchParams()
  const roleParam = searchParams.get('role')
  const [userType] = useState<UserType>(
    roleParam === 'host' || roleParam === 'agent' || roleParam === 'landlord' ? roleParam : 'normal'
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [eulaAccepted, setEulaAccepted] = useState(false)
  const { signUp } = useAuth()
  const { colorScheme } = useThemeMode()
  const { t } = useLanguage()
  const Colors = getColors(colorScheme)
  const navigate = useNavigate()
  const { action: pendingAction, discard: discardPending } = usePendingAction()

  // Scroll to top on mount
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  // Auto-dismiss error messages
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError(null)
      }, 5000)
      return () => clearTimeout(timer)
    }
  }, [error])

  const getPasswordStrength = useMemo(() => (password: string, colors: any) => {
    if (!password) return { label: '', color: 'transparent', score: 0, requirements: [] }
    
    let score = 0
    const requirements = [
      { test: password.length >= 8, label: t('signup.atLeast8Characters') },
      { test: /[A-Z]/.test(password), label: t('signup.atLeastOneUppercase') },
      { test: /[a-z]/.test(password), label: t('signup.atLeastOneLowercase') },
      { test: /[0-9]/.test(password), label: t('signup.atLeastOneNumber') },
      { test: /[^A-Za-z0-9]/.test(password), label: t('signup.atLeastOneSpecial') },
    ]

    requirements.forEach(req => {
      if (req.test) score++
    })

    if (score <= 2) return { label: 'Weak', color: Colors.error[500], score, requirements }
    if (score === 3 || score === 4) return { label: 'Medium', color: Colors.warning[500], score, requirements }
    return { label: 'Strong', color: Colors.success[500], score, requirements }
  }, [Colors, t])

  const passwordStrength = useMemo(() => {
    return getPasswordStrength(password, Colors)
  }, [password, Colors, getPasswordStrength])

  const isFormValid = useMemo(() => {
    return name.trim() !== '' &&
           email.trim() !== '' &&
           password.trim() !== '' &&
           passwordStrength.score >= 3 &&
           eulaAccepted
  }, [name, email, password, passwordStrength.score, eulaAccepted])

  const handleSignUp = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name || !email || !password) {
      setError(t('error.pleaseFillAllFields'))
      return
    }

    const strength = getPasswordStrength(password, Colors)
    if (strength.score < 3) {
      setError(t('error.weakPassword'))
      return
    }

    if (!eulaAccepted) {
      setError(t('eula.mustAccept'))
      return
    }

    setError(null)
    setLoading(true)

    try {
      await signUp(email, password, name, userType, true)
      navigate(`/auth/verify?email=${encodeURIComponent(email)}`)
    } catch (err: any) {
      setError(err.message || t('auth.signupSuccess'))
    } finally {
      setLoading(false)
    }
  // eulaAccepted must be listed: without it the handler kept the unticked value
  // from first render and every submit failed with "You must accept the terms".
  }, [email, password, name, userType, eulaAccepted, signUp, navigate, getPasswordStrength, Colors, t])

  const handleLogin = useCallback(() => {
    setError(null)
    navigate('/auth/login')
  }, [navigate])

  const handleGoogleSignIn = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const { error: googleError } = await signInWithGoogle({ role: userType })
      
      if (googleError) {
        setError(googleError)
      }
      // Browser will redirect to Google OAuth page
    } catch (err: any) {
      setError(err.message || 'Google Sign-In failed')
      setLoading(false)
    }
  }, [userType])

  const handleAppleSignIn = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const { error: appleError } = await signInWithApple({ role: userType })
      
      if (appleError) {
        setError(appleError)
        setLoading(false)
      }
      // Browser will redirect to Apple OAuth page
    } catch (err: any) {
      setError(err.message || 'Apple Sign-In failed')
      setLoading(false)
    }
  }, [userType])

  const togglePasswordVisibility = useCallback(() => {
    setHidePassword(!hidePassword)
  }, [hidePassword])

  // Sign-up starts by choosing a role; arriving here without one goes back a step.
  if (!roleParam || !['normal', 'host', 'agent', 'landlord'].includes(roleParam)) {
    return <Navigate to="/auth/start" replace />
  }

  return (
    <div className="choose-role auth-signup-page">
      <div className="choose-role-inner">
        {/* Same top row as step 1 (/auth/start), so the two steps read as one flow. */}
        <div className="choose-role-top auth-signup-top">
          <button type="button" className="choose-role-back" onClick={() => navigate(-1)} aria-label={t('common.back', 'Back')}>
            <ChevronLeft size={20} />
          </button>
          <div className="auth-signup-brand">
            <Link to="/" className="choose-role-brand">
              <img src="/app-icon.png" alt="" />
              <span>Propella</span>
            </Link>
            <span className="choose-role-step">{t('chooseRole.step2')}</span>
          </div>
          <LanguageToggle />
        </div>
        <h1 className="choose-role-title">{t('signup.createAccount')}</h1>
        <p className="choose-role-subtitle">{t('signup.joinPropella')}</p>

        {/* What they were booking, kept through sign-up. */}
        <PendingActionCard action={pendingAction} onDiscard={discardPending} />

        {/* Message Display */}
        {error && (
          <div
            className="auth-message-container auth-error-message"
            style={{
              backgroundColor: Colors.error[50],
              borderColor: Colors.error[200],
            }}
          >
            <XCircle size={20} color={Colors.error[600]} style={{ marginRight: '12px', flexShrink: 0 }} />
            <p
              className="auth-message-text"
              style={{
                color: Colors.error[700],
              }}
            >
              {error}
            </p>
          </div>
        )}

        {/* Form */}
        <form className="auth-form-container" onSubmit={handleSignUp}>
          {/* Role was chosen on the previous step (/auth/start); show it with a way back. */}
          <div className="auth-role-chosen">
            <div>
              <span className="auth-role-chosen-label">{t('chooseRole.signingUpAs')}</span>
              <strong>{t(`chooseRole.${userType}.title`)}</strong>
            </div>
            <button type="button" onClick={() => navigate('/auth/start')}>{t('chooseRole.changeRole')}</button>
          </div>

          {/* Full Name Input */}
          <Input
            label={t('signup.fullName')}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            icon={User}
            autoComplete="name"
            disabled={loading}
          />

          {/* Email Input */}
          <Input
            label={t('signup.emailAddress')}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            icon={Mail}
            autoComplete="email"
            disabled={loading}
          />

          {/* Password Input */}
          <div className="auth-input-group">
            <Input
              label={t('signup.password')}
              type={hidePassword ? 'password' : 'text'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              icon={Lock}
              autoComplete="new-password"
              disabled={loading}
              rightIcon={
                <IconButton
                  onClick={togglePasswordVisibility}
                  edge="end"
                  disabled={loading}
                  sx={{ 
                    color: Colors.neutral[400],
                    '&:hover': {
                      color: Colors.primary[600],
                      backgroundColor: Colors.primary[50],
                    },
                  }}
                >
                  <Icon 
                    icon={hidePassword ? "lucide:eye-off" : "lucide:eye"} 
                    width={20} 
                  />
                </IconButton>
              }
            />

            {/* Password Strength Indicator */}
            {password.length > 0 && (
              <div className="auth-password-strength-container">
                <div className="auth-password-strength-bar">
                  {[1, 2, 3, 4, 5].map((segment) => (
                    <div
                      key={segment}
                      className="auth-password-strength-segment"
                      style={{
                        backgroundColor: segment <= passwordStrength.score ? passwordStrength.color : Colors.neutral[200],
                      }}
                    />
                  ))}
                </div>
                <p className="auth-password-strength-text" style={{ color: passwordStrength.color }}>
                  {passwordStrength.label}
                </p>

                {/* Password Requirements */}
                <div className="auth-password-requirements">
                  {passwordStrength.requirements.map((req, index) => (
                    <div key={index} className="auth-requirement-item">
                      <CheckCircle
                        size={12}
                        color={req.test ? Colors.success[600] : Colors.neutral[400]}
                      />
                      <span
                        className="auth-requirement-text"
                        style={{
                          color: req.test ? Colors.success[600] : Colors.neutral[600],
                        }}
                      >
                        {req.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Terms and Privacy + EULA checkbox (App Store guideline 1.2) */}
          <div
            className="auth-terms-container"
            style={{
              backgroundColor: Colors.neutral[50],
              padding: '16px',
              borderRadius: '12px',
              marginBottom: '24px',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={eulaAccepted}
                onChange={(e) => setEulaAccepted(e.target.checked)}
                style={{
                  width: '18px',
                  height: '18px',
                  marginTop: '2px',
                  accentColor: Colors.primary[600],
                  cursor: 'pointer',
                }}
              />
              <span className="auth-terms-text" style={{ color: Colors.neutral[700], fontSize: '13px', lineHeight: '18px' }}>
                {t('signup.byCreatingAccount')}{' '}
                <a
                  href="/terms"
                  className="auth-terms-link"
                  style={{ color: Colors.primary[600], fontWeight: 500 }}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('signup.termsOfService')}
                </a>
                {' '}{t('signup.and')}{' '}
                <a
                  href="/privacy"
                  className="auth-terms-link"
                  style={{ color: Colors.primary[600], fontWeight: 500 }}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('signup.privacyPolicy')}
                </a>
                {'. '}
                <span style={{ color: Colors.neutral[600], fontSize: '12px' }}>{t('moderation.zeroTolerance')}</span>
              </span>
            </label>
          </div>

          {/* Sign Up Button */}
          <button
            type="submit"
            disabled={!isFormValid || loading}
            className="auth-primary-button"
            style={{
              backgroundColor: (!isFormValid || loading) ? Colors.neutral[300] : Colors.primary[600],
              boxShadow: (!isFormValid || loading) ? 'none' : `0 4px 12px rgba(0, 0, 0, 0.15)`,
            }}
          >
            {loading ? (
              <span style={{ color: Colors.white, fontWeight: '600' }}>
                {t('signup.creatingAccount')}
              </span>
            ) : (
              <span style={{ color: Colors.white, fontWeight: '600' }}>
                {t('signup.createAccountButton')}
              </span>
            )}
          </button>

          {/* Divider */}
          <div className="auth-divider">
            <div className="auth-divider-line" style={{ backgroundColor: Colors.neutral[200] }} />
            <span className="auth-divider-text" style={{ color: Colors.neutral[500] }}>
              {t('signup.or')}
            </span>
            <div className="auth-divider-line" style={{ backgroundColor: Colors.neutral[200] }} />
          </div>

          {/* Google Sign-In Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="auth-google-button"
            style={{
              backgroundColor: Colors.white,
              borderColor: Colors.neutral[200],
            }}
          >
            <img 
              src="https://www.google.com/favicon.ico" 
              alt="Google"
              style={{ width: '20px', height: '20px', marginRight: '12px' }}
            />
            <span style={{ color: Colors.neutral[700], fontWeight: '600' }}>
              {t('signup.continueWithGoogle')}
            </span>
          </button>

          {/* Apple Sign-In Button */}
          <button
            type="button"
            onClick={handleAppleSignIn}
            disabled={loading}
            className="auth-google-button"
            style={{
              backgroundColor: Colors.neutral[900],
              borderColor: Colors.neutral[700],
              color: Colors.white,
            }}
          >
            <svg 
              width="20" 
              height="20" 
              viewBox="0 0 24 24" 
              fill="currentColor"
              style={{ marginRight: '12px' }}
            >
              <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
            </svg>
            <span style={{ color: Colors.white, fontWeight: '600' }}>
              {t('signup.continueWithApple')}
            </span>
          </button>

        </form>

        <p className="choose-role-login">
          {t('chooseRole.haveAccount')}{' '}
          <a href="/auth/login" onClick={(e) => { e.preventDefault(); handleLogin() }}>{t('chooseRole.login')}</a>
        </p>
      </div>
    </div>
  )
}
