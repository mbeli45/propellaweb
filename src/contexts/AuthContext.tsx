import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { recordTermsAcceptance } from '@/lib/termsAcceptance'
import { TERMS_VERSION } from '@/content/terms'
import { supabase } from '@/lib/supabase'
import { agentLandingRoute, isListerRole } from '@/lib/identity'
import { routeSignedInSeeker } from '@/lib/pendingAction'
import { Database } from '@/types/supabase'
import { useNavigate } from 'react-router-dom'
import { setUser as setSentryUser } from '@/lib/sentry'

type Profile = Database['public']['Tables']['profiles']['Row']

interface AuthContextProps {
  user: Profile | null
  loading: boolean
  error: string | null
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, fullName: string, role: string, eulaAccepted?: boolean) => Promise<void>
  acceptEula: () => Promise<void>
  signOut: () => Promise<void>
  /** Anonymises the profile (same as mobile) and signs out. */
  deleteAccount: () => Promise<void>
  refreshUser: (userId?: string) => Promise<void>
  forgotPassword: (email: string) => Promise<void>
  resetPassword: (newPassword: string, token?: string) => Promise<void>
  verifyEmail: (email: string, code: string) => Promise<void>
  verifyOTP: (code: string, mode?: string, email?: string) => Promise<void>
  resendVerificationCode: (email: string, mode?: string) => Promise<void>
}

// Keep providers and consumers on the same context during Vite Fast Refresh.
// A reload can otherwise replace the context while the old provider is mounted.
const AuthContext = (import.meta.hot?.data.authContext as React.Context<AuthContextProps | undefined> | undefined)
  ?? createContext<AuthContextProps | undefined>(undefined)
if (import.meta.hot) import.meta.hot.data.authContext = AuthContext

