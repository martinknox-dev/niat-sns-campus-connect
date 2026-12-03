'use client';

import React from 'react';
import {
  Users,
  Send,
  Sparkles,
  CheckCircle2,
  Trash2,
  Edit3,
  Flag,
  MessageSquare,
  Clock,
  UserCheck,
  UserX,
  ArrowLeft,
  Loader2,
  Crown,
  Calendar,
  X,
  UserPlus,
  Check,
  EyeOff,
  LogOut,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/user-avatar';
import { RoleBadge } from '@/components/shared/RoleBadge';
import { SectionBadge } from '@/components/shared/SectionBadge';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import type { PostViewStat } from '@/hooks/usePostViews';
import { formatTime12h } from '@/lib/dateUtils';
import {
  getRealMemberCount,
  type JoinRequest,
  type PostMessage,
  type TeamPost,
  type TeamReportingTarget,
} from '../types';

export interface SquadDiscussionViewProps {
  post: TeamPost;
  viewStat?: PostViewStat;
  onRecordView: (id?: string | null) => Promise<void> | void;
  requests: JoinRequest[];
  messages: PostMessage[];
  currentUserId?: string;
  isDeveloper: boolean;
  isFaculty: boolean;
  canModifyPost: boolean;
  highlightedMessageId: string | null;
  discussionMessageInput: string;
  onDiscussionMessageInputChange: (val: string) => void;
  isSendingDiscussionMessage: boolean;
  messagesEndRef: React.RefObject<HTMLDivElement>;
  editingMessageId: string | null;
  editingMessageText: string;
  onEditingMessageTextChange: (val: string) => void;
  isSavingMessageEdit: boolean;
  getSenderMeta: (
    senderId: string,
    currentPostAuthorId: string | null
  ) => { roleBadge: string | null; sectionText: string | null; displayName: string };
  onCloseDiscussion: () => void;
  onSendMessage: () => void;
  onStartEditMessage: (msg: PostMessage) => void;
  onCancelEditMessage: () => void;
  onSaveMessageEdit: (msg: PostMessage) => void;
  onDeleteMessage: (msg: PostMessage) => void;
  onRequestJoin: (post: TeamPost) => void;
  onAcceptInvitation: (post: TeamPost) => void;
  onDeclineInvitation: (post: TeamPost) => void;
  onLeaveSquad?: (post: TeamPost) => void;
  onAcceptRequest: (post: TeamPost, req: JoinRequest) => void;
  onRejectRequest: (req: JoinRequest) => void;
  onManageRequests: (post: TeamPost) => void;
  onViewMembers: (post: TeamPost) => void;
  onEditPost: (post: TeamPost) => void;
  onDeletePost: (post: TeamPost) => void;
  onReportTarget: (target: TeamReportingTarget) => void;
}

export function SquadDiscussionView({
  post,
  viewStat,
  onRecordView,
  requests,
  messages,
  currentUserId,
  isDeveloper,
  isFaculty,
  canModifyPost,
  highlightedMessageId,
  discussionMessageInput,
  onDiscussionMessageInputChange,
  isSendingDiscussionMessage,
  messagesEndRef,
  editingMessageId,
  editingMessageText,
  onEditingMessageTextChange,
  isSavingMessageEdit,
  getSenderMeta,
  onCloseDiscussion,
  onSendMessage,
  onStartEditMessage,
  onCancelEditMessage,
  onSaveMessageEdit,
  onDeleteMessage,
  onRequestJoin,
  onAcceptInvitation,
  onDeclineInvitation,
  onLeaveSquad,
  onAcceptRequest,
  onRejectRequest,
  onManageRequests,
  onViewMembers,
  onEditPost,
  onDeletePost,
  onReportTarget,
}: SquadDiscussionViewProps) {
  const realCount = getRealMemberCount(post);
  const pendingRequests = requests.filter((r) => r.status === 'pending');

  const isAuthor = currentUserId === post.author_id;
  const myMemberEntry = post.members?.find((m) => m.id === currentUserId);
  const isInvited = myMemberEntry?.status === 'invited';
  const isMember = isAuthor || (Boolean(myMemberEntry) && !isInvited);
  const hasRequested = requests.some(
    (r) => r.applicant_id === currentUserId && r.status === 'pending'
  );
  const isFull = post.slots_capacity !== null && realCount >= post.slots_capacity;

  return (
    <PostVisibilityTracker postId={post.id} recordView={onRecordView}>
      <div className="space-y-6 animate-fade-in">
      {/* Top Navigation & Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCloseDiscussion}
            className="rounded-xl shrink-0"
            title="Back to Squads"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold text-on-surface truncate">
                {post.project_name}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-bold">
                <Calendar className="h-3 w-3" />
                {post.event}
              </span>
              <PostViewBadge
                targetType="team"
                targetId={post.id}
                targetTitle={post.project_name}
                stat={viewStat}
              />
            </div>
            <p className="text-xs text-on-surface-variant mt-1">
              Led by <span className="font-semibold text-on-surface">{post.author_name}</span> •{' '}
              {realCount}
              {post.slots_capacity ? ` / ${post.slots_capacity}` : ''} members
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAuthor ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl gap-1.5 font-semibold"
              onClick={() => onManageRequests(post)}
            >
              <Users className="h-4 w-4" />
              Requests ({pendingRequests.length})
            </Button>
          ) : isMember ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-bold">
                <CheckCircle2 className="h-4 w-4" />
                Squad Member
              </span>
              {onLeaveSquad && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl gap-1.5 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 border-rose-200 dark:border-rose-900"
                  onClick={() => onLeaveSquad(post)}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Leave Squad
                </Button>
              )}
            </div>
          ) : hasRequested ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-bold">
              <Clock className="h-4 w-4" />
              Request Pending
            </span>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={isFull}
              className="rounded-xl gap-1.5 font-semibold"
              onClick={() => onRequestJoin(post)}
            >
              <UserPlus className="h-4 w-4" />
              {isFull ? 'Squad Full' : 'Request to Join'}
            </Button>
          )}

          {canModifyPost && (
            <>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 rounded-xl"
                onClick={() => onEditPost(post)}
                title="Edit Squad"
              >
                <Edit3 className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 rounded-xl text-error hover:text-error"
                onClick={() => onDeletePost(post)}
                title="Delete Squad"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-xl text-on-surface-variant hover:text-amber-600"
            onClick={() =>
              onReportTarget({
                type: 'team_post',
                id: post.id,
                title: `Squad: ${post.project_name}`,
                issuer: post.author_name,
              })
            }
            title="Report Squad"
          >
            <Flag className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Pending Invitation Banner */}
      {isInvited && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-500/20 text-amber-600 flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-on-surface">
                You&apos;ve been invited to join {post.project_name}!
              </p>
              <p className="text-xs text-on-surface-variant">
                Accept to appear on the official squad roster or decline to remove yourself.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
              onClick={() => onAcceptInvitation(post)}
            >
              <Check className="h-4 w-4" />
              Accept Invite
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl gap-1.5"
              onClick={() => onDeclineInvitation(post)}
            >
              <X className="h-4 w-4" />
              Decline
            </Button>
          </div>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Live Squad Discussion Thread (2 cols) */}
        <div className="lg:col-span-2 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 flex flex-col h-[580px] overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-outline-variant/40 flex items-center justify-between bg-surface-container/40">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-bold text-on-surface">Squad Discussion Thread</h2>
            </div>
            <span className="text-xs text-on-surface-variant font-medium">
              {messages.length} {messages.length === 1 ? 'message' : 'messages'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 text-on-surface-variant">
                <MessageSquare className="h-10 w-10 mb-3 opacity-30" />
                <p className="text-sm font-semibold text-on-surface">No messages yet</p>
                <p className="text-xs max-w-xs mt-1">
                  Break the ice! Ask about stack expectations, roles, or meeting times.
                </p>
              </div>
            ) : (
              messages.map((msg) => {
                const isOwn = currentUserId === msg.sender_id;
                const isHighlighted = highlightedMessageId === msg.id;
                const meta = msg.sender_id
                  ? getSenderMeta(msg.sender_id, post.author_id)
                  : {
                      roleBadge: msg.sender_role || null,
                      sectionText: null,
                      displayName: msg.sender_name,
                    };
                const canDeleteMsg = isOwn || isDeveloper || isFaculty;

                return (
                  <div
                    key={msg.id}
                    id={`msg-${msg.id}`}
                    className={`group flex items-start gap-3 p-3 rounded-2xl transition-colors ${
                      isHighlighted
                        ? 'bg-primary/15 ring-2 ring-primary/40'
                        : 'hover:bg-surface-container/50'
                    }`}
                  >
                    <UserAvatar name={meta.displayName} size="md" className="ring-0 font-bold mt-0.5" />

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-on-surface">
                            {meta.displayName}
                          </span>
                          {meta.roleBadge && (
                            <RoleBadge
                              role={meta.roleBadge}
                              label={meta.roleBadge}
                              variant="compact"
                            />
                          )}
                          {meta.sectionText && (
                            <SectionBadge section={meta.sectionText.replace(/^Sec-/, '')} />
                          )}
                          <span className="text-[10px] text-on-surface-variant/70">
                            {formatTime12h(msg.created_at)}
                          </span>
                          {msg.is_edited && !msg.is_deleted && (
                            <span className="text-[10px] italic text-on-surface-variant/70">
                              (edited)
                            </span>
                          )}
                        </div>

                        {!msg.is_deleted && (
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {isOwn && (
                              <button
                                type="button"
                                onClick={() => onStartEditMessage(msg)}
                                className="p-1 rounded-md text-on-surface-variant hover:text-primary hover:bg-surface-container"
                                title="Edit message"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDeleteMsg && (
                              <button
                                type="button"
                                onClick={() => onDeleteMessage(msg)}
                                className="p-1 rounded-md text-on-surface-variant hover:text-error hover:bg-surface-container"
                                title="Delete message"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {!isOwn && (
                              <button
                                type="button"
                                onClick={() =>
                                  onReportTarget({
                                    type: 'team_message',
                                    id: msg.id,
                                    title: `Message in ${post.project_name}`,
                                    issuer: meta.displayName,
                                  })
                                }
                                className="p-1 rounded-md text-on-surface-variant hover:text-amber-600 hover:bg-surface-container"
                                title="Report message"
                              >
                                <Flag className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {msg.is_deleted ? (
                        <p className="mt-1 text-xs italic text-on-surface-variant/70 flex items-center gap-1.5">
                          <EyeOff className="h-3 w-3" />
                          Message removed by {msg.deleted_by_role || 'moderation'}
                          {msg.deleted_by_name ? ` (${msg.deleted_by_name})` : ''}.
                        </p>
                      ) : editingMessageId === msg.id ? (
                        <div className="mt-2 flex items-center gap-2">
                          <Input
                            value={editingMessageText}
                            onChange={(e) => onEditingMessageTextChange(e.target.value)}
                            className="h-8 text-xs rounded-lg"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                onSaveMessageEdit(msg);
                              } else if (e.key === 'Escape') {
                                onCancelEditMessage();
                              }
                            }}
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={isSavingMessageEdit}
                            onClick={() => onSaveMessageEdit(msg)}
                            className="h-8 px-2.5 text-xs rounded-lg"
                          >
                            Save
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={onCancelEditMessage}
                            className="h-8 px-2 text-xs rounded-lg"
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <p className="mt-1 text-sm text-on-surface whitespace-pre-wrap break-words leading-relaxed">
                          {msg.message}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Bottom Message Input Bar */}
          <div className="p-3 sm:p-4 border-t border-outline-variant/40 bg-surface-container/30 flex items-center gap-2">
            <Input
              value={discussionMessageInput}
              onChange={(e) => onDiscussionMessageInputChange(e.target.value)}
              placeholder={
                currentUserId
                  ? 'Write a message to this squad...'
                  : 'Sign in to join the squad discussion...'
              }
              disabled={!currentUserId || isSendingDiscussionMessage}
              className="flex-1 rounded-xl bg-surface-container-lowest"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onSendMessage();
                }
              }}
            />
            <Button
              type="button"
              disabled={!currentUserId || !discussionMessageInput.trim() || isSendingDiscussionMessage}
              onClick={onSendMessage}
              className="rounded-xl gap-1.5 shrink-0"
            >
              {isSendingDiscussionMessage ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
        </div>

        {/* Right Sidebar: Pitch, Organizer, Roster & Quick Pending Requests */}
        <div className="space-y-5">
          {/* Squad Pitch */}
          <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-bold text-on-surface">Squad Pitch</h3>
            <p className="text-sm text-on-surface-variant whitespace-pre-wrap leading-relaxed">
              {post.description}
            </p>
            {post.looking_for && post.looking_for.length > 0 && (
              <div className="pt-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant mb-2">
                  Looking For Skills
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {post.looking_for.map((skill) => (
                    <span
                      key={skill}
                      className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Squad Organizer */}
          <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-bold text-on-surface">Squad Organizer</h3>
            <div className="flex items-center gap-3">
              <UserAvatar name={post.author_name} size="lg" className="ring-0 font-bold" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold text-on-surface truncate">{post.author_name}</p>
                  <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                </div>
                <p className="text-xs text-on-surface-variant truncate">
                  {post.author_role || 'Squad Organizer'}
                  {post.author_section ? ` • Sec-${post.author_section}` : ''}
                </p>
              </div>
            </div>
          </div>

          {/* Squad Roster */}
          <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-on-surface">Squad Roster</h3>
              <button
                type="button"
                onClick={() => onViewMembers(post)}
                className="text-xs font-bold text-primary hover:underline"
              >
                View All ({realCount})
              </button>
            </div>
            <div className="space-y-2">
              {(post.members || []).slice(0, 5).map((member, idx) => (
                <div
                  key={member.id || `${member.name}-${idx}`}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl bg-surface-container/50"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <UserAvatar name={member.name} size="sm" className="ring-0 font-bold" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface truncate">
                        {member.name}
                      </p>
                      <p className="text-[10px] text-on-surface-variant truncate">
                        {member.role || 'Team Member'}
                        {member.section ? ` • Sec-${member.section}` : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      member.status === 'invited'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {member.status === 'invited' ? 'Invited' : 'Active'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Pending Requests (Author Only) */}
          {isAuthor && pendingRequests.length > 0 && (
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/60 p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-on-surface">
                  Pending Requests ({pendingRequests.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onManageRequests(post)}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  Manage All
                </button>
              </div>
              <div className="space-y-2">
                {pendingRequests.slice(0, 3).map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-container/50"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-on-surface truncate">
                        {req.applicant_name}
                      </p>
                      <p className="text-[10px] text-on-surface-variant truncate">
                        {req.applicant_roll_no || 'Student'}
                        {req.applicant_section ? ` • Sec-${req.applicant_section}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        size="icon"
                        className="h-7 w-7 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => onAcceptRequest(post, req)}
                        title="Accept"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-7 w-7 rounded-lg text-error"
                        onClick={() => onRejectRequest(req)}
                        title="Decline"
                      >
                        <UserX className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      </div>
    </PostVisibilityTracker>
  );
}
