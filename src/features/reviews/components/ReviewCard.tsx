'use client';

import React from 'react';
import {
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Github,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/user-avatar';
import { RoleBadge } from '@/components/shared/RoleBadge';
import { formatDateWithTime, formatRelativeTime } from '@/lib/dateUtils';
import { safeExternalUrl } from '@/lib/utils';
import { isReviewItemPending } from '../hooks/useReviews';
import type { UnifiedReviewItem } from '../types';

export interface ReviewCardProps {
  item: UnifiedReviewItem;
  isActing: boolean;
  canModerateReviews: boolean;
  canDirectPublishNotice: boolean;
  onDelete: (item: UnifiedReviewItem) => void;
  onEdit: (item: UnifiedReviewItem) => void;
  onApprove: (item: UnifiedReviewItem) => void;
}

export function ReviewCard({
  item,
  isActing,
  canModerateReviews,
  canDirectPublishNotice,
  onDelete,
  onEdit,
  onApprove,
}: ReviewCardProps) {
  const isPending = isReviewItemPending(item);
  const safeGithub = safeExternalUrl(item.githubUrl);
  const safeDemo = safeExternalUrl(item.demoUrl);
  const safeApply = safeExternalUrl(item.applyUrl);

  return (
    <div
      className={`bg-surface-container-lowest p-5 rounded-2xl border transition-all space-y-4 shadow-xs ${
        isPending
          ? 'border-amber-300 bg-amber-50/20 dark:border-amber-700/60 dark:bg-amber-950/10'
          : 'border-surface-container hover:border-outline-variant'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <UserAvatar
            name={item.authorName || 'Student'}
            avatarUrl={item.authorAvatarUrl}
            size="md"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-on-surface">
                {item.authorName}
              </span>
              {item.authorRoll && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-medium">
                  {item.authorRoll}
                </span>
              )}
              <RoleBadge role={item.authorRole || 'student'} variant="compact" />
            </div>
            <p className="text-[11px] text-on-surface-variant font-mono">
              Submitted {formatRelativeTime(item.createdAt)} •{' '}
              {formatDateWithTime(item.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {item.type === 'showcase' && (
            <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 font-semibold border border-purple-200 dark:border-purple-800 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Showcase Project
            </span>
          )}
          {item.type === 'opportunity' && (
            <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 font-semibold border border-teal-200 dark:border-teal-800 flex items-center gap-1">
              <Briefcase className="w-3 h-3" />
              Career Opportunity
            </span>
          )}
          {item.type === 'opportunity' && item.participationType && (
            <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface font-semibold border border-outline-variant/40 flex items-center gap-1">
              {item.participationType === 'Team' ? (
                <Users className="w-3 h-3 text-primary" />
              ) : (
                <User className="w-3 h-3 text-secondary" />
              )}
              <span>{item.participationType}</span>
            </span>
          )}
          {item.type === 'notice' && (
            <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800 flex items-center gap-1">
              <Layers className="w-3 h-3" />
              Circular Notice
            </span>
          )}

          {isPending ? (
            <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-700 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {item.status === 'pending_faculty_review'
                ? 'Faculty Review'
                : item.status === 'pending_general_review'
                  ? 'General Review'
                  : 'Pending Review'}
            </span>
          ) : (
            <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              Published
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-base font-bold text-on-surface font-sans">
          {item.title}
        </h3>
        <p className="text-xs text-on-surface-variant line-clamp-3 leading-relaxed whitespace-pre-line font-sans">
          {item.description}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-surface-container/60 text-xs">
        {item.category && (
          <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant font-medium">
            Category: {item.category}
          </span>
        )}
        {item.sessionVenue && (
          <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant">
            Venue: {item.sessionVenue}
          </span>
        )}

        {(item.techStack || item.tags || []).map((t, idx) => (
          <span
            key={idx}
            className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant"
          >
            #{t}
          </span>
        ))}

        {safeGithub && (
          <a
            href={safeGithub}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-[11px] text-primary hover:underline flex items-center gap-1 ml-auto"
          >
            <Github className="w-3.5 h-3.5" />
            Repo
          </a>
        )}

        {safeDemo && (
          <a
            href={safeDemo}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-[11px] text-primary hover:underline flex items-center gap-1 ml-2"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Live Demo
          </a>
        )}

        {safeApply && (
          <a
            href={safeApply}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-[11px] text-primary hover:underline flex items-center gap-1 ml-auto"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Apply Link
          </a>
        )}
      </div>

      {item.acceptedByName && (
        <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" />
          <span>Accepted &amp; Published by: {item.acceptedByName}</span>
        </div>
      )}

      {canModerateReviews && (
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-container">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onDelete(item)}
            className="rounded-xl text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 border-rose-200 dark:border-rose-900 gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reject</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEdit(item)}
            className="rounded-xl text-xs gap-1.5"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit &amp; Submit</span>
          </Button>

          {isPending && (item.type !== 'notice' || canDirectPublishNotice) && (
            <Button
              type="button"
              size="sm"
              onClick={() => onApprove(item)}
              disabled={isActing}
              className="rounded-xl text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-xs"
            >
              {isActing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>Approve Live</span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
