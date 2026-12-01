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

  // Poll/sync pending review counts for authorities
  useEffect(() => {
    if (!canAccessReviews) return;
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
    fetchPendingCount();
  }, [canAccessReviews, supabase, currentView]);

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
  const [hasSeenOpportunities, setHasSeenOpportunities] = useState<boolean>(true);
  const [hasSeenClubs, setHasSeenClubs] = useState<boolean>(true);
  const [hasSeenVault, setHasSeenVault] = useState<boolean>(true);
  const [hasSeenTeams, setHasSeenTeams] = useState<boolean>(true);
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

    // Opportunities
    const oppSeen = localStorage.getItem('campus_seen_opportunities') === 'true';
    if (currentView === 'opportunities') {
      localStorage.setItem('campus_seen_opportunities', 'true');
      setHasSeenOpportunities(true);
    } else {
      setHasSeenOpportunities(oppSeen);
    }

    // Clubs
    const clubsSeen = localStorage.getItem('campus_seen_clubs') === 'true';
    if (currentView === 'clubs') {
      localStorage.setItem('campus_seen_clubs', 'true');
      setHasSeenClubs(true);
    } else {
      setHasSeenClubs(clubsSeen);
    }

    // Vault
    const vaultSeen = localStorage.getItem('campus_seen_vault') === 'true';
    if (currentView === 'vault') {
      localStorage.setItem('campus_seen_vault', 'true');
      setHasSeenVault(true);
    } else {
      setHasSeenVault(vaultSeen);
    }

    // Teams
    const teamsSeen = localStorage.getItem('campus_seen_teams') === 'true';
    if (currentView === 'teams') {
      localStorage.setItem('campus_seen_teams', 'true');
      setHasSeenTeams(true);
    } else {
      setHasSeenTeams(teamsSeen);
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
          {/* 1. Home / Circulars */}
          {canSeeFeed && (
            <button
              type="button"
              onMouseEnter={() => handleWarmup('feed')}
              onClick={() => onSelectView('feed')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                currentView === 'feed'
                  ? 'bg-primary text-on-primary font-semibold shadow-xs'
                  : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                <Layers className="w-5 h-5 shrink-0" />
                <span className="font-sans text-sm truncate font-medium">Home / Circulars</span>
              </div>
            </button>
          )}

          {/* 2. Events */}
          {canSeeEvents && (
            <button
              type="button"
              onMouseEnter={() => handleWarmup('events')}
              onClick={() => onSelectView('events')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                currentView === 'events'
                  ? 'bg-primary text-on-primary font-semibold shadow-xs'
                  : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                <CalendarDays className="w-5 h-5 shrink-0" />
                <span className="font-sans text-sm truncate font-medium">Events</span>
              </div>
              {unseenEventsCount > 0 && (
                <span
                  className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                    currentView === 'events'
                      ? 'bg-white text-primary'
                      : 'bg-primary/10 text-primary border border-primary/20'
                  }`}
                >
                  {unseenEventsCount} New
                </span>
              )}
            </button>
          )}

          {/* Resources Hub */}
          {canSeeResources && (
            <button
              type="button"
              onMouseEnter={() => handleWarmup('resources')}
              onClick={() => onSelectView('resources')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                currentView === 'resources'
                  ? 'bg-primary text-on-primary font-semibold shadow-xs'
                  : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                <BookOpen className="w-5 h-5 shrink-0" />
                <span className="font-sans text-sm truncate font-medium">Resources</span>
              </div>
              {!hasSeenResources && (
                <span
                  className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                    currentView === 'resources'
                      ? 'bg-white text-primary'
                      : 'bg-primary/10 text-primary border border-primary/20'
                  }`}
                >
                  New
                </span>
              )}
            </button>
          )}

          {/* Media Hub (Browse & Seasonal Drop) */}
          {canSeeMedia && (
            <button
              type="button"
              onMouseEnter={() => handleWarmup('media')}
              onClick={() => onSelectView('media')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                currentView === 'media'
                  ? 'bg-primary text-on-primary font-semibold shadow-xs'
                  : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                <Camera className="w-5 h-5 shrink-0" />
                <span className="font-sans text-sm truncate font-medium">Media Hub</span>
              </div>
              {!hasSeenMedia && (
                <span
                  className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                    currentView === 'media'
                      ? 'bg-white text-primary'
                      : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  Fest Drop
                </span>
              )}
            </button>
          )}

          {/* 3. Campus Reports */}
          {canAccessReportsView && (
            <button
              type="button"
              onMouseEnter={() => handleWarmup('reports')}
              onClick={() => onSelectView('reports')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                currentView === 'reports'
                  ? 'bg-primary text-on-primary font-semibold shadow-xs'
                  : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                <ShieldAlert className="w-5 h-5 shrink-0" />
                <span className="font-sans text-sm truncate font-medium">Campus Reports</span>
              </div>
              {unseenReportsCount > 0 && (
                <span
                  className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                    currentView === 'reports'
                      ? 'bg-white text-primary'
                      : 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                  }`}
                >
                  {unseenReportsCount} New
                </span>
              )}
            </button>
          )}

          {/* 4. Class Management */}
          {canAccessClasses && (
            <button
              type="button"
              onMouseEnter={() => handleWarmup('classes')}
              onClick={() => onSelectView('classes')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                currentView === 'classes'
                  ? 'bg-primary text-on-primary font-semibold shadow-xs'
                  : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                <GraduationCap className="w-5 h-5 shrink-0" />
                <span className="font-sans text-sm truncate font-medium">
                  {isScopedClassRep ? 'My Class' : 'Class Management'}
                </span>
              </div>
            </button>
          )}

          {/* 5. Review Submissions Hub */}
          {canAccessReviews && (
            <button
              type="button"
              onMouseEnter={() => handleWarmup('reviews')}
              onClick={() => onSelectView('reviews')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                currentView === 'reviews'
                  ? 'bg-primary text-on-primary font-semibold shadow-xs'
                  : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                <ClipboardCheck className="w-5 h-5 shrink-0" />
                <span className="font-sans text-sm truncate font-medium">Review Submissions</span>
              </div>
              {pendingReviewsCount > 0 && (
                <span
                  className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                    currentView === 'reviews'
                      ? 'bg-white text-primary'
                      : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                  }`}
                >
                  {pendingReviewsCount}
                </span>
              )}
            </button>
          )}

          {/* Account Management (Granted via Access Control to non-developers) */}
          {!isDeveloper && canAccessAccounts && (
            <button
              type="button"
              onMouseEnter={() => handleWarmup('dev-accounts')}
              onClick={() => onSelectView('dev-accounts')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                currentView === 'dev-accounts'
                  ? 'bg-primary text-on-primary font-semibold shadow-xs'
                  : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                <UserCheck className="w-5 h-5 shrink-0" />
                <span className="font-sans text-sm truncate font-medium">Account Management</span>
              </div>
            </button>
          )}

          {/* 6. Role Access Control (Faculty & Developer only) */}
          {canAccessAccessControl && (
            <button
              type="button"
              onMouseEnter={() => handleWarmup('access-control')}
              onClick={() => onSelectView('access-control')}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                currentView === 'access-control'
                  ? 'bg-primary text-on-primary font-semibold shadow-xs'
                  : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                <span className="font-sans text-sm truncate font-medium">Access Control</span>
              </div>
            </button>
          )}
        </nav>

        {/* Beta / Campus Tools Section */}
        {hasAnyBetaAccess && (
          <div className="mt-4 pt-3 border-t border-surface-container">
            <span className="px-3.5 pb-2 block font-mono text-[10px] font-bold text-primary tracking-wider uppercase">
              Beta
            </span>
            <div className="space-y-1.5">
              {/* Forms & Compliance */}
              {canSeeForms && (
                <button
                  type="button"
                  onMouseEnter={() => handleWarmup('forms')}
                  onClick={() => onSelectView('forms')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                    currentView === 'forms'
                      ? 'bg-primary text-on-primary font-semibold shadow-xs'
                      : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                    <FileCheck2 className="w-5 h-5 shrink-0" />
                    <span className="font-sans text-sm truncate font-medium">Forms &amp; Compliance</span>
                  </div>
                  {pendingFormsCount > 0 ? (
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap transition-colors ${
                        currentView === 'forms'
                          ? 'bg-white text-primary'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {pendingFormsCount} Due
                    </span>
                  ) : (
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                        currentView === 'forms'
                          ? 'bg-white text-primary'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      All Done
                    </span>
                  )}
                </button>
              )}

              {/* Opportunities */}
              {canSeeOpportunities && (
                <button
                  type="button"
                  onMouseEnter={() => handleWarmup('opportunities')}
                  onClick={() => onSelectView('opportunities')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                    currentView === 'opportunities'
                      ? 'bg-primary text-on-primary font-semibold shadow-xs'
                      : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                    <Briefcase className="w-5 h-5 shrink-0" />
                    <span className="font-sans text-sm truncate font-medium">Opportunities</span>
                  </div>
                  {!hasSeenOpportunities && (
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                        currentView === 'opportunities'
                          ? 'bg-white text-primary'
                          : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300'
                      }`}
                    >
                      4 New
                    </span>
                  )}
                </button>
              )}

              {/* Clubs Directory */}
              {canSeeClubs && (
                <button
                  type="button"
                  onMouseEnter={() => handleWarmup('clubs')}
                  onClick={() => onSelectView('clubs')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                    currentView === 'clubs'
                      ? 'bg-primary text-on-primary font-semibold shadow-xs'
                      : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                    <Users className="w-5 h-5 shrink-0" />
                    <span className="font-sans text-sm truncate font-medium">Clubs Directory</span>
                  </div>
                  {!hasSeenClubs && (
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                        currentView === 'clubs'
                          ? 'bg-white text-primary'
                          : 'bg-surface-container text-secondary'
                      }`}
                    >
                      8
                    </span>
                  )}
                </button>
              )}

              {/* Showcase & Vault */}
              {canSeeVault && (
                <button
                  type="button"
                  onMouseEnter={() => handleWarmup('vault')}
                  onClick={() => onSelectView('vault')}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                    currentView === 'vault'
                      ? 'bg-primary text-on-primary font-semibold shadow-xs'
                      : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                    <Archive className="w-5 h-5 shrink-0" />
                    <span className="font-sans text-sm truncate font-medium">Showcase &amp; Vault</span>
                  </div>
                  {!hasSeenVault && (
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                        currentView === 'vault'
                          ? 'bg-white text-primary'
                          : 'bg-surface-container text-secondary'
                      }`}
                    >
                      3
                    </span>
                  )}
                </button>
              )}

              {/* Team Finder */}
              {canSeeTeams && (
                <button
                  type="button"
                  onMouseEnter={() => handleWarmup('teams')}
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('reset-team-finder'));
                    }
                    onSelectView('teams');
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                    currentView === 'teams'
                      ? 'bg-primary text-on-primary font-semibold shadow-xs'
                      : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
                    <Compass className="w-5 h-5 shrink-0" />
                    <span className="font-sans text-sm truncate font-medium">Team Finder</span>
                  </div>
                  {!hasSeenTeams && (
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap ${
                        currentView === 'teams'
                          ? 'bg-white text-primary'
                          : 'bg-surface-container text-secondary'
                      }`}
                    >
                      2
                    </span>
                  )}
                </button>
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
              <button
                type="button"
                onMouseEnter={() => handleWarmup('dev-accounts')}
                onClick={() => onSelectView('dev-accounts')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                  currentView === 'dev-accounts'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <UserCheck className="w-5 h-5 shrink-0" />
                  <span className="font-sans text-sm truncate font-medium">Account Management</span>
                </div>
              </button>

              <button
                type="button"
                onMouseEnter={() => handleWarmup('dev-clubs')}
                onClick={() => onSelectView('dev-clubs')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                  currentView === 'dev-clubs'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <Building2 className="w-5 h-5 shrink-0" />
                  <span className="font-sans text-sm truncate font-medium">Club Management</span>
                </div>
              </button>

              <button
                type="button"
                onMouseEnter={() => handleWarmup('dev-logs')}
                onClick={() => onSelectView('dev-logs')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 ${
                  currentView === 'dev-logs'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'font-sans text-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <ScrollText className="w-5 h-5 shrink-0" />
                  <span className="font-sans text-sm truncate font-medium">System Audit Logs</span>
                </div>
              </button>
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
