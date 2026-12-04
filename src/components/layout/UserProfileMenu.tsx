'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Smartphone, Sliders, LogOut, Sparkles, UserCog } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { StudentProfile, type Section } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { UserAvatar } from '@/components/ui/user-avatar';
import { SettingsDialog, SettingsTab } from '@/components/modals/SettingsDialog';
import { fetchUserDevices } from '@/lib/deviceTracker';
import { toast } from 'sonner';

interface UserProfileMenuProps {
  student: StudentProfile;
}

export function UserProfileMenu({ student }: UserProfileMenuProps) {
  const router = useRouter();
  const { user: authProfile, authUser, refreshProfile, signOut } = useAuth();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [activeDevicesCount, setActiveDevicesCount] = useState<number>(student.activeDevicesCount ?? 1);

  const fullName =
    authProfile?.full_name ||
    (authUser?.user_metadata?.full_name as string) ||
    student.fullName;

  const rollNo =
    authProfile?.roll_no ||
    (authUser?.user_metadata?.roll_no as string) ||
    student.rollNo;

  const section =
    authProfile?.section ||
    (authUser?.user_metadata?.section as Section | undefined) ||
    student.section;

  const avatarUrl =
    authProfile?.avatar_url ||
    (authUser?.user_metadata?.avatar_url as string) ||
    student.avatarUrl ||
    null;

  const email =
    authUser?.email ||
    authProfile?.email ||
    student.email ||
    (rollNo ? `${rollNo.toLowerCase()}@snsct.org` : 'student@snsct.org');

  const userId = authProfile?.id || authUser?.id || '';

  // Fetch initial active devices count
  useEffect(() => {
    if (!userId) return;
    fetchUserDevices(userId).then((devs) => {
      if (devs && devs.length > 0) {
        setActiveDevicesCount(devs.length);
      }
    });
  }, [userId]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const requestedTab = params.get('settings');
      const googleStatus = params.get('google');
      const reason = params.get('reason');

      if (
        requestedTab === 'account' ||
        requestedTab === 'general' ||
        requestedTab === 'notifications' ||
        requestedTab === 'devices'
      ) {
        setSettingsTab(requestedTab);
        setIsSettingsOpen(true);

        if (googleStatus === 'linked') {
          toast.success('Google account linked to your campus profile!');
          refreshProfile();
          const supabase = createClient();
          logClientAction(supabase, {
            actionType: 'account.google_link',
            category: 'account',
            description: `${fullName} linked a Google account to their campus profile`,
          });
        } else if (googleStatus === 'error') {
          toast.error(
            reason && reason !== 'oauth_failed'
              ? decodeURIComponent(reason)
              : 'Could not link Google account. Make sure this Google account is not already used elsewhere.'
          );
        }

        window.history.replaceState({}, '', window.location.pathname + window.location.hash);
      }
    } catch {
      // Ignore URL query parsing errors
    }
  }, [fullName, refreshProfile]);

  const handleOpenSettings = (tab: SettingsTab) => {
    setSettingsTab(tab);
    setIsSettingsOpen(true);
  };

  const handleSignOut = async () => {
    try {
      const supabase = createClient();
      await logClientAction(supabase, {
        actionType: 'auth.logout',
        category: 'auth',
        description: `${fullName} signed out of campus portal`,
        metadata: {
          user_id: authProfile?.id,
          email,
        },
      });
    } catch {
      // Ignore logger error on logout
    }
    await signOut();
    router.push('/login');
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="User Profile Menu"
            className="relative flex items-center gap-space-sm pl-1.5 pr-2.5 py-1 cursor-pointer group outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full transition-colors hover:bg-surface-container"
          >
            <UserAvatar name={fullName} avatarUrl={avatarUrl} size="md" />
            <div className="hidden xl:flex flex-col text-left">
              <div className="flex items-center gap-space-xs whitespace-nowrap">
                <span className="font-sans text-label-md text-on-surface font-semibold">
                  {fullName}
                </span>
                {section && (
                  <span className="font-mono text-label-code-sm px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-semibold">
                    Sec {section}
                  </span>
                )}
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-on-surface-variant transition-transform duration-200 group-data-[state=open]:rotate-180 shrink-0" />
          </button>
        </DropdownMenuTrigger>

        {/* Widened to w-72 with flex items preventing wrapping */}
        <DropdownMenuContent
          align="end"
          className="w-72 bg-surface-container-lowest rounded-2xl shadow-xl p-2 text-on-surface text-body-sm space-y-1 border border-outline-variant/60"
        >
          <div className="px-3 py-2 border-b border-surface-container mb-1 flex items-center gap-2.5">
            <UserAvatar name={fullName} avatarUrl={avatarUrl} size="md" />
            <div className="min-w-0 flex-1">
              <span className="block font-semibold text-primary font-sans text-label-md truncate">
                {fullName}
              </span>
              <span className="block font-mono text-label-code-sm text-on-surface-variant truncate">
                {email}
              </span>
            </div>
          </div>

          <DropdownMenuItem
            onClick={() => router.push('/profile')}
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-surface-container transition-colors cursor-pointer text-on-surface focus:bg-surface-container whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-primary shrink-0" />
            <span className="font-medium">Student Profile &amp; Autofill</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => handleOpenSettings('account')}
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-surface-container transition-colors cursor-pointer text-on-surface focus:bg-surface-container whitespace-nowrap"
          >
            <UserCog className="w-4 h-4 text-secondary shrink-0" />
            <span className="font-medium">Account Settings</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => handleOpenSettings('devices')}
            className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-surface-container transition-colors cursor-pointer text-on-surface focus:bg-surface-container whitespace-nowrap"
          >
            <div className="flex items-center gap-2.5 shrink-0">
              <Smartphone className="w-4 h-4 text-secondary shrink-0" />
              <span className="font-medium">Linked Devices</span>
            </div>
            <span className="font-mono text-label-code-sm px-2 py-0.5 rounded-full bg-surface-container text-secondary font-semibold shrink-0">
              {activeDevicesCount} active
            </span>
          </DropdownMenuItem>

          {/* Preferences */}
          <DropdownMenuItem
            onClick={() => handleOpenSettings('general')}
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-surface-container transition-colors cursor-pointer text-on-surface focus:bg-surface-container whitespace-nowrap"
          >
            <Sliders className="w-4 h-4 text-secondary shrink-0" />
            <span className="font-medium">Preferences</span>
          </DropdownMenuItem>

          <DropdownMenuSeparator className="h-px bg-surface-container my-1" />

          <DropdownMenuItem
            onClick={handleSignOut}
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-error-container/30 text-error transition-colors cursor-pointer focus:bg-error-container/30 focus:text-error whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="font-medium">Sign Out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Unified Settings & Preferences Dialog */}
      <SettingsDialog
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        initialTab={settingsTab}
        onDevicesCountChange={(count) => setActiveDevicesCount(count)}
      />
    </>
  );
}
