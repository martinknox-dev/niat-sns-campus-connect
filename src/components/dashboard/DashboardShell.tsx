'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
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
import { FormsComplianceView } from '../forms/FormsComplianceView';
import { EventsPageView } from '../views/EventsPageView';
import { OpportunitiesView } from '../views/OpportunitiesView';
import { ClubsDirectoryView } from '../views/ClubsDirectoryView';
import { ShowcaseVaultView } from '../views/ShowcaseVaultView';
import { TeamFinderView } from '../views/TeamFinderView';
import { AccountManagementView } from '../dev/AccountManagementView';
import { ClubManagementView } from '../dev/ClubManagementView';
import { SystemLogsView } from '../dev/SystemLogsView';
import { ReportsManagementView } from '../views/ReportsManagementView';
import { DigitalPassModal } from '../modals/DigitalPassModal';
import { useCampusData } from '@/hooks/useCampusData';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export const VIEW_TO_ROUTE: Record<DashboardView, string> = {
  feed: '/',
  forms: '/forms',
  events: '/events',
  opportunities: '/opportunities',
  clubs: '/clubs',
  vault: '/vault',
  teams: '/teams',
  reports: '/reports',
  'dev-accounts': '/dev/accounts',
  'dev-clubs': '/dev/clubs',
  'dev-logs': '/dev/logs',
};

interface DashboardShellProps {
  student: StudentProfile;
  initialView?: DashboardView;
  initialNotices?: Notice[];
  initialForms?: ComplianceForm[];
  initialHistory?: SubmittedFormRecord[];
  initialEventPasses?: EventPass[];
}

interface ToastNotification {
  id: string;
  message: string;
  type: 'info' | 'error' | 'success';
  isExiting?: boolean;
}

export function DashboardShell({
  student,
  initialView = 'feed',
  initialNotices = [],
  initialForms = [],
  initialHistory = [],
  initialEventPasses = [],
}: DashboardShellProps) {
  const router = useRouter();
  const [currentView, setCurrentView] = useState<DashboardView>(initialView);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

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
    if (initialView && initialView !== currentView) {
      setCurrentView(initialView);
    }
  }, [initialView]);

  // Check URL parameters on mount for redirection alerts (e.g. ?error=unauthorized&msg=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const msg = params.get('msg');
    const error = params.get('error');

    if (msg) {
      const toastId = `toast-${Date.now()}`;
      const newToast: ToastNotification = {
        id: toastId,
        message: decodeURIComponent(msg),
        type: error ? 'error' : 'info',
      };
      setToasts((prev) => [newToast, ...prev]);

      // Remove query params from browser URL without refresh
      const cleanUrl = window.location.pathname;
      window.history.replaceState({}, '', cleanUrl);

      setTimeout(() => {
        dismissToast(toastId);
      }, 5000);
    }
  }, []);

  const handleSelectView = (view: DashboardView) => {
    setCurrentView(view);
    const targetRoute = VIEW_TO_ROUTE[view] || '/';
    router.push(targetRoute);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, isExiting: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 300);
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
    updateReportStatus,
    deleteReport,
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
        .slice(0, 3)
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

  return (
    <div className="min-h-screen bg-surface">
      {/* 1. Global Top Navigation Bar */}
      <TopNavbar
        student={student}
        notifications={inAppNotifications}
        onMarkAsRead={handleMarkNotifRead}
        onMarkAllAsRead={handleMarkAllNotifsRead}
        onClearAll={handleClearAllNotifs}
      />

      {/* 2. Side Navigation Rail (w-72 width preventing badge overlap) */}
      <SidebarNav
        currentView={currentView}
        onSelectView={handleSelectView}
        pendingFormsCount={pendingFormsCount}
        eventsCount={decoratedEvents.length}
        reportsCount={reports.length}
      />

      {/* 3. Main Dynamic Canvas Area (Offset by sidebar w-72 and header h-16) */}
      <div className="pl-72">
        <main className="w-full pt-16 bg-surface min-h-screen">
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
              onToggleSaveEvent={handleToggleSaveEvent}
              onViewPass={(pass) => {
                setSelectedEventPass(pass);
                setIsDigitalPassOpen(true);
              }}
              isLoading={isLoading}
            />
          )}

          {currentView === 'opportunities' && <OpportunitiesView />}

          {currentView === 'clubs' && <ClubsDirectoryView />}

          {currentView === 'vault' && <ShowcaseVaultView />}

          {currentView === 'teams' && <TeamFinderView />}

          {currentView === 'reports' && (
            <ReportsManagementView
              student={student}
              reports={reports}
              onUpdateStatus={updateReportStatus}
              onDeleteReport={deleteReport}
              isLoading={isLoading}
            />
          )}

          {currentView === 'dev-accounts' && (
            <div className="max-w-7xl mx-auto px-6 py-8">
              <AccountManagementView />
            </div>
          )}

          {currentView === 'dev-clubs' && (
            <div className="max-w-7xl mx-auto px-6 py-8">
              <ClubManagementView />
            </div>
          )}

          {currentView === 'dev-logs' && (
            <div className="max-w-7xl mx-auto px-6 py-8">
              <SystemLogsView />
            </div>
          )}
        </main>
      </div>

      {/* 4. Global Toast Notifications Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col-reverse gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto bg-surface-container-lowest dark:bg-slate-900 text-on-surface shadow-2xl rounded-2xl p-4 overflow-hidden relative border transition-all duration-300 ${
                toast.isExiting ? 'toast-animate-out' : 'toast-animate-in'
              } ${
                toast.type === 'error'
                  ? 'border-rose-300 dark:border-rose-700/80'
                  : toast.type === 'success'
                  ? 'border-emerald-300 dark:border-emerald-700/80'
                  : 'border-primary/30 dark:border-primary/40'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {toast.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                  ) : toast.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Info className="w-4 h-4 text-primary shrink-0" />
                  )}
                  <span
                    className={`font-sans text-xs font-medium leading-snug ${
                      toast.type === 'error'
                        ? 'text-rose-950 dark:text-rose-100'
                        : toast.type === 'success'
                        ? 'text-emerald-950 dark:text-emerald-100'
                        : 'text-on-surface dark:text-white'
                    }`}
                  >
                    {toast.message}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="p-1 rounded-full hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors"
                  title="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Progress bar */}
              <div
                className={`absolute bottom-0 left-0 right-0 h-1 overflow-hidden ${
                  toast.type === 'error'
                    ? 'bg-rose-100'
                    : toast.type === 'success'
                    ? 'bg-emerald-100'
                    : 'bg-primary/10'
                }`}
              >
                <div
                  className={`h-full animate-shrink-progress ${
                    toast.type === 'error'
                      ? 'bg-rose-500'
                      : toast.type === 'success'
                      ? 'bg-emerald-500'
                      : 'bg-primary'
                  }`}
                  style={{
                    ['--toast-duration' as any]: '5500ms',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      {/* 5. Digital Entry Pass Inspection Modal */}
      <DigitalPassModal
        pass={selectedEventPass}
        isOpen={isDigitalPassOpen}
        onClose={() => setIsDigitalPassOpen(false)}
      />
    </div>
  );
}
