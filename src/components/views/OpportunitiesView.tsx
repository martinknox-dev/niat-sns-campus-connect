'use client';

import React from 'react';
import { Briefcase, Clock, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SortDropdown } from '@/components/ui/sort-dropdown';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { FilterToolbar } from '@/components/shared/FilterToolbar';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { EmptyState } from '@/components/shared/EmptyState';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { OpportunityFormDialog } from '@/components/opportunities/OpportunityFormDialog';
import {
  OPPORTUNITY_SORT_OPTIONS,
  type OpportunityItem,
  type OpportunitySortOption,
} from '@/features/opportunities/types';
import {
  clearOpportunitiesMemoryCache,
  useOpportunities,
} from '@/features/opportunities/hooks/useOpportunities';
import { OpportunityCard } from '@/features/opportunities/components/OpportunityCard';
import { toast } from 'sonner';

export type { OpportunityItem, OpportunitySortOption };
export { clearOpportunitiesMemoryCache };

export function OpportunitiesView() {
  const {
    user,
    isDeveloper,
    canManage,
    canReport,
    opportunities,
    filtered,
    oppViewStats,
    recordOppView,
    isLoading,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    selectedTypes,
    participationFilter,
    setParticipationFilter,
    participationOptions,
    issuerFilter,
    setIssuerFilter,
    issuerOptions,
    urgencyFilter,
    setUrgencyFilter,
    urgencyOptions,
    appliedIds,
    pendingCount,
    formDialogMode,
    setFormDialogMode,
    editingItem,
    setEditingItem,
    deletingItem,
    setDeletingItem,
    isDeleteOpen,
    setIsDeleteOpen,
    isDeleteAllOpen,
    setIsDeleteAllOpen,
    reportingItem,
    setReportingItem,
    modalLoading,
    fetchOpportunities,
    handleApply,
    handleToggleLike,
    handleOpenCreate,
    handleOpenEdit,
    handleApprovePublish,
    handleConfirmDelete,
    handleConfirmDeleteAll,
    handleToggleType,
  } = useOpportunities();

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      <PageHeaderCard
        icon={<Briefcase className="w-5 h-5" />}
        title="Opportunities & Career Hub"
        description="Verified campus internships, research fellowships, and hackathon programs"
        actions={
          <>
            {isDeveloper && opportunities.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDeleteAllOpen(true)}
                className="rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 gap-1.5"
                title="Delete all opportunities (Developer Only)"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete All</span>
              </Button>
            )}
            <Button
              type="button"
              onClick={handleOpenCreate}
              className="rounded-xl text-xs font-semibold gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>{canManage ? 'Post Opportunity' : 'Submit Opportunity'}</span>
            </Button>
          </>
        }
      />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            {
              id: 'all',
              label: 'All Opportunities',
              count: opportunities.filter((o) => o.status === 'published').length,
            },
            ...[
              { id: 'internship', label: 'Internships' },
              { id: 'hackathon', label: 'Hackathons' },
              { id: 'research', label: 'Research' },
              { id: 'fellowship', label: 'Fellowships' },
            ]
              .map((tab) => ({
                ...tab,
                count: opportunities.filter(
                  (o) => o.status === 'published' && o.type === tab.id
                ).length,
              }))
              .filter((tab) => tab.count > 0),
          ].map((tab) => {
            const isAll = tab.id === 'all';
            const isSelected = isAll
              ? selectedTypes.length === 0
              : selectedTypes.includes(tab.id);

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleToggleType(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-primary text-on-primary font-medium shadow-xs'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}

          {canManage && pendingCount > 0 && (
            <button
              type="button"
              onClick={() => handleToggleType('pending')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                selectedTypes.includes('pending')
                  ? 'bg-amber-600 text-white font-semibold shadow-xs'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Pending Review</span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                  selectedTypes.includes('pending')
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-200 text-amber-900 dark:bg-amber-900/80 dark:text-amber-200'
                }`}
              >
                {pendingCount}
              </span>
            </button>
          )}
        </div>

        <FilterToolbar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search roles, skills, clubs..."
          searchMaxWidthClass="max-w-md"
        >
          <FacetSelect
            label="Format"
            value={participationFilter}
            onChange={setParticipationFilter}
            options={participationOptions}
            allLabel="All Formats"
          />
          <FacetSelect
            label="Issuer"
            value={issuerFilter}
            onChange={setIssuerFilter}
            options={issuerOptions}
            allLabel="All Issuers"
          />
          <FacetSelect
            label="Timeline"
            value={urgencyFilter}
            onChange={setUrgencyFilter}
            options={urgencyOptions}
            allLabel="All Deadlines"
          />
          <SortDropdown
            options={OPPORTUNITY_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </FilterToolbar>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-xs text-on-surface-variant flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Loading campus opportunities...</span>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="w-10 h-10" />}
          title="No opportunities found"
          description="Try searching for other keywords or clear filter categories."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <OpportunityCard
              key={item.id}
              item={item}
              currentUserId={user?.id}
              isDeveloper={isDeveloper}
              canManage={canManage}
              canReport={canReport}
              isApplied={appliedIds.has(item.id)}
              viewStat={oppViewStats[item.id]}
              onRecordView={recordOppView}
              onToggleLike={handleToggleLike}
              onReport={setReportingItem}
              onApprove={handleApprovePublish}
              onEdit={handleOpenEdit}
              onDelete={(target) => {
                setDeletingItem(target);
                setIsDeleteOpen(true);
              }}
              onApply={handleApply}
            />
          ))}
        </div>
      )}

      <OpportunityFormDialog
        mode={formDialogMode || 'create'}
        open={formDialogMode !== null}
        onOpenChange={(open) => {
          if (!open) {
            setFormDialogMode(null);
            setEditingItem(null);
          }
        }}
        canManage={canManage}
        initialItem={editingItem}
        onSaved={fetchOpportunities}
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Opportunity"
        confirmLabel="Delete Opportunity"
        isLoading={modalLoading}
        description={
          deletingItem ? (
            <div className="space-y-2">
              <p>Are you sure you want to permanently delete this opportunity listing?</p>
              <div className="p-3 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
                <p className="font-semibold text-on-surface">{deletingItem.title}</p>
                <p className="text-on-surface-variant font-mono">
                  {deletingItem.issuer} • {deletingItem.type}
                </p>
              </div>
            </div>
          ) : (
            'Are you sure you want to permanently delete this opportunity listing?'
          )
        }
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Opportunities"
        confirmLabel="Delete All Opportunities"
        isLoading={modalLoading}
        description={`Are you sure you want to permanently delete ALL ${opportunities.length} opportunities? This developer action cannot be undone.`}
      />

      {reportingItem && (
        <ReportIssueDialog
          open={Boolean(reportingItem)}
          onOpenChange={(open) => {
            if (!open) setReportingItem(null);
          }}
          targetType="opportunity"
          targetId={reportingItem.id}
          targetTitle={reportingItem.title}
          targetIssuer={reportingItem.issuer}
          onSubmitSuccess={(msg) => toast.success(msg)}
        />
      )}
    </div>
  );
}
