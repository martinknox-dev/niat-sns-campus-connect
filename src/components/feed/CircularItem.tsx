'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Pin,
  CalendarPlus,
  FileText,
  UserCheck,
  Send,
  Check,
  Share2,
  Terminal,
  MoreVertical,
  Bookmark,
  BookmarkCheck,
  Flag,
  Edit3,
  Trash2,
  Loader2,
  AlertCircle,
  Clock,
  ShieldCheck,
  ArrowRightCircle,
  CheckCircle2,
} from 'lucide-react';
import { Notice } from '@/types';
import { ProtocolsSection } from '../cards/ProtocolsSection';
import { TechnicalPoster } from '../cards/TechnicalPoster';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { toast } from 'sonner';
import { getInitials } from '@/lib/utils';

interface CircularItemProps {
  notice: Notice;
  defaultExpanded?: boolean;
  onNoticeUpdated?: (updated: Notice) => void;
  onNoticeDeleted?: (id: string) => void;
}

const isValidUuid = (id?: string) =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

export function CircularItem({
  notice,
  defaultExpanded = false,
  onNoticeUpdated,
  onNoticeDeleted,
}: CircularItemProps) {
  const [supabase] = useState(() => createClient());
  const { isDeveloper, isFaculty, isGeneralPresident, canManageClub, canAccessReports } = useAuth();
  const canReport = !canAccessReports && !isDeveloper && !isFaculty;

  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [isRegistered, setIsRegistered] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  // Workflow Review & Deletion State
  const [currentStatus, setCurrentStatus] = useState<
    'pending_general_review' | 'pending_faculty_review' | 'published' | 'archived'
  >(notice.status || 'published');
  const [isDeleted, setIsDeleted] = useState(false);
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);

  // Edit / Delete Modals
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Edit form state
  const [editTitle, setEditTitle] = useState(notice.title);
  const [editContent, setEditContent] = useState(notice.summary);
  const [editCircularNo, setEditCircularNo] = useState(notice.circularNo || '');
  const [editTargetSection, setEditTargetSection] = useState<'ALL' | 'A' | 'B'>(
    notice.targetSection || 'ALL'
  );
  const [isPinnedState, setIsPinnedState] = useState(notice.isPinned);

  // Role Permissions
  const isClubLeader = Boolean(notice.clubId && canManageClub(notice.clubId));
  const canManageNotice = isDeveloper || isClubLeader;
  const canForwardToFaculty =
    (isGeneralPresident || isDeveloper) && currentStatus === 'pending_general_review';
  const canApproveNotice =
    (isFaculty || isDeveloper) &&
    (currentStatus === 'pending_faculty_review' ||
      (isDeveloper && currentStatus === 'pending_general_review'));

  const handleRegister = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsRegistered(true);
  };

  const handleSaveNotice = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsSaved(!isSaved);
  };

  const handleCopyLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  const [isReportOpen, setIsReportOpen] = useState(false);

  const handleReport = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsReportOpen(true);
  };

  const handleTogglePin = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextPinned = !isPinnedState;
    setIsPinnedState(nextPinned);

    if (!isValidUuid(notice.id)) return;

    try {
      await supabase
        .from('notices')
        .update({ is_pinned: nextPinned })
        .eq('id', notice.id);

      await logClientAction(supabase, {
        actionType: 'post.update',
        category: 'post',
        description: `${nextPinned ? 'Pinned' : 'Unpinned'} notice: "${notice.title}"`,
        metadata: { notice_id: notice.id, is_pinned: nextPinned },
      });
    } catch (err) {
      console.error('Failed to update pin state:', err);
    }
  };

  const handleOpenEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditTitle(notice.title);
    setEditContent(notice.summary);
    setEditCircularNo(notice.circularNo || '');
    setEditTargetSection(notice.targetSection || 'ALL');
    setModalError(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim() || !editContent.trim()) {
      setModalError('Title and content are required.');
      return;
    }

    setActionLoading(true);
    setModalError(null);

    if (!isValidUuid(notice.id)) {
      notice.title = editTitle.trim();
      notice.summary = editContent.trim();
      notice.circularNo = editCircularNo.trim() || undefined;
      notice.targetSection = editTargetSection;
      setIsEditOpen(false);
      setActionLoading(false);
      return;
    }

    try {
      const { error } = await supabase
        .from('notices')
        .update({
          title: editTitle.trim(),
          content: editContent.trim(),
          circular_no: editCircularNo.trim() || null,
          target_section: editTargetSection,
        })
        .eq('id', notice.id);

      if (error) {
        setModalError(error.message);
      } else {
        await logClientAction(supabase, {
          actionType: 'post.update',
          category: 'post',
          description: `Updated notice: "${editTitle.trim()}"`,
          metadata: {
            notice_id: notice.id,
            title: editTitle.trim(),
            target_section: editTargetSection,
          },
        });

        const updatedNotice: Notice = {
          ...notice,
          title: editTitle.trim(),
          summary: editContent.trim(),
          circularNo: editCircularNo.trim() || undefined,
          targetSection: editTargetSection,
        };

        onNoticeUpdated?.(updatedNotice);
        toast.success('Notice updated successfully');
        setIsEditOpen(false);
      }
    } catch (err: any) {
      setModalError(err.message || 'Failed to update notice.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleForwardToFaculty = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActionLoading(true);
    setModalError(null);

    if (!isValidUuid(notice.id)) {
      setCurrentStatus('pending_faculty_review');
      const updatedNotice: Notice = { ...notice, status: 'pending_faculty_review' };
      onNoticeUpdated?.(updatedNotice);
      toast.success('Forwarded to Faculty Review successfully!');
      setReviewMessage('Forwarded to Faculty Review successfully!');
      setTimeout(() => setReviewMessage(null), 4000);
      setActionLoading(false);
      return;
    }

    try {
      const { error } = await supabase
        .from('notices')
        .update({ status: 'pending_faculty_review' })
        .eq('id', notice.id);

      if (error) {
        setModalError(error.message);
      } else {
        await logClientAction(supabase, {
          actionType: 'post.update',
          category: 'post',
          description: `General Council forwarded notice "${notice.title}" to Faculty Review`,
          metadata: {
            notice_id: notice.id,
            from_status: 'pending_general_review',
            to_status: 'pending_faculty_review',
          },
        });

        setCurrentStatus('pending_faculty_review');
        const updatedNotice: Notice = { ...notice, status: 'pending_faculty_review' };
        onNoticeUpdated?.(updatedNotice);
        toast.success('Forwarded to Faculty Review successfully!');
        setReviewMessage('Forwarded to Faculty Review successfully!');
        setTimeout(() => setReviewMessage(null), 4000);
      }
    } catch (err: any) {
      setModalError(err.message || 'Failed to forward notice to faculty.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveNotice = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActionLoading(true);
    setModalError(null);

    if (!isValidUuid(notice.id)) {
      setCurrentStatus('published');
      const updatedNotice: Notice = { ...notice, status: 'published' };
      onNoticeUpdated?.(updatedNotice);
      toast.success('Circular approved and published live!');
      setReviewMessage('Circular approved and published live to student feeds!');
      setTimeout(() => setReviewMessage(null), 4000);
      setActionLoading(false);
      return;
    }

    try {
      const { error } = await supabase
        .from('notices')
        .update({ status: 'published' })
        .eq('id', notice.id);

      if (error) {
        setModalError(error.message);
      } else {
        await logClientAction(supabase, {
          actionType: 'post.update',
          category: 'post',
          description: `Approved & published circular: "${notice.title}"`,
          metadata: {
            notice_id: notice.id,
            previous_status: currentStatus,
            new_status: 'published',
          },
        });

        setCurrentStatus('published');
        const updatedNotice: Notice = { ...notice, status: 'published' };
        onNoticeUpdated?.(updatedNotice);
        toast.success('Circular approved and published live!');
        setReviewMessage('Circular approved and published live to student feeds!');
        setTimeout(() => setReviewMessage(null), 4000);
      }
    } catch (err: any) {
      setModalError(err.message || 'Failed to approve notice.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setModalError(null);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    setActionLoading(true);
    setModalError(null);

    if (!isValidUuid(notice.id)) {
      setIsDeleteOpen(false);
      setIsDeleted(true);
      onNoticeDeleted?.(notice.id);
      toast.success('Notice deleted');
      setActionLoading(false);
      return;
    }

    try {
      const { error } = await supabase
        .from('notices')
        .delete()
        .eq('id', notice.id);

      if (error) {
        setModalError(error.message);
        toast.error(error.message || 'Failed to delete notice.');
      } else {
        await logClientAction(supabase, {
          actionType: 'post.delete',
          category: 'post',
          description: `Deleted notice: "${notice.title}"`,
          metadata: { notice_id: notice.id },
        });

        setIsDeleteOpen(false);
        setIsDeleted(true);
        onNoticeDeleted?.(notice.id);
        toast.success('Notice deleted successfully');
      }
    } catch (err: any) {
      setModalError(err.message || 'Failed to delete notice.');
      toast.error(err.message || 'Failed to delete notice.');
    } finally {
      setActionLoading(false);
    }
  };

  if (isDeleted) {
    return null;
  }

  return (
    <article
      id={`notice-${notice.id}`}
      className="bg-surface-container-lowest rounded-2xl shadow-sm border border-surface-container overflow-hidden transition-all duration-200 hover:shadow-md"
    >
      {/* Top review status message banner */}
      {reviewMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border-b border-emerald-200 dark:border-emerald-800 px-4 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{reviewMessage}</span>
        </div>
      )}

      {/* Top pinned bar */}
      {isPinnedState && <div className="h-1 bg-primary w-full" />}

      {/* Main High-Density Header Row (Always Visible) */}
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer hover:bg-surface-container-low/40 transition-colors select-none"
      >
        {/* Left: Club & Circular Details */}
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-sans text-xs font-bold tracking-wider shrink-0 select-none">
            {getInitials(
              notice.issuerClubCode && notice.issuerClubCode.length <= 4 && !notice.issuerClubCode.includes('-')
                ? notice.issuerClubCode
                : notice.issuerClub,
              'CC'
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-sans text-sm font-semibold text-primary">
                {notice.issuerClub}
              </span>

              {notice.circularNo && (
                <span className="font-mono text-label-code-sm text-secondary bg-surface-container px-2 py-0.5 rounded-full font-medium">
                  {notice.circularNo}
                </span>
              )}

              {/* Review status badges */}
              {currentStatus === 'pending_general_review' && (
                <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-semibold flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  <span>Awaiting Council Review</span>
                </span>
              )}

              {currentStatus === 'pending_faculty_review' && (
                <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                  <span>Pending Faculty Review</span>
                </span>
              )}

              {isPinnedState && (
                <span className="font-mono text-label-code-sm px-2 py-0.5 rounded-full bg-surface-container-high text-primary font-semibold flex items-center gap-1">
                  <Pin className="w-3 h-3 fill-primary rotate-45" />
                  <span>Pinned</span>
                </span>
              )}

              {notice.targetSection && notice.targetSection !== 'ALL' && (
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-semibold">
                  Sec {notice.targetSection}
                </span>
              )}
            </div>

            <h3 className="font-sans text-base font-semibold text-on-surface mt-0.5 hover:text-primary transition-colors">
              {notice.title}
            </h3>

            <div className="flex items-center gap-2 font-mono text-xs text-on-surface-variant mt-1">
              <span>{notice.createdAt}</span>
              {notice.department && (
                <>
                  <span>•</span>
                  <span>{notice.department}</span>
                </>
              )}
              {notice.questionsCount !== undefined && (
                <>
                  <span>•</span>
                  <span className="text-secondary">{notice.questionsCount} questions</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Quick Action Controls & 3-Dots Options */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-2 shrink-0 self-end md:self-auto"
        >
          {/* Main Action Pill (Register/RSVP if published, or Review Actions if pending) */}
          {currentStatus === 'published' ? (
            <button
              type="button"
              onClick={handleRegister}
              className="px-4 py-1.5 bg-primary text-on-primary font-sans text-xs rounded-full hover:bg-primary-container transition-all flex items-center gap-1.5 font-medium shadow-xs whitespace-nowrap active:scale-95"
            >
              {isRegistered ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>{notice.category === 'inductions' ? 'Applied' : 'RSVPed'}</span>
                </>
              ) : notice.category === 'inductions' ? (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Apply</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Register</span>
                </>
              )}
            </button>
          ) : currentStatus === 'pending_general_review' ? (
            canForwardToFaculty ? (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleForwardToFaculty}
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium shadow-xs whitespace-nowrap active:scale-95"
                title="Forward this event notice to Faculty Advisors for institutional verification"
              >
                {actionLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowRightCircle className="w-3.5 h-3.5" />
                )}
                <span>Forward to Faculty</span>
              </button>
            ) : (
              <span className="px-3 py-1 bg-surface-container text-on-surface-variant font-mono text-[11px] rounded-full border border-surface-container-high font-medium">
                Under Council Review
              </span>
            )
          ) : currentStatus === 'pending_faculty_review' ? (
            canApproveNotice ? (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleApproveNotice}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium shadow-xs whitespace-nowrap active:scale-95"
                title="Approve and publish notice live to campus student feeds"
              >
                {actionLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Approve & Publish</span>
              </button>
            ) : (
              <span className="px-3 py-1 bg-surface-container text-on-surface-variant font-mono text-[11px] rounded-full border border-surface-container-high font-medium">
                Under Faculty Review
              </span>
            )
          ) : null}

          {/* Calendar button */}
          {notice.actionLinks?.calendarUrl && (
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              title="Add to Calendar"
              className="p-2 rounded-full bg-surface-container hover:bg-surface-variant text-secondary transition-colors"
            >
              <CalendarPlus className="w-4 h-4" />
            </button>
          )}

          {/* Rulebook PDF */}
          {notice.actionLinks?.rulebookPdfUrl && (
            <Link
              href={notice.actionLinks.rulebookPdfUrl}
              onClick={(e) => e.stopPropagation()}
              title="Rulebook PDF"
              className="p-2 rounded-full bg-surface-container hover:bg-surface-variant text-secondary transition-colors"
            >
              <FileText className="w-4 h-4" />
            </Link>
          )}

          {/* Prerequisite Repo */}
          {notice.actionLinks?.prerequisiteRepoUrl && (
            <Link
              href={notice.actionLinks.prerequisiteRepoUrl}
              onClick={(e) => e.stopPropagation()}
              title="Prerequisite Repo"
              className="p-2 rounded-full bg-surface-container hover:bg-surface-variant text-secondary transition-colors"
            >
              <Terminal className="w-4 h-4" />
            </Link>
          )}

          {/* 3-DOTS OPTIONS DROPDOWN (Universal + Review + Club/Developer actions) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="More post options"
                className="p-2 rounded-full hover:bg-surface-container text-on-surface-variant transition-colors"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-52 rounded-xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl p-1 text-xs"
            >
              {/* Universal options for everyone */}
              <DropdownMenuItem
                onClick={handleSaveNotice}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer hover:bg-surface-container"
              >
                {isSaved ? (
                  <>
                    <BookmarkCheck className="w-3.5 h-3.5 text-primary" />
                    <span>Saved in Vault</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Save Notice</span>
                  </>
                )}
              </DropdownMenuItem>

              <DropdownMenuItem
                onClick={handleCopyLink}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer hover:bg-surface-container"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copiedShare ? 'Link Copied!' : 'Copy Link'}</span>
              </DropdownMenuItem>

              {canReport && (
                <DropdownMenuItem
                  onClick={handleReport}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer hover:bg-surface-container text-amber-600 dark:text-amber-400"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{reportSuccess ? 'Reported' : 'Report Circular'}</span>
                </DropdownMenuItem>
              )}

              {/* General Council / President Review Action */}
              {canForwardToFaculty && (
                <>
                  <DropdownMenuSeparator className="my-1 bg-surface-container" />
                  <div className="px-2 py-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                    Council Review
                  </div>
                  <DropdownMenuItem
                    onClick={handleForwardToFaculty}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-medium"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" />
                    <span>Forward to Faculty Review</span>
                  </DropdownMenuItem>
                </>
              )}

              {/* Faculty Review / Approval Action */}
              {canApproveNotice && (
                <>
                  <DropdownMenuSeparator className="my-1 bg-surface-container" />
                  <div className="px-2 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                    Faculty Verification
                  </div>
                  <DropdownMenuItem
                    onClick={handleApproveNotice}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-medium"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve & Publish Notice</span>
                  </DropdownMenuItem>
                </>
              )}

              {/* Club Leaders & Developer Control */}
              {canManageNotice && (
                <>
                  <DropdownMenuSeparator className="my-1 bg-surface-container" />
                  <div className="px-2 py-1 text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                    {isDeveloper ? 'Developer Control' : 'Club Lead Control'}
                  </div>

                  <DropdownMenuItem
                    onClick={handleOpenEdit}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer hover:bg-surface-container text-primary font-medium"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Notice</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    onClick={handleTogglePin}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer hover:bg-surface-container"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{isPinnedState ? 'Unpin Notice' : 'Pin to Top'}</span>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    onClick={handleOpenDelete}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Notice</span>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Expand chevron button */}
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            aria-label={isExpanded ? 'Collapse notice' : 'Expand notice'}
            className="p-1.5 rounded-full hover:bg-surface-container text-on-surface-variant transition-colors ml-0.5"
          >
            <ChevronDown
              className={`w-5 h-5 transition-transform duration-200 ${
                isExpanded ? 'rotate-180 text-primary' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Expandable Details Section */}
      {isExpanded && (
        <div className="px-5 pb-5 pt-1 space-y-4 border-t border-surface-container/60 bg-surface-container-lowest animate-in fade-in-50 duration-150">
          <p className="font-sans text-body-md text-on-surface pt-2">
            {notice.summary}
          </p>

          {notice.protocols && <ProtocolsSection protocols={notice.protocols} />}

          {notice.imagePosterUrl && (
            <TechnicalPoster
              imageUrl={notice.imagePosterUrl}
              kitStatus={notice.kitStatus}
            />
          )}

          {notice.tags && notice.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {notice.tags.map((tag) => (
                <span
                  key={tag}
                  className="font-mono text-label-code-sm px-3 py-1 rounded-full bg-surface-container text-primary font-medium"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DEVELOPER EDIT NOTICE DIALOG */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface">
              Edit Notice / Circular
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Modify title, circular content, audience targeting, and specs
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveEdit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Notice Title</Label>
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
                className="rounded-xl border-outline-variant text-sm font-medium"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">Circular Number</Label>
                <Input
                  value={editCircularNo}
                  onChange={(e) => setEditCircularNo(e.target.value)}
                  placeholder="e.g. ACM/2026/04"
                  className="rounded-xl border-outline-variant font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">Target Section</Label>
                <select
                  value={editTargetSection}
                  onChange={(e: any) => setEditTargetSection(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="ALL">All Sections (Campus Wide)</option>
                  <option value="A">Section A Only</option>
                  <option value="B">Section B Only</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Content / Summary</Label>
              <Textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={4}
                required
                className="rounded-xl border-outline-variant text-xs resize-none leading-relaxed"
              />
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionLoading}
                className="bg-primary text-on-primary hover:bg-primary/90 rounded-xl"
              >
                {actionLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Notice Dialog */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Circular"
        isLoading={actionLoading}
        description={
          <>
            Are you sure you want to permanently delete{' '}
            <strong className="text-on-surface font-semibold">&quot;{notice.title}&quot;</strong>?
            <br />
            This circular will be removed from all student feeds immediately.
          </>
        }
      />

      {/* Report Modal */}
      <ReportIssueDialog
        open={isReportOpen}
        onOpenChange={setIsReportOpen}
        targetType="notice"
        targetId={notice.id}
        targetTitle={notice.title}
        targetIssuer={notice.issuerClub}
        onSubmitSuccess={() => {
          setReportSuccess(true);
          setTimeout(() => setReportSuccess(false), 4000);
        }}
      />
    </article>
  );
}
