'use client';

import React from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Plus,
  Search,
  Sparkles,
  Table,
  Trash2,
} from 'lucide-react';
import { FormsGridSkeleton } from '@/components/skeletons/CampusSkeletons';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { SortDropdown } from '@/components/ui/sort-dropdown';
import { ComplianceFormDialog } from '@/components/forms/ComplianceFormDialog';
import { QuickCopyPocketModal } from '@/components/forms/FormRegistrationDialogs';
import { FormCard } from '@/features/forms/components/FormCard';
import { SubmissionHistorySection } from '@/features/forms/components/SubmissionHistorySection';
import { useFormsCompliance } from '@/features/forms/hooks/useFormsCompliance';
import {
  FORM_SORT_OPTIONS,
  type FormSortOption,
  type FormsComplianceViewProps,
} from '@/features/forms/types';
import { toast } from 'sonner';

export type { FormSortOption };

export function FormsComplianceView({
  student,
  forms,
  completedHistory,
  onCompleteForm,
  onUndoComplete,
  isLoading = false,
}: FormsComplianceViewProps) {
  const {
    router,
    isDeveloper,
    isStudent,
    isScopedClassRep,
    repSections,
    canManageForms,
    canManageThisForm,
    canReport,
    localForms,
    formViewStats,
    recordFormView,
    activeTab,
    setActiveTab,
    copiedTsvQuick,
    copiedFormId,
    searchQuery,
    setSearchQuery,
    sortOption,
    setSortOption,
    issuerFilter,
    setIssuerFilter,
    issuerOptions,
    sectionFilter,
    setSectionFilter,
    sectionOptions,
    completionFilter,
    setCompletionFilter,
    completionOptions,
    locallyCompletedIds,
    selectedHistoryForm,
    setSelectedHistoryForm,
    formDialogMode,
    setFormDialogMode,
    editingForm,
    setEditingForm,
    deletingForm,
    isDeleteOpen,
    setIsDeleteOpen,
    isDeleteAllOpen,
    setIsDeleteAllOpen,
    deleteAllLoading,
    actionLoading,
    pocketDialogState,
    setPocketDialogState,
    reportingForm,
    setReportingForm,
    pendingCount,
    completedCount,
    activeCategories,
    filteredForms,
    sortedHistory,
    handleCopyQuickTsv,
    handleCopyFormTsv,
    handleRegisterClick,
    handleOpenCreate,
    handleOpenEdit,
    handleFormSaved,
    handleOpenDelete,
    handleConfirmDelete,
    handleToggleComplete,
    handleTogglePinForm,
    handleConfirmDeleteAll,
    handleRestoreFromHistory,
  } = useFormsCompliance({
    student,
    forms,
    completedHistory,
    onCompleteForm,
    onUndoComplete,
  });

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-space-lg">
      {/* 1. Header Banner */}
      <PageHeaderCard
        variant="inline"
        title="Forms & Compliance Hub"
        description="Track mandatory submissions, prefill faculty surveys, and manage club registrations."
        actions={
          <>
            <button
              type="button"
              onClick={() => router.push('/profile')}
              className="px-3.5 py-2.5 bg-surface-container-lowest hover:bg-surface-container text-primary border border-outline-variant/60 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 shrink-0"
              title="Edit your Student Profile details for form auto-prefill & TSV copy"
            >
              <Sparkles className="w-3.5 h-3.5 text-secondary" />
              <span>My Autofill Profile</span>
            </button>

            {isDeveloper && localForms.length > 0 && (
              <button
                type="button"
                onClick={() => setIsDeleteAllOpen(true)}
                className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 shrink-0"
                title="Delete all compliance forms (Developer Only)"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete All</span>
              </button>
            )}

            {canManageForms && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="px-4 py-2.5 bg-primary text-on-primary hover:bg-primary-container rounded-xl font-sans text-xs font-semibold flex items-center gap-2 shadow-xs transition-all active:scale-95 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Create Form</span>
              </button>
            )}
          </>
        }
      />

      {/* 2. Metrics Bar & Spreadsheet Tool */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 flex flex-col justify-between space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-semibold text-amber-900 uppercase tracking-wider">
                Pending Action
              </span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-sans text-3xl font-bold text-amber-900">{pendingCount}</span>
              <span className="font-mono text-xs text-amber-700">Due immediately</span>
            </div>
          </div>

          <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col justify-between space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                Completed
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-sans text-3xl font-bold text-emerald-900">
                {completedCount}
              </span>
              <span className="font-mono text-xs text-emerald-700">Records Submitted</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-surface-container-lowest border border-surface-container rounded-2xl p-4 shadow-sm flex flex-col justify-between space-y-2">
          <div>
            <div className="flex items-center gap-2 text-primary font-semibold text-sm">
              <Table className="w-4 h-4 text-secondary" />
              <span>Spreadsheet Quick Tool</span>
            </div>
            <p className="font-sans text-xs text-on-surface-variant mt-1">
              Copies tab-separated identity line for instant Google Sheets pasting:
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleCopyQuickTsv}
              className="flex-1 py-2.5 px-4 bg-primary text-on-primary hover:bg-primary-container font-mono text-xs rounded-full transition-all flex items-center justify-center gap-2 shadow-xs active:scale-95 font-medium whitespace-nowrap"
            >
              {copiedTsvQuick ? (
                <>
                  <Check className="w-4 h-4 text-emerald-300" />
                  <span className="text-white font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy TSV Row</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                setPocketDialogState({
                  title: 'Faculty Spreadsheets & Portals',
                  url: 'https://docs.google.com/spreadsheets',
                })
              }
              className="py-2.5 px-3.5 bg-surface-container-high hover:bg-surface-variant text-primary font-sans text-xs rounded-full transition-all flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap active:scale-95"
              title="Open Custom Header TSV & 1-Tap Quick-Copy Pocket"
            >
              <Sparkles className="w-3.5 h-3.5 text-secondary" />
              <span>Custom Headers &amp; Pocket</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Dynamic Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-container pb-3">
        <div className="flex items-center overflow-x-auto gap-2 no-scrollbar py-1">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`px-4 py-2 rounded-full font-sans text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'active'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
            }`}
          >
            <span>Active Due</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-mono font-medium ${
                activeTab === 'active'
                  ? 'bg-white/20 text-white'
                  : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {pendingCount}
            </span>
          </button>

          {Array.from(activeCategories.entries()).map(([categoryName, count]) => (
            <button
              key={categoryName}
              type="button"
              onClick={() => setActiveTab(categoryName)}
              className={`px-4 py-2 rounded-full font-sans text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2 ${
                activeTab === categoryName
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
              }`}
            >
              <span>{categoryName}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-mono font-medium ${
                  activeTab === categoryName
                    ? 'bg-white/20 text-white'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {count}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-full font-sans text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'history'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
            }`}
          >
            <span>Submission History</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-mono font-medium ${
                activeTab === 'history'
                  ? 'bg-white/20 text-white'
                  : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {completedCount}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              type="text"
              placeholder={activeTab === 'history' ? 'Search history...' : 'Search forms, issuers...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs rounded-full bg-surface-container-low border border-outline-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          {activeTab !== 'history' && (
            <>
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
              <FacetSelect
                label="Status"
                value={completionFilter}
                onChange={setCompletionFilter}
                options={completionOptions}
                allLabel="All Statuses"
              />
            </>
          )}
          <SortDropdown options={FORM_SORT_OPTIONS} value={sortOption} onChange={setSortOption} />
        </div>
      </div>

      {/* 4. Content Canvas */}
      {activeTab !== 'history' ? (
        <div className="space-y-4">
          {isLoading && forms.length === 0 ? (
            <FormsGridSkeleton count={4} />
          ) : filteredForms.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {filteredForms.map((form) => (
                <FormCard
                  key={form.id}
                  form={form}
                  viewStat={formViewStats[form.id]}
                  isStudent={isStudent}
                  isCopied={copiedFormId === form.id}
                  isDone={locallyCompletedIds.has(form.id)}
                  canManageThisForm={canManageThisForm(form)}
                  canReport={canReport}
                  onRecordView={recordFormView}
                  onTogglePin={handleTogglePinForm}
                  onReport={setReportingForm}
                  onEdit={handleOpenEdit}
                  onDelete={handleOpenDelete}
                  onRegisterClick={handleRegisterClick}
                  onCopyFormTsv={handleCopyFormTsv}
                  onToggleComplete={handleToggleComplete}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<CheckCircle2 className="w-12 h-12 text-emerald-500" />}
              title="All Caught Up!"
              description="No active forms are pending action for your section. Check the Submission History tab to review past submissions."
              className="shadow-sm border-surface-container"
            />
          )}
        </div>
      ) : (
        <SubmissionHistorySection
          completedCount={completedHistory.length}
          sortedHistory={sortedHistory}
          selectedHistoryForm={selectedHistoryForm}
          copiedFormId={copiedFormId}
          onSelectHistoryForm={setSelectedHistoryForm}
          onRegisterClick={handleRegisterClick}
          onCopyFormTsv={handleCopyFormTsv}
          onRestoreFromHistory={handleRestoreFromHistory}
        />
      )}

      <ComplianceFormDialog
        mode={formDialogMode || 'create'}
        open={formDialogMode !== null}
        onOpenChange={(open) => {
          if (!open) {
            setFormDialogMode(null);
            setEditingForm(null);
          }
        }}
        student={student}
        initialForm={editingForm}
        isScopedClassRep={isScopedClassRep}
        repSections={repSections}
        onSaved={handleFormSaved}
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Compliance Form"
        confirmLabel="Delete Form"
        isLoading={actionLoading}
        description={
          deletingForm ? (
            <div className="space-y-2">
              <p>
                Are you sure you want to delete this compliance form? It will no longer be visible to
                students in their due list.
              </p>
              <div className="p-3.5 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
                <p className="font-semibold text-on-surface">{deletingForm.title}</p>
                <p className="text-on-surface-variant font-mono">Issuer: {deletingForm.issuer}</p>
              </div>
            </div>
          ) : (
            'Are you sure you want to delete this compliance form?'
          )
        }
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Compliance Forms"
        confirmLabel="Delete All Forms"
        isLoading={deleteAllLoading}
        description="Are you sure you want to permanently delete ALL compliance forms? All compliance records, surveys, and tracking entries will be wiped immediately. This developer action cannot be undone."
      />

      {reportingForm && (
        <ReportIssueDialog
          open={Boolean(reportingForm)}
          onOpenChange={(open) => {
            if (!open) setReportingForm(null);
          }}
          targetType="form"
          targetId={reportingForm.id}
          targetTitle={reportingForm.title}
          targetIssuer={reportingForm.issuer}
          onSubmitSuccess={(msg) => {
            toast.success(msg);
          }}
        />
      )}

      {pocketDialogState && (
        <QuickCopyPocketModal
          isOpen={Boolean(pocketDialogState)}
          formTitle={pocketDialogState.title}
          targetUrl={pocketDialogState.url}
          student={student}
          onClose={() => setPocketDialogState(null)}
        />
      )}
    </div>
  );
}
