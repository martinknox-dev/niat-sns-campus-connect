'use client'

import React, { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { DashboardShell } from '@/components/dashboard/DashboardShell'
import { useAuth } from '@/context/AuthContext'
import {
  MOCK_STUDENT,
  MOCK_NOTICES,
  MOCK_COMPLIANCE_FORMS,
  MOCK_SUBMISSION_HISTORY,
  MOCK_EVENT_PASSES,
} from '@/data/mockCampusData'
import type { StudentProfile } from '@/types'

export default function HomePage() {
  const router = useRouter()
  const { user, authUser, isLoading } = useAuth()

  useEffect(() => {
    if (!isLoading && !authUser && !user) {
      router.replace('/login')
    }
  }, [isLoading, authUser, user, router])

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-surface">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
          <span className="text-xs font-mono text-on-surface-variant">
            Verifying campus credentials...
          </span>
        </div>
      </div>
    )
  }

  if (!authUser && !user) {
    return null
  }

  const activeStudent: StudentProfile = {
    id: user?.id || authUser?.id || MOCK_STUDENT.id,
    fullName:
      user?.full_name ||
      (authUser?.user_metadata?.full_name as string) ||
      MOCK_STUDENT.fullName,
    rollNo:
      user?.roll_no ||
      (authUser?.user_metadata?.roll_no as string) ||
      MOCK_STUDENT.rollNo,
    section:
      user?.section ||
      (authUser?.user_metadata?.section as any) ||
      MOCK_STUDENT.section,
    email:
      authUser?.email ||
      user?.email ||
      (user?.roll_no
        ? `${user.roll_no.toLowerCase()}@snsct.org`
        : MOCK_STUDENT.email),
    githubHandle: user?.roll_no
      ? `github.com/${user.roll_no.toLowerCase()}`
      : MOCK_STUDENT.githubHandle,
    avatarUrl:
      user?.avatar_url ||
      (authUser?.user_metadata?.avatar_url as string) ||
      MOCK_STUDENT.avatarUrl,
    activeDevicesCount: 1,
  }

  return (
    <DashboardShell
      student={activeStudent}
      initialNotices={MOCK_NOTICES}
      initialForms={MOCK_COMPLIANCE_FORMS}
      initialHistory={MOCK_SUBMISSION_HISTORY}
      initialEventPasses={MOCK_EVENT_PASSES}
    />
  )
}
