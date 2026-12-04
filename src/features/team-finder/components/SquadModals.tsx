'use client';

import React from 'react';
import {
  Users,
  ShieldCheck,
  UserCheck,
  UserX,
  Crown,
  Trash2,
  EyeOff,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/components/ui/user-avatar';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  getRealMemberCount,
  type JoinRequest,
  type PostMessage,
  type TeamPost,
} from '../types';

export interface ManageRequestsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post: TeamPost | null;
  requests: JoinRequest[];
  onAcceptRequest: (post: TeamPost, req: JoinRequest) => void;
  onRejectRequest: (req: JoinRequest) => void;
}

export function ManageRequestsDialog({
  open,
  onOpenChange,
  post,
  requests,
  onAcceptRequest,
  onRejectRequest,
}: ManageRequestsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] max-h-[90vh] overflow-y-auto rounded-2xl bg-surface-container-lowest border border-outline-variant/60">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-extrabold text-on-surface">
            <Users className="h-5 w-5 text-primary" />
            Manage Squad Requests
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            {post ? `Incoming applications for "${post.project_name}"` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {requests.length === 0 ? (
            <div className="text-center py-8 text-on-surface-variant text-sm">
              No join requests yet.
            </div>
          ) : (
            requests.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-container/50 border border-outline-variant/40"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar name={req.applicant_name} size="md" className="h-9 w-9 ring-0 font-bold" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-on-surface truncate">
                      {req.applicant_name}
                    </p>
                    <p className="text-xs text-on-surface-variant truncate">
                      {req.applicant_roll_no || 'Student'}
                      {req.applicant_section ? ` • Sec-${req.applicant_section}` : ''}
                    </p>
                  </div>
                </div>

                {req.status === 'pending' && post ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white h-8 px-2.5 text-xs gap-1"
                      onClick={() => onAcceptRequest(post, req)}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Accept
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl text-error h-8 px-2.5 text-xs gap-1"
                      onClick={() => onRejectRequest(req)}
                    >
                      <UserX className="h-3.5 w-3.5" />
                      Decline
                    </Button>
                  </div>
                ) : (
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize shrink-0 ${
                      req.status === 'accepted'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                        : 'bg-error/15 text-error'
                    }`}
                  >
                    {req.status}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface DeveloperDeleteMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  message: PostMessage | null;
  onAnonymousDelete: () => void;
  onPublicDelete: () => void;
}

export function DeveloperDeleteMessageDialog({
  open,
  onOpenChange,
  message,
  onAnonymousDelete,
  onPublicDelete,
}: DeveloperDeleteMessageDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-extrabold text-on-surface">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Developer Message Moderation
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            Choose how to remove this message from{' '}
            <span className="font-semibold text-on-surface">
              {message?.sender_name || 'user'}
            </span>
            .
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 py-2">
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start gap-2.5 rounded-xl h-auto py-3 px-4"
            onClick={onAnonymousDelete}
          >
            <Trash2 className="h-4 w-4 text-error shrink-0" />
            <div className="text-left">
              <p className="text-xs font-bold text-on-surface">Purge Permanently</p>
              <p className="text-[11px] text-on-surface-variant">
                Removes the row completely without leaving a moderation notice.
              </p>
            </div>
          </Button>

          <Button
            type="button"
            variant="outline"
            className="w-full justify-start gap-2.5 rounded-xl h-auto py-3 px-4"
            onClick={onPublicDelete}
          >
            <EyeOff className="h-4 w-4 text-amber-600 shrink-0" />
            <div className="text-left">
              <p className="text-xs font-bold text-on-surface">Soft Delete with Attribution</p>
              <p className="text-[11px] text-on-surface-variant">
                Replaces message body with a visible developer moderation tombstone.
              </p>
            </div>
          </Button>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="rounded-xl"
          >
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface SquadMembersDialogProps {
  post: TeamPost | null;
  onClose: () => void;
}

export function SquadMembersDialog({ post, onClose }: SquadMembersDialogProps) {
  return (
    <Dialog open={Boolean(post)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl w-[95vw] max-h-[90vh] overflow-y-auto rounded-2xl bg-surface-container-lowest border border-outline-variant/60">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-extrabold text-on-surface">
            <Users className="h-5 w-5 text-primary" />
            Squad Roster
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            {post
              ? `${post.project_name} • ${getRealMemberCount(post)}${
                  post.slots_capacity ? ` / ${post.slots_capacity}` : ''
                } active members`
              : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5 py-2">
          {(post?.members || []).map((member, idx) => {
            const isLead = member.id && post?.author_id && member.id === post.author_id;
            return (
              <div
                key={member.id || `${member.name}-${idx}`}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-container/50 border border-outline-variant/40"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar name={member.name} size="md" className="h-9 w-9 ring-0 font-bold" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold text-on-surface truncate">{member.name}</p>
                      {isLead && <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
                    </div>
                    <p className="text-xs text-on-surface-variant truncate">
                      {member.role || 'Team Member'}
                      {member.roll_no ? ` • ${member.roll_no}` : ''}
                      {member.section ? ` • Sec-${member.section}` : ''}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                    member.status === 'invited'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {member.status === 'invited' ? 'Invited' : 'Member'}
                </span>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
