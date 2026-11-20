import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/types/database.types'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
          if (headers) {
            Object.entries(headers).forEach(([key, value]) =>
              supabaseResponse.headers.set(key, value)
            )
          }
        },
      },
    }
  )

  const { pathname } = request.nextUrl
  const isDevRoute = pathname.startsWith('/dev')
  const isReportsRoute = pathname.startsWith('/reports')
  const isClassesRoute = pathname.startsWith('/classes')
  const isReviewsRoute = pathname.startsWith('/reviews')

  // Fast path for non-restricted routes (bypasses blocking server-side Supabase network call)
  if (!isDevRoute && !isReportsRoute && !isClassesRoute && !isReviewsRoute) {
    return supabaseResponse
  }

  // Helper to construct redirect response preserving refreshed cookies
  const createRedirect = (urlPath: string) => {
    const redirectUrl = new URL(urlPath, request.url)
    const redirectRes = NextResponse.redirect(redirectUrl)
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectRes.cookies.set(cookie.name, cookie.value, cookie)
    })
    return redirectRes
  }

  // 1. Unauthenticated Guard
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return createRedirect('/?error=unauthorized&msg=Please+sign+in+to+access+this+page.')
  }

  // Fetch user's profile to verify system_role
  const { data: profile } = await supabase
    .from('profiles')
    .select('system_role')
    .eq('id', user.id)
    .maybeSingle()

  const systemRole = profile?.system_role

  // 2. Developer-Only Guard (/dev/*)
  if (isDevRoute) {
    if (systemRole !== 'developer') {
      return createRedirect(
        '/?error=unauthorized&msg=Access+denied.+Developer+privileges+required.'
      )
    }
    return supabaseResponse
  }

  // 3. Authorized Staff Guard (/reports)
  if (isReportsRoute) {
    const isStaffRole =
      systemRole === 'developer' ||
      systemRole === 'faculty' ||
      systemRole === 'president' ||
      systemRole === 'vice_president'

    if (isStaffRole) {
      return supabaseResponse
    }

    // Check if user has a club leadership membership
    const { data: clubMembership } = await supabase
      .from('club_memberships')
      .select('role')
      .eq('user_id', user.id)
      .in('role', ['president', 'vice_president', 'core_lead'])
      .limit(1)
      .maybeSingle()

    if (!clubMembership) {
      return createRedirect(
        '/?error=unauthorized&msg=Access+denied.+Reports+management+is+restricted+to+campus+authorities.'
      )
    }

    return supabaseResponse
  }

  // 4. Class Management Guard (/classes)
  if (isClassesRoute) {
    const isClassesStaff =
      systemRole === 'developer' ||
      systemRole === 'faculty' ||
      systemRole === 'president' ||
      systemRole === 'vice_president'

    if (isClassesStaff) {
      return supabaseResponse
    }

    const { data: clubLead } = await supabase
      .from('club_memberships')
      .select('role')
      .eq('user_id', user.id)
      .in('role', ['president', 'vice_president'])
      .limit(1)
      .maybeSingle()

    if (!clubLead) {
      return createRedirect(
        '/?error=unauthorized&msg=Access+denied.+Class+Management+is+restricted+to+faculty,+leadership,+and+developers.'
      )
    }

    return supabaseResponse
  }

  // 5. Review Submissions Guard (/reviews)
  if (isReviewsRoute) {
    const isReviewsStaff =
      systemRole === 'developer' ||
      systemRole === 'faculty' ||
      systemRole === 'president' ||
      systemRole === 'vice_president'

    if (isReviewsStaff) {
      return supabaseResponse
    }

    const { data: leadMembership } = await supabase
      .from('club_memberships')
      .select('role')
      .eq('user_id', user.id)
      .in('role', ['president', 'vice_president', 'core_lead'])
      .limit(1)
      .maybeSingle()

    if (!leadMembership) {
      return createRedirect(
        '/?error=unauthorized&msg=Access+denied.+Review+management+is+restricted+to+campus+authorities.'
      )
    }

    return supabaseResponse
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - images & static assets
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
