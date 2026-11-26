'use client'

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import type { Profile, ClubMembership } from '@/types/database.types'
import type { DashboardView } from '@/types'
import {
  DEFAULT_ROLE_PERMISSIONS,
  VIEW_PERMISSION_MAP,
  type ConfigurableRoleKey,
  type PermissionKey,
  type RolePermissionsMatrix,
  resolveEffectiveRoles,
  normalizePermissionsMatrix,
  hasEffectivePermission,
} from '@/lib/permissions'

export type UserProfile = Profile & {
  email?: string
}

export interface AuthContextType {
  user: UserProfile | null
  authUser: User | null
  memberships: ClubMembership[]
  isFaculty: boolean
  isDeveloper: boolean
  isPresident: boolean
  isVicePresident: boolean
  isGeneralPresident: boolean
  isStudent: boolean
  canAccessReports: boolean
  canManageClub: (clubId: string) => boolean
  rolePermissionsMatrix: RolePermissionsMatrix
  effectiveRoles: ConfigurableRoleKey[]
  hasPermission: (key: PermissionKey) => boolean
  canAccessView: (view: DashboardView) => boolean
  refreshRolePermissions: () => Promise<void>
  isLoading: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const fallbackDefaultProfile: Profile = {
  id: '',
  full_name: 'Campus User',
  roll_no: null,
  section: null,
  system_role: 'student',
  avatar_url: null,
  class_id: null,
  created_at: new Date().toISOString(),
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState(() => createClient())
  const [authUser, setAuthUser] = useState<User | null>(null)
  const [user, setUser] = useState<UserProfile | null>(null)
  const [memberships, setMemberships] = useState<ClubMembership[]>([])
  const [rolePermissionsMatrix, setRolePermissionsMatrix] = useState<RolePermissionsMatrix>(
    () => DEFAULT_ROLE_PERMISSIONS
  )
  const [isLoading, setIsLoading] = useState<boolean>(true)

  const refreshRolePermissions = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('role_permissions')
        .select('role_key, permissions')
      if (!error && data) {
        setRolePermissionsMatrix(normalizePermissionsMatrix(data))
      }
    } catch {
      // Fallback safely to defaults if migration hasn't run yet or offline
    }
  }, [supabase])

  const fetchUserData = useCallback(async (sessionUser: User | null) => {
    if (!sessionUser) {
      setAuthUser(null)
      setUser(null)
      setMemberships([])
      setIsLoading(false)
      return
    }

    try {
      setAuthUser(sessionUser)

      // Query public.profiles (never query auth.users directly)
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', sessionUser.id)
        .maybeSingle()

      if (profileData && !profileError) {
        setUser({
          ...profileData,
          email: sessionUser.email || undefined,
        })
      } else {
        // Fallback to metadata if profile record hasn't completed triggering
        setUser({
          id: sessionUser.id,
          full_name:
            (sessionUser.user_metadata?.full_name as string) ||
            (sessionUser.user_metadata?.name as string) ||
            sessionUser.email?.split('@')[0] ||
            fallbackDefaultProfile.full_name,
          roll_no:
            (sessionUser.user_metadata?.roll_no as string) ||
            fallbackDefaultProfile.roll_no,
          section:
            (sessionUser.user_metadata?.section as 'A' | 'B') ||
            fallbackDefaultProfile.section,
          system_role:
            (sessionUser.user_metadata?.system_role as 'student' | 'faculty' | 'developer') ||
            'student',
          avatar_url:
            (sessionUser.user_metadata?.avatar_url as string) ||
            fallbackDefaultProfile.avatar_url,
          class_id:
            (sessionUser.user_metadata?.class_id as string) ||
            fallbackDefaultProfile.class_id,
          created_at: sessionUser.created_at || new Date().toISOString(),
          email: sessionUser.email || undefined,
        })
      }

      // Query public.club_memberships with joined club details
      const { data: membershipData, error: membershipError } = await supabase
        .from('club_memberships')
        .select(`
          id,
          club_id,
          user_id,
          role,
          joined_at,
          club:clubs (
            id,
            name,
            slug
          )
        `)
        .eq('user_id', sessionUser.id)

      if (membershipData && !membershipError) {
        setMemberships(membershipData as any)
      } else {
        setMemberships([])
      }
    } catch (err) {
      console.error('Error fetching Supabase auth profile:', err)
      setUser(null)
      setMemberships([])
    } finally {
      setIsLoading(false)
    }
  }, [supabase])

  const refreshProfile = useCallback(async () => {
    setIsLoading(true)
    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser()
    await fetchUserData(currentUser)
  }, [supabase, fetchUserData])

  const signOut = useCallback(async () => {
    try {
      setIsLoading(true)
      await supabase.auth.signOut()
    } catch (err) {
      console.error('Sign out error:', err)
    } finally {
      setAuthUser(null)
      setUser(null)
      setMemberships([])
      setIsLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    let isMounted = true

    // Safety timeout: Never leave user permanently stuck on verifying credentials
    const safetyTimer = setTimeout(() => {
      if (isMounted) {
        setIsLoading(false)
      }
    }, 3000)

    // 1. Fast synchronous session recovery from local cookies/cache
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (isMounted) {
        if (session?.user) {
          fetchUserData(session.user)
        } else {
          // If no session locally, double check getUser()
          supabase.auth.getUser().then(({ data: { user: netUser } }) => {
            if (isMounted) {
              fetchUserData(netUser)
            }
          }).catch(() => {
            if (isMounted) setIsLoading(false)
          })
        }
      }
    }).catch(() => {
      if (isMounted) setIsLoading(false)
    })

    // 2. Fetch dynamic role permissions matrix + subscribe to real-time updates
    refreshRolePermissions()

    const permissionsChannel = supabase
      .channel('realtime:role_permissions')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'role_permissions' },
        () => refreshRolePermissions()
      )
      .subscribe()

    // 3. Listen to auth state changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (isMounted) {
        fetchUserData(session?.user ?? null)
      }
    })

    return () => {
      isMounted = false
      clearTimeout(safetyTimer)
      subscription.unsubscribe()
      supabase.removeChannel(permissionsChannel)
    }
  }, [supabase, fetchUserData, refreshRolePermissions])

  const isFaculty = user?.system_role === 'faculty'
  const isDeveloper = user?.system_role === 'developer'
  const isPresident =
    user?.system_role === 'president' ||
    memberships.some((m) => m.role === 'president')
  const isVicePresident =
    user?.system_role === 'vice_president' ||
    memberships.some((m) => m.role === 'vice_president')

  const isGeneralPresident = useMemo(() => {
    if (!user) return false
    if (user.system_role === 'developer') return true
    return memberships.some(
      (m: any) =>
        (m.role === 'president' || m.role === 'vice_president' || user.system_role === 'president') &&
        m.club?.slug === 'general-council'
    )
  }, [user, memberships])

  const canManageClub = useCallback(
    (clubId: string): boolean => {
      if (!user) return false
      if (user.system_role === 'developer') return true

      const membership = memberships.find((m) => m.club_id === clubId)
      if (membership) {
        return (
          membership.role === 'president' ||
          membership.role === 'vice_president' ||
          membership.role === 'core_lead'
        )
      }

      return false
    },
    [user, memberships]
  )

  const effectiveRoles = useMemo(() => {
    const clubRoles = memberships.map((m) => m.role)
    return resolveEffectiveRoles(user?.system_role, clubRoles)
  }, [user?.system_role, memberships])

  const hasPermission = useCallback(
    (key: PermissionKey): boolean => {
      return hasEffectivePermission(effectiveRoles, rolePermissionsMatrix, key)
    },
    [effectiveRoles, rolePermissionsMatrix]
  )

  const canAccessView = useCallback(
    (view: DashboardView): boolean => {
      if (view === 'dev-accounts' || view === 'dev-clubs' || view === 'dev-logs') {
        return user?.system_role === 'developer'
      }
      if (view === 'access-control') {
        return user?.system_role === 'developer' || user?.system_role === 'faculty'
      }
      const permKey = VIEW_PERMISSION_MAP[view]
      if (!permKey) return true
      return hasEffectivePermission(effectiveRoles, rolePermissionsMatrix, permKey)
    },
    [user?.system_role, effectiveRoles, rolePermissionsMatrix]
  )

  const canAccessReports = useMemo(() => {
    if (!user) return false
    return hasPermission('page.reports')
  }, [user, hasPermission])

  const isStudent = useMemo(() => {
    if (!user) return true
    return user.system_role === 'student' && !canAccessReports
  }, [user, canAccessReports])

  const value = useMemo(
    () => ({
      user,
      authUser,
      memberships,
      isFaculty,
      isDeveloper,
      isPresident,
      isVicePresident,
      isGeneralPresident,
      isStudent,
      canAccessReports,
      canManageClub,
      rolePermissionsMatrix,
      effectiveRoles,
      hasPermission,
      canAccessView,
      refreshRolePermissions,
      isLoading,
      signOut,
      refreshProfile,
    }),
    [
      user,
      authUser,
      memberships,
      isFaculty,
      isDeveloper,
      isPresident,
      isVicePresident,
      isGeneralPresident,
      isStudent,
      canAccessReports,
      canManageClub,
      rolePermissionsMatrix,
      effectiveRoles,
      hasPermission,
      canAccessView,
      refreshRolePermissions,
      isLoading,
      signOut,
      refreshProfile,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
