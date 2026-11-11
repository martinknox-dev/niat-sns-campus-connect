'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import {
  MOCK_NOTICES,
  MOCK_COMPLIANCE_FORMS,
  MOCK_SUBMISSION_HISTORY,
  MOCK_EVENT_PASSES,
} from '@/data/mockCampusData';
import type { StudentProfile, DashboardView } from '@/types';

interface CampusAppShellProps {
  initialView?: DashboardView;
  requireDeveloper?: boolean;
}

export function CampusAppShell({
  initialView = 'feed',
  requireDeveloper = false,
}: CampusAppShellProps) {
  const router = useRouter();
  const { user, authUser, isLoading, isDeveloper } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (!authUser && !user) {
      router.replace('/login');
      return;
    }

    if (requireDeveloper && !isDeveloper) {
      router.replace('/?error=unauthorized&msg=Access+denied.+Developer+privileges+required.');
    }
  }, [isLoading, authUser, user, requireDeveloper, isDeveloper, router]);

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
    );
  }

  if (!authUser && !user) {
    return null;
  }

  if (requireDeveloper && !isDeveloper) {
    return null;
  }

  const activeStudent: StudentProfile = {
    id: user?.id || authUser?.id || '',
    fullName:
      user?.full_name ||
      (authUser?.user_metadata?.full_name as string) ||
      (authUser?.email ? authUser.email.split('@')[0] : 'Campus User'),
    rollNo:
      user?.roll_no ||
      (authUser?.user_metadata?.roll_no as string) ||
      '',
    section:
      user?.section ||
      (authUser?.user_metadata?.section as any) ||
      'A',
    email:
      authUser?.email ||
      user?.email ||
      (user?.roll_no
        ? `${user.roll_no.toLowerCase()}@snsct.org`
        : 'student@snsct.org'),
    githubHandle: user?.roll_no
      ? `github.com/${user.roll_no.toLowerCase()}`
      : undefined,
    avatarUrl:
      user?.avatar_url ||
      (authUser?.user_metadata?.avatar_url as string) ||
      undefined,
    activeDevicesCount: 1,
  };

  return (
    <DashboardShell
      initialView={initialView}
      student={activeStudent}
      initialNotices={MOCK_NOTICES}
      initialForms={MOCK_COMPLIANCE_FORMS}
      initialHistory={MOCK_SUBMISSION_HISTORY}
      initialEventPasses={MOCK_EVENT_PASSES}
    />
  );
}
