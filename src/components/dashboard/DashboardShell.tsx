'use client';

import React, { Suspense, useState, useEffect, useMemo, useRef, useTransition } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { StudentProfile, EventPass, DashboardView } from '@/types';
import { TopNavbar } from '../layout/TopNavbar';
import { InAppNotification } from '../notifications/NotificationPanel';
import { SidebarNav } from '../layout/SidebarNav';
import { CampusSpotlightLoader } from '../feedback/CampusSpotlightLoader';
import { useSpotlightHold } from '@/hooks/useSpotlightHold';
import { useIsAnyPageBusy } from '@/hooks/useTrackPageBusy';
import { isRouteWarmed, markRouteWarmed } from '@/lib/loadingSpotlight';
import { useCampusData } from '@/hooks/useCampusData';
import {
  initForegroundPushListener,
  syncPushSubscriptionIfGranted,
  subscribeToPushNotifications,
  readLocalPushPreferences,
  isFcmConfigured,
} from '@/lib/fcmClient';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { cn, matchesTargetAudience } from '@/lib/utils';
import { CampusDataContext, type CampusContextType } from './CampusDataContext';

const DigitalPassModal = dynamic(
  () => import('../modals/DigitalPassModal').then((m) => m.DigitalPassModal),
  { ssr: false }
);

export const VIEW_TO_ROUTE: Record<DashboardView, string> = {
  feed: '/',
  forms: '/forms',
  events: '/events',
  opportunities: '/opportunities',
  clubs: '/clubs',
  vault: '/vault',
  teams: '/teams',
  resources: '/resources',
  media: '/media',
  reports: '/reports',
  classes: '/classes',
  reviews: '/reviews',
  'access-control': '/access-control',
  'dev-accounts': '/dev/accounts',
  'dev-clubs': '/dev/clubs',
  'dev-logs': '/dev/logs',
};

const ROUTE_TO_VIEW: Record<string, DashboardView> = {
  '/': 'feed',
  '/forms': 'forms',
  '/events': 'events',
  '/opportunities': 'opportunities',
  '/clubs': 'clubs',
  '/vault': 'vault',
  '/teams': 'teams',
  '/resources': 'resources',
  '/media': 'media',
  '/reports': 'reports',
  '/classes': 'classes',
  '/reviews': 'reviews',
  '/access-control': 'access-control',
  '/dev/accounts': 'dev-accounts',
  '/dev/clubs': 'dev-clubs',
  '/dev/logs': 'dev-logs',
};

interface DashboardShellProps {
  children?: React.ReactNode;
  student: StudentProfile;
  onInitialDataReady?: () => void;
}

function SearchParamsToastListener() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const lastHandledRef = useRef<string | null>(null);

  useEffect(() => {
    const msg = searchParams.get('msg');
    const error = searchParams.get('error');
    if (!msg) return;

    const key = `${error || ''}:${msg}`;
    if (lastHandledRef.current === key) return;
    lastHandledRef.current = key;

    if (error) {
      toast.error(msg);
    } else {
      toast.info(msg);
    }

    router.replace(pathname || '/', { scroll: false });
  }, [searchParams, pathname, router]);

  return null;
}

