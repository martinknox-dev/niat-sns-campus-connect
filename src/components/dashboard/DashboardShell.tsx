'use client';

import React, { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, usePathname } from 'next/navigation';
import {
  StudentProfile,
  Notice,
  ComplianceForm,
  SubmittedFormRecord,
  EventPass,
  DashboardView,
} from '@/types';
import { TopNavbar } from '../layout/TopNavbar';
import { InAppNotification } from '../notifications/NotificationPanel';
import { SidebarNav } from '../layout/SidebarNav';
import { FeedContainer } from '../feed/FeedContainer';
import { DigitalPassModal } from '../modals/DigitalPassModal';
import { useCampusData } from '@/hooks/useCampusData';
import { initForegroundPushListener } from '@/lib/fcmClient';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { CampusDataContext, type CampusContextType } from './CampusDataContext';
import {
  FormsGridSkeleton,
  EventsGridSkeleton,
  ReportsManagementSkeleton,
  ClubsGridSkeleton,
  AccountTableSkeleton,
  ClubManagementGridSkeleton,
} from '@/components/skeletons/CampusSkeletons';

// Code-split heavy views dynamically to slash initial page bundle size
const FormsComplianceView = dynamic(
  () => import('../forms/FormsComplianceView').then((m) => m.FormsComplianceView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <FormsGridSkeleton count={4} />
      </div>
    ),
  }
);

const EventsPageView = dynamic(
  () => import('../views/EventsPageView').then((m) => m.EventsPageView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
);

const OpportunitiesView = dynamic(
  () => import('../views/OpportunitiesView').then((m) => m.OpportunitiesView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
);

const ClubsDirectoryView = dynamic(
  () => import('../views/ClubsDirectoryView').then((m) => m.ClubsDirectoryView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <ClubsGridSkeleton count={6} />
      </div>
    ),
  }
);

const ShowcaseVaultView = dynamic(
  () => import('../views/ShowcaseVaultView').then((m) => m.ShowcaseVaultView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
);

const TeamFinderView = dynamic(
  () => import('../views/TeamFinderView').then((m) => m.TeamFinderView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
);

const ResourcesView = dynamic(
  () => import('../views/ResourcesView').then((m) => m.ResourcesView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
);

const MediaHubView = dynamic(
  () => import('../views/MediaHubView').then((m) => m.MediaHubView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
);

const ReportsManagementView = dynamic(
  () => import('../views/ReportsManagementView').then((m) => m.ReportsManagementView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <ReportsManagementSkeleton />
      </div>
    ),
  }
);

const AccountManagementView = dynamic(
  () => import('../dev/AccountManagementView').then((m) => m.AccountManagementView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        <AccountTableSkeleton rows={6} />
      </div>
    ),
  }
);

const ClubManagementView = dynamic(
  () => import('../dev/ClubManagementView').then((m) => m.ClubManagementView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        <ClubManagementGridSkeleton count={6} />
      </div>
    ),
  }
);

const SystemLogsView = dynamic(
  () => import('../dev/SystemLogsView').then((m) => m.SystemLogsView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8 flex items-center justify-center min-h-[300px]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    ),
  }
);

const ClassesManagementView = dynamic(
  () => import('../views/ClassesManagementView').then((m) => m.ClassesManagementView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        <ClubManagementGridSkeleton count={4} />
      </div>
    ),
  }
);

