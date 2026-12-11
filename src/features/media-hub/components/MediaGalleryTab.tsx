'use client';

import React from 'react';
import {
  AlertCircle,
  Camera,
  Flag,
  FolderOpen,
  Grid,
  Layers,
  Play,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PostViewBadge } from '@/components/modals/PostViewersDialog';
import type { PostViewStat } from '@/hooks/usePostViews';
import { useTrackPageBusy } from '@/hooks/useTrackPageBusy';
import { extractDriveFileId, getDriveMediaStreamUrl } from '@/lib/storage';
import { CampusImage } from '@/components/shared/CampusImage';
import { cn, isValidUuid } from '@/lib/utils';
import {
  isDirectVideoStreamUrl,
  type MediaCategory,
  type MediaItem,
  type MediaType,
} from '../types';

interface MediaGalleryTabProps {
  isLoadingMedia: boolean;
  mediaLoadError?: string | null;
  onRetryMedia?: () => void;
  searchTerm: string;
  onSearchTermChange: (val: string) => void;
  selectedEventFolder: string;
  onSelectEventFolder: (val: string) => void;
  eventFolders: string[];
  galleryGrouping: 'grid' | 'by-event';
  onGalleryGroupingChange: (val: 'grid' | 'by-event') => void;
  selectedType: MediaType;
  onSelectType: (val: MediaType) => void;
  uploaderFilter: string;
  onUploaderFilterChange: (val: string) => void;
  uploaderOptions: Array<{ value: string; label: string }>;
  availableCategories: string[];
  availableMediaTypes: string[];
  selectedCategory: MediaCategory;
  onSelectCategory: (val: MediaCategory) => void;
  filteredMedia: MediaItem[];
  groupedByEvent: Array<[string, Array<{ item: MediaItem; flatIndex: number }>]>;
  mediaViewStats: Record<string, PostViewStat>;
  canUploadMedia: boolean;
  canViewDrive: boolean;
  canManageMedia: boolean;
  onSwitchToUpload: () => void;
  onSwitchToDrive: () => void;
  onOpenLightbox: (index: number) => void;
  onDeleteItem: (item: MediaItem) => void;
  onReportItem: (item: MediaItem) => void;
}

