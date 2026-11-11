'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { AppShellLoadingSkeleton } from '@/components/skeletons/CampusSkeletons';
import type { StudentProfile, DashboardView } from '@/types';

interface CampusAppShellProps {
  initialView?: DashboardView;
  requireDeveloper?: boolean;
  requireReportsAccess?: boolean;
}

export function CampusAppShell({
  initialView = 'feed',
  requireDeveloper = false,
  requireReportsAccess = false,
}: CampusAppShellProps) {
  const router = useRouter();
  const { user, authUser, isLoading, isDeveloper, canAccessReports } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (!authUser && !user) {
      router.replace('/login');
      return;
    }

    if (requireDeveloper && !isDeveloper) {
      router.replace('/?error=unauthorized&msg=Access+denied.+Developer+privileges+required.');
      return;
    }

    if (requireReportsAccess && !canAccessReports) {
      router.replace('/?error=unauthorized&msg=Access+denied.+Reports+management+is+restricted+to+campus+authorities.');
      return;
    }
  }, [isLoading, authUser, user, requireDeveloper, requireReportsAccess, isDeveloper, canAccessReports, router]);

  // Only show credential verification skeleton if neither authUser nor user profile is known yet
  if (isLoading && !authUser && !user) {
    return <AppShellLoadingSkeleton />;
  }

  if (!authUser && !user) {
    return null;
  }

  if (requireDeveloper && !isDeveloper) {
    return null;
  }

  if (requireReportsAccess && !canAccessReports) {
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
      initialNotices={[]}
      initialForms={[]}
      initialHistory={[]}
      initialEventPasses={[]}
    />
  );
}
