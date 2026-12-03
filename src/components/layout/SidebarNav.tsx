'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Layers,
  FileCheck2,
  CalendarDays,
  Briefcase,
  Users,
  Archive,
  Compass,
  UserCheck,
  Building2,
  ScrollText,
  ShieldAlert,
  GraduationCap,
  ClipboardCheck,
  BookOpen,
  Camera,
  ShieldCheck,
  HelpCircle,
  ChevronRight,
  LifeBuoy,
  Lightbulb,
} from 'lucide-react';
import { DashboardView } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { VIEW_TO_ROUTE } from '@/components/dashboard/DashboardShell';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { HelpSupportDialog, type HelpSupportMode } from '@/components/modals/HelpSupportDialog';
import { SidebarNavItem } from '@/components/shared/SidebarNavItem';

interface SidebarNavProps {
  currentView: DashboardView;
  onSelectView: (view: DashboardView) => void;
  pendingFormsCount: number;
  eventsCount?: number;
  reportsCount?: number;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function SidebarNav({
  currentView,
  onSelectView,
  pendingFormsCount,
  eventsCount = 0,
  reportsCount = 0,
  isMobileOpen = false,
  onCloseMobile,
}: SidebarNavProps) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const { isDeveloper, isFaculty, isClassRep, hasNonRepPermission, canAccessView } = useAuth();
  const isScopedClassRep = isClassRep && !isDeveloper && !isFaculty && !hasNonRepPermission('action.classes.manage');
  const canAccessReportsView = canAccessView('reports');
  const canAccessClasses = canAccessView('classes');
  const canAccessReviews = canAccessView('reviews');
  const canAccessAccounts = isDeveloper || canAccessView('dev-accounts');
  const canAccessAccessControl = isDeveloper || canAccessView('access-control');

  const canSeeFeed = canAccessView('feed');
  const canSeeEvents = canAccessView('events');
  const canSeeResources = canAccessView('resources');
  const canSeeMedia = canAccessView('media');
  const canSeeForms = canAccessView('forms');
  const canSeeOpportunities = canAccessView('opportunities');
  const canSeeClubs = canAccessView('clubs');
  const canSeeVault = canAccessView('vault');
  const canSeeTeams = canAccessView('teams');
  const hasAnyBetaAccess =
    canSeeForms || canSeeOpportunities || canSeeClubs || canSeeVault || canSeeTeams;

  const [pendingReviewsCount, setPendingReviewsCount] = useState<number>(0);
  const [helpDialogState, setHelpDialogState] = useState<{ open: boolean; mode: HelpSupportMode }>({
    open: false,
    mode: 'support',
  });

