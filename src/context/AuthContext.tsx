'use client'

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { clearAllMemoryCaches } from '@/lib/cacheRegistry'
import { parseUserAgent, revokeDevice } from '@/lib/deviceTracker'
import type { Profile, ClubMembership } from '@/types/database.types'
import type { DashboardView } from '@/types'
import {
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_ROLE_CATALOG,
  VIEW_PERMISSION_MAP,
  type ClubPresidentPermissionsMap,
  type ClubRolePermissionsByClub,
  type ConfigurableRoleKey,
  type PermissionKey,
  type RoleCatalogEntry,
  type RolePermissionsMatrix,
  resolveEffectiveRoles,
  normalizeRoleCatalog,
  normalizePermissionsMatrix,
  normalizeClubRolePermissions,
  resolveUserEffectivePermissionsMap,
  getUserMinPriority,
} from '@/lib/permissions'

export type UserProfile = Profile & {
  email?: string | null
}

export type ClubMembershipWithClub = ClubMembership & {
  club?: { id: string; name: string; slug: string } | null
}

export interface AuthContextType {
  user: UserProfile | null
  authUser: User | null
  memberships: ClubMembershipWithClub[]
  isFaculty: boolean
  isDeveloper: boolean
  isPresident: boolean
  isVicePresident: boolean
  isGeneralPresident: boolean
  isStudent: boolean
  isClassRep: boolean
  isScopedClassRep: boolean
  repClassIds: string[]
  repSections: string[]
  customRoles: string[]
  canAccessReports: boolean
  canManageClub: (clubId: string) => boolean
  roleCatalog: RoleCatalogEntry[]
  rolePermissionsMatrix: RolePermissionsMatrix
  clubPresidentPermissions: ClubPresidentPermissionsMap
  clubRolePermissions: ClubRolePermissionsByClub
  presidedClubIds: string[]
  vpClubIds: string[]
  memberClubIds: string[]
  effectiveRoles: ConfigurableRoleKey[]
  callerMinPriority: number
  hasPermission: (key: PermissionKey) => boolean
  hasNonRepPermission: (key: PermissionKey) => boolean
  canAccessView: (view: DashboardView) => boolean
  refreshRolePermissions: () => Promise<void>
  isLoading: boolean
  signOut: (options?: { localOnly?: boolean }) => Promise<void>
  refreshProfile: () => Promise<void>
}

