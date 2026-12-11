'use client';

import React from 'react';
import { CampusImage } from '@/components/shared/CampusImage';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Flag,
  Share2,
  Trash2,
} from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { PostViewBadge } from '@/components/modals/PostViewersDialog';
import type { PostViewStat } from '@/hooks/usePostViews';
import { getDriveMediaStreamUrl, getDrivePreviewUrl } from '@/lib/storage';
import { cn, isValidUuid } from '@/lib/utils';
import { isDirectVideoStreamUrl, type MediaItem } from '../types';

interface MediaLightboxDialogProps {
  activeItem: MediaItem | null;
  activeDriveId: string | null;
  lightboxIndex: number | null;
  lightboxImgSrc: string | null;
  lightboxUseIframeFallback: boolean;
  filteredMedia: MediaItem[];
  mediaViewStats: Record<string, PostViewStat>;
  canManageMedia: boolean;
  onClose: () => void;
  onSelectIndex: (idx: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onImageError: () => void;
  onDelete: (item: MediaItem) => void;
  onReport: (item: MediaItem) => void;
  onShare: (item: MediaItem) => void;
}

export function MediaLightboxDialog({
  activeItem,
  activeDriveId,
  lightboxIndex,
  lightboxImgSrc,
  lightboxUseIframeFallback,
  filteredMedia,
  mediaViewStats,
  canManageMedia,
  onClose,
  onSelectIndex,
  onPrev,
  onNext,
  onImageError,
  onDelete,
  onReport,
  onShare,
}: MediaLightboxDialogProps) {
  if (!activeItem) return null;

  return (
    <Dialog open={Boolean(activeItem)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-5xl p-0 overflow-hidden bg-zinc-950 border-zinc-800 text-white rounded-xl shadow-2xl">
        <div className="flex flex-col">
          <div className="px-4 py-2.5 pr-12 bg-zinc-900/90 border-b border-zinc-800 flex items-center justify-between text-xs text-zinc-300">
            <span className="truncate">
              {activeItem.eventTitle} • {activeItem.albumCategory}
            </span>
            <span className="font-mono text-[11px] text-zinc-400 shrink-0">
              {(lightboxIndex ?? 0) + 1} / {filteredMedia.length}
            </span>
          </div>

          <div className="relative w-full h-[60vh] flex items-center justify-center bg-black p-3">
            {activeItem.mediaType === 'video' ? (
              activeDriveId ? (
                <iframe
                  src={getDrivePreviewUrl(activeDriveId)}
                  title={activeItem.title}
                  allow="autoplay; fullscreen"
                  allowFullScreen
                  className="w-full h-full rounded-lg border-0 bg-black"
                />
              ) : isDirectVideoStreamUrl(activeItem.fullResUrl) ? (
                <video
                  src={activeItem.fullResUrl}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-full max-w-full rounded-lg"
                />
              ) : (
                <CampusImage
                  src={activeItem.fullResUrl}
                  alt={activeItem.title}
                  fill
                  sizes="90vw"
                  unoptimized
                  loaderVariant="gemini"
                  className="object-contain rounded-lg"
                />
              )
            ) : lightboxUseIframeFallback && activeDriveId ? (
              <iframe
                src={getDrivePreviewUrl(activeDriveId)}
                title={activeItem.title}
                allow="autoplay"
                className="w-full h-full rounded-lg border-0 bg-black"
              />
            ) : (
              <CampusImage
                src={lightboxImgSrc || activeItem.thumbnailUrl}
                alt={activeItem.title}
                fill
                sizes="90vw"
                unoptimized
                referrerPolicy="no-referrer"
                loaderVariant="gemini"
                onImageError={onImageError}
                className="object-contain rounded-lg select-none"
              />
            )}

            {lightboxIndex !== null && lightboxIndex > 0 && (
              <button
                type="button"
                onClick={onPrev}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center transition-colors"
                title="Previous"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {lightboxIndex !== null && lightboxIndex < filteredMedia.length - 1 && (
              <button
                type="button"
                onClick={onNext}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center transition-colors"
                title="Next"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {filteredMedia.length > 1 && (
            <div className="px-4 py-2 bg-zinc-950 border-t border-zinc-800/80 flex items-center gap-2 overflow-x-auto scrollbar-none">
              {filteredMedia.map((thumb, idx) => (
                <button
                  key={thumb.id}
                  type="button"
                  onClick={() => onSelectIndex(idx)}
                  className={cn(
                    'relative w-14 h-10 rounded overflow-hidden shrink-0 border-2 transition-opacity',
                    idx === lightboxIndex
                      ? 'border-primary opacity-100'
                      : 'border-transparent opacity-55 hover:opacity-90'
                  )}
                >
                  <CampusImage
                    src={thumb.thumbnailUrl}
                    alt={thumb.title}
                    fill
                    sizes="56px"
                    unoptimized
                    referrerPolicy="no-referrer"
                    loaderVariant="subtle"
                    className="object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          <div className="p-4 bg-zinc-900 border-t border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <h3 className="font-sans font-semibold text-sm text-white truncate">
                {activeItem.title}
              </h3>
              <div className="flex items-center gap-2 text-xs text-zinc-400 font-sans">
                <span className="truncate">Uploaded by {activeItem.uploadedBy.name}</span>
                <PostViewBadge
                  targetType="media"
                  targetId={activeItem.id}
                  targetTitle={activeItem.title}
                  stat={mediaViewStats[activeItem.id]}
                  fallbackCount={activeItem.viewsCount}
                  variant="dark"
                />
              </div>
            </div>

            <div className="flex items-center flex-wrap gap-2 shrink-0">
              {canManageMedia ? (
                <button
                  type="button"
                  onClick={() => onDelete(activeItem)}
                  className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-xs font-medium text-rose-300 hover:text-white flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              ) : (
                isValidUuid(activeItem.id) && (
                  <button
                    type="button"
                    onClick={() => onReport(activeItem)}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-xs font-medium text-amber-300 flex items-center gap-1.5 transition-colors"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Report</span>
                  </button>
                )
              )}

              {activeDriveId && (
                <a
                  href={getDriveMediaStreamUrl(activeDriveId)}
                  download={activeItem.title}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => onShare(activeItem)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>

              <a
                href={
                  activeDriveId
                    ? `https://drive.google.com/file/d/${encodeURIComponent(activeDriveId)}/view`
                    : activeItem.fullResUrl
                }
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Drive</span>
              </a>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
