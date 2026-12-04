import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDialog } from '@/contexts/DialogContext'
import { useLanguage } from '@/contexts/I18nContext'

/** Signed-out guest tapped something that needs an account: say so, offer to sign in. */
export function useSignInPrompt() {
  const { confirm } = useDialog()
  const { t } = useLanguage()
  const navigate = useNavigate()

  return useCallback(
    async (message: string) => {
      const ok = await confirm({
        title: t('auth.signInPromptTitle', 'Sign in to continue'),
        message,
        confirmText: t('auth.signIn', 'Sign in'),
        cancelText: t('auth.notNow', 'Not now'),
        variant: 'info',
      })
      if (ok) navigate('/auth/login')
    },
    [confirm, t, navigate],
  )
}
