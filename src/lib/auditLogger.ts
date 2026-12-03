import type { SupabaseClient } from '@supabase/supabase-js'

interface LogActionParams {
  actionType: string
  category: 'auth' | 'account' | 'club' | 'post' | 'compliance' | 'system'
  description: string
  metadata?: Record<string, unknown>
}

export async function logClientAction(
  supabase: SupabaseClient,
  params: LogActionParams
): Promise<void> {
  try {
    const isBrowser = typeof window !== 'undefined'
    const clientDetails = isBrowser
      ? {
          user_agent: navigator.userAgent,
          platform:
            (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
            navigator.platform ||
            'Unknown',
          language: navigator.language,
          screen_resolution: `${window.screen.width}x${window.screen.height}`,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          device_type:
            window.innerWidth < 768
              ? 'Mobile'
              : window.innerWidth < 1024
                ? 'Tablet'
                : 'Desktop',
          origin: window.location.origin,
          path: window.location.pathname,
        }
      : {
          runtime: 'Server / Node',
        }

    const payloadMetadata = {
      ...clientDetails,
      ...(params.metadata || {}),
    }

    await supabase.rpc('log_audit_event', {
      p_action_type: params.actionType,
      p_category: params.category,
      p_description: params.description,
      p_metadata: payloadMetadata,
    })
  } catch (err) {
    // Non-blocking: audit logs should not block user workflows
    console.warn('System audit logging failed:', err)
  }
}
