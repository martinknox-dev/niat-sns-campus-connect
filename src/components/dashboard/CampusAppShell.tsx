'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { AppShellLoadingSkeleton } from '@/components/skeletons/CampusSkeletons';
import type { StudentProfile, DashboardView } from '@/types';
import { registerCurrentDevice } from '@/lib/deviceTracker';

interface CampusAppShellProps {
  children?: React.ReactNode;
  initialView?: DashboardView;
  requireDeveloper?: boolean;
  requireReportsAccess?: boolean;
  requireClassesAccess?: boolean;
  requireReviewsAccess?: boolean;
}

export function CampusAppShell({
  children,
  initialView = 'feed',
  requireDeveloper = false,
  requireReportsAccess = false,
  requireClassesAccess = false,
  requireReviewsAccess = false,
}: CampusAppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, authUser, isLoading, isDeveloper, canAccessReports, canAccessView } = useAuth();
  const canAccessClasses = isDeveloper || canAccessView('classes');
  const canAccessReviews = isDeveloper || canAccessView('reviews');
  const canAccessAccounts = isDeveloper || canAccessView('dev-accounts');

  const isLoginPage = pathname === '/login';
  const isAccountsRoute = pathname?.startsWith('/dev/accounts');
  const isDevRoute = (pathname?.startsWith('/dev') && !isAccountsRoute) || requireDeveloper;
  const isReportsRoute = pathname?.startsWith('/reports') || requireReportsAccess;
  const isClassesRoute = pathname?.startsWith('/classes') || requireClassesAccess;
  const isReviewsRoute = pathname?.startsWith('/reviews') || requireReviewsAccess;

  useEffect(() => {
    if (isLoading || isLoginPage) return;

    if (!authUser && !user) {
      router.replace('/login');
      return;
    }

    if (isAccountsRoute && !canAccessAccounts) {
      router.replace('/?error=unauthorized&msg=Access+denied.+Account+Management+permission+required.');
      return;
    }

    if (isDevRoute && !isDeveloper) {
      router.replace('/?error=unauthorized&msg=Access+denied.+Developer+privileges+required.');
      return;
    }

    if (isReportsRoute && !canAccessReports) {
      router.replace('/?error=unauthorized&msg=Access+denied.+Reports+management+is+restricted+to+campus+authorities.');
      return;
    }

    if (isClassesRoute && !canAccessClasses) {
      router.replace('/?error=unauthorized&msg=Access+denied.+Class+Management+is+restricted+to+faculty,+leadership,+and+developers.');
      return;
    }

    if (isReviewsRoute && !canAccessReviews) {
      router.replace('/?error=unauthorized&msg=Access+denied.+Review+management+is+restricted+to+campus+authorities.');
      return;
    }
  }, [isLoading, authUser, user, isAccountsRoute, isDevRoute, isReportsRoute, isClassesRoute, isReviewsRoute, isDeveloper, canAccessAccounts, canAccessReports, canAccessClasses, canAccessReviews, isLoginPage, router]);

  // Automatically register and heartbeat the active device
  useEffect(() => {
    const activeUserId = user?.id || authUser?.id;
    if (activeUserId && !isLoginPage) {
      registerCurrentDevice(activeUserId);
    }
  }, [user?.id, authUser?.id, isLoginPage]);

  // Login page bypasses the campus app shell completely
  if (isLoginPage) {
    return <>{children}</>;
  }

  // Only show credential verification skeleton if neither authUser nor user profile is known yet
  if (isLoading && !authUser && !user) {
    return <AppShellLoadingSkeleton />;
  }

  if (!authUser && !user) {
    return null;
  }

  if (isAccountsRoute && !canAccessAccounts) {
    return null;
  }

  if (isDevRoute && !isDeveloper) {
    return null;
  }

  if (isReportsRoute && !canAccessReports) {
    return null;
  }

  if (isClassesRoute && !canAccessClasses) {
    return null;
  }

  if (isReviewsRoute && !canAccessReviews) {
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
    registerNo: user?.register_no || '',
    section:
      user?.section ||
      (authUser?.user_metadata?.section as any) ||
      'A',
    email:
      user?.email ||
      authUser?.email ||
      (user?.roll_no
        ? `${user.roll_no.toLowerCase()}@snsct.edu.in`
        : 'student@snsct.edu.in'),
    personalEmail: user?.personal_email || '',
    phone: user?.phone || '',
    dob: user?.dob || '',
    gender: user?.gender || '',
    department: user?.department || '',
    batchYear: user?.batch_year || '',
    collegeName: user?.college_name || 'SNS College of Technology',
    githubUrl: user?.github_url || '',
    linkedinUrl: user?.linkedin_url || '',
    portfolioUrl: user?.portfolio_url || '',
    skills: Array.isArray(user?.skills) ? user.skills : [],
    githubHandle:
      user?.github_url ||
      (user?.roll_no ? `github.com/${user.roll_no.toLowerCase()}` : undefined),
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
    >
      {children}
    </DashboardShell>
  );
}