const profileCache = new Map<string, { data: Profile; timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  const fetchProfile = useCallback(async (userId: string, forceRefresh = false) => {
    if (!forceRefresh) {
      const cached = profileCache.get(userId)
      if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
        setUser(cached.data)
        return
      }
    } else {
      profileCache.delete(userId)
    }

    try {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (profileError) throw profileError
      if (!profile) throw new Error('Profile not found')

      const profileData = profile as Profile
      profileCache.set(userId, { data: profileData, timestamp: Date.now() })
      setUser(profileData)
      
      // Set Sentry user context
      setSentryUser({
        id: profileData.id,
        email: profileData.email || undefined,
        username: profileData.full_name || undefined,
      })
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [])

  useEffect(() => {
    let isMounted = true

    const loadSession = async () => {
      const { data: { session } } = await supabase.auth.getSession()

      if (session?.user) {
        await fetchProfile(session.user.id)
      }

      if (isMounted) setLoading(false)
    }

    // Check for an existing session before rendering protected routes.
    loadSession().catch((sessionError) => {
      if (isMounted) {
        setUser(null)
        setLoading(false)
      }
    })

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        const cached = profileCache.get(session.user.id)
        if (!cached || Date.now() - cached.timestamp > 1000) {
          setLoading(true)
          fetchProfile(session.user.id, true)
            .catch((profileError) => {
              if (isMounted) setUser(null)
            })
            .finally(() => {
              if (isMounted) setLoading(false)
            })
        } else {
          setUser(cached.data)
          setLoading(false)
        }
      } else {
        setUser(null)
        profileCache.clear()
        setSentryUser(null)
        setLoading(false)
      }
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [fetchProfile])

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      setError(null)
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (signInError) {
        if (signInError.code === 'email_not_confirmed' || signInError.message?.includes('Email not confirmed')) {
          navigate(`/auth/verify?email=${encodeURIComponent(email.trim().toLowerCase())}&resend=1`, { replace: true })
        }
        throw signInError
      }
      if (data.user) {
        // Fetch the profile first
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single()

        if (profileError) throw profileError
        if (!profile) throw new Error('Profile not found')

        const profileData = profile as Profile
        
        // Update cache and state
        profileCache.set(data.user.id, { data: profileData, timestamp: Date.now() })
        setUser(profileData)

        // Navigate based on role - use queueMicrotask to ensure state update is processed.
        // Home seekers go back to what they were booking when asked to sign in, if anything.
        if (isListerRole(profileData.role)) {
          const targetRoute = await agentLandingRoute()
          queueMicrotask(() => navigate(targetRoute))
        } else {
          queueMicrotask(() => routeSignedInSeeker(navigate))
        }
      }
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [navigate])

  const signUp = useCallback(async (email: string, password: string, fullName: string, role: string, eulaAccepted: boolean = false) => {
    try {
      setError(null)
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            role: role || 'user',
            eula_accepted_at: eulaAccepted ? new Date().toISOString() : null,
            eula_version: eulaAccepted ? TERMS_VERSION : null,
          },
        },
      })

      if (signUpError) throw signUpError
      if (data.user) {
        // Best-effort persist EULA timestamp to the profile row created by auth trigger.
        // Needs a session; with email confirmation, EULAGate records it on first sign-in.
        if (eulaAccepted && data.session) {
          recordTermsAcceptance(data.user.id).catch(() => undefined)
        }
        await fetchProfile(data.user.id, true)
      }
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [fetchProfile, navigate])

  const acceptEula = useCallback(async () => {
    if (!user?.id) throw new Error('Not authenticated')
    // Logs the version, time and device (falls back to the timestamp alone).
    const acceptedAt = await recordTermsAcceptance(user.id)
    setUser((prev) => (prev ? ({ ...prev, eula_accepted_at: acceptedAt } as any) : prev))
    const cached = profileCache.get(user.id)
    if (cached) {
      profileCache.set(user.id, { data: { ...cached.data, eula_accepted_at: acceptedAt } as any, timestamp: Date.now() })
    }
  }, [user?.id])

  const signOut = useCallback(async () => {
    try {
      setError(null)
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError
      setUser(null)
      profileCache.clear()
      setSentryUser(null)
      navigate('/auth/login')
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [navigate])

  const deleteAccount = useCallback(async () => {
    if (!user?.id) throw new Error('No authenticated user')
    try {
      setError(null)
      // Soft delete: anonymise PII, matching the mobile app's deleteAccount.
      const { error: profileError } = await supabase
        .from('profiles')
        .update({ full_name: 'Deleted User', email: `deleted-${user.id}@account.invalid`, phone: null, avatar_url: null, bio: null })
        .eq('id', user.id)
      if (profileError) throw profileError
      await supabase.auth.signOut()
      setUser(null)
      profileCache.clear()
      setSentryUser(null)
      navigate('/')
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [user?.id, navigate])

  const refreshUser = useCallback(async (userId?: string) => {
    const id = userId || user?.id
    if (id) {
      await fetchProfile(id, true)
    }
  }, [user?.id, fetchProfile])

  const forgotPassword = useCallback(async (email: string) => {
    try {
      setError(null)
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      })
      if (resetError) throw resetError
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [])

  const resetPassword = useCallback(async (newPassword: string, token?: string) => {
    try {
      setError(null)
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword
      })
      if (updateError) throw updateError
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [])

  const verifyEmail = useCallback(async (email: string, code: string) => {
    try {
      setError(null)
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: 'email',
      })
      if (verifyError) throw verifyError
      if (data.user) {
        await fetchProfile(data.user.id, true)
        navigate('/')
      }
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [fetchProfile, navigate])

  const verifyOTP = useCallback(async (code: string, mode?: string, providedEmail?: string) => {
    try {
      setError(null)
      
      if (!code || code.length !== 6) {
        throw new Error('Please enter a valid 6-digit verification code')
      }
      
      // Get email: prioritize provided email, then query string, then localStorage
      let email: string | null = providedEmail || null
      
      if (!email) {
        // Try to get from URL query string
        try {
          const urlParams = new URLSearchParams(window.location.search)
          email = urlParams.get('email')
        } catch (e) {
        }
      }
      
      if (!email) {
        // Fallback to localStorage
        try {
          email = localStorage.getItem('pendingVerificationEmail')
          if (!email) {
            email = localStorage.getItem('pendingPasswordResetEmail')
          }
        } catch (storageError) {
        }
      }
      
      if (!email) {
        throw new Error('No email found for verification. Please try again.')
      }
      
      const otpType = mode === 'reset' ? 'recovery' : 'email'
      
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: otpType,
      })
      
      if (verifyError) throw verifyError
      
      if (!data.user) {
        throw new Error('Failed to verify code')
      }
      
      // Handle navigation based on mode
      if (mode === 'reset') {
        // Clear stored emails
        try {
          localStorage.removeItem('pendingVerificationEmail')
          localStorage.removeItem('pendingPasswordResetEmail')
        } catch (e) {
        }
        navigate('/auth/reset-password')
      } else {
        // Fetch profile and navigate based on role
        await fetchProfile(data.user.id, true)
        const userRole = data.user.user_metadata?.role
        // New agents and landlords go to the ID step first (it offers "Do this later").
        if (isListerRole(userRole)) navigate(await agentLandingRoute())
        else routeSignedInSeeker(navigate)
      }
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [fetchProfile, navigate])

  const resendVerificationCode = useCallback(async (email: string, mode?: string) => {
    try {
      setError(null)
      
      // Use provided email or fallback to localStorage
      let emailToUse = email
      if (!emailToUse) {
        emailToUse = localStorage.getItem('pendingVerificationEmail') || ''
        if (!emailToUse) {
          emailToUse = localStorage.getItem('pendingPasswordResetEmail') || ''
        }
      }
      
      if (!emailToUse) {
        throw new Error('No email found for verification')
      }
      
      // Determine the mode if not provided
      const resendMode = mode || (localStorage.getItem('pendingPasswordResetEmail') ? 'reset' : 'verify')
      
      if (resendMode === 'reset') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(emailToUse)
        if (resetError) throw resetError
      } else {
        const { error: resendError } = await supabase.auth.resend({
          type: 'signup',
          email: emailToUse,
        })
        if (resendError) throw resendError
      }
    } catch (err: any) {
      setError(err.message)
      throw err
    }
  }, [])

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      error,
      signIn,
      signUp,
      acceptEula,
      signOut,
      deleteAccount,
      refreshUser,
      forgotPassword,
      resetPassword,
      verifyEmail,
      verifyOTP,
      resendVerificationCode
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
