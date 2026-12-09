'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import { useAuth } from '@/context/AuthContext';
import { AppShellLoadingSkeleton } from '@/components/skeletons/CampusSkeletons';
import { CampusStatusScreen } from '@/components/feedback/CampusStatusScreen';
import type { StudentProfile, Section } from '@/types';
import {
  parseUserAgent,
  registerCurrentDevice,
} from '@/lib/deviceTracker';
import { createClient } from '@/lib/supabase/client';
import { formatFallbackInstitutionalEmail } from '@/lib/utils';

interface CampusAppShellProps {
  children?: React.ReactNode;
}

export function CampusAppShell({ children }: CampusAppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, authUser, isLoading, isDeveloper, canAccessReports, canAccessView, signOut } =
    useAuth();
  const [isSessionTerminated, setIsSessionTerminated] = useState(false);
  const canAccessClasses = isDeveloper || canAccessView('classes');
  const canAccessReviews = isDeveloper || canAccessView('reviews');
  const canAccessAccounts = isDeveloper || canAccessView('dev-accounts');

  const isLoginPage = pathname === '/login';
  const isAccountsRoute = pathname?.startsWith('/dev/accounts');
  const isDevRoute = pathname?.startsWith('/dev') && !isAccountsRoute;
  const isReportsRoute = pathname?.startsWith('/reports');
  const isClassesRoute = pathname?.startsWith('/classes');
  const isReviewsRoute = pathname?.startsWith('/reviews');

  useEffect(() => {
    if (isLoading || isLoginPage || isSessionTerminated) return;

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
  }, [isLoading, authUser, user, isSessionTerminated, isAccountsRoute, isDevRoute, isReportsRoute, isClassesRoute, isReviewsRoute, isDeveloper, canAccessAccounts, canAccessReports, canAccessClasses, canAccessReviews, isLoginPage, router]);

  // Reset terminated guard once navigated to login
  useEffect(() => {
    if (isLoginPage && isSessionTerminated) {
      setIsSessionTerminated(false);
    }
  }, [isLoginPage, isSessionTerminated]);

  // Automatically register active device and enforce remote session revocation
  useEffect(() => {
    const activeUserId = user?.id || authUser?.id;
    if (!activeUserId || isLoginPage || isSessionTerminated) return;

    let cancelled = false;
    const currentDeviceId = parseUserAgent().deviceId;
    const supabase = createClient();

    const handleRevokedSession = async () => {
      if (cancelled) return;
      cancelled = true;
      setIsSessionTerminated(true);
      try {
        await signOut({ localOnly: true });
      } catch {
        // Session may already be cleared on the backend
      }
    };

    const verifyDeviceSession = async () => {
      const res = await registerCurrentDevice(activeUserId);
      if (!cancelled && res.revoked) {
        await handleRevokedSession();
      }
    };

    void verifyDeviceSession();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void verifyDeviceSession();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const deviceChannel = supabase
      .channel(`user-device:${currentDeviceId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_devices',
          filter: `user_id=eq.${activeUserId}`,
        },
        (payload) => {
          const nextRow = payload.new as { id?: string; revoked_at?: string | null } | null;
          if (nextRow?.id === currentDeviceId && nextRow.revoked_at) {
            void handleRevokedSession();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'user_devices',
          filter: `user_id=eq.${activeUserId}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (deletedId === currentDeviceId) {
            void handleRevokedSession();
          }
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      supabase.removeChannel(deviceChannel);
    };
  }, [user?.id, authUser?.id, isLoginPage, isSessionTerminated, signOut]);

  const activeStudent: StudentProfile = useMemo(
    () => ({
      id: user?.id || authUser?.id || '',
      fullName:
        user?.full_name ||
        (authUser?.user_metadata?.full_name as string) ||
        (authUser?.email ? authUser.email.split('@')[0] : 'Campus User'),
      studentFirstName: user?.student_first_name || '',
      studentLastName: user?.student_last_name || '',
      motherFullName: user?.mother_full_name || '',
      motherFirstName: user?.mother_first_name || '',
      motherLastName: user?.mother_last_name || '',
      motherName: user?.mother_name || '',
      motherPhone: user?.mother_phone || '',
      motherEmail: user?.mother_email || '',
      fatherFullName: user?.father_full_name || '',
      fatherFirstName: user?.father_first_name || '',
      fatherLastName: user?.father_last_name || '',
      fatherName: user?.father_name || '',
      fatherPhone: user?.father_phone || '',
      fatherEmail: user?.father_email || '',
      rollNo:
        user?.roll_no ||
        (authUser?.user_metadata?.roll_no as string) ||
        '',
      niatId:
        user?.niat_id ||
        (authUser?.user_metadata?.niat_id as string) ||
        '',
      section:
        user?.section ||
        (authUser?.user_metadata?.section as Section | undefined) ||
        'A',
      classId:
        user?.class_id ||
        (authUser?.user_metadata?.class_id as string | undefined) ||
        null,
      branch: user?.branch || user?.department || '',
      email:
        user?.email ||
        authUser?.email ||
        formatFallbackInstitutionalEmail(user?.roll_no),
      personalEmail: user?.personal_email || '',
      phone: user?.phone || '',
      dob: user?.dob || '',
      qualifyingExam: user?.qualifying_exam || '',
      aadharNumber: user?.aadhar_number || '',
      communicationAddress: user?.communication_address || '',
      state: user?.state || '',
      district: user?.district || '',
      taluk: user?.taluk || '',
      communicationPincode: user?.communication_pincode || '',
      nativeDistrict: user?.native_district || '',
      permanentAddress: user?.permanent_address || '',
      civicStatus: user?.civic_status || '',
      gender: user?.gender || '',
      motherTongue: user?.mother_tongue || '',
      nationality: user?.nationality || 'Indian',
      nativity: user?.nativity || '',
      religion: user?.religion || '',
      communityName: user?.community_name || '',
      casteName: user?.caste_name || '',
      communityCertificateNo: user?.community_certificate_no || '',
      profilePicDriveUrl: user?.profile_pic_drive_url || '',
      signPicDriveUrl: user?.sign_pic_drive_url || '',
      parentOccupation: user?.parent_occupation || '',
      parentAnnualIncome: user?.parent_annual_income || '',
      pmssScholarshipEligible: user?.pmss_scholarship_eligible || '',
      planningEducationalLoan: user?.planning_educational_loan || '',
      schoolCategory: user?.school_category || '',
      schoolCivicStatus: user?.school_civic_status || '',
      studied8To12InTn: user?.studied_8_to_12_in_tn || '',
      studiedRte6To8Govt9To12: user?.studied_rte_6_to_8_govt_9_to_12 || '',
      grade7SchoolName: user?.grade7_school_name || '',
      grade7YearOfPassing: user?.grade7_year_of_passing || '',
      grade7State: user?.grade7_state || '',
      grade7District: user?.grade7_district || '',
      grade7Block: user?.grade7_block || '',
      grade8SchoolName: user?.grade8_school_name || '',
      grade8YearOfPassing: user?.grade8_year_of_passing || '',
      grade8State: user?.grade8_state || '',
      grade8District: user?.grade8_district || '',
      grade8Block: user?.grade8_block || '',
      grade9SchoolName: user?.grade9_school_name || '',
      grade9YearOfPassing: user?.grade9_year_of_passing || '',
      grade9District: user?.grade9_district || '',
      grade9State: user?.grade9_state || '',
      grade9Block: user?.grade9_block || '',
      grade10SchoolName: user?.grade10_school_name || '',
      grade10YearOfPassing: user?.grade10_year_of_passing || '',
      grade10State: user?.grade10_state || '',
      grade10District: user?.grade10_district || '',
      grade10Block: user?.grade10_block || '',
      grade11SchoolName: user?.grade11_school_name || '',
      grade11YearOfPassing: user?.grade11_year_of_passing || '',
      grade11State: user?.grade11_state || '',
      grade11District: user?.grade11_district || '',
      grade11Block: user?.grade11_block || '',
      grade12SchoolName: user?.grade12_school_name || '',
      grade12YearOfPassing: user?.grade12_year_of_passing || '',
      grade12State: user?.grade12_state || '',
      grade12District: user?.grade12_district || '',
      grade12Block: user?.grade12_block || '',
      githubHandle:
        user?.github_url ||
        (user?.roll_no ? `github.com/${user.roll_no.toLowerCase()}` : undefined),
      avatarUrl:
        user?.avatar_url ||
        (authUser?.user_metadata?.avatar_url as string) ||
        undefined,
      customAutofillValues:
        user?.custom_autofill_values &&
        typeof user.custom_autofill_values === 'object' &&
        !Array.isArray(user.custom_autofill_values)
          ? (user.custom_autofill_values as Record<string, string>)
          : {},
      activeDevicesCount: 1,
    }),
    [user, authUser]
  );

  // Login page bypasses the campus app shell completely
  if (isLoginPage) {
    return <>{children}</>;
  }

  // Show dedicated themed Session Terminated screen when access was revoked remotely
  if (isSessionTerminated) {
    return (
      <CampusStatusScreen
        mode="terminated"
        onSignIn={() => router.replace('/login?terminated=1')}
      />
    );
  }

  // Only show credential verification skeleton if neither authUser nor user profile is known yet
  if (isLoading && !authUser && !user) {
    return <AppShellLoadingSkeleton />;
  }

  if (!authUser && !user) {
    return <AppShellLoadingSkeleton />;
  }

  if (isAccountsRoute && !canAccessAccounts) {
    return <AppShellLoadingSkeleton />;
  }

  if (isDevRoute && !isDeveloper) {
    return <AppShellLoadingSkeleton />;
  }

  if (isReportsRoute && !canAccessReports) {
    return <AppShellLoadingSkeleton />;
  }

  if (isClassesRoute && !canAccessClasses) {
    return <AppShellLoadingSkeleton />;
  }

  if (isReviewsRoute && !canAccessReviews) {
    return <AppShellLoadingSkeleton />;
  }

  return (
    <DashboardShell student={activeStudent}>
      {children}
    </DashboardShell>
  );
}
