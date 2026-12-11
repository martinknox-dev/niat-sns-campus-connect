'use client';

import React from 'react';
import { CampusImage } from '@/components/shared/CampusImage';
import {
  ArrowLeft,
  CalendarClock,
  Camera,
  Clock,
  Film,
  Images,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { computeUrgencyText, formatDateWithTime } from '@/lib/dateUtils';
import { cn } from '@/lib/utils';
import {
  isMediaUploadEventOpen,
  type MediaUploadEvent,
  type SelectedUploadFile,
} from '../types';

interface MediaUploadTabProps {
  selectedUploadEvent: MediaUploadEvent | null;
  onClearSelectedEvent: () => void;
  uploadEventFilterTab: 'open' | 'closed';
  onFilterTabChange: (tab: 'open' | 'closed') => void;
  uploadEventSearch: string;
  onSearchChange: (val: string) => void;
  openCount: number;
  closedCount: number;
  visibleUploadEvents: MediaUploadEvent[];
  isLoadingEvents: boolean;
  mediaCountByEventTitle: Map<string, number>;
  canManageMedia: boolean;
  canViewGallery: boolean;
  togglingEventId: string | null;
  dragActive: boolean;
  selectedFiles: SelectedUploadFile[];
  uploadCaption: string;
  onUploadCaptionChange: (val: string) => void;
  isUploading: boolean;
  uploadProgress: number;
  onSelectUploadEvent: (evt: MediaUploadEvent) => void;
  onOpenNewEventDialog: () => void;
  onOpenEditEventDialog: (evt: MediaUploadEvent) => void;
  onDeleteEvent: (evt: MediaUploadEvent) => void;
  onToggleEventStatus: (evt: MediaUploadEvent) => void;
  onBrowseEventGallery: (eventTitle: string) => void;
  onDrag: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onProcessFiles: (files: FileList | File[]) => void;
  onRemoveFile: (index: number) => void;
  onClearFiles: () => void;
  onUploadSubmit: (e: React.FormEvent) => void;
}

export function MediaUploadTab({
  selectedUploadEvent,
  onClearSelectedEvent,
  uploadEventFilterTab,
  onFilterTabChange,
  uploadEventSearch,
  onSearchChange,
  openCount,
  closedCount,
  visibleUploadEvents,
  isLoadingEvents,
  mediaCountByEventTitle,
  canManageMedia,
  canViewGallery,
  togglingEventId,
  dragActive,
  selectedFiles,
  uploadCaption,
  onUploadCaptionChange,
  isUploading,
  uploadProgress,
  onSelectUploadEvent,
  onOpenNewEventDialog,
  onOpenEditEventDialog,
  onDeleteEvent,
  onToggleEventStatus,
  onBrowseEventGallery,
  onDrag,
  onDrop,
  onProcessFiles,
  onRemoveFile,
  onClearFiles,
  onUploadSubmit,
}: MediaUploadTabProps) {
  return (
    <div className="space-y-5">
      {!selectedUploadEvent ? (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-outline-variant/50 pb-3">
            <div className="flex items-center gap-2 overflow-x-auto py-0.5">
              <button
                type="button"
                onClick={() => onFilterTabChange('open')}
                className={cn(
                  'px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2',
                  uploadEventFilterTab === 'open'
                    ? 'bg-primary text-on-primary shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                )}
              >
                <span>Open Events</span>
                <span
                  className={cn(
                    'text-[11px] px-2 py-0.5 rounded-full font-mono font-medium',
                    uploadEventFilterTab === 'open'
                      ? 'bg-white/20 text-white'
                      : 'bg-surface-container text-on-surface-variant'
                  )}
                >
                  {openCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onFilterTabChange('closed')}
                className={cn(
                  'px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2',
                  uploadEventFilterTab === 'closed'
                    ? 'bg-primary text-on-primary shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                )}
              >
                <span>Closed Events</span>
                <span
                  className={cn(
                    'text-[11px] px-2 py-0.5 rounded-full font-mono font-medium',
                    uploadEventFilterTab === 'closed'
                      ? 'bg-white/20 text-white'
                      : 'bg-surface-container text-on-surface-variant'
                  )}
                >
                  {closedCount}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                <Input
                  value={uploadEventSearch}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search events..."
                  className="h-9 pl-8 rounded-full text-xs bg-surface-container-lowest border-outline-variant/60"
                />
              </div>

              {canManageMedia && (
                <Button
                  type="button"
                  size="sm"
                  onClick={onOpenNewEventDialog}
                  className="h-9 rounded-xl text-xs font-semibold shrink-0 gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Event</span>
                </Button>
              )}
            </div>
          </div>

          {isLoadingEvents ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-surface-container/60 border border-outline-variant/40 h-64 animate-pulse"
                />
              ))}
            </div>
          ) : visibleUploadEvents.length === 0 ? (
            <div className="bg-surface-container-lowest p-10 rounded-xl border border-dashed border-outline-variant text-center space-y-3">
              <Clock className="w-8 h-8 text-outline mx-auto" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-on-surface">
                  {uploadEventFilterTab === 'open'
                    ? 'No open upload events right now'
                    : 'No closed events yet'}
                </h3>
                <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                  {uploadEventFilterTab === 'open'
                    ? closedCount > 0
                      ? 'Check Closed Events to browse past albums in Gallery, or wait for an upcoming event.'
                      : 'Upcoming event dropboxes will appear here when created.'
                    : 'Events that close or reach their deadline will show here for Gallery browsing.'}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2">
                {uploadEventFilterTab === 'open' && closedCount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onFilterTabChange('closed')}
                    className="rounded-lg text-xs"
                  >
                    View Closed Events
                  </Button>
                )}
                {canManageMedia && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={onOpenNewEventDialog}
                    className="rounded-lg text-xs gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Event</span>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleUploadEvents.map((evt) => {
                const isOpenNow = isMediaUploadEventOpen(evt);
                const count = mediaCountByEventTitle.get(evt.title.trim().toLowerCase()) || 0;

                return (
                  <article
                    key={evt.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectUploadEvent(evt)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectUploadEvent(evt);
                      }
                    }}
                    className="group cursor-pointer rounded-xl bg-surface-container-lowest border border-outline-variant/60 hover:border-primary/50 hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative h-36 bg-surface-container/60 border-b border-outline-variant/40 overflow-hidden">
                        {evt.bannerUrl ? (
                          <CampusImage
                            src={evt.bannerUrl}
                            alt={evt.title}
                            fill
                            sizes="(max-width: 768px) 100vw, 33vw"
                            unoptimized
                            loaderVariant="gemini"
                            className="object-cover group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-surface-container to-surface-container-high text-on-surface-variant/40">
                            <Camera className="w-8 h-8" />
                          </div>
                        )}

                        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              'text-[11px] font-medium px-2 py-0.5 rounded-full backdrop-blur-sm border',
                              isOpenNow
                                ? 'bg-emerald-600/90 text-white border-emerald-400/40'
                                : 'bg-zinc-900/80 text-zinc-100 border-zinc-700/60'
                            )}
                          >
                            {isOpenNow ? 'Open' : 'Closed'}
                          </span>

                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-black/65 text-white backdrop-blur-sm">
                            {evt.albumCategory}
                          </span>
                        </div>
                      </div>

                      <div className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-on-surface line-clamp-1 group-hover:text-primary transition-colors">
                            {evt.title}
                          </h3>
                          {canManageMedia && (
                            <div
                              className="flex items-center gap-0.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={togglingEventId === evt.id}
                                onClick={() => onToggleEventStatus(evt)}
                                className="p-1 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                                title={isOpenNow ? 'Close uploads' : 'Reopen uploads'}
                                aria-label={isOpenNow ? 'Close uploads' : 'Reopen uploads'}
                              >
                                {isOpenNow ? (
                                  <ToggleRight className="w-4 h-4 text-emerald-600" />
                                ) : (
                                  <ToggleLeft className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenEditEventDialog(evt)}
                                className="p-1 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                                title="Edit event"
                                aria-label="Edit event"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteEvent(evt)}
                                className="p-1 rounded-md text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                                title="Delete event"
                                aria-label="Delete event"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {evt.description ? (
                          <p className="text-xs text-on-surface-variant line-clamp-2 min-h-[2rem]">
                            {evt.description}
                          </p>
                        ) : (
                          <p className="text-xs text-on-surface-variant/70 italic min-h-[2rem]">
                            {isOpenNow
                              ? 'Tap to upload photos & videos for this event.'
                              : 'Submissions have closed for this event.'}
                          </p>
                        )}

                        {evt.closesAt && (
                          <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant pt-0.5">
                            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {isOpenNow
                                ? `${computeUrgencyText(evt.closesAt)} · ${formatDateWithTime(evt.closesAt)}`
                                : `Closed · ${formatDateWithTime(evt.closesAt)}`}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-4 py-2.5 border-t border-outline-variant/40 bg-surface-container-low/40 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] text-on-surface-variant font-mono">
                        {count} {count === 1 ? 'item' : 'items'}
                      </span>

                      {isOpenNow ? (
                        <span className="inline-flex items-center gap-1 font-medium text-primary">
                          <UploadCloud className="w-3.5 h-3.5" />
                          Upload Media
                        </span>
                      ) : canViewGallery ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onBrowseEventGallery(evt.title);
                          }}
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <Images className="w-3.5 h-3.5" />
                          Browse Gallery
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-on-surface-variant">
                          <Lock className="w-3.5 h-3.5" />
                          Closed
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-5 max-w-3xl mx-auto">
          <div className="flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearSelectedEvent}
              className="gap-1.5 text-xs -ml-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Upload Events</span>
            </Button>

            {canManageMedia && (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={togglingEventId === selectedUploadEvent.id}
                  onClick={() => onToggleEventStatus(selectedUploadEvent)}
                  className="rounded-lg text-xs h-8 gap-1.5"
                >
                  {isMediaUploadEventOpen(selectedUploadEvent) ? (
                    <>
                      <ToggleRight className="w-4 h-4 text-emerald-600" />
                      <span>Close Event</span>
                    </>
                  ) : (
                    <>
                      <ToggleLeft className="w-4 h-4" />
                      <span>Reopen Event</span>
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenEditEventDialog(selectedUploadEvent)}
                  className="rounded-lg text-xs h-8 px-2.5"
                  title="Edit event"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onDeleteEvent(selectedUploadEvent)}
                  className="rounded-lg text-xs h-8 px-2.5 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                  title="Delete event"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-surface-container-lowest border border-outline-variant/60 overflow-hidden">
            {selectedUploadEvent.bannerUrl && (
              <div className="relative h-44 sm:h-52 w-full bg-surface-container border-b border-outline-variant/50 overflow-hidden">
                <CampusImage
                  src={selectedUploadEvent.bannerUrl}
                  alt={selectedUploadEvent.title}
                  fill
                  sizes="100vw"
                  unoptimized
                  loaderVariant="gemini"
                  className="object-cover"
                />
              </div>
            )}
            <div className="p-5 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'text-[11px] font-medium px-2 py-0.5 rounded border',
                    isMediaUploadEventOpen(selectedUploadEvent)
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                      : 'bg-surface-container text-on-surface-variant border-outline-variant/60'
                  )}
                >
                  {isMediaUploadEventOpen(selectedUploadEvent) ? 'Uploads Open' : 'Uploads Closed'}
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-surface-container text-on-surface-variant">
                  {selectedUploadEvent.albumCategory}
                </span>
                {selectedUploadEvent.closesAt && (
                  <span className="text-[11px] text-on-surface-variant flex items-center gap-1">
                    <CalendarClock className="w-3 h-3" />
                    {isMediaUploadEventOpen(selectedUploadEvent)
                      ? `Closes ${formatDateWithTime(selectedUploadEvent.closesAt)}`
                      : `Closed ${formatDateWithTime(selectedUploadEvent.closesAt)}`}
                  </span>
                )}
              </div>
              <h2 className="text-lg font-bold text-on-surface">{selectedUploadEvent.title}</h2>
              {selectedUploadEvent.description && (
                <p className="text-xs text-on-surface-variant">
                  {selectedUploadEvent.description}
                </p>
              )}
            </div>
          </div>

          {!isMediaUploadEventOpen(selectedUploadEvent) ? (
            <div className="bg-surface-container-lowest p-8 rounded-xl border border-dashed border-outline-variant text-center space-y-3">
              <Clock className="w-8 h-8 text-outline mx-auto" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-on-surface">
                  Submissions for &ldquo;{selectedUploadEvent.title}&rdquo; are closed
                </h3>
                <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                  {canViewGallery
                    ? 'You can still explore uploaded photos and videos from this event in the Gallery.'
                    : 'Uploads are no longer accepted for this event.'}
                </p>
              </div>
              {canViewGallery && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onBrowseEventGallery(selectedUploadEvent.title)}
                  className="rounded-lg text-xs bg-primary text-on-primary gap-1.5"
                >
                  <Images className="w-3.5 h-3.5" />
                  <span>Browse Gallery</span>
                </Button>
              )}
            </div>
          ) : (
            <form onSubmit={onUploadSubmit} className="space-y-4">
              <div
                onDragEnter={onDrag}
                onDragLeave={onDrag}
                onDragOver={onDrag}
                onDrop={onDrop}
                className={cn(
                  'p-8 rounded-xl border-2 border-dashed text-center transition-colors flex flex-col items-center justify-center space-y-2.5 cursor-pointer',
                  dragActive
                    ? 'border-primary bg-primary/5'
                    : 'border-outline-variant/80 bg-surface-container-lowest hover:border-primary/50'
                )}
                onClick={() => document.getElementById('media-file-input')?.click()}
              >
                <input
                  id="media-file-input"
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={(e) => e.target.files && onProcessFiles(e.target.files)}
                  className="hidden"
                />
                <UploadCloud className="w-8 h-8 text-primary" />
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-on-surface">
                    Drop photos or videos here, or click to browse
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Saved directly into &ldquo;{selectedUploadEvent.title}&rdquo; on Google Drive
                    (JPG, PNG, WebP, GIF, MP4, WebM, MOV up to 50 MB)
                  </p>
                </div>
              </div>

              {selectedFiles.length > 0 && (
                <div className="space-y-2 bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/60">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-on-surface">
                      Queue ({selectedFiles.length} {selectedFiles.length === 1 ? 'file' : 'files'})
                    </span>
                    <button
                      type="button"
                      onClick={onClearFiles}
                      className="text-rose-600 hover:underline text-xs"
                    >
                      Clear all
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    {selectedFiles.map((f, idx) => (
                      <div
                        key={idx}
                        className="relative rounded-lg overflow-hidden aspect-video bg-surface-container border border-outline-variant/40"
                      >
                        {f.mediaType === 'image' ? (
                          <CampusImage
                            src={f.previewUrl}
                            alt="Preview"
                            fill
                            sizes="200px"
                            unoptimized
                            loaderVariant="subtle"
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-black flex items-center justify-center text-white">
                            <Film className="w-5 h-5 text-zinc-400" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveFile(idx)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-white hover:bg-rose-600 transition-colors"
                          title="Remove"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/60 space-y-3.5">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Caption (Optional)</Label>
                  <Textarea
                    value={uploadCaption}
                    onChange={(e) => onUploadCaptionChange(e.target.value)}
                    placeholder="Brief description of the moment..."
                    rows={2}
                    className="rounded-lg text-xs resize-none"
                  />
                </div>

                {isUploading && (
                  <div className="w-full h-1.5 bg-surface-container rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}

                <div className="pt-1 flex justify-end">
                  <Button
                    type="submit"
                    disabled={isUploading || selectedFiles.length === 0}
                    className="rounded-lg text-xs bg-primary text-on-primary font-medium px-5"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                        <span>Uploading ({uploadProgress}%)</span>
                      </>
                    ) : (
                      `Upload ${selectedFiles.length} file(s)`
                    )}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
