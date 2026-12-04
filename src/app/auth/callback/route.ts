import { NextResponse } from 'next/server'
import { createAdminClient, createClient } from '@/lib/supabase/server'

function getSafeOrigin(request: Request): string {
  const url = new URL(request.url)
  const forwardedHost = request.headers.get('x-forwarded-host')
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https'
  if (forwardedHost && process.env.NODE_ENV === 'production') {
    return `${forwardedProto}://${forwardedHost}`
  }
  return url.origin
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const origin = getSafeOrigin(request)
  const code = url.searchParams.get('code')
  const intent = url.searchParams.get('intent') === 'link' ? 'link' : 'login'
  const oauthError = url.searchParams.get('error')
  const oauthErrorDesc = url.searchParams.get('error_description')

  if (oauthError || !code) {
    if (intent === 'link') {
      const reason = oauthErrorDesc || oauthError || 'oauth_failed'
      return NextResponse.redirect(
        new URL(`/?settings=account&google=error&reason=${encodeURIComponent(reason)}`, origin)
      )
    }
    return NextResponse.redirect(new URL('/login?error=google_auth_failed', origin))
  }

  const supabase = createClient()
  const { data: exchangeData, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)

  if (exchangeError || !exchangeData?.user) {
    if (intent === 'link') {
      return NextResponse.redirect(
        new URL('/?settings=account&google=error&reason=exchange_failed', origin)
      )
    }
    return NextResponse.redirect(new URL('/login?error=google_auth_failed', origin))
  }

  const userId = exchangeData.user.id
  const adminClient = createAdminClient()
  const { data: adminData, error: adminError } = await adminClient.auth.admin.getUserById(userId)

  if (adminError || !adminData?.user) {
    await supabase.auth.signOut()
    if (intent === 'link') {
      return NextResponse.redirect(
        new URL('/?settings=account&google=error&reason=verification_failed', origin)
      )
    }
    return NextResponse.redirect(new URL('/login?error=google_not_linked', origin))
  }

  const fullUser = adminData.user
  const identities = fullUser.identities || []
  const hasEmailIdentity = identities.some((i) => i.provider === 'email')
  const googleIdentity = identities.find((i) => i.provider === 'google')

  if (intent === 'link') {
    // Reject accidental signup of a brand-new OAuth-only user instead of linking an existing account
    if (!hasEmailIdentity) {
      await supabase.auth.signOut()
      await adminClient.auth.admin.deleteUser(userId)
      return NextResponse.redirect(new URL('/login?error=google_not_linked', origin))
    }

    if (!googleIdentity) {
      return NextResponse.redirect(
        new URL('/?settings=account&google=error&reason=missing_google_identity', origin)
      )
    }

    const googleEmail =
      (googleIdentity.identity_data?.email as string | undefined) || fullUser.email || null

    await adminClient.auth.admin.updateUserById(userId, {
      app_metadata: {
        ...(fullUser.app_metadata || {}),
        google_linked: true,
        google_email: googleEmail,
      },
    })

    return NextResponse.redirect(new URL('/?settings=account&google=linked', origin))
  }

  // intent === 'login': strictly block accounts that weren't explicitly linked to a campus account
  const isLinkedCampusAccount =
    hasEmailIdentity && Boolean(googleIdentity) && fullUser.app_metadata?.google_linked === true

  if (!isLinkedCampusAccount) {
    await supabase.auth.signOut()
    if (!hasEmailIdentity) {
      // Remove orphan auth.users + cascaded profiles created by unauthorized OAuth login attempt
      await adminClient.auth.admin.deleteUser(userId)
    }
    return NextResponse.redirect(new URL('/login?error=google_not_linked', origin))
  }

  return NextResponse.redirect(new URL('/', origin))
}
