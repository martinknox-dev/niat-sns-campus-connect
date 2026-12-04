'use client';

import React from 'react';
import {
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SortDropdown } from '@/components/ui/sort-dropdown';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { FilterToolbar } from '@/components/shared/FilterToolbar';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import {
  REVIEW_SORT_OPTIONS,
  type ReviewSortOption,
  type ReviewStatusFilter,
  type ReviewTypeFilter,
  type UnifiedReviewItem,
} from '@/features/reviews/types';
import { useReviews } from '@/features/reviews/hooks/useReviews';
import { ReviewCard } from '@/features/reviews/components/ReviewCard';
import { ReviewEditDialog } from '@/features/reviews/components/ReviewEditDialog';

export type { ReviewSortOption, ReviewStatusFilter, ReviewTypeFilter, UnifiedReviewItem };

export function ReviewSubmissionsView() {
  const {
    canModerateReviews,
    canDirectPublishNotice,
    items,
    filteredItems,
    isLoading,
    isRefreshing,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    statusFilter,
    setStatusFilter,
    typeFilter,
    setTypeFilter,
    categoryFilter,
    setCategoryFilter,
    categoryOptions,
    issuerFilter,
    setIssuerFilter,
    issuerOptions,
    sectionFilter,
    setSectionFilter,
    sectionOptions,
    totalPendingCount,
    showcasePendingCount,
    oppPendingCount,
    noticePendingCount,
    totalPublishedCount,
    actionInProgressId,
    deleteTarget,
    setDeleteTarget,
    isDeleting,
    editItem,
    setEditItem,
    editTitle,
    setEditTitle,
    editDescription,
    setEditDescription,
    editCategory,
    setEditCategory,
    editTeam,
    setEditTeam,
    editTechStack,
    setEditTechStack,
    editGithubUrl,
    setEditGithubUrl,
    editDemoUrl,
    setEditDemoUrl,
    editIssuer,
    setEditIssuer,
    editOppType,
    setEditOppType,
    editParticipationType,
    setEditParticipationType,
    editReward,
    setEditReward,
    editDeadline,
    setEditDeadline,
    editTags,
    setEditTags,
    editApplyUrl,
    setEditApplyUrl,
    editTargetSection,
    setEditTargetSection,
    editSessionVenue,
    setEditSessionVenue,
    isSaving,
    handleManualRefresh,
    handleApprove,
    handleOpenEdit,
    handleSaveEdit,
    handleConfirmDelete,
  } = useReviews();

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6">
      <PageHeaderCard
        icon={<ClipboardCheck className="w-6 h-6 text-amber-600 dark:text-amber-400" />}
        title="Submissions & Content Review Hub"
        description="Approve, reject, edit, and moderate student submissions across showcase projects, career opportunities, and circulars"
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="rounded-xl text-xs gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>

            <span className="font-mono text-xs px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-700/60 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>{totalPendingCount} Pending Total</span>
            </span>
          </>
        }
      />

      <FilterToolbar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search title, author, tags..."
      >
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setStatusFilter('pending')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
              statusFilter === 'pending'
                ? 'bg-amber-600 text-white font-semibold shadow-xs'
                : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Pending Review</span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                statusFilter === 'pending'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
              }`}
            >
              {totalPendingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('published')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
              statusFilter === 'published'
                ? 'bg-emerald-600 text-white font-semibold shadow-xs'
                : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Published Live</span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                statusFilter === 'published'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              {totalPublishedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
              statusFilter === 'all'
                ? 'bg-primary text-on-primary font-semibold shadow-xs'
                : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span>All Records</span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                statusFilter === 'all'
                  ? 'bg-white/20 text-white'
                  : 'bg-surface-container-high text-on-surface'
              }`}
            >
              {items.length}
            </span>
          </button>
        </div>

        <FacetSelect
          label="Category"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={categoryOptions}
          allLabel="All Categories"
        />
        <FacetSelect
          label="Issuer"
          value={issuerFilter}
          onChange={setIssuerFilter}
          options={issuerOptions}
          allLabel="All Issuers"
        />
        <FacetSelect
          label="Section"
          value={sectionFilter}
          onChange={setSectionFilter}
          options={sectionOptions}
          allLabel="All Sections"
        />

        <SortDropdown
          options={REVIEW_SORT_OPTIONS}
          value={sortOption}
          onChange={setSortOption}
        />
      </FilterToolbar>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setTypeFilter('all')}
          className={`px-3 py-1 rounded-xl text-xs font-sans transition-colors shrink-0 ${
            typeFilter === 'all'
              ? 'bg-primary/10 text-primary font-semibold border border-primary/20'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          All Domains
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter('showcase')}
          className={`px-3 py-1 rounded-xl text-xs font-sans transition-colors shrink-0 flex items-center gap-1.5 ${
            typeFilter === 'showcase'
              ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 font-semibold border border-purple-300 dark:border-purple-800'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
          <span>Showcase Projects</span>
          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 font-semibold">
            {showcasePendingCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter('opportunity')}
          className={`px-3 py-1 rounded-xl text-xs font-sans transition-colors shrink-0 flex items-center gap-1.5 ${
            typeFilter === 'opportunity'
              ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 font-semibold border border-teal-300 dark:border-teal-800'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span>Opportunities</span>
          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 font-semibold">
            {oppPendingCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter('notice')}
          className={`px-3 py-1 rounded-xl text-xs font-sans transition-colors shrink-0 flex items-center gap-1.5 ${
            typeFilter === 'notice'
              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-800'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>Circular Notices</span>
          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-semibold">
            {noticePendingCount}
          </span>
        </button>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-24 space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-xs text-on-surface-variant font-mono">Loading moderation queue...</p>
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="w-6 h-6" />}
          title={
            statusFilter === 'pending'
              ? 'All clear! No pending submissions.'
              : 'No submissions match your filter.'
          }
          description={
            statusFilter === 'pending'
              ? 'Student contributions submitted for review will appear here for one-click approval, edits, or rejection.'
              : 'Try clearing your search query or switching filters to view other submissions.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredItems.map((item) => (
            <ReviewCard
              key={`${item.type}-${item.id}`}
              item={item}
              isActing={actionInProgressId === item.id}
              canModerateReviews={canModerateReviews}
              canDirectPublishNotice={canDirectPublishNotice}
              onDelete={setDeleteTarget}
              onEdit={handleOpenEdit}
              onApprove={handleApprove}
            />
          ))}
        </div>
      )}

      <ReviewEditDialog
        editItem={editItem}
        onClose={() => setEditItem(null)}
        canDirectPublishNotice={canDirectPublishNotice}
        isSaving={isSaving}
        onSaveEdit={handleSaveEdit}
        editTitle={editTitle}
        onEditTitleChange={setEditTitle}
        editDescription={editDescription}
        onEditDescriptionChange={setEditDescription}
        editCategory={editCategory}
        onEditCategoryChange={setEditCategory}
        editTeam={editTeam}
        onEditTeamChange={setEditTeam}
        editTechStack={editTechStack}
        onEditTechStackChange={setEditTechStack}
        editGithubUrl={editGithubUrl}
        onEditGithubUrlChange={setEditGithubUrl}
        editDemoUrl={editDemoUrl}
        onEditDemoUrlChange={setEditDemoUrl}
        editIssuer={editIssuer}
        onEditIssuerChange={setEditIssuer}
        editOppType={editOppType}
        onEditOppTypeChange={setEditOppType}
        editParticipationType={editParticipationType}
        onEditParticipationTypeChange={setEditParticipationType}
        editReward={editReward}
        onEditRewardChange={setEditReward}
        editDeadline={editDeadline}
        onEditDeadlineChange={setEditDeadline}
        editTags={editTags}
        onEditTagsChange={setEditTags}
        editApplyUrl={editApplyUrl}
        onEditApplyUrlChange={setEditApplyUrl}
        editTargetSection={editTargetSection}
        onEditTargetSectionChange={setEditTargetSection}
        editSessionVenue={editSessionVenue}
        onEditSessionVenueChange={setEditSessionVenue}
      />

      <ConfirmDeleteDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={
          deleteTarget
            ? `Delete ${deleteTarget.type === 'showcase' ? 'Project Showcase' : deleteTarget.type === 'opportunity' ? 'Opportunity' : 'Circular Notice'}`
            : 'Delete Submission'
        }
        description={
          deleteTarget
            ? `Are you sure you want to permanently remove "${deleteTarget.title}"? This cannot be undone.`
            : 'Are you sure you want to permanently remove this submission? This cannot be undone.'
        }
        isLoading={isDeleting}
      />
    </div>
  );
}