export function DashboardShell({
  children,
  student,
  onInitialDataReady,
}: DashboardShellProps) {
  const { isDeveloper, isFaculty } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const routeView = ROUTE_TO_VIEW[pathname] || (pathname.startsWith('/dev') ? (ROUTE_TO_VIEW[pathname] || 'dev-accounts') : undefined);

  const [selectedEventPass, setSelectedEventPass] = useState<EventPass | null>(null);
  const [isDigitalPassOpen, setIsDigitalPassOpen] = useState(false);

  // User-saved event IDs persisted in localStorage
  const [savedEventIds, setSavedEventIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const stored = localStorage.getItem('campus_saved_events');
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  const handleToggleSaveEvent = (eventId: string) => {
    setSavedEventIds((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      if (typeof window !== 'undefined') {
        localStorage.setItem('campus_saved_events', JSON.stringify(Array.from(next)));
      }
      return next;
    });
  };

  // Listen to foreground FCM messages
  useEffect(() => {
    const unsubscribe = initForegroundPushListener();
    return () => unsubscribe();
  }, []);

  // Automatically sync browser push token & preferences when permission is already granted
  useEffect(() => {
    if (!student.id) return;
    void syncPushSubscriptionIfGranted(student.id);
  }, [student.id]);

  // Top permission dialog when browser notification permission is still undecided ('default')
  const [showPushPromptDialog, setShowPushPromptDialog] = useState(false);
  const [neverAskPushAgain, setNeverAskPushAgain] = useState(false);
  const [isEnablingPromptPush, setIsEnablingPromptPush] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !student.id) return;
    if (!('Notification' in window) || !isFcmConfigured()) return;
    const neverAsk = localStorage.getItem('campus_push_never_ask') === 'true';
    const closedThisSession =
      sessionStorage.getItem('campus_push_prompt_session_closed') === 'true';
    if (Notification.permission === 'default' && !neverAsk && !closedThisSession) {
      setShowPushPromptDialog(true);
    } else {
      setShowPushPromptDialog(false);
    }
  }, [student.id]);

  const handleConfirmPushPrompt = async () => {
    setIsEnablingPromptPush(true);
    try {
      const res = await subscribeToPushNotifications(student.id);
      if (res.success) {
        toast.success('Notifications enabled for this device.');
        setShowPushPromptDialog(false);
      } else if (Notification.permission === 'denied') {
        toast.error('Notifications were blocked in browser settings.');
        setShowPushPromptDialog(false);
      } else {
        toast.error(res.error || 'Could not enable notifications.');
      }
    } finally {
      setIsEnablingPromptPush(false);
    }
  };

  const handleDeclinePushPrompt = () => {
    if (typeof window !== 'undefined') {
      if (neverAskPushAgain) {
        localStorage.setItem('campus_push_never_ask', 'true');
      } else {
        sessionStorage.setItem('campus_push_prompt_session_closed', 'true');
      }
    }
    setShowPushPromptDialog(false);
  };

  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [pendingView, setPendingView] = useState<DashboardView | null>(null);
  const [isRoutePending, startRouteTransition] = useTransition();
  const navOriginRef = useRef<string | null>(null);
  const transitionStartedRef = useRef(false);
  const [routeNeedsSpotlight, setRouteNeedsSpotlight] = useState(false);

  // Derive active sidebar highlight directly from pending click or settled route to prevent snap-back glitches
  const currentView: DashboardView = pendingView ?? routeView ?? 'feed';

  // Mark initial/settled routes as warmed so subsequent switches stay instant
  useEffect(() => {
    if (pathname && !pendingView) {
      markRouteWarmed(pathname);
    }
  }, [pathname, pendingView]);

  useEffect(() => {
    if (isRoutePending) {
      transitionStartedRef.current = true;
    }
  }, [isRoutePending]);

  useEffect(() => {
    if (!pendingView) return;
    const expectedRoute = VIEW_TO_ROUTE[pendingView];
    const landedOnTarget = pathname === expectedRoute;
    const transitionedElsewhere =
      !isRoutePending && navOriginRef.current !== null && pathname !== navOriginRef.current;
    const transitionSettled = !isRoutePending && transitionStartedRef.current;

    if (landedOnTarget || transitionedElsewhere || transitionSettled) {
      if (pathname) {
        markRouteWarmed(pathname);
      }
      setPendingView(null);
      navOriginRef.current = null;
      transitionStartedRef.current = false;
    }
  }, [pathname, pendingView, isRoutePending]);

  useEffect(() => {
    if (!pendingView) return;
    const timer = setTimeout(() => {
      setPendingView(null);
      navOriginRef.current = null;
      transitionStartedRef.current = false;
    }, 10000);
    return () => clearTimeout(timer);
  }, [pendingView]);

  const [routeContentSettled, setRouteContentSettled] = useState(true);

  const handleSelectView = (view: DashboardView) => {
    setIsMobileNavOpen(false);
    const targetRoute = VIEW_TO_ROUTE[view] || '/';
    if (targetRoute === pathname) {
      setPendingView(null);
      setRouteNeedsSpotlight(false);
      setRouteContentSettled(true);
      navOriginRef.current = null;
      transitionStartedRef.current = false;
      return;
    }
    const isFirstVisit = !isRouteWarmed(targetRoute);
    setRouteNeedsSpotlight(isFirstVisit);
    setRouteContentSettled(!isFirstVisit);
    navOriginRef.current = pathname;
    transitionStartedRef.current = false;
    setPendingView(view);
    startRouteTransition(() => {
      router.push(targetRoute);
    });
  };

  const isRouteNavigating = Boolean(
    pendingView && (isRoutePending || pathname === navOriginRef.current)
  );
  const isPageSkeletonBusy = useIsAnyPageBusy(routeNeedsSpotlight && !routeContentSettled);

  useEffect(() => {
    if (routeNeedsSpotlight && !routeContentSettled && !isRouteNavigating && !isPageSkeletonBusy) {
      setRouteContentSettled(true);
    }
  }, [routeNeedsSpotlight, routeContentSettled, isRouteNavigating, isPageSkeletonBusy]);

  const routeSpotlight = useSpotlightHold({
    active: routeNeedsSpotlight && !routeContentSettled,
    allowHold: routeNeedsSpotlight,
  });

  useEffect(() => {
    if (routeContentSettled && !routeSpotlight.isVisible && routeNeedsSpotlight) {
      setRouteNeedsSpotlight(false);
    }
  }, [routeContentSettled, routeSpotlight.isVisible, routeNeedsSpotlight]);

  const {
    notices,
    forms,
    history,
    events,
    reports,
    completeForm,
    undoCompleteForm,
    upsertForm,
    removeForm,
    refresh: refreshCampusData,
    addEvent,
    editEvent,
    deleteEvent,
    clearAllEvents,
    registerForEvent,
    cancelRegistration,
    updateReportStatus,
    deleteReport,
    clearAllReports,
    isLoading,
  } = useCampusData(student);

  const notifiedReadyRef = useRef(false);
  useEffect(() => {
    if (!isLoading && !notifiedReadyRef.current) {
      notifiedReadyRef.current = true;
      onInitialDataReady?.();
    }
  }, [isLoading, onInitialDataReady]);

  // Decorate events with local saved status
  const decoratedEvents = events.map((e) => ({
    ...e,
    saved: savedEventIds.has(e.id),
  }));

  // Use live Supabase records as primary source without flashing mock data
  const activeNotices = notices;
  const activeForms = forms;
  const activeHistory = history;

  // Dynamic count of pending forms relevant to student's class/section
  const pendingFormsCount = activeForms.filter(
    (f) =>
      f.status === 'pending' &&
      (isDeveloper ||
        isFaculty ||
        matchesTargetAudience({
          targetSection: f.targetSection,
          targetClassIds: f.targetClassIds,
          userSection: student.section,
          userClassId: student.classId,
        }))
  ).length;

  // Sync in-app notification panel cleanly whenever category toggles change
  const [notifPrefsVersion, setNotifPrefsVersion] = useState(0);
  useEffect(() => {
    const onPrefsChange = () => setNotifPrefsVersion((v) => v + 1);
    window.addEventListener('campus-notification-prefs-changed', onPrefsChange);
    window.addEventListener('storage', onPrefsChange);
    return () => {
      window.removeEventListener('campus-notification-prefs-changed', onPrefsChange);
      window.removeEventListener('storage', onPrefsChange);
    };
  }, []);

  // Read and cleared in-app notifications persisted in localStorage
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const stored = localStorage.getItem('campus_read_notifications');
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  const [clearedNotifIds, setClearedNotifIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const stored = localStorage.getItem('campus_cleared_notifications');
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  const inAppNotifications: InAppNotification[] = useMemo(() => {
    void notifPrefsVersion;
    const prefs = readLocalPushPreferences();
    const list: InAppNotification[] = [];

    // 1. Pending Forms Due
    if (prefs.forms) {
      activeForms
        .filter(
          (f) =>
            f.status === 'pending' &&
            (isDeveloper ||
              isFaculty ||
              matchesTargetAudience({
                targetSection: f.targetSection,
                targetClassIds: f.targetClassIds,
                userSection: student.section,
                userClassId: student.classId,
              }))
        )
        .slice(0, 4)
        .forEach((f) => {
          const id = `notif-form-${f.id}`;
          if (!clearedNotifIds.has(id)) {
            list.push({
              id,
              title: `Form Due: ${f.title}`,
              message: `Mandatory submission required before ${f.deadline}.`,
              type: 'form',
              timestamp: f.urgencyText || 'Due soon',
              isRead: readNotifIds.has(id),
              link: `/forms#form-${f.id}`,
            });
          }
        });
    }

    // 2. Recent Notices for Student's Class/Section
    if (prefs.notices) {
      activeNotices
        .filter(
          (n) =>
            isDeveloper ||
            isFaculty ||
            matchesTargetAudience({
              targetSection: n.targetSection,
              targetClassIds: n.targetClassIds,
              userSection: student.section,
              userClassId: student.classId,
            })
        )
        .slice(0, 5)
        .forEach((n) => {
          const id = `notif-notice-${n.id}`;
          if (!clearedNotifIds.has(id)) {
            const audienceLabel =
              n.targetClassIds && n.targetClassIds.length > 0
                ? `${n.targetClassIds.length} targeted ${n.targetClassIds.length === 1 ? 'class' : 'classes'}`
                : n.targetSection === 'ALL'
                  ? 'All Sections'
                  : `Section ${n.targetSection}`;
            list.push({
              id,
              title: n.title,
              message: `Issued by ${n.issuerClub} for ${audienceLabel}.`,
              type: 'notice',
              timestamp: n.createdAt,
              isRead: readNotifIds.has(id),
              link: `/#notice-${n.id}`,
            });
          }
        });
    }

    // 3. Upcoming Events Passes
    if (prefs.events) {
      decoratedEvents.slice(0, 3).forEach((e) => {
        const id = `notif-event-${e.id}`;
        if (!clearedNotifIds.has(id)) {
          list.push({
            id,
            title: `Event Pass: ${e.title}`,
            message: `${e.club} • ${e.venue} • ${e.time}`,
            type: 'event',
            timestamp: e.time,
            isRead: readNotifIds.has(id),
            link: `/events#event-${e.id}`,
          });
        }
      });
    }

    // 4. Reports (Authorities only)
    if (prefs.reports && reports && reports.length > 0) {
      reports
        .filter((r) => r.status === 'pending')
        .slice(0, 10)
        .forEach((r) => {
          const id = `notif-report-${r.id}`;
          if (!clearedNotifIds.has(id)) {
            list.push({
              id,
              title: `Report Alert: ${r.targetTitle}`,
              message: `Reported by ${r.reporterName} (${r.reason})`,
              type: 'report',
              timestamp: 'Pending review',
              isRead: readNotifIds.has(id),
              link: '/reports',
            });
          }
        });
    }

    return list;
  }, [
    activeForms,
    activeNotices,
    decoratedEvents,
    reports,
    readNotifIds,
    clearedNotifIds,
    notifPrefsVersion,
    isDeveloper,
    isFaculty,
    student.section,
    student.classId,
  ]);

  const handleMarkNotifRead = (id: string) => {
    setReadNotifIds((prev) => {
      const next = new Set(prev).add(id);
      if (typeof window !== 'undefined') {
        localStorage.setItem('campus_read_notifications', JSON.stringify(Array.from(next)));
      }
      return next;
    });
  };

  const handleMarkAllNotifsRead = () => {
    const allIds = inAppNotifications.map((n) => n.id);
    setReadNotifIds((prev) => {
      const next = new Set([...Array.from(prev), ...allIds]);
      if (typeof window !== 'undefined') {
        localStorage.setItem('campus_read_notifications', JSON.stringify(Array.from(next)));
      }
      return next;
    });
  };

  const handleClearAllNotifs = () => {
    const allIds = inAppNotifications.map((n) => n.id);
    setClearedNotifIds((prev) => {
      const next = new Set([...Array.from(prev), ...allIds]);
      if (typeof window !== 'undefined') {
        localStorage.setItem('campus_cleared_notifications', JSON.stringify(Array.from(next)));
      }
      return next;
    });
  };

  const handleViewPass = (pass: EventPass) => {
    setSelectedEventPass(pass);
    setIsDigitalPassOpen(true);
  };

  const campusContextValue: CampusContextType = useMemo(
    () => ({
      student,
      notices,
      forms,
      history,
      events,
      reports,
      activeNotices,
      activeForms,
      activeHistory,
      decoratedEvents,
      pendingFormsCount,
      completeForm,
      undoCompleteForm,
      upsertForm,
      removeForm,
      refreshCampusData,
      addEvent,
      editEvent,
      deleteEvent,
      clearAllEvents,
      registerForEvent,
      cancelRegistration,
      updateReportStatus,
      deleteReport,
      clearAllReports,
      savedEventIds,
      handleToggleSaveEvent,
      handleViewPass,
      isLoading,
    }),
    [
      student,
      notices,
      forms,
      history,
      events,
      reports,
      activeNotices,
      activeForms,
      activeHistory,
      decoratedEvents,
      pendingFormsCount,
      completeForm,
      undoCompleteForm,
      upsertForm,
      removeForm,
      refreshCampusData,
      addEvent,
      editEvent,
      deleteEvent,
      clearAllEvents,
      registerForEvent,
      cancelRegistration,
      updateReportStatus,
      deleteReport,
      clearAllReports,
      savedEventIds,
      isLoading,
    ]
  );

  return (
    <CampusDataContext.Provider value={campusContextValue}>
      <div className="min-h-screen bg-surface overflow-x-clip">
        <Suspense fallback={null}>
          <SearchParamsToastListener />
        </Suspense>
        {/* 1. Global Top Navigation Bar */}
        <TopNavbar
          student={student}
          notifications={inAppNotifications}
          onMarkAsRead={handleMarkNotifRead}
          onMarkAllAsRead={handleMarkAllNotifsRead}
          onClearAll={handleClearAllNotifs}
          isMobileNavOpen={isMobileNavOpen}
          onToggleMobileNav={() => setIsMobileNavOpen((prev) => !prev)}
        />

        {/* 2. Side Navigation Rail (Slide-over drawer on mobile, fixed rail on desktop) */}
        <SidebarNav
          currentView={currentView}
          onSelectView={handleSelectView}
          pendingFormsCount={pendingFormsCount}
          eventsCount={decoratedEvents.length}
          reportsCount={reports.length}
          isMobileOpen={isMobileNavOpen}
          onCloseMobile={() => setIsMobileNavOpen(false)}
        />

        {showPushPromptDialog && (
          <div
            role="dialog"
            aria-labelledby="push-prompt-title"
            aria-describedby="push-prompt-description"
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-xl border border-outline-variant bg-surface-container-lowest p-4 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center text-on-surface shrink-0 mt-0.5">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h2
                  id="push-prompt-title"
                  className="text-sm font-semibold text-on-surface"
                >
                  Don&apos;t miss campus updates
                </h2>
                <p
                  id="push-prompt-description"
                  className="text-xs text-on-surface-variant leading-relaxed"
                >
                  Allow notifications for circulars, form deadlines, events, and team messages.
                </p>
              </div>
            </div>

            <div className="mt-3.5 pt-3 border-t border-outline-variant/50 flex items-center justify-between gap-3 flex-wrap">
              <Label
                htmlFor="push-prompt-never-again"
                className="flex items-center gap-2 text-xs text-on-surface-variant font-normal cursor-pointer select-none"
              >
                <Checkbox
                  id="push-prompt-never-again"
                  checked={neverAskPushAgain}
                  onCheckedChange={(checked) => setNeverAskPushAgain(checked === true)}
                />
                <span>Never show again</span>
              </Label>

              <div className="flex items-center gap-2 ml-auto">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleDeclinePushPrompt}
                  disabled={isEnablingPromptPush}
                  className="h-8 px-3 text-xs font-medium"
                >
                  No thanks
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleConfirmPushPrompt}
                  disabled={isEnablingPromptPush}
                  className="h-8 px-4 text-xs font-medium"
                >
                  {isEnablingPromptPush ? 'Enabling...' : 'OK'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* 3. Main Dynamic Canvas Area (Offset by sidebar w-72 on lg+ and header h-16) */}
        <div className="lg:pl-72 min-w-0">
          <main className="w-full pt-16 bg-surface min-h-screen relative">
            {children}
            {routeSpotlight.shouldRender && (
              <div
                aria-hidden={!routeSpotlight.isVisible}
                className={cn(
                  'fixed inset-0 top-16 lg:left-72 z-20 bg-surface transition-all duration-300 ease-out',
                  routeSpotlight.isVisible
                    ? 'opacity-100 scale-100'
                    : 'opacity-0 scale-[0.985] pointer-events-none'
                )}
              >
                <CampusSpotlightLoader
                  mode="content"
                  item={routeSpotlight.item}
                  showQuote={routeSpotlight.showQuote}
                  isPaused={routeSpotlight.isPaused}
                  hoverToPause={routeSpotlight.hoverToPause}
                  durationMs={routeSpotlight.durationMs}
                  cycleKey={routeSpotlight.cycleKey}
                  onHoverChange={routeSpotlight.setHoverPaused}
                  statusText={
                    routeSpotlight.isUnderlyingBusy ? 'Opening page...' : 'Page ready'
                  }
                  canContinue={routeSpotlight.canContinue}
                  onContinue={routeSpotlight.dismissNow}
                />
              </div>
            )}
          </main>
        </div>

        {/* 5. Digital Entry Pass Inspection Modal (lazy-loaded) */}
        {isDigitalPassOpen && (
          <DigitalPassModal
            pass={selectedEventPass}
            isOpen={isDigitalPassOpen}
            onClose={() => setIsDigitalPassOpen(false)}
          />
        )}
      </div>
    </CampusDataContext.Provider>
  );
}
