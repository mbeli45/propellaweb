import { supabase } from '@/lib/supabase'
import { TERMS_VERSION } from '@/content/terms'

/** "Chrome · Windows", kept short: enough to identify the device, nothing more. */
function deviceLabel() {
  if (typeof navigator === 'undefined') return null
  const ua = navigator.userAgent
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other'
  return `${browser} · ${os}`
}

/**
 * Records that the signed-in user accepted TERMS_VERSION (version, time,
 * device) and returns the acceptance time. Falls back to the plain timestamp
 * when the log isn't available (database change not applied).
 */
export async function recordTermsAcceptance(userId: string): Promise<string> {
  const { data, error } = await supabase.rpc('record_terms_acceptance' as never, {
    p_version: TERMS_VERSION,
    p_platform: 'web',
    p_device: deviceLabel(),
    p_app_version: null,
  } as never)
  if (!error && data) return String(data)

  const acceptedAt = new Date().toISOString()
  const { error: updateError } = await supabase
    .from('profiles')
    .update({ eula_accepted_at: acceptedAt } as never)
    .eq('id', userId)
  if (updateError) throw updateError
  return acceptedAt
}

/** The version the user last accepted, or null when unknown. Unknown never forces a re-prompt. */
export async function fetchAcceptedTermsVersion(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('eula_version' as never)
    .eq('id', userId)
    .maybeSingle()
  if (error || !data) return null
  return (data as { eula_version?: string | null }).eula_version ?? null
}

/**
 * True when the accepted version is older than the current one. Versions are
 * dates (YYYY-MM-DD, or the legacy "2025-08"), so text order is date order; a
 * newer version accepted elsewhere never triggers a prompt.
 */
export function isOutdatedTerms(accepted: string | null) {
  return !!accepted && accepted < TERMS_VERSION
}
