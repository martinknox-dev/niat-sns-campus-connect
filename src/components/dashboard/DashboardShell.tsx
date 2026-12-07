'use client';

import React, { Suspense, useState, useEffect, useMemo, useRef, useTransition } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { StudentProfile, EventPass, DashboardView } from '@/types';
import { TopNavbar } from '../layout/TopNavbar';
import { InAppNotification } from '../notifications/NotificationPanel';
import { SidebarNav } from '../layout/SidebarNav';
import { RouteLoadingSkeleton } from '../skeletons/CampusSkeletons';
import { useCampusData } from '@/hooks/useCampusData';
import { initForegroundPushListener } from '@/lib/fcmClient';
import { toast } from 'sonner';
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
}: DashboardShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const routeView = ROUTE_TO_VIEW[pathname] || (pathname.startsWith('/dev') ? (ROUTE_TO_VIEW[pathname] || 'dev-accounts') : undefined);
  const [currentView, setCurrentView] = useState<DashboardView>(routeView || 'feed');

  // Sync internal view when route changes
  useEffect(() => {
    if (routeView && routeView !== currentView) {
      setCurrentView(routeView);
    }
  }, [routeView, currentView]);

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

  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [pendingView, setPendingView] = useState<DashboardView | null>(null);
  const [isRoutePending, startRouteTransition] = useTransition();
  const navOriginRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pendingView) return;
    const expectedRoute = VIEW_TO_ROUTE[pendingView];
    if (
      !isRoutePending &&
      (pathname === expectedRoute ||
        (navOriginRef.current !== null && pathname !== navOriginRef.current))
    ) {
      setPendingView(null);
      navOriginRef.current = null;
    }
  }, [pathname, pendingView, isRoutePending]);

  useEffect(() => {
    if (!pendingView) return;
    const timer = setTimeout(() => {
      setPendingView(null);
      navOriginRef.current = null;
    }, 10000);
    return () => clearTimeout(timer);
  }, [pendingView]);

  const handleSelectView = (view: DashboardView) => {
    setIsMobileNavOpen(false);
    setCurrentView(view);
    const targetRoute = VIEW_TO_ROUTE[view] || '/';
    if (targetRoute === pathname) {
      setPendingView(null);
      navOriginRef.current = null;
      return;
    }
    navOriginRef.current = pathname;
    setPendingView(view);
    startRouteTransition(() => {
      router.push(targetRoute);
    });
  };

  const showRouteSkeleton = Boolean(
    pendingView && (isRoutePending || pathname === navOriginRef.current)
  );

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

  // Decorate events with local saved status
  const decoratedEvents = events.map((e) => ({
    ...e,
    saved: savedEventIds.has(e.id),
  }));

  // Use live Supabase records as primary source without flashing mock data
  const activeNotices = notices;
  const activeForms = forms;
  const activeHistory = history;

  // Dynamic count of pending forms relevant to student's section
  const pendingFormsCount = activeForms.filter(
    (f) =>
      f.status === 'pending' &&
      (f.targetSection === 'ALL' || f.targetSection === student.section)
  ).length;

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
    const list: InAppNotification[] = [];

    // 1. Pending Forms Due
    activeForms
      .filter((f) => f.status === 'pending')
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

    // 2. Recent Notices for Student's Section
    activeNotices.slice(0, 5).forEach((n) => {
      const id = `notif-notice-${n.id}`;
      if (!clearedNotifIds.has(id)) {
        list.push({
          id,
          title: n.title,
          message: `Issued by ${n.issuerClub} for Section ${n.targetSection}.`,
          type: 'notice',
          timestamp: n.createdAt,
          isRead: readNotifIds.has(id),
          link: `/#notice-${n.id}`,
        });
      }
    });

    // 3. Upcoming Events Passes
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

    // 4. Reports (Authorities only)
    if (reports && reports.length > 0) {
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
  }, [activeForms, activeNotices, decoratedEvents, reports, readNotifIds, clearedNotifIds]);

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

        {/* 3. Main Dynamic Canvas Area (Offset by sidebar w-72 on lg+ and header h-16) */}
        <div className="lg:pl-72 min-w-0">
          <main className="w-full pt-16 bg-surface min-h-screen">
            {showRouteSkeleton && pendingView ? (
              <RouteLoadingSkeleton view={pendingView} />
            ) : (
              children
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