export function MediaGalleryTab({
  isLoadingMedia,
  mediaLoadError,
  onRetryMedia,
  searchTerm,
  onSearchTermChange,
  selectedEventFolder,
  onSelectEventFolder,
  eventFolders,
  galleryGrouping,
  onGalleryGroupingChange,
  selectedType,
  onSelectType,
  uploaderFilter,
  onUploaderFilterChange,
  uploaderOptions,
  availableCategories,
  availableMediaTypes,
  selectedCategory,
  onSelectCategory,
  filteredMedia,
  groupedByEvent,
  mediaViewStats,
  canUploadMedia,
  canViewDrive,
  canManageMedia,
  onSwitchToUpload,
  onSwitchToDrive,
  onOpenLightbox,
  onDeleteItem,
  onReportItem,
}: MediaGalleryTabProps) {
  useTrackPageBusy(isLoadingMedia);

  const renderMediaCard = (item: MediaItem, flatIndex: number) => {
    const isVideo = item.mediaType === 'video';
    const realDriveId =
      item.driveFileId && !item.driveFileId.startsWith('gdrive-')
        ? item.driveFileId
        : extractDriveFileId(item.fullResUrl);

    return (
      <article
        key={item.id}
        className="group rounded-lg overflow-hidden bg-surface-container-lowest border border-outline-variant/60 hover:border-outline transition-colors flex flex-col"
      >
        <button
          type="button"
          onClick={() => onOpenLightbox(flatIndex)}
          className="relative aspect-[4/3] w-full bg-surface-container/30 overflow-hidden text-left focus:outline-none"
        >
          {isVideo && isDirectVideoStreamUrl(item.thumbnailUrl) ? (
            <video
              src={item.thumbnailUrl}
              muted
              playsInline
              preload="metadata"
              className="w-full h-full object-cover"
            />
          ) : (
            <CampusImage
              src={item.thumbnailUrl}
              fallbackSrc={realDriveId ? getDriveMediaStreamUrl(realDriveId) : null}
              alt={item.title}
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              unoptimized
              referrerPolicy="no-referrer"
              loaderVariant="gemini"
              className="object-cover group-hover:scale-[1.02]"
              fallbackElement={
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-surface-container text-on-surface-variant">
                  <Camera className="w-6 h-6 opacity-50" />
                  <span className="text-[11px] font-medium">Preview unavailable</span>
                </div>
              }
            />
          )}

          {isVideo && (
            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] font-medium flex items-center gap-1">
              <Play className="w-3 h-3 fill-current" />
              <span>{item.videoDuration || 'Video'}</span>
            </span>
          )}
        </button>

        <div className="px-3 py-2.5 flex items-start justify-between gap-2 border-t border-outline-variant/40">
          <div
            onClick={() => onOpenLightbox(flatIndex)}
            className="min-w-0 flex-1 cursor-pointer space-y-0.5"
          >
            <h3 className="text-[13px] font-medium text-on-surface truncate">{item.title}</h3>
            <div className="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
              <span className="truncate">{item.eventTitle}</span>
              <PostViewBadge
                targetType="media"
                targetId={item.id}
                targetTitle={item.title}
                stat={mediaViewStats[item.id]}
                fallbackCount={item.viewsCount}
              />
            </div>
          </div>

          <div className="shrink-0">
            {canManageMedia ? (
              <button
                type="button"
                onClick={() => onDeleteItem(item)}
                className="p-1.5 rounded-md text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                title="Delete media"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ) : (
              isValidUuid(item.id) && (
                <button
                  type="button"
                  onClick={() => onReportItem(item)}
                  className="p-1.5 rounded-md text-on-surface-variant hover:text-amber-600 hover:bg-amber-500/10 transition-colors"
                  title="Report media"
                >
                  <Flag className="w-3.5 h-3.5" />
                </button>
              )
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-4">
      {/* Search, Event Folder Select, Grouping & Type Filter */}
      <div className="flex flex-col lg:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => onSearchTermChange(e.target.value)}
            placeholder="Search by title, event folder, or contributor..."
            className="h-9 pl-9 bg-surface-container-lowest rounded-lg text-xs border-outline-variant/70"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {eventFolders.length > 2 && (
            <Select value={selectedEventFolder || 'All'} onValueChange={onSelectEventFolder}>
              <SelectTrigger
                aria-label="Filter by event folder"
                className="h-9 px-3 rounded-lg border-outline-variant/70 bg-surface-container-lowest text-xs text-on-surface max-w-[210px]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {eventFolders.filter(Boolean).map((evt) => (
                  <SelectItem key={evt} value={evt}>
                    {evt === 'All' ? 'All Event Folders' : evt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <FacetSelect
            label="Contributor"
            value={uploaderFilter}
            onChange={onUploaderFilterChange}
            options={uploaderOptions}
            allLabel="All Contributors"
            className="h-9 rounded-lg"
          />

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
            <button
              type="button"
              onClick={() => onGalleryGroupingChange('grid')}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-medium transition-colors flex items-center gap-1',
                galleryGrouping === 'grid'
                  ? 'bg-surface-container text-on-surface'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
              title="Flat photo grid"
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => onGalleryGroupingChange('by-event')}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-medium transition-colors flex items-center gap-1',
                galleryGrouping === 'by-event'
                  ? 'bg-surface-container text-on-surface'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
              title="Group by event folder"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>By Event</span>
            </button>
          </div>

          {availableMediaTypes.length > 1 && (
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
              {[
                { id: 'all', label: 'All' },
                { id: 'image', label: 'Photos' },
                { id: 'video', label: 'Videos' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectType(t.id as MediaType)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium transition-colors',
                    selectedType === t.id
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Album Category Tabs */}
      {availableCategories.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {(['All', ...availableCategories] as MediaCategory[]).map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 border',
                  isSelected
                    ? 'bg-on-surface text-surface border-on-surface'
                    : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:text-on-surface'
                )}
              >
                {cat === 'All' ? 'All Albums' : cat}
              </button>
            );
          })}
        </div>
      )}

      {/* Gallery Grid or Event-Grouped Grid */}
      {isLoadingMedia ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-lg bg-surface-container/60 border border-outline-variant/40 aspect-[4/3] animate-pulse"
            />
          ))}
        </div>
      ) : mediaLoadError ? (
        <EmptyState
          icon={<AlertCircle className="w-9 h-9 text-rose-500" />}
          title="Unable to load campus media"
          description={mediaLoadError}
          action={
            onRetryMedia ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRetryMedia}
                className="rounded-lg text-xs gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </Button>
            ) : undefined
          }
        />
      ) : filteredMedia.length === 0 ? (
        <EmptyState
          icon={<Camera className="w-9 h-9" />}
          title="No media found"
          description="No photos or videos match these filters."
          action={
            canUploadMedia ? (
              <Button
                type="button"
                size="sm"
                onClick={onSwitchToUpload}
                className="rounded-lg text-xs bg-primary text-on-primary"
              >
                <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                <span>Upload Media</span>
              </Button>
            ) : undefined
          }
        />
      ) : galleryGrouping === 'by-event' ? (
        <div className="space-y-6">
          {groupedByEvent.map(([eventName, entries]) => (
            <section key={eventName} className="space-y-3">
              <div className="flex items-center justify-between border-b border-outline-variant/50 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                  <h2 className="text-sm font-semibold text-on-surface truncate">{eventName}</h2>
                  <span className="text-xs text-on-surface-variant shrink-0">
                    ({entries.length})
                  </span>
                </div>
                {canViewDrive && (
                  <button
                    type="button"
                    onClick={onSwitchToDrive}
                    className="text-xs text-primary hover:underline shrink-0"
                  >
                    Manage folder
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {entries.map(({ item, flatIndex }) => renderMediaCard(item, flatIndex))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredMedia.map((item, index) => renderMediaCard(item, index))}
        </div>
      )}
    </div>
  );
}
