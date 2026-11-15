'use client'

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import type { Profile, ClubMembership } from '@/types/database.types'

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
  const [isLoading, setIsLoading] = useState<boolean>(true)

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

    // 2. Listen to auth state changes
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
    }
  }, [supabase, fetchUserData])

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

  const canAccessReports = useMemo(() => {
    if (!user) return false
    if (user.system_role === 'developer' || user.system_role === 'faculty') return true
    if (user.system_role === 'president' || user.system_role === 'vice_president') return true
    if (memberships.some((m) => m.role === 'president' || m.role === 'vice_president' || m.role === 'core_lead')) return true
    return false
  }, [user, memberships])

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