const ReviewSubmissionsView = dynamic(
  () => import('../views/ReviewSubmissionsView').then((m) => m.ReviewSubmissionsView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
);

const AccessControlView = dynamic(
  () => import('../views/AccessControlView').then((m) => m.AccessControlView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={4} />
      </div>
    ),
  }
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

export const ROUTE_TO_VIEW: Record<string, DashboardView> = {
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
  initialView?: DashboardView;
  initialNotices?: Notice[];
  initialForms?: ComplianceForm[];
  initialHistory?: SubmittedFormRecord[];
  initialEventPasses?: EventPass[];
}

export function DashboardShell({
  children,
  student,
  initialView = 'feed',
  initialNotices = [],
  initialForms = [],
  initialHistory = [],
  initialEventPasses = [],
}: DashboardShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const routeView = ROUTE_TO_VIEW[pathname] || (pathname.startsWith('/dev') ? (ROUTE_TO_VIEW[pathname] || 'dev-accounts') : undefined);
  const [currentView, setCurrentView] = useState<DashboardView>(routeView || initialView);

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

  // Sync internal view when initialView changes
  useEffect(() => {
    if (initialView) {
      setCurrentView((prev) => (prev !== initialView ? initialView : prev));
    }
  }, [initialView]);

  // Check URL parameters on mount for redirection alerts (e.g. ?error=unauthorized&msg=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const msg = params.get('msg');
    const error = params.get('error');

    if (msg) {
      const decoded = decodeURIComponent(msg);
      if (error) {
        toast.error(decoded);
      } else {
        toast.info(decoded);
      }

      // Remove query params from browser URL without refresh
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, []);

  // Listen to foreground FCM messages
  useEffect(() => {
    const unsubscribe = initForegroundPushListener();
    return () => unsubscribe();
  }, []);

  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const handleSelectView = (view: DashboardView) => {
    setIsMobileNavOpen(false);
    setCurrentView(view);
    const targetRoute = VIEW_TO_ROUTE[view] || '/';
    router.push(targetRoute);
  };

  const {
    notices,
    forms,
    history,
    events,
    reports,
    completeForm,
    undoCompleteForm,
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
            {children ? (
              children
            ) : (
              <>
                {currentView === 'feed' && (
                  <FeedContainer
                    student={student}
                    initialNotices={activeNotices}
                    complianceForms={activeForms.filter(
                      (f) =>
                        f.status === 'pending' &&
                        (f.targetSection === 'ALL' || f.targetSection === student.section)
                    )}
                    eventPasses={decoratedEvents}
                    isLoading={isLoading}
                  />
                )}

                {currentView === 'forms' && (
                  <FormsComplianceView
                    student={student}
                    forms={activeForms}
                    completedHistory={activeHistory}
                    onCompleteForm={completeForm}
                    onUndoComplete={undoCompleteForm}
                    isLoading={isLoading}
                  />
                )}

                {currentView === 'events' && (
                  <EventsPageView
                    student={student}
                    events={decoratedEvents}
                    onAddEvent={addEvent}
                    onEditEvent={editEvent}
                    onDeleteEvent={deleteEvent}
                    onClearAllEvents={clearAllEvents}
                    onToggleSaveEvent={handleToggleSaveEvent}
                    onViewPass={handleViewPass}
                    onRegisterEvent={registerForEvent}
                    onCancelRegistration={cancelRegistration}
                    isLoading={isLoading}
                  />
                )}

                {currentView === 'opportunities' && <OpportunitiesView />}

                {currentView === 'clubs' && <ClubsDirectoryView />}

                {currentView === 'vault' && <ShowcaseVaultView />}

                {currentView === 'teams' && <TeamFinderView />}

                {currentView === 'resources' && <ResourcesView />}

                {currentView === 'media' && <MediaHubView />}

                {currentView === 'reports' && (
                  <ReportsManagementView
                    student={student}
                    reports={reports}
                    onUpdateStatus={updateReportStatus}
                    onDeleteReport={deleteReport}
                    onClearAllReports={clearAllReports}
                    isLoading={isLoading}
                  />
                )}

                {currentView === 'classes' && (
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
                    <ClassesManagementView />
                  </div>
                )}

                {currentView === 'reviews' && (
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
                    <ReviewSubmissionsView />
                  </div>
                )}

                {currentView === 'access-control' && <AccessControlView />}

                {currentView === 'dev-accounts' && (
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
                    <AccountManagementView />
                  </div>
                )}

                {currentView === 'dev-clubs' && (
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
                    <ClubManagementView />
                  </div>
                )}

                {currentView === 'dev-logs' && (
                  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
                    <SystemLogsView />
                  </div>
                )}
              </>
            )}
          </main>
        </div>

        {/* 5. Digital Entry Pass Inspection Modal */}
        <DigitalPassModal
          pass={selectedEventPass}
          isOpen={isDigitalPassOpen}
          onClose={() => setIsDigitalPassOpen(false)}
        />
      </div>
    </CampusDataContext.Provider>
  );
}
