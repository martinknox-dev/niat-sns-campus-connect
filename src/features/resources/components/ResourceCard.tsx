'use client';

import React from 'react';
import { CampusImage } from '@/components/shared/CampusImage';
import {
  Download,
  ExternalLink,
  FileText,
  Globe,
  HardDrive,
  Play,
  ThumbsUp,
  Trash2,
  Youtube,
} from 'lucide-react';
import { UserAvatar } from '@/components/ui/user-avatar';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import type { PostViewStat } from '@/hooks/usePostViews';
import { formatRelativeTime } from '@/lib/dateUtils';
import { extractDriveFileId, getDriveMediaStreamUrl } from '@/lib/storage';
import { cn, safeExternalUrl } from '@/lib/utils';
import { extractYouTubeVideoId, type ResourceItem } from '../types';

export interface ResourceCardProps {
  item: ResourceItem;
  currentUserId?: string;
  canDelete: boolean;
  viewStat?: PostViewStat;
  onRecordView: (id: string) => void;
  onOpenVideo: (video: { id: string; title: string; youtubeId: string }) => void;
  onOpenDrivePreview: (preview: { title: string; previewUrl: string }) => void;
  onToggleUpvote: (item: ResourceItem) => void;
  onDelete: (item: ResourceItem) => void;
}

export function ResourceCard({
  item,
  currentUserId,
  canDelete,
  viewStat,
  onRecordView,
  onOpenVideo,
  onOpenDrivePreview,
  onToggleUpvote,
  onDelete,
}: ResourceCardProps) {
  const youtubeId =
    item.resource_type === 'youtube' ? extractYouTubeVideoId(item.url) : null;
  const hasUpvoted = Boolean(currentUserId && item.upvoted_by?.includes(currentUserId));
  const safeHref = safeExternalUrl(item.url);

  return (
    <PostVisibilityTracker
      postId={item.id}
      recordView={(id) => {
        if (id) onRecordView(id);
      }}
      className="h-full"
    >
      <div className="h-full bg-surface-container-lowest rounded-2xl border border-outline-variant/70 shadow-xs flex flex-col justify-between overflow-hidden hover:border-primary/40 transition-all group">
        {item.resource_type === 'youtube' && youtubeId ? (
          <div
            onClick={() => {
              onRecordView(item.id);
              onOpenVideo({ id: item.id, title: item.title, youtubeId });
            }}
            className="relative aspect-video bg-black cursor-pointer overflow-hidden group/thumb"
          >
            <CampusImage
              src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`}
              alt={item.title}
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              loaderVariant="gemini"
              className="object-cover group-hover/thumb:scale-105"
            />
            <div className="absolute inset-0 bg-black/30 group-hover/thumb:bg-black/10 transition-colors flex items-center justify-center">
              <div className="w-12 h-12 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg group-hover/thumb:scale-110 transition-transform">
                <Play className="w-5 h-5 ml-0.5 fill-current" />
              </div>
            </div>
            <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white font-mono text-[10px] flex items-center gap-1">
              <Youtube className="w-3 h-3 text-rose-400" />
              <span>YouTube</span>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-surface-container/40 border-b border-outline-variant/40 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {item.resource_type === 'pdf' ? (
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
              ) : item.resource_type === 'drive' ? (
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <HardDrive className="w-4 h-4" />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Globe className="w-4 h-4" />
                </div>
              )}
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                {item.resource_type}
              </span>
            </div>

            <div className="flex items-center gap-1">
              {(item.resource_type === 'pdf' || item.resource_type === 'drive') &&
                extractDriveFileId(item.url) && (
                  <button
                    type="button"
                    onClick={() => {
                      onRecordView(item.id);
                      const driveId = extractDriveFileId(item.url);
                      if (driveId) {
                        onOpenDrivePreview({
                          title: item.title,
                          previewUrl: getDriveMediaStreamUrl(driveId),
                        });
                      }
                    }}
                    className="px-2 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 text-[11px] font-semibold transition-colors"
                    title="Preview in viewer"
                  >
                    Preview
                  </button>
                )}
              {safeHref && (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors"
                  title="Open external link"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        )}

        <div className="p-4 space-y-2.5 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-sans font-bold text-sm text-on-surface line-clamp-2 leading-snug">
              {item.title}
            </h3>
          </div>

          {item.description && (
            <p className="text-xs text-on-surface-variant line-clamp-2 leading-relaxed">
              {item.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary font-mono text-[10px] font-semibold">
              {item.subject_tag}
            </span>
            {item.semester_target && item.semester_target !== 'ALL' && (
              <span className="px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant font-mono text-[10px]">
                {item.semester_target}
              </span>
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-outline-variant/40 bg-surface-container/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserAvatar
              name={item.creator?.full_name || 'Member'}
              avatarUrl={item.creator?.avatar_url}
              size="xs"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-on-surface truncate">
                {item.creator?.full_name || 'Campus Member'}
              </p>
              <p className="text-[10px] text-on-surface-variant font-mono">
                {formatRelativeTime(item.created_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PostViewBadge
              targetType="resource"
              targetId={item.id}
              targetTitle={item.title}
              stat={viewStat}
            />

            <button
              type="button"
              onClick={() => onToggleUpvote(item)}
              className={cn(
                'px-2.5 py-1 rounded-lg border text-xs font-mono font-semibold flex items-center gap-1 transition-all',
                hasUpvoted
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-700 dark:text-emerald-300'
                  : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:text-primary hover:border-primary/40'
              )}
              title="Mark resource as helpful"
            >
              <ThumbsUp className={cn('w-3 h-3', hasUpvoted ? 'fill-current' : '')} />
              <span>{item.upvotes_count || 0}</span>
            </button>

            {item.resource_type === 'youtube' && youtubeId ? (
              <button
                type="button"
                onClick={() => {
                  onRecordView(item.id);
                  onOpenVideo({ id: item.id, title: item.title, youtubeId });
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Watch</span>
              </button>
            ) : safeHref ? (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onRecordView(item.id)}
                className="px-2.5 py-1 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold flex items-center gap-1 transition-all shadow-2xs"
              >
                {item.resource_type === 'pdf' ? (
                  <>
                    <Download className="w-3 h-3" />
                    <span>Read</span>
                  </>
                ) : (
                  <>
                    <ExternalLink className="w-3 h-3" />
                    <span>Open</span>
                  </>
                )}
              </a>
            ) : null}

            {canDelete && (
              <button
                type="button"
                onClick={() => onDelete(item)}
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                title="Delete resource"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </PostVisibilityTracker>
  );
}
