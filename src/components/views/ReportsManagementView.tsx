'use client';

import React from 'react';
import { CheckCircle2, ShieldAlert, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SortDropdown } from '@/components/ui/sort-dropdown';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { FilterToolbar } from '@/components/shared/FilterToolbar';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { EmptyState } from '@/components/shared/EmptyState';
import { ReportsManagementSkeleton } from '@/components/skeletons/CampusSkeletons';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import {
  REPORT_SORT_OPTIONS,
  type ReportSortOption,
  type ReportsManagementViewProps,
} from '@/features/reports/types';
import { useReportsManagement } from '@/features/reports/hooks/useReportsManagement';
import { ReportCard } from '@/features/reports/components/ReportCard';
import { ResolveReportDialog } from '@/features/reports/components/ResolveReportDialog';

export type { ReportSortOption, ReportsManagementViewProps };

export function ReportsManagementView({
  reports = [],
  onUpdateStatus,
  onDeleteReport,
  onClearAllReports,
  isLoading = false,
}: ReportsManagementViewProps) {
  const {
    isDeveloper,
    canManageReportsAction,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    statusFilter,
    setStatusFilter,
    typeFilter,
    setTypeFilter,
    typeOptions,
    clubFilter,
    setClubFilter,
    clubOptions,
    messagePostMap,
    counts,
    filteredReports,
    resolvingReport,
    setResolvingReport,
    resolutionNotes,
    setResolutionNotes,
    isResolveSubmitting,
    deletingReport,
    setDeletingReport,
    isDeleteSubmitting,
    isDeleteAllOpen,
    setIsDeleteAllOpen,
    isDeleteAllSubmitting,
    actionLoadingId,
    handleSetStatus,
    handleOpenResolve,
    handleConfirmResolve,
    handleConfirmDelete,
    handleConfirmDeleteAll,
  } = useReportsManagement({
    reports,
    onUpdateStatus,
    onDeleteReport,
    onClearAllReports,
  });

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      <PageHeaderCard
        variant="inline"
        icon={<ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
        title="Campus Reports & Resolution Hub"
        description="Review student feedback, investigate anomalies, and resolve content or compliance issues."
        actions={
          isDeveloper &&
          reports.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsDeleteAllOpen(true)}
              className="rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800 text-xs font-semibold gap-1.5 shadow-xs"
              title="Purge all campus reports (Developer Only)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All</span>
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs space-y-1">
          <span className="font-sans text-xs text-on-surface-variant font-medium">
            Total Reports Filed
          </span>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-2xl font-bold text-primary">
              {counts.total}
            </span>
            <span className="font-mono text-[11px] text-secondary">All time</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/40 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <span className="font-sans text-xs text-amber-900 dark:text-amber-200 font-semibold">
              Pending Review
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-2xl font-bold text-amber-900 dark:text-amber-200">
              {counts.pending}
            </span>
            <span className="font-mono text-[11px] text-amber-800 dark:text-amber-300">
              Requires attention
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-800/40 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-500" />
            <span className="font-sans text-xs text-sky-900 dark:text-sky-200 font-semibold">
              Investigating
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-2xl font-bold text-sky-900 dark:text-sky-200">
              {counts.investigating}
            </span>
            <span className="font-mono text-[11px] text-sky-800 dark:text-sky-300">
              In progress
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/40 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="font-sans text-xs text-emerald-900 dark:text-emerald-200 font-semibold">
              Resolved &amp; Closed
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-2xl font-bold text-emerald-900 dark:text-emerald-200">
              {counts.resolved}
            </span>
            <span className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300">
              Addressed
            </span>
          </div>
        </div>
      </div>

      <FilterToolbar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search reports or roll no..."
        searchMaxWidthClass="sm:w-64"
        className="pt-2"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(
            [
              { key: 'all', label: 'All', count: counts.total },
              { key: 'pending', label: 'Pending', count: counts.pending },
              { key: 'investigating', label: 'Investigating', count: counts.investigating },
              { key: 'resolved', label: 'Resolved', count: counts.resolved },
              { key: 'dismissed', label: 'Dismissed', count: counts.dismissed },
            ] as const
          ).map((tab) => {
            const isSelected = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3.5 py-1.5 rounded-full font-sans text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.2 rounded-full ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-surface-container-high text-secondary'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {typeOptions.length > 1 && (
            <div className="flex items-center gap-1 flex-wrap bg-surface-container-low p-1 rounded-xl border border-surface-container shrink-0">
              {[{ value: 'all', label: 'All Items' }, ...typeOptions].map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTypeFilter(t.value)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-sans font-medium transition-colors ${
                    typeFilter === t.value
                      ? 'bg-surface-container-lowest text-primary font-semibold shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          <FacetSelect
            label="Club"
            value={clubFilter}
            onChange={setClubFilter}
            options={clubOptions}
            allLabel="All Clubs"
          />

          <SortDropdown
            options={REPORT_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
      </FilterToolbar>

      {isLoading ? (
        <ReportsManagementSkeleton />
      ) : filteredReports.length === 0 ? (
        <EmptyState
          icon={
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          }
          title={
            statusFilter === 'pending'
              ? 'All caught up! Zero pending reports.'
              : 'No matching campus reports found.'
          }
          description={
            searchTerm || statusFilter !== 'all' || typeFilter !== 'all' || clubFilter !== 'all'
              ? 'Try resetting the active filters or search terms.'
              : 'All student concerns have been addressed or resolved by authorities.'
          }
          action={
            (searchTerm || statusFilter !== 'all' || typeFilter !== 'all' || clubFilter !== 'all') && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('all');
                  setTypeFilter('all');
                  setClubFilter('all');
                }}
                className="rounded-xl text-primary text-xs font-semibold"
              >
                Reset Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredReports.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              messagePostMap={messagePostMap}
              isActionLoading={actionLoadingId === report.id}
              canManageReportsAction={canManageReportsAction}
              isDeveloper={isDeveloper}
              onSetStatus={handleSetStatus}
              onOpenResolve={handleOpenResolve}
              onDelete={setDeletingReport}
            />
          ))}
        </div>
      )}

      <ResolveReportDialog
        resolvingReport={resolvingReport}
        resolutionNotes={resolutionNotes}
        onResolutionNotesChange={setResolutionNotes}
        isSubmitting={isResolveSubmitting}
        onClose={() => {
          setResolvingReport(null);
          setResolutionNotes('');
        }}
        onSubmit={handleConfirmResolve}
      />

      <ConfirmDeleteDialog
        isOpen={Boolean(deletingReport)}
        onClose={() => setDeletingReport(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Report Record"
        confirmLabel="Delete Permanently"
        isLoading={isDeleteSubmitting}
        description={
          deletingReport ? (
            <div className="space-y-2">
              <p>Are you sure you want to delete this report? This cannot be undone.</p>
              <div className="p-3 rounded-xl bg-surface-container text-xs space-y-1">
                <p className="font-semibold text-primary">{deletingReport.targetTitle}</p>
                <p className="text-on-surface-variant font-mono">
                  {deletingReport.reason} • {deletingReport.reporterName}
                </p>
              </div>
            </div>
          ) : (
            'Are you sure you want to delete this report?'
          )
        }
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Campus Reports"
        confirmLabel="Delete All Reports"
        isLoading={isDeleteAllSubmitting}
        description="Are you sure you want to permanently delete ALL report records? All pending, investigating, and resolved report tickets will be wiped immediately from the database. This developer action cannot be undone."
      />
    </div>
  );
}
