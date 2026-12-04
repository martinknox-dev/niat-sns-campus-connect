'use client';

import React from 'react';
import Link from 'next/link';
import {
  Users,
  Sparkles,
  CheckCircle2,
  Trash2,
  Edit3,
  Flag,
  MessageSquare,
  Clock,
  Crown,
  Calendar,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/user-avatar';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import type { PostViewStat } from '@/hooks/usePostViews';
import {
  getRealMemberCount,
  type JoinRequest,
  type PostMessage,
  type TeamPost,
  type TeamReportingTarget,
} from '../types';

export interface SquadCardProps {
  post: TeamPost;
  viewStat?: PostViewStat;
  onRecordView: (id?: string | null) => Promise<void> | void;
  requests: JoinRequest[];
  messages: PostMessage[];
  currentUserId?: string;
  canModify: boolean;
  canManageRequests?: boolean;
  onOpenDiscussion: (post: TeamPost) => void;
  onViewMembers: (post: TeamPost) => void;
  onRequestJoin: (post: TeamPost) => void;
  onAcceptInvitation: (post: TeamPost) => void;
  onManageRequests: (post: TeamPost) => void;
  onEditPost: (post: TeamPost) => void;
  onDeletePost: (post: TeamPost) => void;
  onReportPost: (target: TeamReportingTarget) => void;
}

export function SquadCard({
  post,
  viewStat,
  onRecordView,
  requests,
  messages,
  currentUserId,
  canModify,
  canManageRequests,
  onOpenDiscussion,
  onViewMembers,
  onRequestJoin,
  onAcceptInvitation,
  onManageRequests,
  onEditPost,
  onDeletePost,
  onReportPost,
}: SquadCardProps) {
  const realCount = getRealMemberCount(post);
  const pendingReqs = requests.filter((r) => r.status === 'pending');

  const isAuthor = currentUserId === post.author_id;
  const myMemberEntry = post.members?.find((m) => m.id === currentUserId);
  const isInvited = myMemberEntry?.status === 'invited';
  const isMember = isAuthor || (Boolean(myMemberEntry) && !isInvited);
  const hasRequested = requests.some(
    (r) => r.applicant_id === currentUserId && r.status === 'pending'
  );
  const isFull = post.slots_capacity !== null && realCount >= post.slots_capacity;

  return (
    <PostVisibilityTracker postId={post.id} recordView={onRecordView} className="h-full">
      <div className="h-full group rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-5 shadow-xs hover:shadow-md hover:border-primary/40 transition-all flex flex-col justify-between gap-4">
        <div className="space-y-3">
          {/* Top Row: Event Tag & Capacity */}
          <div className="flex items-start justify-between gap-3">
            {post.source_type && post.source_id ? (
              <Link
                href={
                  post.source_type === 'event'
                    ? `/events#event-${encodeURIComponent(post.source_id)}`
                    : `/opportunities#opportunity-${encodeURIComponent(post.source_id)}`
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary hover:bg-primary/20 text-[11px] font-bold transition-colors"
                title={`View linked ${post.source_type}`}
              >
                <Calendar className="h-3 w-3 shrink-0" />
                <span className="truncate max-w-[180px]">{post.event}</span>
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-bold">
                <Calendar className="h-3 w-3 shrink-0" />
                <span className="truncate max-w-[180px]">{post.event}</span>
              </span>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              <PostViewBadge
                targetType="team"
                targetId={post.id}
                targetTitle={post.project_name}
                stat={viewStat}
              />
            <button
              type="button"
              onClick={() => onViewMembers(post)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                isFull
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                  : 'bg-surface-container-high text-on-surface hover:bg-primary/15 hover:text-primary'
              }`}
              title="View Squad Members"
            >
              <Users className="h-3 w-3" />
              <span>
                {realCount}
                {post.slots_capacity ? ` / ${post.slots_capacity}` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Title & Description */}
        <div>
          <h3
            onClick={() => onOpenDiscussion(post)}
            className="text-lg font-extrabold text-on-surface group-hover:text-primary transition-colors cursor-pointer line-clamp-1"
          >
            {post.project_name}
          </h3>
          <p className="mt-1.5 text-sm text-on-surface-variant line-clamp-3 leading-relaxed">
            {post.description}
          </p>
        </div>

        {/* Skills Chips */}
        {post.looking_for && post.looking_for.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {post.looking_for.slice(0, 5).map((skill) => (
              <span
                key={skill}
                className="px-2 py-0.5 rounded-md bg-surface-container text-[11px] font-medium text-on-surface-variant border border-outline-variant/40"
              >
                {skill}
              </span>
            ))}
            {post.looking_for.length > 5 && (
              <span className="px-2 py-0.5 rounded-md bg-surface-container text-[11px] font-medium text-on-surface-variant">
                +{post.looking_for.length - 5}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer: Author + Actions */}
      <div className="pt-3 border-t border-outline-variant/40 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <UserAvatar name={post.author_name} size="sm" className="ring-0 font-bold" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-on-surface truncate">
                  {post.author_name}
                </span>
                <Crown className="h-3 w-3 text-amber-500 shrink-0" />
              </div>
              <p className="text-[11px] text-on-surface-variant truncate">
                {post.author_role || 'Squad Organizer'}
                {post.author_section ? ` • Sec-${post.author_section}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {canModify && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-on-surface-variant hover:text-primary"
                  onClick={() => onEditPost(post)}
                  title="Edit Squad"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-on-surface-variant hover:text-error"
                  onClick={() => onDeletePost(post)}
                  title="Delete Squad"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-on-surface-variant hover:text-amber-600"
              onClick={() =>
                onReportPost({
                  type: 'team_post',
                  id: post.id,
                  title: `Squad: ${post.project_name}`,
                  issuer: post.author_name,
                })
              }
              title="Report Squad"
            >
              <Flag className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Action Row */}
        <div className="flex items-center gap-2">
          {(isAuthor || canManageRequests) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 rounded-xl gap-1.5 text-xs font-semibold relative"
              onClick={() => onManageRequests(post)}
            >
              <Users className="h-3.5 w-3.5" />
              Requests ({pendingReqs.length})
              {pendingReqs.length > 0 && (
                <span className="ml-1 inline-flex h-2 w-2 rounded-full bg-primary animate-pulse" />
              )}
            </Button>
          )}
          {!isAuthor && (isInvited ? (
            <Button
              type="button"
              size="sm"
              className="flex-1 rounded-xl gap-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white"
              onClick={() => onAcceptInvitation(post)}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Accept Invite
            </Button>
          ) : isMember ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled
              className="flex-1 rounded-xl gap-1.5 text-xs font-semibold"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Joined
            </Button>
          ) : hasRequested ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled
              className="flex-1 rounded-xl gap-1.5 text-xs font-semibold"
            >
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Pending
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={isFull}
              className="flex-1 rounded-xl gap-1.5 text-xs font-semibold"
              onClick={() => onRequestJoin(post)}
            >
              <UserPlus className="h-3.5 w-3.5" />
              {isFull ? 'Squad Full' : 'Request Join'}
            </Button>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-xl gap-1.5 text-xs font-semibold"
            onClick={() => onOpenDiscussion(post)}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>{messages.length}</span>
          </Button>
        </div>
      </div>
      </div>
    </PostVisibilityTracker>
  );
}
