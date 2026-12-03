import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/types/database.types'
import {
  ROUTE_PERMISSION_MAP,
  type PagePermissionKey,
} from '@/lib/permissions'

interface RouteGuardContextPayload {
  authenticated?: boolean
  system_role?: string | null
  effective_permissions?: Record<string, unknown>
}

function parseRouteGuardPayload(data: unknown): RouteGuardContextPayload | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return null
  }
  const record = data as Record<string, unknown>
  return {
    authenticated: typeof record.authenticated === 'boolean' ? record.authenticated : undefined,
    system_role: typeof record.system_role === 'string' ? record.system_role : null,
    effective_permissions:
      record.effective_permissions &&
      typeof record.effective_permissions === 'object' &&
      !Array.isArray(record.effective_permissions)
        ? (record.effective_permissions as Record<string, unknown>)
        : {},
  }
}

function hasGuardPermission(
  perms: Record<string, unknown> | undefined,
  key: string
): boolean {
  if (!perms) return false
  const val = perms[key]
  return val === true || val === 'true' || val === 'read_write'
}

function findConfigurableRoutePermission(pathname: string): PagePermissionKey | null {
  for (const [prefix, permKey] of Object.entries(ROUTE_PERMISSION_MAP)) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return permKey
    }
  }
  return null
}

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
  const routePermKey = findConfigurableRoutePermission(pathname)
  const isDevRoute = pathname.startsWith('/dev') && !routePermKey
  const isAccessControlRoute = pathname.startsWith('/access-control')
  const isProtectedShellRoute =
    isDevRoute ||
    isAccessControlRoute ||
    Boolean(routePermKey) ||
    pathname === '/' ||
    pathname === '/profile' ||
    pathname.startsWith('/profile/')

  // Fast path for non-restricted public/auth routes (bypasses blocking server-side Supabase network call)
  if (!isProtectedShellRoute) {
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

  try {
    // 1. Resolve Authenticated User (required for protected shell routes)
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError && /session|jwt|refresh_token/i.test(authError.message || '')) {
      return createRedirect('/login?terminated=1')
    }

    if (!user) {
      return createRedirect('/login')
    }

    // 2. Fetch caller role & effective permissions via single SECURITY DEFINER RPC
    const { data: guardRaw, error: guardErr } = await supabase.rpc('get_route_guard_context')
    if (guardErr) {
      console.error('Middleware route guard RPC error:', guardErr)
      return createRedirect('/login?terminated=1')
    }

    const guardCtx = parseRouteGuardPayload(guardRaw)
    if (!guardCtx || guardCtx.authenticated === false) {
      return createRedirect('/login')
    }

    const systemRole = guardCtx.system_role ?? null
    const effectiveMap = guardCtx.effective_permissions

    // 3. Developer-Only Guard (/dev/* excluding dynamically configured /dev/accounts)
    if (isDevRoute) {
      if (systemRole !== 'developer') {
        return createRedirect(
          '/?error=unauthorized&msg=Access+denied.+Developer+privileges+required.'
        )
      }
      return supabaseResponse
    }

    // 4. Role Access Control Matrix Guard (/access-control)
    if (isAccessControlRoute) {
      const canManageRoles =
        systemRole === 'developer' ||
        systemRole === 'faculty' ||
        hasGuardPermission(effectiveMap, 'page.access_control')
      if (!canManageRoles) {
        return createRedirect(
          '/?error=unauthorized&msg=Access+denied.+Insufficient+tier+for+Role+Access+Control.'
        )
      }
      return supabaseResponse
    }

    // 5. Dynamic Role Permission Enforcement for Configurable Routes
    if (routePermKey && systemRole !== 'developer') {
      if (!hasGuardPermission(effectiveMap, routePermKey)) {
        return createRedirect(
          '/?error=unauthorized&msg=Access+denied.+Your+role+does+not+currently+have+permission+to+view+this+page.'
        )
      }
    }

    return supabaseResponse
  } catch (err) {
    console.error('Middleware session check fallback:', err)
    return createRedirect('/login?terminated=1')
  }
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
