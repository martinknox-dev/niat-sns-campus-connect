'use client';

import React from 'react';
import {
  Clock,
  Edit3,
  ExternalLink,
  Flag,
  Github,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/user-avatar';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import type { PostViewStat } from '@/hooks/usePostViews';
import { safeExternalUrl } from '@/lib/utils';
import type { ShowcaseProject } from '../types';

export interface ShowcaseCardProps {
  item: ShowcaseProject;
  currentUserId?: string;
  isDeveloper: boolean;
  canManage: boolean;
  canReport: boolean;
  viewStat?: PostViewStat;
  onRecordView: (id: string) => void;
  onToggleLike: (item: ShowcaseProject) => void;
  onReport: (item: ShowcaseProject) => void;
  onApprove: (item: ShowcaseProject) => void;
  onEdit: (item: ShowcaseProject) => void;
  onDelete: (item: ShowcaseProject) => void;
}

export function ShowcaseCard({
  item,
  currentUserId,
  isDeveloper,
  canManage,
  canReport,
  viewStat,
  onRecordView,
  onToggleLike,
  onReport,
  onApprove,
  onEdit,
  onDelete,
}: ShowcaseCardProps) {
  const isLiked = Boolean(currentUserId && item.liked_by?.includes(currentUserId));
  const isPending = item.status === 'pending_review';
  const safeGithubUrl = safeExternalUrl(
    /^https?:\/\//i.test(item.github_url.trim())
      ? item.github_url.trim()
      : `https://${item.github_url.trim()}`
  );
  const safeDemoUrl = item.demo_url
    ? safeExternalUrl(
        /^https?:\/\//i.test(item.demo_url.trim())
          ? item.demo_url.trim()
          : `https://${item.demo_url.trim()}`
      )
    : null;

  return (
    <PostVisibilityTracker
      postId={item.id}
      recordView={(id) => {
        if (id) onRecordView(id);
      }}
      className="h-full"
    >
      <div
        id={`item-${item.id}`}
        className={`h-full bg-surface-container-lowest p-5 rounded-2xl border shadow-xs flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all ${
          isPending
            ? 'border-amber-300 bg-amber-50/20 dark:border-amber-700/60'
            : 'border-surface-container'
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                {item.category}
              </span>
              {isPending && (
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-700 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>Pending Review</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onToggleLike(item)}
              className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border transition-colors ${
                isLiked
                  ? 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-surface-container bg-surface-container text-on-surface-variant hover:border-amber-400'
              }`}
              title={isLiked ? 'Starred' : 'Star project'}
            >
              <span>⭐</span>
              <span className="font-mono text-[11px] font-semibold">
                {item.stars || 0}
              </span>
            </button>
          </div>

          <div>
            <h3 className="text-base font-bold font-sans text-primary">{item.title}</h3>
            <div className="flex items-center gap-2 flex-wrap text-xs text-secondary mt-1">
              <span className="font-medium">By {item.team}</span>
              {item.creator?.full_name && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-md">
                  <UserAvatar
                    name={item.creator.full_name}
                    avatarUrl={item.creator.avatar_url}
                    size="xs"
                  />
                  <span>{item.creator.full_name}</span>
                </span>
              )}
              {isDeveloper && item.approver?.full_name && (
                <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md font-medium">
                  Accepted by: {item.approver.full_name}
                </span>
              )}
            </div>
          </div>

          <p className="text-xs text-on-surface-variant font-sans leading-relaxed line-clamp-3">
            {item.description}
          </p>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {(item.tech_stack || []).map((tech) => (
              <span
                key={tech}
                className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            {safeGithubUrl && (
              <a
                href={safeGithubUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onRecordView(item.id)}
                className="px-3 py-1.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface font-sans text-xs flex items-center gap-1.5 transition-colors"
              >
                <Github className="w-3.5 h-3.5" />
                <span>Code</span>
              </a>
            )}

            {safeDemoUrl && (
              <a
                href={safeDemoUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onRecordView(item.id)}
                className="px-3 py-1.5 rounded-full bg-primary text-on-primary hover:bg-primary-container font-sans text-xs flex items-center gap-1.5 transition-colors shadow-2xs"
              >
                <span>Demo</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <PostViewBadge
              targetType="showcase"
              targetId={item.id}
              targetTitle={item.title}
              stat={viewStat}
            />

            {canReport && (
              <button
                type="button"
                onClick={() => onReport(item)}
                className="p-1.5 text-on-surface-variant hover:text-amber-600 rounded-lg transition-colors"
                title="Report project"
              >
                <Flag className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {canManage && (
            <div className="flex items-center gap-1">
              {isPending && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onApprove(item)}
                  className="h-7 px-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold gap-1"
                  title="Approve & Publish"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>Approve</span>
                </Button>
              )}
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                title="Edit Project"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(item)}
                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                title="Delete Project"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </PostVisibilityTracker>
  );
}
