import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import type { DashboardView } from '@/types';

/**
 * Skeleton for notices feed in Home/Circulars view
 */
export function NoticeFeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3.5 w-full">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={`notice-skel-${i}`}
          className="bg-surface-container-lowest rounded-2xl border border-surface-container p-5 shadow-xs space-y-4"
        >
          {/* Header row: badge, circular number, relative time */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-24 rounded-full bg-surface-container-high" />
              <Skeleton className="h-4 w-20 rounded bg-surface-container" />
            </div>
            <Skeleton className="h-4 w-16 rounded bg-surface-container" />
          </div>

          {/* Title */}
          <Skeleton className="h-6 w-3/4 max-w-md rounded-lg bg-surface-container-high" />

          {/* Author/Issuer strip */}
          <div className="flex items-center gap-2.5">
            <Skeleton className="w-8 h-8 rounded-full bg-surface-container-high shrink-0" />
            <div className="space-y-1">
              <Skeleton className="h-3.5 w-32 rounded bg-surface-container-high" />
              <Skeleton className="h-3 w-24 rounded bg-surface-container" />
            </div>
          </div>

          {/* Body preview lines */}
          <div className="space-y-2 pt-1">
            <Skeleton className="h-4 w-full rounded bg-surface-container" />
            <Skeleton className="h-4 w-5/6 rounded bg-surface-container" />
          </div>

          {/* Footer toolbar: Protocol badges & action buttons */}
          <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-6 w-20 rounded-full bg-surface-container" />
              <Skeleton className="h-6 w-16 rounded-full bg-surface-container" />
            </div>
            <Skeleton className="h-8 w-28 rounded-full bg-surface-container-high" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton for the auxiliary right utility rail (upcoming calendar + unfilled forms)
 */
export function RightRailSkeleton() {
  return (
    <div className="w-full space-y-space-lg">
      {/* Upcoming Calendar Box Skeleton */}
      <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-4 space-y-4 border border-surface-container">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="w-5 h-5 rounded bg-surface-container-high" />
            <Skeleton className="h-5 w-32 rounded-lg bg-surface-container-high" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full bg-surface-container" />
        </div>

        <div className="space-y-3">
          {[1, 2].map((k) => (
            <div
              key={`cal-skel-${k}`}
              className="p-3 bg-surface-container-low rounded-xl space-y-2 border border-outline-variant/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-3 w-20 rounded bg-surface-container-high" />
                  <Skeleton className="h-4 w-40 rounded bg-surface-container-high" />
                  <Skeleton className="h-3 w-28 rounded bg-surface-container" />
                </div>
                <Skeleton className="h-4 w-14 rounded-full bg-surface-container" />
              </div>
              <div className="pt-1 flex items-center justify-between">
                <Skeleton className="h-3 w-24 rounded bg-surface-container" />
                <Skeleton className="h-7 w-20 rounded-full bg-surface-container-high" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Unfilled Forms Box Skeleton */}
      <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-4 space-y-4 border border-surface-container">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="w-5 h-5 rounded bg-surface-container-high" />
            <Skeleton className="h-5 w-28 rounded-lg bg-surface-container-high" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full bg-surface-container" />
        </div>

        <div className="space-y-2.5">
          {[1, 2].map((k) => (
            <div
              key={`form-skel-${k}`}
              className="p-3 bg-surface-container-low rounded-xl space-y-2 border border-outline-variant/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-4 w-36 rounded bg-surface-container-high" />
                  <Skeleton className="h-3 w-24 rounded bg-surface-container" />
                </div>
                <Skeleton className="h-7 w-18 rounded-full bg-surface-container-high" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Skeleton for Forms & Compliance cards grid
 */
export function FormsGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={`form-card-skel-${i}`}
          className="bg-surface-container-lowest rounded-2xl shadow-sm p-6 border border-surface-container flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            {/* Header: badges & actions */}
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <Skeleton className="h-5 w-24 rounded-full bg-surface-container-high" />
                <Skeleton className="h-5 w-28 rounded-full bg-surface-container" />
              </div>
              <div className="flex items-center gap-1.5">
                <Skeleton className="h-5 w-20 rounded-full bg-surface-container" />
                <Skeleton className="w-7 h-7 rounded-lg bg-surface-container" />
              </div>
            </div>

            {/* Title & Issuer */}
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-4/5 rounded-lg bg-surface-container-high" />
              <Skeleton className="h-3.5 w-32 rounded bg-surface-container" />
            </div>

            {/* Description */}
            <div className="space-y-1.5 pt-1">
              <Skeleton className="h-3.5 w-full rounded bg-surface-container" />
              <Skeleton className="h-3.5 w-3/4 rounded bg-surface-container" />
            </div>

            {/* Deadline */}
            <div className="flex items-center gap-2 pt-1">
              <Skeleton className="w-4 h-4 rounded-full bg-surface-container" />
              <Skeleton className="h-3 w-40 rounded bg-surface-container" />
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="pt-3 flex items-center justify-between gap-2 border-t border-surface-container">
            <Skeleton className="h-8 w-28 rounded-full bg-surface-container-high" />
            <Skeleton className="w-8 h-8 rounded-full bg-surface-container-high" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton for Campus Events cards grid
 */
export function EventsGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={`event-card-skel-${i}`}
          className="bg-surface-container-lowest rounded-2xl border border-surface-container p-5 shadow-xs flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            {/* Header: Entry badge, slots & 3-dot */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Skeleton className="h-5 w-24 rounded-full bg-surface-container-high" />
                <Skeleton className="h-5 w-20 rounded-full bg-surface-container" />
              </div>
              <Skeleton className="w-7 h-7 rounded-lg bg-surface-container" />
            </div>

            {/* Title & Club */}
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-4/5 rounded-lg bg-surface-container-high" />
              <Skeleton className="h-3.5 w-36 rounded bg-surface-container" />
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-full rounded bg-surface-container" />
              <Skeleton className="h-3.5 w-2/3 rounded bg-surface-container" />
            </div>

            {/* Schedule & Venue Box */}
            <div className="p-3 bg-surface-container-low rounded-xl space-y-2 border border-surface-container/60">
              <div className="flex items-center gap-2">
                <Skeleton className="w-3.5 h-3.5 rounded bg-surface-container-high" />
                <Skeleton className="h-3.5 w-44 rounded bg-surface-container-high" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="w-3.5 h-3.5 rounded bg-surface-container" />
                <Skeleton className="h-3.5 w-32 rounded bg-surface-container" />
              </div>
            </div>
          </div>

          {/* Footer: pass code + view button */}
          <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2">
            <Skeleton className="h-3.5 w-24 rounded bg-surface-container" />
            <Skeleton className="h-7 w-20 rounded-full bg-surface-container-high" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton for Clubs Directory cards grid
 */
export function ClubsGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={`club-card-skel-${i}`}
          className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3">
            {/* Header: initials box & category */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <Skeleton className="w-10 h-10 rounded-xl bg-surface-container-high shrink-0" />
                <div className="space-y-1">
                  <Skeleton className="h-4 w-32 rounded bg-surface-container-high" />
                  <Skeleton className="h-3 w-16 rounded font-mono bg-surface-container" />
                </div>
              </div>
              <Skeleton className="h-5 w-20 rounded-full bg-surface-container" />
            </div>

            {/* Description */}
            <div className="space-y-1.5 pt-1">
              <Skeleton className="h-3.5 w-full rounded bg-surface-container" />
              <Skeleton className="h-3.5 w-4/5 rounded bg-surface-container" />
            </div>

            {/* Stats / Leadership */}
            <div className="p-3 rounded-xl bg-surface-container-low space-y-2 border border-surface-container/60">
              <div className="flex items-center gap-2">
                <Skeleton className="w-3.5 h-3.5 rounded-full bg-surface-container-high" />
                <Skeleton className="h-3 w-40 rounded bg-surface-container" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="w-3.5 h-3.5 rounded-full bg-surface-container-high" />
                <Skeleton className="h-3 w-36 rounded bg-surface-container" />
              </div>
            </div>
          </div>

          {/* Footer tags */}
          <div className="flex items-center gap-1.5 pt-1 flex-wrap">
            <Skeleton className="h-5 w-16 rounded-full bg-surface-container" />
            <Skeleton className="h-5 w-20 rounded-full bg-surface-container" />
            <Skeleton className="h-5 w-14 rounded-full bg-surface-container" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton for Developer Account Management table
 */
export function AccountTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="w-full divide-y divide-surface-container">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={`acc-row-skel-${i}`} className="p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Skeleton className="w-9 h-9 rounded-full bg-surface-container-high shrink-0" />
            <div className="space-y-1 min-w-0">
              <Skeleton className="h-4 w-36 rounded bg-surface-container-high" />
              <Skeleton className="h-3 w-48 rounded bg-surface-container" />
            </div>
          </div>
          <div className="hidden sm:block">
            <Skeleton className="h-4 w-24 rounded bg-surface-container" />
          </div>
          <div className="hidden md:block">
            <Skeleton className="h-5 w-14 rounded-full bg-surface-container" />
          </div>
          <Skeleton className="h-5 w-20 rounded-full bg-surface-container-high" />
          <div className="flex items-center gap-1.5">
            <Skeleton className="w-8 h-8 rounded-lg bg-surface-container" />
            <Skeleton className="w-8 h-8 rounded-lg bg-surface-container" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton for Developer Club Management cards
 */
export function ClubManagementGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={`mgmt-club-skel-${i}`}
          className="bg-surface-container-lowest rounded-2xl border border-surface-container p-5 shadow-xs space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <Skeleton className="w-10 h-10 rounded-xl bg-surface-container-high" />
              <div className="space-y-1">
                <Skeleton className="h-4 w-28 rounded bg-surface-container-high" />
                <Skeleton className="h-3 w-16 rounded bg-surface-container" />
              </div>
            </div>
            <Skeleton className="w-7 h-7 rounded-lg bg-surface-container" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-full rounded bg-surface-container" />
            <Skeleton className="h-3.5 w-2/3 rounded bg-surface-container" />
          </div>
          <div className="p-3 rounded-xl bg-surface-container-low space-y-2 border border-surface-container/60">
            <Skeleton className="h-3 w-36 rounded bg-surface-container" />
            <Skeleton className="h-3 w-28 rounded bg-surface-container" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton for Developer System Logs rows
 */
export function SystemLogsTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="w-full divide-y divide-surface-container">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={`log-row-skel-${i}`} className="p-4 flex items-start gap-3.5">
          <Skeleton className="w-8 h-8 rounded-xl bg-surface-container-high shrink-0 mt-0.5" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-24 rounded-full bg-surface-container-high" />
              <Skeleton className="h-3.5 w-32 rounded bg-surface-container" />
            </div>
            <Skeleton className="h-4 w-3/4 rounded bg-surface-container" />
            <div className="flex items-center gap-3 pt-0.5">
              <Skeleton className="h-3 w-24 rounded bg-surface-container" />
              <Skeleton className="h-3 w-16 rounded bg-surface-container" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Full layout skeleton when the app initializes / verifies credentials
 */
export function AppShellLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-surface">
      {/* Top Navbar Skeleton */}
      <header className="fixed top-0 left-0 right-0 h-16 bg-surface-container-lowest border-b border-surface-container z-40 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Skeleton className="w-8 h-8 rounded-lg bg-surface-container-high" />
          <Skeleton className="h-5 w-44 rounded-lg bg-surface-container-high" />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="w-9 h-9 rounded-full bg-surface-container" />
          <Skeleton className="w-9 h-9 rounded-full bg-surface-container" />
          <Skeleton className="h-9 w-36 rounded-full bg-surface-container-high" />
        </div>
      </header>

      {/* Sidebar Skeleton */}
      <aside className="hidden lg:block fixed left-0 top-16 bottom-0 w-72 bg-surface-container-lowest border-r border-surface-container p-3 space-y-2 z-30">
        {[1, 2, 3, 4, 5, 6].map((k) => (
          <Skeleton key={`side-skel-${k}`} className="h-10 w-full rounded-xl bg-surface-container" />
        ))}
        <div className="pt-4 border-t border-surface-container space-y-2">
          <Skeleton className="h-3 w-28 rounded bg-surface-container" />
          <Skeleton className="h-9 w-full rounded-xl bg-surface-container" />
          <Skeleton className="h-9 w-full rounded-xl bg-surface-container" />
        </div>
      </aside>

      {/* Main Content Area Skeleton */}
      <div className="lg:pl-72 pt-16 min-h-screen bg-surface">
        <main className="max-w-7xl mx-auto p-6 md:p-8 space-y-6">
          {/* Advisory banner skeleton */}
          <Skeleton className="h-12 w-full rounded-2xl bg-surface-container" />

          {/* Filter pills & search skeleton */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-28 rounded-full bg-surface-container-high" />
              <Skeleton className="h-8 w-24 rounded-full bg-surface-container" />
              <Skeleton className="h-8 w-24 rounded-full bg-surface-container" />
            </div>
            <Skeleton className="h-9 w-64 rounded-full bg-surface-container" />
          </div>

          {/* Feed + Right Rail skeleton */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8">
              <NoticeFeedSkeleton count={3} />
            </div>
            <div className="lg:col-span-4">
              <RightRailSkeleton />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

/**
 * Skeleton for the reports management dashboard
 */
export function ReportsManagementSkeleton() {
  return (
    <div className="space-y-6 w-full">
      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={`stat-${i}`} className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container space-y-2">
            <Skeleton className="h-3.5 w-20 rounded bg-surface-container" />
            <Skeleton className="h-7 w-12 rounded-lg bg-surface-container-high" />
          </div>
        ))}
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <Skeleton className="h-8 w-20 rounded-full bg-surface-container-high" />
          <Skeleton className="h-8 w-24 rounded-full bg-surface-container" />
          <Skeleton className="h-8 w-28 rounded-full bg-surface-container" />
          <Skeleton className="h-8 w-20 rounded-full bg-surface-container" />
        </div>
        <Skeleton className="h-9 w-60 rounded-xl bg-surface-container" />
      </div>

      {/* Report Cards Skeleton */}
      <div className="space-y-3.5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={`report-skel-${i}`}
            className="p-5 rounded-2xl bg-surface-container-lowest border border-surface-container space-y-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-28 rounded-full bg-surface-container-high" />
                <Skeleton className="h-5 w-24 rounded-full bg-surface-container" />
                <Skeleton className="h-5 w-16 rounded-full bg-surface-container" />
              </div>
              <Skeleton className="h-4 w-28 rounded bg-surface-container" />
            </div>

            <div className="p-3.5 rounded-xl bg-surface-container space-y-2">
              <Skeleton className="h-4 w-1/3 rounded bg-surface-container-high" />
              <Skeleton className="h-5 w-2/3 rounded-lg bg-surface-container-high" />
            </div>

            <div className="p-3 rounded-xl bg-surface-container-low space-y-1.5">
              <Skeleton className="h-3.5 w-full rounded bg-surface-container" />
              <Skeleton className="h-3.5 w-4/5 rounded bg-surface-container" />
            </div>

            <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-40 rounded bg-surface-container" />
              <div className="flex items-center gap-2">
                <Skeleton className="h-8 w-24 rounded-xl bg-surface-container" />
                <Skeleton className="h-8 w-24 rounded-xl bg-surface-container-high" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Content-area skeleton displayed immediately during client/middleware route transitions
 */
export function RouteLoadingSkeleton({ view }: { view: DashboardView }) {
  switch (view) {
    case 'feed':
      return (
        <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
          <Skeleton className="h-12 w-full rounded-2xl bg-surface-container" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8">
              <NoticeFeedSkeleton count={3} />
            </div>
            <div className="lg:col-span-4">
              <RightRailSkeleton />
            </div>
          </div>
        </div>
      );
    case 'forms':
      return (
        <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
          <FormsGridSkeleton count={4} />
        </div>
      );
    case 'clubs':
      return (
        <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
          <ClubsGridSkeleton count={6} />
        </div>
      );
    case 'classes':
    case 'dev-clubs':
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
          <ClubManagementGridSkeleton count={6} />
        </div>
      );
    case 'dev-accounts':
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
          <AccountTableSkeleton rows={6} />
        </div>
      );
    case 'dev-logs':
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
          <SystemLogsTableSkeleton rows={6} />
        </div>
      );
    case 'reports':
      return (
        <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
          <ReportsManagementSkeleton />
        </div>
      );
    case 'events':
    case 'opportunities':
    case 'vault':
    case 'teams':
    case 'resources':
    case 'media':
    case 'reviews':
    case 'access-control':
    default:
      return (
        <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
          <EventsGridSkeleton count={6} />
        </div>
      );
  }
}