const fallbackDefaultProfile: Profile = {
  id: '',
  full_name: 'Campus User',
  student_first_name: null,
  student_last_name: null,
  mother_full_name: null,
  mother_first_name: null,
  mother_last_name: null,
  mother_name: null,
  mother_phone: null,
  mother_email: null,
  father_full_name: null,
  father_first_name: null,
  father_last_name: null,
  father_name: null,
  father_phone: null,
  father_email: null,
  roll_no: null,
  niat_id: null,
  register_no: null,
  section: null,
  branch: null,
  email: null,
  personal_email: null,
  phone: null,
  dob: null,
  qualifying_exam: null,
  aadhar_number: null,
  communication_address: null,
  state: null,
  district: null,
  taluk: null,
  communication_pincode: null,
  native_district: null,
  permanent_address: null,
  civic_status: null,
  gender: null,
  mother_tongue: null,
  nationality: 'Indian',
  nativity: null,
  religion: null,
  community_name: null,
  caste_name: null,
  community_certificate_no: null,
  profile_pic_drive_url: null,
  sign_pic_drive_url: null,
  parent_occupation: null,
  parent_annual_income: null,
  pmss_scholarship_eligible: null,
  planning_educational_loan: null,
  school_category: null,
  school_civic_status: null,
  studied_8_to_12_in_tn: null,
  studied_rte_6_to_8_govt_9_to_12: null,
  grade7_school_name: null,
  grade7_year_of_passing: null,
  grade7_state: null,
  grade7_district: null,
  grade7_block: null,
  grade8_school_name: null,
  grade8_year_of_passing: null,
  grade8_state: null,
  grade8_district: null,
  grade8_block: null,
  grade9_school_name: null,
  grade9_year_of_passing: null,
  grade9_district: null,
  grade9_state: null,
  grade9_block: null,
  grade10_school_name: null,
  grade10_year_of_passing: null,
  grade10_state: null,
  grade10_district: null,
  grade10_block: null,
  grade11_school_name: null,
  grade11_year_of_passing: null,
  grade11_state: null,
  grade11_district: null,
  grade11_block: null,
  grade12_school_name: null,
  grade12_year_of_passing: null,
  grade12_state: null,
  grade12_district: null,
  grade12_block: null,
  department: null,
  batch_year: null,
  college_name: 'SNS College of Technology',
  github_url: null,
  linkedin_url: null,
  portfolio_url: null,
  skills: [],
  system_role: 'student',
  avatar_url: null,
  class_id: null,
  custom_autofill_values: {},
  notification_preferences: {
    notices: true,
    forms: true,
    events: true,
    opportunities: true,
    teams: true,
    reports: true,
    push_enabled: true,
  },
  created_at: new Date().toISOString(),
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [supabase] = useState(() => createClient())
  const [authUser, setAuthUser] = useState<User | null>(null)
  const [user, setUser] = useState<UserProfile | null>(null)
  const [memberships, setMemberships] = useState<ClubMembershipWithClub[]>([])
  const [repClassIds, setRepClassIds] = useState<string[]>([])
  const [repSections, setRepSections] = useState<string[]>([])
  const [customRoles, setCustomRoles] = useState<string[]>([])
  const [isGeneralCouncilOfficer, setIsGeneralCouncilOfficer] = useState<boolean>(false)
  const [directPresidedClubIds, setDirectPresidedClubIds] = useState<string[]>([])
  const [directVPClubIds, setDirectVPClubIds] = useState<string[]>([])
  const [roleCatalog, setRoleCatalog] = useState<RoleCatalogEntry[]>(() => DEFAULT_ROLE_CATALOG)
  const [rolePermissionsMatrix, setRolePermissionsMatrix] = useState<RolePermissionsMatrix>(
    () => DEFAULT_ROLE_PERMISSIONS
  )
  const [clubPresidentPermissions, setClubPresidentPermissions] =
    useState<ClubPresidentPermissionsMap>({})
  const [clubRolePermissions, setClubRolePermissions] =
    useState<ClubRolePermissionsByClub>({})
  const [isLoading, setIsLoading] = useState<boolean>(true)

  const refreshRolePermissions = useCallback(async () => {
    try {
      const [rolesRes, clubRoleRes] = await Promise.all([
        supabase
          .from('role_permissions')
          .select('role_key, label, description, permissions, is_system, priority')
          .order('priority', { ascending: true }),
        supabase
          .from('club_role_permissions')
          .select('club_id, club_role, permissions'),
      ])
      if (!rolesRes.error && rolesRes.data) {
        setRoleCatalog(normalizeRoleCatalog(rolesRes.data))
        setRolePermissionsMatrix(normalizePermissionsMatrix(rolesRes.data))
      }
      if (!clubRoleRes.error && clubRoleRes.data) {
        const normalizedByClub = normalizeClubRolePermissions(clubRoleRes.data)
        setClubRolePermissions(normalizedByClub)
        const presOnly: ClubPresidentPermissionsMap = {}
        for (const [clubId, rolesObj] of Object.entries(normalizedByClub)) {
          if (rolesObj?.president) presOnly[clubId] = rolesObj.president
        }
        setClubPresidentPermissions(presOnly)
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
      setRepClassIds([])
      setRepSections([])
      setCustomRoles([])
      setIsGeneralCouncilOfficer(false)
      setDirectPresidedClubIds([])
      setDirectVPClubIds([])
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
          email: profileData.email || sessionUser.email || null,
        })
      } else {
        // Fallback to metadata if profile record hasn't completed triggering
        setUser({
          ...fallbackDefaultProfile,
          id: sessionUser.id,
          full_name:
            (sessionUser.user_metadata?.full_name as string) ||
            (sessionUser.user_metadata?.name as string) ||
            sessionUser.email?.split('@')[0] ||
            fallbackDefaultProfile.full_name,
          roll_no:
            (sessionUser.user_metadata?.roll_no as string) ||
            fallbackDefaultProfile.roll_no,
          niat_id:
            (sessionUser.user_metadata?.niat_id as string) ||
            fallbackDefaultProfile.niat_id,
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
          email: sessionUser.email || null,
        })
      }

      // Query public.club_memberships, class_representatives, user_custom_roles, and General Council leadership in parallel
      const [membershipRes, repRes, customRolesRes, generalClubRes] = await Promise.all([
        supabase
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
          .eq('user_id', sessionUser.id),
        supabase
          .from('class_representatives')
          .select(`
            class_id,
            class:classes (
              id,
              section
            )
          `)
          .eq('student_id', sessionUser.id),
        supabase
          .from('user_custom_roles')
          .select('role_key')
          .eq('user_id', sessionUser.id),
        supabase
          .from('clubs')
          .select('id, slug, president_id, vice_president_id'),
      ])

      const allClubs = generalClubRes.data || []
      const generalClub = allClubs.find((c) => c.slug === 'general-council')
      const isDirectGeneralLeader = Boolean(
        generalClub &&
          (generalClub.president_id === sessionUser.id ||
            generalClub.vice_president_id === sessionUser.id)
      )
      setIsGeneralCouncilOfficer(isDirectGeneralLeader)
      setDirectPresidedClubIds(
        allClubs.filter((c) => c.president_id === sessionUser.id).map((c) => c.id)
      )
      setDirectVPClubIds(
        allClubs.filter((c) => c.vice_president_id === sessionUser.id).map((c) => c.id)
      )

      if (membershipRes.data && !membershipRes.error) {
        setMemberships(membershipRes.data as ClubMembershipWithClub[])
      } else {
        setMemberships([])
      }

      if (repRes.data && !repRes.error) {
        const classIds = Array.from(new Set(repRes.data.map((r) => r.class_id).filter(Boolean)))
        const sections = Array.from(
          new Set(
            repRes.data
              .map((r) => (r.class?.section ? String(r.class.section).toUpperCase() : null))
              .filter((s): s is string => Boolean(s))
          )
        )
        setRepClassIds(classIds)
        setRepSections(sections)
      } else {
        setRepClassIds([])
        setRepSections([])
      }

      if (customRolesRes.data && !customRolesRes.error) {
        setCustomRoles(customRolesRes.data.map((r: { role_key: string }) => r.role_key))
      } else {
        setCustomRoles([])
      }
    } catch (err) {
      console.error('Error fetching Supabase auth profile:', err)
      setUser(null)
      setMemberships([])
      setRepClassIds([])
      setRepSections([])
      setCustomRoles([])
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

  const signOut = useCallback(async (options?: { localOnly?: boolean }) => {
    try {
      setIsLoading(true)
      if (!options?.localOnly) {
        const currentDeviceId =
          typeof window !== 'undefined' ? parseUserAgent().deviceId : ''
        if (currentDeviceId) {
          await revokeDevice(currentDeviceId)
        }
      }
      if (typeof window !== 'undefined') {
        const storedToken = window.localStorage.getItem('campus_fcm_token')
        if (storedToken) {
          try {
            await supabase.rpc('remove_my_fcm_token', { p_token: storedToken })
          } catch {
            // Best-effort cleanup before local sign-out
          }
          window.localStorage.removeItem('campus_fcm_token')
          window.localStorage.removeItem('campus_pref_fcm_enabled')
        }
      }
      await supabase.auth.signOut({ scope: 'local' })
    } catch (err) {
      console.error('Sign out error:', err)
    } finally {
      clearAllMemoryCaches()
      setAuthUser(null)
      setUser(null)
      setMemberships([])
      setRepClassIds([])
      setRepSections([])
      setCustomRoles([])
      setIsGeneralCouncilOfficer(false)
      setDirectPresidedClubIds([])
      setDirectVPClubIds([])
      setRoleCatalog(DEFAULT_ROLE_CATALOG)
      setRolePermissionsMatrix(DEFAULT_ROLE_PERMISSIONS)
      setClubPresidentPermissions({})
      setClubRolePermissions({})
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
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_role_permissions' },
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

  // 4. Silently sync signed-in user's roles, memberships, class, and CR status in real time
  useEffect(() => {
    const uid = authUser?.id
    if (!uid) return

    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleSilentSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(async () => {
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (session?.user && session.user.id === uid) {
          await fetchUserData(session.user)
        }
      }, 350)
    }

    const userSyncChannel = supabase
      .channel(`realtime:auth_user_sync:${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${uid}` },
        scheduleSilentSync
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_memberships', filter: `user_id=eq.${uid}` },
        scheduleSilentSync
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_custom_roles', filter: `user_id=eq.${uid}` },
        scheduleSilentSync
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'class_representatives', filter: `student_id=eq.${uid}` },
        scheduleSilentSync
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clubs' }, scheduleSilentSync)
      .subscribe()

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      supabase.removeChannel(userSyncChannel)
    }
  }, [authUser?.id, fetchUserData, supabase])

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
    if (isGeneralCouncilOfficer) return true
    return memberships.some(
      (m) =>
        (m.role === 'president' || m.role === 'vice_president') &&
        m.club?.slug === 'general-council'
    )
  }, [user, isGeneralCouncilOfficer, memberships])

  const canManageClub = useCallback(
    (clubId: string): boolean => {
      if (!user) return false
      if (user.system_role === 'developer') return true
      if (directPresidedClubIds.includes(clubId) || directVPClubIds.includes(clubId)) {
        return true
      }

      const membership = memberships.find((m) => m.club_id === clubId)
      if (membership) {
        return (
          membership.role === 'president' ||
          membership.role === 'vice_president'
        )
      }

      return false
    },
    [user, memberships, directPresidedClubIds, directVPClubIds]
  )

  const isClassRep = repClassIds.length > 0

  const presidedClubIds = useMemo(() => {
    const ids = new Set<string>(directPresidedClubIds)
    for (const m of memberships) {
      if (m.role === 'president' && m.club_id) {
        ids.add(m.club_id)
      }
    }
    return Array.from(ids)
  }, [directPresidedClubIds, memberships])

  const vpClubIds = useMemo(() => {
    const ids = new Set<string>(directVPClubIds)
    for (const m of memberships) {
      if (m.role === 'vice_president' && m.club_id) {
        ids.add(m.club_id)
      }
    }
    return Array.from(ids)
  }, [directVPClubIds, memberships])

  const memberClubIds = useMemo(() => {
    const ids = new Set<string>()
    for (const m of memberships) {
      if (m.role !== 'president' && m.role !== 'vice_president' && m.club_id) {
        ids.add(m.club_id)
      }
    }
    return Array.from(ids)
  }, [memberships])

  const effectiveRoles = useMemo(() => {
    const clubRoles = memberships.map((m) => m.role)
    if (directPresidedClubIds.length > 0 && !clubRoles.includes('president')) {
      clubRoles.push('president')
    }
    if (directVPClubIds.length > 0 && !clubRoles.includes('vice_president')) {
      clubRoles.push('vice_president')
    }
    return resolveEffectiveRoles(user?.system_role, clubRoles, isClassRep, customRoles)
  }, [
    user?.system_role,
    memberships,
    directPresidedClubIds.length,
    directVPClubIds.length,
    isClassRep,
    customRoles,
  ])

  const callerMinPriority = useMemo(() => {
    return getUserMinPriority(effectiveRoles, roleCatalog)
  }, [effectiveRoles, roleCatalog])

  const effectivePermissionMap = useMemo(
    () =>
      resolveUserEffectivePermissionsMap({
        effectiveRoles,
        rolePermissionsMatrix,
        presidedClubIds,
        vpClubIds,
        memberClubIds,
        clubRolePermissions,
        clubPresidentPermissions,
        isGeneralPresident,
      }),
    [
      effectiveRoles,
      rolePermissionsMatrix,
      presidedClubIds,
      vpClubIds,
      memberClubIds,
      clubRolePermissions,
      clubPresidentPermissions,
      isGeneralPresident,
    ]
  )

  const nonRepPermissionMap = useMemo(
    () =>
      resolveUserEffectivePermissionsMap({
        effectiveRoles,
        rolePermissionsMatrix,
        presidedClubIds,
        vpClubIds,
        memberClubIds,
        clubRolePermissions,
        clubPresidentPermissions,
        isGeneralPresident,
        excludeClassRep: true,
      }),
    [
      effectiveRoles,
      rolePermissionsMatrix,
      presidedClubIds,
      vpClubIds,
      memberClubIds,
      clubRolePermissions,
      clubPresidentPermissions,
      isGeneralPresident,
    ]
  )

  const hasPermission = useCallback(
    (key: PermissionKey): boolean => Boolean(effectivePermissionMap[key]),
    [effectivePermissionMap]
  )

  const hasNonRepPermission = useCallback(
    (key: PermissionKey): boolean => Boolean(nonRepPermissionMap[key]),
    [nonRepPermissionMap]
  )

  const isScopedClassRep = useMemo(() => {
    if (!user || !isClassRep) return false
    if (isDeveloper || isFaculty || isPresident || isVicePresident) return false
    return customRoles.length === 0
  }, [user, isClassRep, isDeveloper, isFaculty, isPresident, isVicePresident, customRoles.length])

  const canAccessView = useCallback(
    (view: DashboardView): boolean => {
      if (view === 'dev-accounts') {
        return user?.system_role === 'developer' || hasPermission('page.accounts')
      }
      if (view === 'dev-clubs' || view === 'dev-logs') {
        return user?.system_role === 'developer'
      }
      if (view === 'access-control') {
        return (
          user?.system_role === 'developer' ||
          user?.system_role === 'faculty' ||
          hasPermission('page.access_control')
        )
      }
      const permKey = VIEW_PERMISSION_MAP[view]
      if (!permKey) return true
      return hasPermission(permKey)
    },
    [user?.system_role, hasPermission]
  )

  const canAccessReports = useMemo(() => {
    if (!user) return false
    return hasPermission('page.reports')
  }, [user, hasPermission])

  const isStudent = useMemo(() => {
    if (!user) return true
    return user.system_role === 'student' && !canAccessReports && !isClassRep && customRoles.length === 0
  }, [user, canAccessReports, isClassRep, customRoles.length])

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
      isClassRep,
      isScopedClassRep,
      repClassIds,
      repSections,
      customRoles,
      canAccessReports,
      canManageClub,
      roleCatalog,
      rolePermissionsMatrix,
      clubPresidentPermissions,
      clubRolePermissions,
      presidedClubIds,
      vpClubIds,
      memberClubIds,
      effectiveRoles,
      callerMinPriority,
      hasPermission,
      hasNonRepPermission,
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
      isClassRep,
      isScopedClassRep,
      repClassIds,
      repSections,
      customRoles,
      canAccessReports,
      canManageClub,
      roleCatalog,
      rolePermissionsMatrix,
      clubPresidentPermissions,
      clubRolePermissions,
      presidedClubIds,
      vpClubIds,
      memberClubIds,
      effectiveRoles,
      callerMinPriority,
      hasPermission,
      hasNonRepPermission,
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