  // Sync pending review counts for authorities (on mount/auth + debounced realtime, not every route transition)
  useEffect(() => {
    if (!canAccessReviews) return;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    async function fetchPendingCount() {
      try {
        const [showcasesRes, oppsRes, noticesRes] = await Promise.all([
          supabase.from('campus_showcases').select('id', { count: 'exact', head: true }).eq('status', 'pending_review'),
          supabase.from('campus_opportunities').select('id', { count: 'exact', head: true }).eq('status', 'pending_review'),
          supabase.from('notices').select('id', { count: 'exact', head: true }).in('status', ['pending_faculty_review', 'pending_general_review']),
        ]);
        const total = (showcasesRes.count || 0) + (oppsRes.count || 0) + (noticesRes.count || 0);
        setPendingReviewsCount(total);
      } catch {
        // ignore
      }
    }

    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchPendingCount();
      }, 350);
    };

    fetchPendingCount();

    const channel = supabase
      .channel('realtime:sidebar_pending_reviews')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'campus_showcases' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'campus_opportunities' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notices' }, scheduleRefresh)
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [canAccessReviews, supabase]);

  const handleWarmup = (view: DashboardView) => {
    const route = VIEW_TO_ROUTE[view];
    if (route) {
      try {
        router.prefetch(route);
      } catch {}
    }
  };

  // Idle route prefetching based on dynamic role permissions
  useEffect(() => {
    const routesToPreload: string[] = [];
    if (canSeeFeed) routesToPreload.push('/');
    if (canSeeEvents) routesToPreload.push('/events');
    if (canSeeResources) routesToPreload.push('/resources');
    if (canSeeMedia) routesToPreload.push('/media');
    if (canAccessReportsView) routesToPreload.push('/reports');
    if (canAccessClasses) routesToPreload.push('/classes');
    if (canAccessReviews) routesToPreload.push('/reviews');
    if (canAccessAccessControl) routesToPreload.push('/access-control');
    if (canSeeForms) routesToPreload.push('/forms');
    if (canSeeOpportunities) routesToPreload.push('/opportunities');
    if (canSeeClubs) routesToPreload.push('/clubs');
    if (canSeeVault) routesToPreload.push('/vault');
    if (canSeeTeams) routesToPreload.push('/teams');
    if (canAccessAccounts) routesToPreload.push('/dev/accounts');
    if (isDeveloper) routesToPreload.push('/dev/clubs', '/dev/logs');

    routesToPreload.forEach((r) => {
      try {
        router.prefetch(r);
      } catch {}
    });
  }, [
    router,
    canSeeFeed,
    canSeeEvents,
    canSeeResources,
    canSeeMedia,
    canAccessReportsView,
    canAccessClasses,
    canAccessReviews,
    canAccessAccounts,
    canAccessAccessControl,
    canSeeForms,
    canSeeOpportunities,
    canSeeClubs,
    canSeeVault,
    canSeeTeams,
    isDeveloper,
  ]);

  // Track seen counts/status in localStorage
  const [unseenEventsCount, setUnseenEventsCount] = useState<number>(0);
  const [unseenReportsCount, setUnseenReportsCount] = useState<number>(0);
  const [hasSeenResources, setHasSeenResources] = useState<boolean>(true);
  const [hasSeenMedia, setHasSeenMedia] = useState<boolean>(true);

  // Initialize and sync seen states
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Events
    const storedSeenEvents = parseInt(localStorage.getItem('campus_seen_events_count') || '0', 10);
    if (currentView === 'events') {
      localStorage.setItem('campus_seen_events_count', String(eventsCount));
      setUnseenEventsCount(0);
    } else {
      const unseen = Math.max(0, eventsCount - storedSeenEvents);
      setUnseenEventsCount(unseen);
    }

    // Resources
    const resourcesSeen = localStorage.getItem('campus_seen_resources') === 'true';
    if (currentView === 'resources') {
      localStorage.setItem('campus_seen_resources', 'true');
      setHasSeenResources(true);
    } else {
      setHasSeenResources(resourcesSeen);
    }

    // Media Hub
    const mediaSeen = localStorage.getItem('campus_seen_media') === 'true';
    if (currentView === 'media') {
      localStorage.setItem('campus_seen_media', 'true');
      setHasSeenMedia(true);
    } else {
      setHasSeenMedia(mediaSeen);
    }

    // Reports (Authorities only)
    const storedSeenReports = parseInt(localStorage.getItem('campus_seen_reports_count') || '0', 10);
    if (currentView === 'reports') {
      localStorage.setItem('campus_seen_reports_count', String(reportsCount));
      setUnseenReportsCount(0);
    } else {
      const unseen = Math.max(0, reportsCount - storedSeenReports);
      setUnseenReportsCount(unseen);
    }
  }, [currentView, eventsCount, reportsCount]);

  return (
    <>
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="fixed inset-0 top-16 bg-black/45 backdrop-blur-xs z-30 lg:hidden animate-in fade-in duration-150"
        />
      )}
      <aside
        className={cn(
          'fixed left-0 top-16 bottom-0 w-72 max-w-[85vw] bg-surface-container-lowest z-40 lg:z-30 flex flex-col justify-between py-space-md shadow-[0_1px_16px_rgba(0,0,0,0.12)] lg:shadow-[0_1px_8px_rgba(0,0,0,0.02)] border-r border-surface-container transition-transform duration-200 ease-out',
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="flex flex-col px-3 overflow-y-auto custom-scrollbar-thin flex-1 pb-4">
        {/* Core Navigation */}
        <nav className="space-y-1.5">
          {canSeeFeed && (
            <SidebarNavItem
              icon={<Layers className="w-5 h-5 shrink-0" />}
              label="Home / Circulars"
              active={currentView === 'feed'}
              onMouseEnter={() => handleWarmup('feed')}
              onClick={() => onSelectView('feed')}
            />
          )}

          {canSeeEvents && (
            <SidebarNavItem
              icon={<CalendarDays className="w-5 h-5 shrink-0" />}
              label="Events"
              active={currentView === 'events'}
              onMouseEnter={() => handleWarmup('events')}
              onClick={() => onSelectView('events')}
              badge={unseenEventsCount > 0 ? `${unseenEventsCount} New` : undefined}
            />
          )}

          {canSeeResources && (
            <SidebarNavItem
              icon={<BookOpen className="w-5 h-5 shrink-0" />}
              label="Resources"
              active={currentView === 'resources'}
              onMouseEnter={() => handleWarmup('resources')}
              onClick={() => onSelectView('resources')}
              badge={!hasSeenResources ? 'New' : undefined}
              badgeClassName="text-[10px] px-2 bg-primary/10 text-primary border border-primary/20"
            />
          )}

          {canSeeMedia && (
            <SidebarNavItem
              icon={<Camera className="w-5 h-5 shrink-0" />}
              label="Media Hub"
              active={currentView === 'media'}
              onMouseEnter={() => handleWarmup('media')}
              onClick={() => onSelectView('media')}
              badge={!hasSeenMedia ? 'Fest Drop' : undefined}
              badgeClassName="text-[10px] px-2 bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300"
            />
          )}

          {canAccessReportsView && (
            <SidebarNavItem
              icon={<ShieldAlert className="w-5 h-5 shrink-0" />}
              label="Campus Reports"
              active={currentView === 'reports'}
              onMouseEnter={() => handleWarmup('reports')}
              onClick={() => onSelectView('reports')}
              badge={unseenReportsCount > 0 ? `${unseenReportsCount} New` : undefined}
              badgeClassName="bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800"
            />
          )}

          {canAccessClasses && (
            <SidebarNavItem
              icon={<GraduationCap className="w-5 h-5 shrink-0" />}
              label={isScopedClassRep ? 'My Class' : 'Class Management'}
              active={currentView === 'classes'}
              onMouseEnter={() => handleWarmup('classes')}
              onClick={() => onSelectView('classes')}
            />
          )}

          {canAccessReviews && (
            <SidebarNavItem
              icon={<ClipboardCheck className="w-5 h-5 shrink-0" />}
              label="Review Submissions"
              active={currentView === 'reviews'}
              onMouseEnter={() => handleWarmup('reviews')}
              onClick={() => onSelectView('reviews')}
              badge={pendingReviewsCount > 0 ? pendingReviewsCount : undefined}
              badgeClassName="bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
            />
          )}

          {!isDeveloper && canAccessAccounts && (
            <SidebarNavItem
              icon={<UserCheck className="w-5 h-5 shrink-0" />}
              label="Account Management"
              active={currentView === 'dev-accounts'}
              onMouseEnter={() => handleWarmup('dev-accounts')}
              onClick={() => onSelectView('dev-accounts')}
            />
          )}

          {canAccessAccessControl && (
            <SidebarNavItem
              icon={<ShieldCheck className="w-5 h-5 shrink-0" />}
              label="Access Control"
              active={currentView === 'access-control'}
              onMouseEnter={() => handleWarmup('access-control')}
              onClick={() => onSelectView('access-control')}
            />
          )}
        </nav>

        {/* Beta / Campus Tools Section */}
        {hasAnyBetaAccess && (
          <div className="mt-4 pt-3 border-t border-surface-container">
            <span className="px-3.5 pb-2 block font-mono text-[10px] font-bold text-primary tracking-wider uppercase">
              Beta
            </span>
            <div className="space-y-1.5">
              {canSeeForms && (
                <SidebarNavItem
                  icon={<FileCheck2 className="w-5 h-5 shrink-0" />}
                  label="Forms & Compliance"
                  active={currentView === 'forms'}
                  onMouseEnter={() => handleWarmup('forms')}
                  onClick={() => onSelectView('forms')}
                  badge={pendingFormsCount > 0 ? `${pendingFormsCount} Due` : 'All Done'}
                  badgeClassName={
                    pendingFormsCount > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }
                />
              )}

              {canSeeOpportunities && (
                <SidebarNavItem
                  icon={<Briefcase className="w-5 h-5 shrink-0" />}
                  label="Opportunities"
                  active={currentView === 'opportunities'}
                  onMouseEnter={() => handleWarmup('opportunities')}
                  onClick={() => onSelectView('opportunities')}
                />
              )}

              {canSeeClubs && (
                <SidebarNavItem
                  icon={<Users className="w-5 h-5 shrink-0" />}
                  label="Clubs Directory"
                  active={currentView === 'clubs'}
                  onMouseEnter={() => handleWarmup('clubs')}
                  onClick={() => onSelectView('clubs')}
                />
              )}

              {canSeeVault && (
                <SidebarNavItem
                  icon={<Archive className="w-5 h-5 shrink-0" />}
                  label="Showcase & Vault"
                  active={currentView === 'vault'}
                  onMouseEnter={() => handleWarmup('vault')}
                  onClick={() => onSelectView('vault')}
                />
              )}

              {canSeeTeams && (
                <SidebarNavItem
                  icon={<Compass className="w-5 h-5 shrink-0" />}
                  label="Team Finder"
                  active={currentView === 'teams'}
                  onMouseEnter={() => handleWarmup('teams')}
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('reset-team-finder'));
                    }
                    onSelectView('teams');
                  }}
                />
              )}
            </div>
          </div>
        )}

        {/* Developer Portal Section */}
        {isDeveloper && (
          <div className="mt-4 pt-3 border-t border-surface-container">
            <span className="px-3.5 pb-2 block font-mono text-[10px] font-bold text-primary tracking-wider uppercase">
              Developer Portal
            </span>
            <div className="space-y-1">
              <SidebarNavItem
                icon={<UserCheck className="w-5 h-5 shrink-0" />}
                label="Account Management"
                active={currentView === 'dev-accounts'}
                onMouseEnter={() => handleWarmup('dev-accounts')}
                onClick={() => onSelectView('dev-accounts')}
              />
              <SidebarNavItem
                icon={<Building2 className="w-5 h-5 shrink-0" />}
                label="Club Management"
                active={currentView === 'dev-clubs'}
                onMouseEnter={() => handleWarmup('dev-clubs')}
                onClick={() => onSelectView('dev-clubs')}
              />
              <SidebarNavItem
                icon={<ScrollText className="w-5 h-5 shrink-0" />}
                label="System Audit Logs"
                active={currentView === 'dev-logs'}
                onMouseEnter={() => handleWarmup('dev-logs')}
                onClick={() => onSelectView('dev-logs')}
              />
            </div>
          </div>
        )}

        <div className="my-space-md px-2">
          <div className="h-px bg-surface-container-high" />
        </div>
      </div>

      {/* Pinned Bottom Help & Support Menu */}
      <div className="px-3 pt-2.5 border-t border-surface-container bg-surface-container-lowest shrink-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex items-center gap-3 min-w-0">
                <HelpCircle className="w-5 h-5 shrink-0 text-primary" />
                <span className="font-sans text-sm truncate font-medium">Help and Support</span>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0 text-on-surface-variant" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            sideOffset={8}
            className="w-64 rounded-2xl p-1.5 border border-outline-variant/60 bg-surface-container-lowest shadow-xl"
          >
            <DropdownMenuItem
              onClick={() => {
                onCloseMobile?.();
                setHelpDialogState({ open: true, mode: 'support' });
              }}
              className="rounded-xl px-3 py-2.5 cursor-pointer flex items-start gap-2.5 focus:bg-surface-container"
            >
              <LifeBuoy className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-on-surface">Contact Support</div>
                <div className="text-[11px] text-on-surface-variant leading-snug">
                  Send a help message or club inquiry
                </div>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                onCloseMobile?.();
                setHelpDialogState({ open: true, mode: 'suggestion' });
              }}
              className="rounded-xl px-3 py-2.5 cursor-pointer flex items-start gap-2.5 focus:bg-surface-container mt-0.5"
            >
              <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-on-surface">Suggestion Box</div>
                <div className="text-[11px] text-on-surface-variant leading-snug">
                  Share ideas for clubs or campus
                </div>
              </div>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

        <HelpSupportDialog
          open={helpDialogState.open}
          mode={helpDialogState.mode}
          onOpenChange={(open) => setHelpDialogState((prev) => ({ ...prev, open }))}
        />
      </aside>
    </>
  );
}
