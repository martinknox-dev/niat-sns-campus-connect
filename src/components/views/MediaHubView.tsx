'use client';

import React from 'react';
import { FolderOpen, Grid, Lock, Settings, UploadCloud } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { MediaHubAccessDialog } from '@/components/modals/MediaHubAccessDialog';
import { MediaEventDialog } from '@/components/modals/MediaEventDialog';
import { DriveExplorerView } from '@/components/media/DriveExplorerView';
import { MediaGalleryTab } from '@/features/media-hub/components/MediaGalleryTab';
import { MediaUploadTab } from '@/features/media-hub/components/MediaUploadTab';
import { MediaLightboxDialog } from '@/features/media-hub/components/MediaLightboxDialog';
import { useMediaHub } from '@/features/media-hub/hooks/useMediaHub';
import type { MediaHubTab } from '@/features/media-hub/types';
import { cn } from '@/lib/utils';

export type { MediaHubTab };

export function MediaHubView() {
  const {
    mediaAccessConfig,
    setMediaAccessConfig,
    isAccessDialogOpen,
    setIsAccessDialogOpen,
    canViewGallery,
    canViewDrive,
    canUploadMedia,
    canManageMedia,
    canControlMediaAccess,
    customRolesForDialog,
    activeTab,
    setActiveTab,
    permittedTabs,
    isLoadingMedia,
    mediaLoadError,
    selectedCategory,
    setSelectedCategory,
    selectedEventFolder,
    setSelectedEventFolder,
    galleryGrouping,
    setGalleryGrouping,
    selectedType,
    setSelectedType,
    uploaderFilter,
    setUploaderFilter,
    uploaderOptions,
    availableCategories,
    availableMediaTypes,
    searchTerm,
    setSearchTerm,
    eventFolders,
    mediaCountByEventTitle,
    filteredMedia,
    groupedByEvent,
    mediaViewStats,
    lightboxIndex,
    setLightboxIndex,
    lightboxImgSrc,
    lightboxUseIframeFallback,
    activeLightboxItem,
    activeLightboxDriveId,
    handleNextLightbox,
    handlePrevLightbox,
    handleLightboxImgError,
    copyShareLink,
    deletingItem,
    setDeletingItem,
    isDeleting,
    reportingItem,
    setReportingItem,
    setMediaEvents,
    isLoadingEvents,
    uploadEventFilterTab,
    setUploadEventFilterTab,
    uploadEventSearch,
    setUploadEventSearch,
    openMediaEvents,
    closedMediaEvents,
    visibleUploadEvents,
    setSelectedUploadEventId,
    selectedUploadEvent,
    isEventDialogOpen,
    setIsEventDialogOpen,
    editingMediaEvent,
    setEditingMediaEvent,
    deletingMediaEvent,
    setDeletingMediaEvent,
    isDeletingMediaEvent,
    togglingEventId,
    dragActive,
    selectedFiles,
    uploadCaption,
    setUploadCaption,
    isUploading,
    uploadProgress,
    refreshMedia,
    handleDrag,
    processFiles,
    handleDrop,
    handleRemoveFile,
    handleClearSelectedFiles,
    handleSelectUploadEvent,
    handleBrowseEventGallery,
    handleToggleUploadEventStatus,
    handleConfirmDeleteMediaEvent,
    handleUploadSubmit,
    handleConfirmDeleteMedia,
  } = useMediaHub();

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-5">
      {/* Header & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-outline-variant/60 pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight font-sans text-on-surface">
            Campus Media
          </h1>
          <p className="text-sm text-on-surface-variant font-sans">
            Event photography, highlights, and shared Drive folders organized by event name.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {canControlMediaAccess && (
            <button
              type="button"
              onClick={() => setIsAccessDialogOpen(true)}
              title="Media Hub Access Settings"
              aria-label="Media Hub Access Settings"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container/60 border border-outline-variant/60 text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          {permittedTabs.length > 0 && (
            <div className="inline-flex items-center p-1 rounded-lg bg-surface-container/60 border border-outline-variant/60">
              {canViewGallery && (
                <button
                  type="button"
                  onClick={() => setActiveTab('browse')}
                  className={cn(
                    'px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5',
                    activeTab === 'browse'
                      ? 'bg-surface-container-lowest text-on-surface shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Gallery</span>
                </button>
              )}

              {canViewDrive && (
                <button
                  type="button"
                  onClick={() => setActiveTab('drive')}
                  className={cn(
                    'px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5',
                    activeTab === 'drive'
                      ? 'bg-surface-container-lowest text-on-surface shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Drive Folders</span>
                </button>
              )}

              {canUploadMedia && (
                <button
                  type="button"
                  onClick={() => setActiveTab('upload')}
                  className={cn(
                    'px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5',
                    activeTab === 'upload'
                      ? 'bg-surface-container-lowest text-on-surface shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Upload</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {permittedTabs.length === 0 && (
        <div className="bg-surface-container-lowest p-12 rounded-xl border border-dashed border-outline-variant text-center space-y-2.5">
          <Lock className="w-9 h-9 text-outline mx-auto" />
          <h3 className="font-semibold text-sm text-on-surface">Media Hub Access Restricted</h3>
          <p className="text-xs text-on-surface-variant max-w-md mx-auto">
            The Media Club President has restricted Gallery, Drive Folders, and Upload visibility
            for your current role.
          </p>
        </div>
      )}

      {activeTab === 'browse' && canViewGallery && (
        <MediaGalleryTab
          isLoadingMedia={isLoadingMedia}
          mediaLoadError={mediaLoadError}
          onRetryMedia={refreshMedia}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          selectedEventFolder={selectedEventFolder}
          onSelectEventFolder={setSelectedEventFolder}
          eventFolders={eventFolders}
          galleryGrouping={galleryGrouping}
          onGalleryGroupingChange={setGalleryGrouping}
          selectedType={selectedType}
          onSelectType={setSelectedType}
          uploaderFilter={uploaderFilter}
          onUploaderFilterChange={setUploaderFilter}
          uploaderOptions={uploaderOptions}
          availableCategories={availableCategories}
          availableMediaTypes={availableMediaTypes}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          filteredMedia={filteredMedia}
          groupedByEvent={groupedByEvent}
          mediaViewStats={mediaViewStats}
          canUploadMedia={canUploadMedia}
          canViewDrive={canViewDrive}
          canManageMedia={canManageMedia}
          onSwitchToUpload={() => setActiveTab('upload')}
          onSwitchToDrive={() => setActiveTab('drive')}
          onOpenLightbox={setLightboxIndex}
          onDeleteItem={setDeletingItem}
          onReportItem={setReportingItem}
        />
      )}

      {activeTab === 'drive' && canViewDrive && (
        <DriveExplorerView canManageDrive={canManageMedia} onDataChanged={refreshMedia} />
      )}

      {activeTab === 'upload' && canUploadMedia && (
        <MediaUploadTab
          selectedUploadEvent={selectedUploadEvent}
          onClearSelectedEvent={() => setSelectedUploadEventId(null)}
          uploadEventFilterTab={uploadEventFilterTab}
          onFilterTabChange={setUploadEventFilterTab}
          uploadEventSearch={uploadEventSearch}
          onSearchChange={setUploadEventSearch}
          openCount={openMediaEvents.length}
          closedCount={closedMediaEvents.length}
          visibleUploadEvents={visibleUploadEvents}
          isLoadingEvents={isLoadingEvents}
          mediaCountByEventTitle={mediaCountByEventTitle}
          canManageMedia={canManageMedia}
          canViewGallery={canViewGallery}
          togglingEventId={togglingEventId}
          dragActive={dragActive}
          selectedFiles={selectedFiles}
          uploadCaption={uploadCaption}
          onUploadCaptionChange={setUploadCaption}
          isUploading={isUploading}
          uploadProgress={uploadProgress}
          onSelectUploadEvent={handleSelectUploadEvent}
          onOpenNewEventDialog={() => {
            setEditingMediaEvent(null);
            setIsEventDialogOpen(true);
          }}
          onOpenEditEventDialog={(evt) => {
            setEditingMediaEvent(evt);
            setIsEventDialogOpen(true);
          }}
          onDeleteEvent={setDeletingMediaEvent}
          onToggleEventStatus={handleToggleUploadEventStatus}
          onBrowseEventGallery={handleBrowseEventGallery}
          onDrag={handleDrag}
          onDrop={handleDrop}
          onProcessFiles={processFiles}
          onRemoveFile={handleRemoveFile}
          onClearFiles={handleClearSelectedFiles}
          onUploadSubmit={handleUploadSubmit}
        />
      )}

      <MediaLightboxDialog
        activeItem={activeLightboxItem}
        activeDriveId={activeLightboxDriveId}
        lightboxIndex={lightboxIndex}
        lightboxImgSrc={lightboxImgSrc}
        lightboxUseIframeFallback={lightboxUseIframeFallback}
        filteredMedia={filteredMedia}
        mediaViewStats={mediaViewStats}
        canManageMedia={canManageMedia}
        onClose={() => setLightboxIndex(null)}
        onSelectIndex={setLightboxIndex}
        onPrev={handlePrevLightbox}
        onNext={handleNextLightbox}
        onImageError={handleLightboxImgError}
        onDelete={setDeletingItem}
        onReport={setReportingItem}
        onShare={copyShareLink}
      />

      <ConfirmDeleteDialog
        isOpen={Boolean(deletingItem)}
        onClose={() => !isDeleting && setDeletingItem(null)}
        onConfirm={handleConfirmDeleteMedia}
        isLoading={isDeleting}
        title="Delete Campus Media?"
        description={
          deletingItem ? (
            <span>
              This will permanently remove <strong>{deletingItem.title}</strong> from the Media Hub
              and Google Drive.
            </span>
          ) : null
        }
      />

      {reportingItem && (
        <ReportIssueDialog
          open={Boolean(reportingItem)}
          onOpenChange={(open) => !open && setReportingItem(null)}
          targetType="media"
          targetId={reportingItem.id}
          targetTitle={reportingItem.title}
          targetIssuer={reportingItem.eventTitle}
        />
      )}

      <ConfirmDeleteDialog
        isOpen={Boolean(deletingMediaEvent)}
        onClose={() => !isDeletingMediaEvent && setDeletingMediaEvent(null)}
        onConfirm={handleConfirmDeleteMediaEvent}
        isLoading={isDeletingMediaEvent}
        title="Delete Upload Event?"
        description={
          deletingMediaEvent ? (
            <span>
              This removes <strong>{deletingMediaEvent.title}</strong> from the Upload page.
              Existing photos and videos in the Gallery and Google Drive will NOT be deleted.
            </span>
          ) : null
        }
      />

      {canManageMedia && (
        <MediaEventDialog
          open={isEventDialogOpen}
          onOpenChange={setIsEventDialogOpen}
          event={editingMediaEvent}
          onSaved={(saved) => {
            setMediaEvents((prev) => {
              const exists = prev.some((item) => item.id === saved.id);
              if (exists) {
                return prev.map((item) => (item.id === saved.id ? saved : item));
              }
              return [saved, ...prev];
            });
          }}
        />
      )}

      {canControlMediaAccess && (
        <MediaHubAccessDialog
          open={isAccessDialogOpen}
          onOpenChange={setIsAccessDialogOpen}
          config={mediaAccessConfig}
          customRoles={customRolesForDialog}
          onSaved={(nextConfig) => setMediaAccessConfig(nextConfig)}
        />
      )}
    </div>
  );
}
