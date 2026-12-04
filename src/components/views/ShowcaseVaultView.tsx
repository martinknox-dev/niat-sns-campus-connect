'use client';

import React from 'react';
import { Archive, Clock, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SortDropdown } from '@/components/ui/sort-dropdown';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { FilterToolbar } from '@/components/shared/FilterToolbar';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { EmptyState } from '@/components/shared/EmptyState';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { ShowcaseFormDialog } from '@/components/vault/ShowcaseFormDialog';
import {
  SHOWCASE_SORT_OPTIONS,
  type ShowcaseProject,
  type ShowcaseSortOption,
} from '@/features/vault/types';
import {
  clearShowcaseMemoryCache,
  useShowcaseVault,
} from '@/features/vault/hooks/useShowcaseVault';
import { ShowcaseCard } from '@/features/vault/components/ShowcaseCard';
import { toast } from 'sonner';

export type { ShowcaseProject, ShowcaseSortOption };
export { clearShowcaseMemoryCache };

export function ShowcaseVaultView() {
  const {
    user,
    isDeveloper,
    canManage,
    canReport,
    projects,
    filtered,
    showcaseViewStats,
    recordShowcaseView,
    isLoading,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    selectedCategories,
    techFilter,
    setTechFilter,
    techOptions,
    teamFilter,
    setTeamFilter,
    teamOptions,
    dynamicCategories,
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
    fetchProjects,
    handleToggleLike,
    handleOpenCreate,
    handleOpenEdit,
    handleApprovePublish,
    handleConfirmDelete,
    handleConfirmDeleteAll,
    handleToggleCategory,
  } = useShowcaseVault();

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      <PageHeaderCard
        icon={<Archive className="w-5 h-5" />}
        title="Showcase & Resource Vault"
        description="Archived repositories, award-winning capstones, and open-source student contributions"
        actions={
          <>
            {isDeveloper && projects.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDeleteAllOpen(true)}
                className="rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 gap-1.5"
                title="Delete all projects (Developer Only)"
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
              <span>{canManage ? 'Add Project' : 'Submit Project'}</span>
            </Button>
          </>
        }
      />

      <div className="space-y-3">
        {(dynamicCategories.length > 2 || (canManage && pendingCount > 0)) && (
          <div className="flex flex-wrap items-center gap-2">
            {dynamicCategories.length > 2 &&
              dynamicCategories.map((cat) => {
                const isAll = cat === 'All';
                const isSelected = isAll
                  ? selectedCategories.length === 0
                  : selectedCategories.includes(cat);
                const count = isAll
                  ? projects.filter((p) => p.status === 'published').length
                  : projects.filter((p) => p.status === 'published' && p.category === cat)
                      .length;

                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleToggleCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-primary text-on-primary font-medium shadow-xs'
                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    <span>{cat}</span>
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}

            {canManage && pendingCount > 0 && (
              <button
                type="button"
                onClick={() => handleToggleCategory('pending')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                  selectedCategories.includes('pending')
                    ? 'bg-amber-600 text-white font-semibold shadow-xs'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Pending Review</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                    selectedCategories.includes('pending')
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-200 text-amber-900 dark:bg-amber-900/80 dark:text-amber-200'
                  }`}
                >
                  {pendingCount}
                </span>
              </button>
            )}
          </div>
        )}

        <FilterToolbar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search projects, technologies, teams..."
          searchMaxWidthClass="max-w-md"
        >
          <FacetSelect
            label="Tech Stack"
            value={techFilter}
            onChange={setTechFilter}
            options={techOptions}
            allLabel="All Tech"
          />
          <FacetSelect
            label="Team / Author"
            value={teamFilter}
            onChange={setTeamFilter}
            options={teamOptions}
            allLabel="All Teams"
          />
          <SortDropdown
            options={SHOWCASE_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </FilterToolbar>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-xs text-on-surface-variant flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Loading project vault...</span>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Archive className="w-10 h-10" />}
          title="No projects found"
          description="Try searching for other technologies or resetting category filters."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <ShowcaseCard
              key={item.id}
              item={item}
              currentUserId={user?.id}
              isDeveloper={isDeveloper}
              canManage={canManage}
              canReport={canReport}
              viewStat={showcaseViewStats[item.id]}
              onRecordView={recordShowcaseView}
              onToggleLike={handleToggleLike}
              onReport={setReportingItem}
              onApprove={handleApprovePublish}
              onEdit={handleOpenEdit}
              onDelete={(target) => {
                setDeletingItem(target);
                setIsDeleteOpen(true);
              }}
            />
          ))}
        </div>
      )}

      <ShowcaseFormDialog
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
        onSaved={fetchProjects}
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Showcase Project"
        confirmLabel="Delete Project"
        isLoading={modalLoading}
        description={
          deletingItem ? (
            <div className="space-y-2">
              <p>Are you sure you want to permanently delete this project entry?</p>
              <div className="p-3 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
                <p className="font-semibold text-on-surface">{deletingItem.title}</p>
                <p className="text-on-surface-variant font-mono">
                  {deletingItem.team} • {deletingItem.category}
                </p>
              </div>
            </div>
          ) : (
            'Are you sure you want to permanently delete this project entry?'
          )
        }
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Showcase Projects"
        confirmLabel="Delete All Projects"
        isLoading={modalLoading}
        description={`Are you sure you want to permanently delete ALL ${projects.length} showcase projects? This developer action cannot be undone.`}
      />

      {reportingItem && (
        <ReportIssueDialog
          open={Boolean(reportingItem)}
          onOpenChange={(open) => {
            if (!open) setReportingItem(null);
          }}
          targetType="vault"
          targetId={reportingItem.id}
          targetTitle={reportingItem.title}
          targetIssuer={reportingItem.team}
          onSubmitSuccess={(msg) => toast.success(msg)}
        />
      )}
    </div>
  );
}
