'use client';

import React from 'react';
import {
  BookOpen,
  FileText,
  Globe,
  HardDrive,
  Loader2,
  Plus,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { FilterToolbar } from '@/components/shared/FilterToolbar';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import {
  POPULAR_SUBJECTS,
  type ResourceItem,
  type ResourceSortOption,
  type ResourceTypeFilter,
} from '@/features/resources/types';
import { useResources } from '@/features/resources/hooks/useResources';
import { ResourceCard } from '@/features/resources/components/ResourceCard';
import { ResourceDialogs } from '@/features/resources/components/ResourceDialogs';
import { cn } from '@/lib/utils';

export type { ResourceItem, ResourceTypeFilter };
export { POPULAR_SUBJECTS };

export function ResourcesView() {
  const {
    user,
    canModerateResources,
    availableTypes,
    subjectOptions,
    semesterOptions,
    filteredResources,
    resourceViewStats,
    recordResourceView,
    isLoading,
    searchTerm,
    setSearchTerm,
    selectedType,
    setSelectedType,
    selectedSubject,
    setSelectedSubject,
    semesterFilter,
    setSemesterFilter,
    sortOption,
    setSortOption,
    activeVideo,
    setActiveVideo,
    activeDrivePreview,
    setActiveDrivePreview,
    isShareOpen,
    setIsShareOpen,
    formTitle,
    setFormTitle,
    formType,
    setFormType,
    formUrl,
    setFormUrl,
    formSubject,
    setFormSubject,
    customSubject,
    setCustomSubject,
    formSemester,
    setFormSemester,
    formDescription,
    setFormDescription,
    formLoading,
    formError,
    deletingItem,
    setDeletingItem,
    isDeleteOpen,
    setIsDeleteOpen,
    deleteLoading,
    handleToggleUpvote,
    handleOpenShare,
    handleSaveResource,
    handleDeleteResource,
  } = useResources();

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      <PageHeaderCard
        icon={<BookOpen className="w-5 h-5" />}
        title="Learning & Resource Hub"
        description="Peer-curated PDF study notes, video tutorials, and interactive topic guides"
        actions={
          <Button
            type="button"
            onClick={handleOpenShare}
            className="rounded-xl text-xs font-semibold gap-1.5 shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Share Resource</span>
          </Button>
        }
      />

      <div className="space-y-3">
        <FilterToolbar
          searchValue={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search by topic, keyword, or contributor..."
          searchMaxWidthClass="max-w-xl"
        >
          <FacetSelect
            label="Subject"
            value={selectedSubject}
            onChange={setSelectedSubject}
            options={subjectOptions}
            allLabel="All Subjects"
          />
          <FacetSelect
            label="Semester"
            value={semesterFilter}
            onChange={setSemesterFilter}
            options={semesterOptions}
            allLabel="All Semesters"
          />
          <Select
            value={sortOption}
            onValueChange={(value) => setSortOption(value as ResourceSortOption)}
          >
            <SelectTrigger
              aria-label="Sort resources"
              className="h-10 px-3 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface min-w-[140px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest First</SelectItem>
              <SelectItem value="upvotes">Most Helpful</SelectItem>
              <SelectItem value="title">Title: A–Z</SelectItem>
            </SelectContent>
          </Select>
        </FilterToolbar>

        {availableTypes.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {[
              { id: 'all', label: 'All Resources', icon: Globe },
              { id: 'youtube', label: 'YouTube Videos', icon: Youtube },
              { id: 'pdf', label: 'PDF Documents', icon: FileText },
              { id: 'article', label: 'Articles & Docs', icon: Sparkles },
              { id: 'drive', label: 'Drive Folders', icon: HardDrive },
            ]
              .filter((tab) => tab.id === 'all' || availableTypes.includes(tab.id))
              .map((tab) => {
                const Icon = tab.icon;
                const isSelected = selectedType === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedType(tab.id as ResourceTypeFilter)}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 shrink-0',
                      isSelected
                        ? 'bg-primary text-on-primary font-semibold shadow-xs'
                        : 'bg-surface-container-lowest border border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-24 space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-xs text-on-surface-variant font-mono">
            Loading learning resources...
          </p>
        </div>
      ) : filteredResources.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-10 h-10" />}
          title="No learning resources found"
          description="Try adjusting your search query, selecting different topic filters, or be the first to share a resource!"
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={handleOpenShare}
              className="rounded-xl text-xs font-semibold gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Share a Guide or Tutorial</span>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredResources.map((item) => {
            const canDelete =
              canModerateResources || Boolean(user?.id && item.created_by === user.id);

            return (
              <ResourceCard
                key={item.id}
                item={item}
                currentUserId={user?.id}
                canDelete={canDelete}
                viewStat={resourceViewStats[item.id]}
                onRecordView={recordResourceView}
                onOpenVideo={setActiveVideo}
                onOpenDrivePreview={setActiveDrivePreview}
                onToggleUpvote={handleToggleUpvote}
                onDelete={(target) => {
                  setDeletingItem(target);
                  setIsDeleteOpen(true);
                }}
              />
            );
          })}
        </div>
      )}

      <ResourceDialogs
        currentUserId={user?.id}
        activeVideo={activeVideo}
        onCloseVideo={() => setActiveVideo(null)}
        activeDrivePreview={activeDrivePreview}
        onCloseDrivePreview={() => setActiveDrivePreview(null)}
        isShareOpen={isShareOpen}
        onShareOpenChange={setIsShareOpen}
        formTitle={formTitle}
        onFormTitleChange={setFormTitle}
        formType={formType}
        onFormTypeChange={setFormType}
        formUrl={formUrl}
        onFormUrlChange={setFormUrl}
        formSubject={formSubject}
        onFormSubjectChange={setFormSubject}
        customSubject={customSubject}
        onCustomSubjectChange={setCustomSubject}
        formSemester={formSemester}
        onFormSemesterChange={setFormSemester}
        formDescription={formDescription}
        onFormDescriptionChange={setFormDescription}
        formLoading={formLoading}
        formError={formError}
        onSaveResource={handleSaveResource}
      />

      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingItem(null);
        }}
        onConfirm={handleDeleteResource}
        title="Delete Learning Resource"
        description={`Are you sure you want to remove "${deletingItem?.title}"? This action cannot be undone.`}
        isLoading={deleteLoading}
      />
    </div>
  );
}
