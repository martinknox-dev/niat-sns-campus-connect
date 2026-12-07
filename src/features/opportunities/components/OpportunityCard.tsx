'use client';

import React from 'react';
import Link from 'next/link';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit3,
  ExternalLink,
  Flag,
  Heart,
  MoreVertical,
  ShieldCheck,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { UserAvatar } from '@/components/ui/user-avatar';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import type { PostViewStat } from '@/hooks/usePostViews';
import { formatDeadlineDisplay } from '@/lib/dateUtils';
import type { OpportunityItem } from '../types';

export interface OpportunityCardProps {
  item: OpportunityItem;
  currentUserId?: string;
  isDeveloper: boolean;
  canManage: boolean;
  canReport: boolean;
  isApplied: boolean;
  viewStat?: PostViewStat;
  onRecordView: (id: string) => void;
  onToggleLike: (item: OpportunityItem) => void;
  onReport: (item: OpportunityItem) => void;
  onApprove: (item: OpportunityItem) => void;
  onEdit: (item: OpportunityItem) => void;
  onDelete: (item: OpportunityItem) => void;
  onApply: (id: string, applyUrl: string) => void;
}

export function OpportunityCard({
  item,
  currentUserId,
  isDeveloper,
  canManage,
  canReport,
  isApplied,
  viewStat,
  onRecordView,
  onToggleLike,
  onReport,
  onApprove,
  onEdit,
  onDelete,
  onApply,
}: OpportunityCardProps) {
  const isLiked = Boolean(currentUserId && item.liked_by?.includes(currentUserId));
  const isPending = item.status === 'pending_review';

  return (
    <PostVisibilityTracker
      postId={item.id}
      recordView={(id) => {
        if (id) onRecordView(id);
      }}
      className="h-full"
    >
      <div
        id={`opportunity-${item.id}`}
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
                {item.type}
              </span>
              {item.participation_type && (
                <span className="font-mono text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface border border-outline-variant/40 flex items-center gap-1">
                  {item.participation_type === 'Team' ? (
                    <Users className="w-3 h-3 text-primary" />
                  ) : (
                    <User className="w-3 h-3 text-secondary" />
                  )}
                  <span>{item.participation_type}</span>
                </span>
              )}
              {isPending && (
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-700 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>Pending Review</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-1 font-mono text-xs text-on-surface-variant">
                <Calendar className="w-3.5 h-3.5" />
                <span>Closes {formatDeadlineDisplay(item.deadline)}</span>
              </div>
              {(canManage || canReport) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="p-1 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors"
                      title="More Actions"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40 rounded-xl">
                    {canManage && (
                      <>
                        <DropdownMenuItem
                          onClick={() => onEdit(item)}
                          className="text-xs cursor-pointer gap-2"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                          <span>Edit</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => onDelete(item)}
                          className="text-xs text-rose-600 hover:text-rose-700 cursor-pointer gap-2"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </DropdownMenuItem>
                      </>
                    )}
                    {canReport && (
                      <>
                        {canManage && <DropdownMenuSeparator />}
                        <DropdownMenuItem
                          onClick={() => onReport(item)}
                          className="text-xs text-amber-700 cursor-pointer gap-2"
                        >
                          <Flag className="w-3.5 h-3.5 text-amber-600" />
                          <span>Report</span>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-base font-bold font-sans text-primary">{item.title}</h3>
            <div className="flex items-center gap-2 flex-wrap text-xs text-secondary font-medium mt-1">
              <div className="flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5" />
                <span>{item.issuer}</span>
              </div>
              {item.creator?.full_name && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-on-surface-variant">
                  <span>•</span>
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
              <PostViewBadge
                targetType="opportunity"
                targetId={item.id}
                targetTitle={item.title}
                stat={viewStat}
              />
            </div>
          </div>

          <p className="text-xs text-on-surface-variant font-sans leading-relaxed">
            {item.description}
          </p>

          <div className="flex flex-wrap gap-1.5">
            {(item.tags || []).map((tag) => (
              <span
                key={tag}
                className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface"
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>

        <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            {item.reward && item.reward.trim() && (
              <div className="flex items-center gap-1 font-mono text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                <DollarSign className="w-3.5 h-3.5" />
                <span>{item.reward}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => onToggleLike(item)}
              className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-colors ${
                isLiked
                  ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/40'
                  : 'text-on-surface-variant hover:text-rose-500 hover:bg-surface-container'
              }`}
              title={isLiked ? 'Unlike' : 'Like'}
            >
              <Heart
                className={`w-3.5 h-3.5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`}
              />
              <span className="font-mono text-[11px] font-semibold">
                {item.likes_count || 0}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {canManage && isPending && (
              <Button
                type="button"
                size="sm"
                onClick={() => onApprove(item)}
                className="h-7 px-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Approve</span>
              </Button>
            )}

            {item.participation_type === 'Team' && (
              <Button
                asChild
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full text-xs gap-1 border-secondary/30 bg-secondary/10 text-secondary hover:bg-secondary/20"
              >
                <Link
                  href={`/teams?create=1&event=${encodeURIComponent(item.title)}&sourceType=opportunity&sourceId=${encodeURIComponent(item.id)}`}
                  title="Create a squad post in Team Finder for this opportunity"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Find Team</span>
                </Link>
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={() => {
                onRecordView(item.id);
                onApply(item.id, item.apply_url);
              }}
              className={`rounded-full text-xs gap-1.5 ${
                isApplied
                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                  : 'bg-primary text-on-primary hover:bg-primary-container shadow-2xs'
              }`}
            >
              {isApplied ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Applied</span>
                </>
              ) : (
                <>
                  <span>Apply</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </PostVisibilityTracker>
  );
}
