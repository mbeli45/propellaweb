import { routeSignedInSeeker } from '@/lib/pendingAction'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { handleGoogleCallback } from '@/lib/googleAuth'
import { handleAppleCallback } from '@/lib/appleAuth'
import { supabase } from '@/lib/supabase'
import { agentLandingRoute, isListerRole } from '@/lib/identity'
import Loader from '@/components/ui/Loader'
import { useAuth } from '@/contexts/AuthContext'

export default function AuthCallback() {
  const navigate = useNavigate()
  const { user, loading, refreshUser } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [callbackComplete, setCallbackComplete] = useState(false)
  const hasHandledRef = useRef(false)

  useEffect(() => {
    if (callbackComplete && !loading && user) {
      if (isListerRole(user.role)) {
        void agentLandingRoute().then((route) => navigate(route, { replace: true }))
      } else {
        // Back to what they were booking when asked to sign in, if anything.
        routeSignedInSeeker(navigate)
      }
    }
  }, [callbackComplete, loading, navigate, user])

  useEffect(() => {
    const handleCallback = async () => {
      if (hasHandledRef.current) return
      hasHandledRef.current = true

      try {

        // Check if we have an error in the URL
        const hashParams = new URLSearchParams(window.location.hash.substring(1))
        const searchParams = new URLSearchParams(window.location.search)
        
        const errorParam = hashParams.get('error') || searchParams.get('error')
        const errorDescription = hashParams.get('error_description') || searchParams.get('error_description')
        
        if (errorParam) {
          setError(errorDescription || errorParam)
          setTimeout(() => navigate('/auth/login'), 3000)
          return
        }

        // Exchange the code for a session only when one does not already exist.
        // This avoids PKCE verifier races/duplicate exchange attempts.
        const {
          data: { session: existingSession }
        } = await supabase.auth.getSession()

        const code = searchParams.get('code')
        if (!existingSession && code) {
          const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
          
          if (exchangeError) {
            throw exchangeError
          }
          
        }

        // Determine which provider was used and handle callback accordingly
        const { data: { session } } = await supabase.auth.getSession()
        // Use the sign-in that was actually started here: app_metadata.provider is
        // the account's first provider ('email' for password accounts that later
        // used Apple), which would skip the Apple role handling.
        const provider = localStorage.getItem('pendingAppleRole')
          ? 'apple'
          : localStorage.getItem('pendingGoogleRole')
            ? 'google'
            : session?.user?.app_metadata?.provider || 'google'
        
        
        let callbackResult
        if (provider === 'apple') {
          callbackResult = await handleAppleCallback()
        } else {
          callbackResult = await handleGoogleCallback()
        }

        const { user, error: callbackError } = callbackResult

        if (callbackError) {
          setError(callbackError)
          setTimeout(() => navigate('/auth/login'), 3000)
          return
        }

        if (user) {
          
          // Ensure first-time OAuth users have a profile before routing.
          await refreshUser(user.id)
          setCallbackComplete(true)
        } else {
          navigate('/auth/login', { replace: true })
        }
      } catch (err: any) {
        setError(err.message || 'Authentication failed')
        setTimeout(() => navigate('/auth/login'), 3000)
      }
    }

    handleCallback()
  }, [navigate, refreshUser])

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      padding: '20px',
    }}>
      {error ? (
        <>
          <p style={{ color: 'red', marginBottom: '16px', textAlign: 'center' }}>{error}</p>
          <p>Redirecting to login...</p>
        </>
      ) : (
        <>
          <Loader />
          <p style={{ marginTop: '16px' }}>Completing sign in...</p>
        </>
      )}
    </div>
  )
}
