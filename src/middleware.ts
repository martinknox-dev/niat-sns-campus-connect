import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/types/database.types'
import {
  ROUTE_PERMISSION_MAP,
  normalizePermissionsMatrix,
  normalizeClubRolePermissions,
  normalizeClubPresidentPermissions,
  resolveEffectiveRoles,
  hasEffectivePermission,
  resolveUserEffectivePermissionsMap,
  type PagePermissionKey,
} from '@/lib/permissions'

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

  // Fast path for non-restricted routes (bypasses blocking server-side Supabase network call)
  if (!isDevRoute && !isAccessControlRoute && !routePermKey) {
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
    // 1. Resolve Authenticated User (required for /dev and /access-control)
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError && /session|jwt|refresh_token/i.test(authError.message || '')) {
      return createRedirect('/login?terminated=1')
    }

    if (!user && (isDevRoute || isAccessControlRoute || routePermKey === 'page.accounts')) {
      return createRedirect('/?error=unauthorized&msg=Please+sign+in+to+access+this+page.')
    }

    // 2. Fetch Role Permissions Matrix (and user's roles if authenticated) concurrently
    const [permissionsRes, clubRolePermsRes, clubPresPermsRes, profileRes, membershipsRes, repRes, customRolesRes, clubsRes] = await Promise.all([
      supabase.from('role_permissions').select('role_key, permissions'),
      supabase.from('club_role_permissions').select('club_id, club_role, permissions'),
      supabase.from('club_president_permissions').select('club_id, permissions'),
      user
        ? supabase.from('profiles').select('system_role').eq('id', user.id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      user
        ? supabase.from('club_memberships').select('club_id, role').eq('user_id', user.id)
        : Promise.resolve({ data: [], error: null }),
      user
        ? supabase.from('class_representatives').select('id').eq('student_id', user.id).limit(1)
        : Promise.resolve({ data: [], error: null }),
      user
        ? supabase.from('user_custom_roles').select('role_key').eq('user_id', user.id)
        : Promise.resolve({ data: [], error: null }),
      user
        ? supabase.from('clubs').select('id, president_id, vice_president_id')
        : Promise.resolve({ data: [], error: null }),
    ])

    const systemRole = profileRes.data?.system_role ?? null

    // 3. Developer-Only Guard (/dev/* excluding dynamically configured /dev/accounts)
    if (isDevRoute) {
      if (systemRole !== 'developer') {
        return createRedirect(
          '/?error=unauthorized&msg=Access+denied.+Developer+privileges+required.'
        )
      }
      return supabaseResponse
    }

    const matrix = normalizePermissionsMatrix(
      !permissionsRes.error ? (permissionsRes.data as any) : null
    )
    const clubRolePermissions = normalizeClubRolePermissions(
      !clubRolePermsRes.error ? (clubRolePermsRes.data as any) : null
    )
    const clubPresidentPermissions = normalizeClubPresidentPermissions(
      !clubPresPermsRes.error ? (clubPresPermsRes.data as any) : null
    )
    const clubRoles = (membershipsRes.data || []).map((m: { role: string }) => m.role)
    const isClassRep = Boolean(repRes.data && repRes.data.length > 0)
    const customRoles = (customRolesRes.data || []).map((r: { role_key: string }) => r.role_key)
    const allClubs = (clubsRes.data || []) as Array<{ id: string; president_id: string | null; vice_president_id: string | null }>
    const presidedClubIds = Array.from(
      new Set([
        ...(membershipsRes.data || []).filter((m: { club_id: string; role: string }) => m.role === 'president').map((m: { club_id: string }) => m.club_id),
        ...allClubs.filter((c) => user && c.president_id === user.id).map((c) => c.id),
      ])
    )
    const vpClubIds = Array.from(
      new Set([
        ...(membershipsRes.data || []).filter((m: { club_id: string; role: string }) => m.role === 'vice_president').map((m: { club_id: string }) => m.club_id),
        ...allClubs.filter((c) => user && c.vice_president_id === user.id).map((c) => c.id),
      ])
    )
    const memberClubIds = Array.from(
      new Set(
        (membershipsRes.data || []).filter((m: { club_id: string; role: string }) => m.role === 'member').map((m: { club_id: string }) => m.club_id)
      )
    )
    const effectiveRoles = resolveEffectiveRoles(
      systemRole,
      [
        ...clubRoles,
        ...(presidedClubIds.length > 0 ? ['president'] : []),
        ...(vpClubIds.length > 0 ? ['vice_president'] : []),
      ],
      isClassRep,
      customRoles
    )
    const effectiveMap = resolveUserEffectivePermissionsMap({
      effectiveRoles,
      rolePermissionsMatrix: matrix,
      presidedClubIds,
      vpClubIds,
      memberClubIds,
      clubRolePermissions,
      clubPresidentPermissions,
    })

    // 4. Role Access Control Matrix Guard (/access-control)
    if (isAccessControlRoute) {
      const canManageRoles =
        systemRole === 'developer' ||
        systemRole === 'faculty' ||
        Boolean(effectiveMap['page.access_control']) ||
        hasEffectivePermission(effectiveRoles, matrix, 'page.access_control')
      if (!canManageRoles) {
        return createRedirect(
          '/?error=unauthorized&msg=Access+denied.+Insufficient+tier+for+Role+Access+Control.'
        )
      }
      return supabaseResponse
    }

    // 5. Dynamic Role Permission Enforcement for Configurable Routes
    if (routePermKey) {
      // Always protect sensitive authority pages from anonymous visitors
      if (
        !user &&
        (routePermKey === 'page.reports' ||
          routePermKey === 'page.classes' ||
          routePermKey === 'page.reviews' ||
          routePermKey === 'page.accounts')
      ) {
        return createRedirect('/?error=unauthorized&msg=Please+sign+in+to+access+this+page.')
      }

      if (!effectiveMap[routePermKey] && !hasEffectivePermission(effectiveRoles, matrix, routePermKey)) {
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
