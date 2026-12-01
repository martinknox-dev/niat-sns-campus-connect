'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ClipboardCheck,
  Check,
  X,
  Edit3,
  Trash2,
  Search,
  Clock,
  Sparkles,
  Layers,
  Briefcase,
  ExternalLink,
  Github,
  Calendar,
  Tag,
  Award,
  Building2,
  User,
  Users,
  CheckCircle2,
  RefreshCw,
  Loader2,
  Eye,
  Send,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { logClientAction } from '@/lib/auditLogger';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown';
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
import { formatDateWithTime, formatRelativeTime } from '@/lib/dateUtils';
import { getInitials, cn } from '@/lib/utils';
import { toast } from 'sonner';

export type ReviewSortOption = 'newest' | 'oldest' | 'title-asc';

const REVIEW_SORT_OPTIONS: SortOption<ReviewSortOption>[] = [
  { value: 'newest', label: 'Submitted: Newest First' },
  { value: 'oldest', label: 'Submitted: Oldest First' },
  { value: 'title-asc', label: 'Title: A–Z' },
];

export type ReviewStatusFilter = 'pending' | 'published' | 'all';
export type ReviewTypeFilter = 'all' | 'showcase' | 'opportunity' | 'notice';

export interface UnifiedReviewItem {
  id: string;
  type: 'showcase' | 'opportunity' | 'notice';
  title: string;
  description: string;
  status: string;
  createdAt: string;
  authorId?: string | null;
  authorName?: string | null;
  authorRoll?: string | null;
  authorRole?: string | null;
  acceptedBy?: string | null;
  acceptedByName?: string | null;
  // Showcase specific
  team?: string | null;
  category?: string | null;
  techStack?: string[] | null;
  githubUrl?: string | null;
  demoUrl?: string | null;
  // Opportunity specific
  issuer?: string | null;
  oppType?: string | null;
  participationType?: 'Individual' | 'Team' | null;
  reward?: string | null;
  deadline?: string | null;
  tags?: string[] | null;
  applyUrl?: string | null;
  // Notice specific
  circularNo?: string | null;
  targetSection?: string | null;
  sessionVenue?: string | null;
}

export function ReviewSubmissionsView() {
  const [supabase] = useState(() => createClient());
  const { user, isDeveloper, hasPermission } = useAuth();
  const canModerateReviews = isDeveloper || hasPermission('action.reviews.moderate');

  const [items, setItems] = useState<UnifiedReviewItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<ReviewSortOption>('newest');
  const [statusFilter, setStatusFilter] = useState<ReviewStatusFilter>('pending');
  const [typeFilter, setTypeFilter] = useState<ReviewTypeFilter>('all');

  // Deletion Modal state
  const [deleteTarget, setDeleteTarget] = useState<UnifiedReviewItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Edit & Submit Modal state
  const [editItem, setEditItem] = useState<UnifiedReviewItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editTeam, setEditTeam] = useState('');
  const [editTechStack, setEditTechStack] = useState('');
  const [editGithubUrl, setEditGithubUrl] = useState('');
  const [editDemoUrl, setEditDemoUrl] = useState('');
  const [editIssuer, setEditIssuer] = useState('');
  const [editOppType, setEditOppType] = useState('');
  const [editParticipationType, setEditParticipationType] = useState<'Individual' | 'Team' | ''>('');
  const [editReward, setEditReward] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editApplyUrl, setEditApplyUrl] = useState('');
  const [editTargetSection, setEditTargetSection] = useState('ALL');
  const [editSessionVenue, setEditSessionVenue] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Quick Action in progress tracking
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);

  const fetchSubmissions = useCallback(async () => {
    try {
      // 1. Fetch Showcases
      const { data: showcasesData, error: showcasesErr } = await supabase
        .from('campus_showcases')
        .select('*')
        .order('created_at', { ascending: false });

      if (showcasesErr) {
        console.error('Error fetching showcases:', showcasesErr);
      }

      // 2. Fetch Opportunities
      const { data: oppsData, error: oppsErr } = await supabase
        .from('campus_opportunities')
        .select('*')
        .order('created_at', { ascending: false });

      if (oppsErr) {
        console.error('Error fetching opportunities:', oppsErr);
      }

      // 3. Fetch Notices (Both pending and published for moderation overview)
      const { data: noticesData, error: noticesErr } = await supabase
        .from('notices')
        .select('*')
        .order('created_at', { ascending: false });

      if (noticesErr) {
        console.error('Error fetching notices:', noticesErr);
      }

      // Collect all author and accepted_by profile IDs to resolve
      const profileIds = new Set<string>();
      (showcasesData || []).forEach((s) => {
        if (s.created_by) profileIds.add(s.created_by);
        if (s.accepted_by) profileIds.add(s.accepted_by);
      });
      (oppsData || []).forEach((o) => {
        if (o.created_by) profileIds.add(o.created_by);
        if (o.accepted_by) profileIds.add(o.accepted_by);
      });
      (noticesData || []).forEach((n) => {
        if (n.author_id) profileIds.add(n.author_id);
      });

      let profileMap = new Map<string, { full_name: string; roll_no: string | null; system_role: string }>();
      if (profileIds.size > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name, roll_no, system_role')
          .in('id', Array.from(profileIds));

        if (profiles) {
          profileMap = new Map(profiles.map((p) => [p.id, p]));
        }
      }

      const unified: UnifiedReviewItem[] = [];

      // Map showcases
      (showcasesData || []).forEach((s) => {
        const author = s.created_by ? profileMap.get(s.created_by) : null;
        const accepted = s.accepted_by ? profileMap.get(s.accepted_by) : null;
        unified.push({
          id: s.id,
          type: 'showcase',
          title: s.title,
          description: s.description || '',
          status: s.status,
          createdAt: s.created_at,
          authorId: s.created_by,
          authorName: author?.full_name || 'Anonymous Student',
          authorRoll: author?.roll_no || null,
          authorRole: author?.system_role || 'student',
          acceptedBy: s.accepted_by,
          acceptedByName: accepted?.full_name || null,
          team: s.team,
          category: s.category,
          techStack: s.tech_stack,
          githubUrl: s.github_url,
          demoUrl: s.demo_url,
        });
      });

      // Map opportunities
      (oppsData || []).forEach((o) => {
        const author = o.created_by ? profileMap.get(o.created_by) : null;
        const accepted = o.accepted_by ? profileMap.get(o.accepted_by) : null;
        unified.push({
          id: o.id,
          type: 'opportunity',
          title: o.title,
          description: o.description || '',
          status: o.status,
          createdAt: o.created_at,
          authorId: o.created_by,
          authorName: author?.full_name || o.issuer || 'Student Contributor',
          authorRoll: author?.roll_no || null,
          authorRole: author?.system_role || 'student',
          acceptedBy: o.accepted_by,
          acceptedByName: accepted?.full_name || null,
          issuer: o.issuer,
          oppType: o.type,
          participationType: (o as any).participation_type || null,
          reward: o.reward,
          deadline: o.deadline,
          tags: o.tags,
          applyUrl: o.apply_url,
        });
      });

      // Map notices
      (noticesData || []).forEach((n) => {
        const author = n.author_id ? profileMap.get(n.author_id) : null;
        const specs = (n.session_specs || {}) as any;
        unified.push({
          id: n.id,
          type: 'notice',
          title: n.title,
          description: n.content || '',
          status: n.status,
          createdAt: n.created_at,
          authorId: n.author_id,
          authorName: specs.author_name || author?.full_name || 'Campus Member',
          authorRoll: author?.roll_no || null,
          authorRole: specs.author_role || author?.system_role || 'student',
          circularNo: n.circular_no,
          targetSection: n.target_section,
          sessionVenue: specs.venue_location || specs.venue || null,
          category: specs.category || 'General',
        });
      });

      setItems(unified);
    } catch (err) {
      console.error('Failed to load submissions:', err);
      toast.error('Failed to fetch submissions for review.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    fetchSubmissions();
  };

  // One-click Approve Submission
  const handleApprove = async (item: UnifiedReviewItem) => {
    if (!user) return;
    setActionInProgressId(item.id);

    try {
      if (item.type === 'showcase') {
        const { error } = await supabase
          .from('campus_showcases')
          .update({
            status: 'published',
            accepted_by: user.id,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.id);

        if (error) throw error;

        await logClientAction(supabase, {
          actionType: 'showcase.approve',
          category: 'post',
          description: `Approved showcase project "${item.title}"`,
          metadata: { showcase_id: item.id },
        });
      } else if (item.type === 'opportunity') {
        const { error } = await supabase
          .from('campus_opportunities')
          .update({
            status: 'published',
            accepted_by: user.id,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.id);

        if (error) throw error;

        await logClientAction(supabase, {
          actionType: 'opportunity.approve',
          category: 'post',
          description: `Approved opportunity "${item.title}"`,
          metadata: { opportunity_id: item.id },
        });
      } else if (item.type === 'notice') {
        const { error } = await supabase
          .from('notices')
          .update({
            status: 'published',
          })
          .eq('id', item.id);

        if (error) throw error;

        await logClientAction(supabase, {
          actionType: 'notice.approve',
          category: 'post',
          description: `Approved notice circular "${item.title}"`,
          metadata: { notice_id: item.id },
        });
      }

      // Optimistically update local items state
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                status: 'published',
                acceptedBy: user.id,
                acceptedByName: user.full_name || 'You',
              }
            : it
        )
      );

      toast.success(`Successfully approved "${item.title}"!`);
    } catch (err: any) {
      console.error('Approval failed:', err);
      toast.error(`Approval failed: ${err.message || 'Unknown error'}`);
    } finally {
      setActionInProgressId(null);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (item: UnifiedReviewItem) => {
    setEditItem(item);
    setEditTitle(item.title);
    setEditDescription(item.description);
    setEditCategory(item.category || '');
    setEditTeam(item.team || '');
    setEditTechStack((item.techStack || []).join(', '));
    setEditGithubUrl(item.githubUrl || '');
    setEditDemoUrl(item.demoUrl || '');
    setEditIssuer(item.issuer || '');
    setEditOppType(item.oppType || '');
    setEditParticipationType((item.participationType as 'Individual' | 'Team') || '');
    setEditReward(item.reward || '');
    setEditDeadline(item.deadline || '');
    setEditTags((item.tags || []).join(', '));
    setEditApplyUrl(item.applyUrl || '');
    setEditTargetSection(item.targetSection || 'ALL');
    setEditSessionVenue(item.sessionVenue || '');
  };

  // Submit Edited Item (with optional immediate approval)
  const handleSaveEdit = async (publishImmediately: boolean) => {
    if (!editItem || !user) return;
    setIsSaving(true);

    try {
      const targetStatus = publishImmediately
        ? 'published'
        : editItem.status.includes('pending')
          ? editItem.status
          : 'published';

      if (editItem.type === 'showcase') {
        const techList = editTechStack
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);

        const updatePayload: any = {
          title: editTitle.trim(),
          description: editDescription.trim(),
          category: editCategory.trim() || 'Software',
          team: editTeam.trim() || 'Solo Contributor',
          tech_stack: techList,
          github_url: editGithubUrl.trim() || null,
          demo_url: editDemoUrl.trim() || null,
          status: targetStatus,
          updated_at: new Date().toISOString(),
        };

        if (publishImmediately) {
          updatePayload.accepted_by = user.id;
        }

        const { error } = await supabase
          .from('campus_showcases')
          .update(updatePayload)
          .eq('id', editItem.id);

        if (error) throw error;

        await logClientAction(supabase, {
          actionType: publishImmediately ? 'showcase.edit_and_approve' : 'showcase.edit',
          category: 'post',
          description: `Updated showcase "${editTitle}" (Status: ${targetStatus})`,
          metadata: { showcase_id: editItem.id },
        });
      } else if (editItem.type === 'opportunity') {
        const tagsList = editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);

        const updatePayload: any = {
          title: editTitle.trim(),
          issuer: editIssuer.trim() || 'Campus Hub',
          type: editOppType.trim() || 'Internship',
          participation_type: editParticipationType || null,
          reward: editReward.trim() || 'Certificate / Stipend',
          deadline: editDeadline.trim() || 'Rolling',
          description: editDescription.trim(),
          tags: tagsList,
          apply_url: editApplyUrl.trim() || null,
          status: targetStatus,
          updated_at: new Date().toISOString(),
        };

        if (publishImmediately) {
          updatePayload.accepted_by = user.id;
        }

        const { error } = await supabase
          .from('campus_opportunities')
          .update(updatePayload)
          .eq('id', editItem.id);

        if (error) throw error;

        await logClientAction(supabase, {
          actionType: publishImmediately ? 'opportunity.edit_and_approve' : 'opportunity.edit',
          category: 'post',
          description: `Updated opportunity "${editTitle}" (Status: ${targetStatus})`,
          metadata: { opportunity_id: editItem.id },
        });
      } else if (editItem.type === 'notice') {
        const { data: currentNotice } = await supabase
          .from('notices')
          .select('session_specs')
          .eq('id', editItem.id)
          .single();

        const currentSpecs = (currentNotice?.session_specs || {}) as any;
        const updatedSpecs = {
          ...currentSpecs,
          category: editCategory.trim() || currentSpecs.category,
          venue_location: editSessionVenue.trim() || currentSpecs.venue_location,
        };

        const updatePayload: any = {
          title: editTitle.trim(),
          content: editDescription.trim(),
          target_section: editTargetSection,
          session_specs: updatedSpecs,
          status: targetStatus,
        };

        const { error } = await supabase
          .from('notices')
          .update(updatePayload)
          .eq('id', editItem.id);

        if (error) throw error;

        await logClientAction(supabase, {
          actionType: publishImmediately ? 'notice.edit_and_approve' : 'notice.edit',
          category: 'post',
          description: `Updated notice "${editTitle}" (Status: ${targetStatus})`,
          metadata: { notice_id: editItem.id },
        });
      }

      // Update state locally
      setItems((prev) =>
        prev.map((it) => {
          if (it.id === editItem.id) {
            return {
              ...it,
              title: editTitle.trim(),
              description: editDescription.trim(),
              category: editCategory.trim() || it.category,
              team: editTeam.trim() || it.team,
              techStack: editTechStack.split(',').map((t) => t.trim()).filter(Boolean),
              githubUrl: editGithubUrl.trim() || null,
              demoUrl: editDemoUrl.trim() || null,
              issuer: editIssuer.trim() || it.issuer,
              oppType: editOppType.trim() || it.oppType,
              reward: editReward.trim() || it.reward,
              deadline: editDeadline.trim() || it.deadline,
              tags: editTags.split(',').map((t) => t.trim()).filter(Boolean),
              applyUrl: editApplyUrl.trim() || null,
              targetSection: editTargetSection,
              sessionVenue: editSessionVenue.trim() || it.sessionVenue,
              status: targetStatus,
              acceptedBy: publishImmediately ? user.id : it.acceptedBy,
              acceptedByName: publishImmediately ? (user.full_name || 'You') : it.acceptedByName,
            };
          }
          return it;
        })
      );

      toast.success(
        publishImmediately
          ? `Changes saved and submission approved live!`
          : `Changes saved successfully.`
      );
      setEditItem(null);
    } catch (err: any) {
      console.error('Failed to save edited submission:', err);
      toast.error(`Save failed: ${err.message || 'Unknown error'}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Rejection / Deletion handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);

    try {
      let error: any = null;
      let actionType = 'showcase.reject';

      if (deleteTarget.type === 'opportunity') {
        actionType = 'opportunity.reject';
        const res = await supabase.from('campus_opportunities').delete().eq('id', deleteTarget.id);
        error = res.error;
      } else if (deleteTarget.type === 'notice') {
        actionType = 'notice.reject';
        const res = await supabase.from('notices').delete().eq('id', deleteTarget.id);
        error = res.error;
      } else {
        const res = await supabase.from('campus_showcases').delete().eq('id', deleteTarget.id);
        error = res.error;
      }

      if (error) throw error;

      await logClientAction(supabase, {
        actionType,
        category: 'post',
        description: `Rejected and removed ${deleteTarget.type} "${deleteTarget.title}"`,
        metadata: { item_id: deleteTarget.id, item_type: deleteTarget.type },
      });

      setItems((prev) => prev.filter((it) => it.id !== deleteTarget.id));
      toast.success(`Submission "${deleteTarget.title}" rejected and deleted.`);
      setDeleteTarget(null);
    } catch (err: any) {
      console.error('Rejection failed:', err);
      toast.error(`Failed to reject submission: ${err.message || 'Unknown error'}`);
    } finally {
      setIsDeleting(false);
    }
  };

  // Helper to check if an item is considered pending
  const isItemPending = (item: UnifiedReviewItem) => {
    return (
      item.status === 'pending_review' ||
      item.status === 'pending_faculty_review' ||
      item.status === 'pending_general_review'
    );
  };

  // Counts for pills
  const totalPendingCount = items.filter(isItemPending).length;
  const showcasePendingCount = items.filter(
    (i) => i.type === 'showcase' && isItemPending(i)
  ).length;
  const oppPendingCount = items.filter(
    (i) => i.type === 'opportunity' && isItemPending(i)
  ).length;
  const noticePendingCount = items.filter(
    (i) => i.type === 'notice' && isItemPending(i)
  ).length;

  const totalPublishedCount = items.filter((i) => i.status === 'published').length;

  // Filtered and sorted items
  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        // Status filter
        if (statusFilter === 'pending' && !isItemPending(item)) return false;
        if (statusFilter === 'published' && item.status !== 'published') return false;

        // Type filter
        if (typeFilter !== 'all' && item.type !== typeFilter) return false;

        // Search filter
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const matchesTitle = item.title.toLowerCase().includes(q);
          const matchesDesc = item.description.toLowerCase().includes(q);
          const matchesAuthor = (item.authorName || '').toLowerCase().includes(q);
          const matchesCategory = (item.category || '').toLowerCase().includes(q);
          const matchesIssuer = (item.issuer || '').toLowerCase().includes(q);
          const matchesTags = (item.tags || []).some((t) => t.toLowerCase().includes(q));
          const matchesTech = (item.techStack || []).some((t) => t.toLowerCase().includes(q));

          if (
            !matchesTitle &&
            !matchesDesc &&
            !matchesAuthor &&
            !matchesCategory &&
            !matchesIssuer &&
            !matchesTags &&
            !matchesTech
          ) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (sortOption === 'newest') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        if (sortOption === 'oldest') {
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        }
        if (sortOption === 'title-asc') {
          return a.title.localeCompare(b.title);
        }
        return 0;
      });
  }, [items, statusFilter, typeFilter, searchTerm, sortOption]);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6">
      {/* 1. Header Banner with Stats */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold font-sans text-on-surface">
              Submissions &amp; Content Review Hub
            </h1>
            <p className="text-xs text-on-surface-variant font-sans">
              Approve, reject, edit, and moderate student submissions across showcase projects, career opportunities, and circulars
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="rounded-xl text-xs gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>

          <span className="font-mono text-xs px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-700/60 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>{totalPendingCount} Pending Total</span>
          </span>
        </div>
      </div>

      {/* 2. Status & Domain Tabs with Pill-on-Pill Counters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Status Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setStatusFilter('pending')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
              statusFilter === 'pending'
                ? 'bg-amber-600 text-white font-semibold shadow-xs'
                : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Pending Review</span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                statusFilter === 'pending'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
              }`}
            >
              {totalPendingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('published')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
              statusFilter === 'published'
                ? 'bg-emerald-600 text-white font-semibold shadow-xs'
                : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Published Live</span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                statusFilter === 'published'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              {totalPublishedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
              statusFilter === 'all'
                ? 'bg-primary text-on-primary font-semibold shadow-xs'
                : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span>All Records</span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                statusFilter === 'all'
                  ? 'bg-white/20 text-white'
                  : 'bg-surface-container-high text-on-surface'
              }`}
            >
              {items.length}
            </span>
          </button>
        </div>

        {/* Search & Sort Dropdown */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search title, author, tags..."
              className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
            />
          </div>
          <SortDropdown
            options={REVIEW_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
      </div>

      {/* 3. Entity Type Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setTypeFilter('all')}
          className={`px-3 py-1 rounded-xl text-xs font-sans transition-colors shrink-0 ${
            typeFilter === 'all'
              ? 'bg-primary/10 text-primary font-semibold border border-primary/20'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          All Domains
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter('showcase')}
          className={`px-3 py-1 rounded-xl text-xs font-sans transition-colors shrink-0 flex items-center gap-1.5 ${
            typeFilter === 'showcase'
              ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 font-semibold border border-purple-300 dark:border-purple-800'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
          <span>Showcase Projects</span>
          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 font-semibold">
            {showcasePendingCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter('opportunity')}
          className={`px-3 py-1 rounded-xl text-xs font-sans transition-colors shrink-0 flex items-center gap-1.5 ${
            typeFilter === 'opportunity'
              ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 font-semibold border border-teal-300 dark:border-teal-800'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          <Briefcase className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span>Opportunities</span>
          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 font-semibold">
            {oppPendingCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTypeFilter('notice')}
          className={`px-3 py-1 rounded-xl text-xs font-sans transition-colors shrink-0 flex items-center gap-1.5 ${
            typeFilter === 'notice'
              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-800'
              : 'text-on-surface-variant hover:bg-surface-container'
          }`}
        >
          <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>Circular Notices</span>
          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-semibold">
            {noticePendingCount}
          </span>
        </button>
      </div>

      {/* 4. Submissions Feed */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-24 space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-xs text-on-surface-variant font-mono">Loading moderation queue...</p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-surface-container-lowest p-12 rounded-2xl border border-dashed border-outline-variant/80 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mx-auto text-on-surface-variant">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-on-surface font-sans">
            {statusFilter === 'pending'
              ? 'All clear! No pending submissions.'
              : 'No submissions match your filter.'}
          </h3>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
            {statusFilter === 'pending'
              ? 'Student contributions submitted for review will appear here for one-click approval, edits, or rejection.'
              : 'Try clearing your search query or switching filters to view other submissions.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredItems.map((item) => {
            const isPending = isItemPending(item);
            const isActing = actionInProgressId === item.id;

            return (
              <div
                key={`${item.type}-${item.id}`}
                className={`bg-surface-container-lowest p-5 rounded-2xl border transition-all space-y-4 shadow-xs ${
                  isPending
                    ? 'border-amber-300 bg-amber-50/20 dark:border-amber-700/60 dark:bg-amber-950/10'
                    : 'border-surface-container hover:border-outline-variant'
                }`}
              >
                {/* Header row: Submitter, Type, Status & Timestamp */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {/* Author Avatar Initials */}
                    <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                      {getInitials(item.authorName || 'Student')}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-on-surface">
                          {item.authorName}
                        </span>
                        {item.authorRoll && (
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-medium">
                            {item.authorRoll}
                          </span>
                        )}
                        <span className="text-[10px] font-mono capitalize px-1.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant">
                          {item.authorRole}
                        </span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant font-mono">
                        Submitted {formatRelativeTime(item.createdAt)} •{' '}
                        {formatDateWithTime(item.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Type Badge */}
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

                    {/* Status Badge */}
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

                {/* Submission Content */}
                <div className="space-y-2">
                  <h3 className="text-base font-bold text-on-surface font-sans">
                    {item.title}
                  </h3>
                  <p className="text-xs text-on-surface-variant line-clamp-3 leading-relaxed whitespace-pre-line font-sans">
                    {item.description}
                  </p>
                </div>

                {/* Entity-specific Metadata pills & Links */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-surface-container/60 text-xs">
                  {item.category && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant font-medium">
                      Category: {item.category}
                    </span>
                  )}

                  {item.team && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant">
                      Team: {item.team}
                    </span>
                  )}

                  {item.issuer && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant">
                      Issuer: {item.issuer}
                    </span>
                  )}

                  {item.reward && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant">
                      Reward: {item.reward}
                    </span>
                  )}

                  {item.deadline && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant">
                      Deadline: {item.deadline}
                    </span>
                  )}

                  {item.targetSection && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant">
                      Section: {item.targetSection}
                    </span>
                  )}

                  {item.sessionVenue && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant">
                      Venue: {item.sessionVenue}
                    </span>
                  )}

                  {/* Tech stack or tags */}
                  {(item.techStack || item.tags || []).map((t, idx) => (
                    <span
                      key={idx}
                      className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface-variant"
                    >
                      #{t}
                    </span>
                  ))}

                  {/* Links */}
                  {item.githubUrl && (
                    <a
                      href={item.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[11px] text-primary hover:underline flex items-center gap-1 ml-auto"
                    >
                      <Github className="w-3.5 h-3.5" />
                      Repo
                    </a>
                  )}

                  {item.demoUrl && (
                    <a
                      href={item.demoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[11px] text-primary hover:underline flex items-center gap-1 ml-2"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Live Demo
                    </a>
                  )}

                  {item.applyUrl && (
                    <a
                      href={item.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[11px] text-primary hover:underline flex items-center gap-1 ml-auto"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Apply Link
                    </a>
                  )}
                </div>

                {/* Accepted By info (shown to authorities/developers) */}
                {item.acceptedByName && (
                  <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Accepted &amp; Published by: {item.acceptedByName}</span>
                  </div>
                )}

                {/* Actions Bar */}
                {canModerateReviews && (
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-container">
                  {/* Reject / Delete Button */}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDeleteTarget(item)}
                    className="rounded-xl text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 border-rose-200 dark:border-rose-900 gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </Button>

                  {/* Edit & Submit Button */}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenEdit(item)}
                    className="rounded-xl text-xs gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit &amp; Submit</span>
                  </Button>

                  {/* One-Click Approve Button (if pending) */}
                  {isPending && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleApprove(item)}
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
          })}
        </div>
      )}

      {/* 5. Reject Confirmation Dialog */}
      <ConfirmDeleteDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={`Reject ${deleteTarget?.type || 'Submission'}?`}
        description={
          <div>
            Are you sure you want to reject and delete{' '}
            <strong className="text-on-surface">&ldquo;{deleteTarget?.title}&rdquo;</strong> submitted by{' '}
            {deleteTarget?.authorName}? This will permanently remove it from the moderation queue.
          </div>
        }
        confirmLabel="Reject &amp; Delete"
        isLoading={isDeleting}
      />

      {/* 6. Edit & Submit Dialog */}
      <Dialog open={Boolean(editItem)} onOpenChange={(open) => !open && setEditItem(null)}>
        <DialogContent className="max-w-xl rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-primary" />
              <span>Edit &amp; Submit Submission</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant font-sans">
              Refine content or links before publishing. You can approve it immediately or save as pending.
            </DialogDescription>
          </DialogHeader>

          {editItem && (
            <div className="space-y-4 py-2 text-xs">
              {/* Title */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">Title *</Label>
                <Input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Submission title"
                  className="rounded-xl border-outline-variant text-xs"
                />
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">Description / Content *</Label>
                <Textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Full text or overview"
                  rows={4}
                  className="rounded-xl border-outline-variant text-xs resize-none"
                />
              </div>

              {/* Showcase specific fields */}
              {editItem.type === 'showcase' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Category</Label>
                      <Input
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        placeholder="e.g. AI / ML, WebDev, Robotics"
                        className="rounded-xl border-outline-variant text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Team / Contributors</Label>
                      <Input
                        value={editTeam}
                        onChange={(e) => setEditTeam(e.target.value)}
                        placeholder="e.g. Solo or Alpha Team"
                        className="rounded-xl border-outline-variant text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Tech Stack (Comma-separated)
                    </Label>
                    <Input
                      value={editTechStack}
                      onChange={(e) => setEditTechStack(e.target.value)}
                      placeholder="e.g. Next.js, Supabase, Tailwind"
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">GitHub URL</Label>
                      <Input
                        value={editGithubUrl}
                        onChange={(e) => setEditGithubUrl(e.target.value)}
                        placeholder="https://github.com/..."
                        className="rounded-xl border-outline-variant text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Live Demo URL</Label>
                      <Input
                        value={editDemoUrl}
                        onChange={(e) => setEditDemoUrl(e.target.value)}
                        placeholder="https://..."
                        className="rounded-xl border-outline-variant text-xs"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Opportunity specific fields */}
              {editItem.type === 'opportunity' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Issuer / Organization</Label>
                      <Input
                        value={editIssuer}
                        onChange={(e) => setEditIssuer(e.target.value)}
                        placeholder="e.g. Google DSC, Campus Placement Cell"
                        className="rounded-xl border-outline-variant text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Opportunity Type</Label>
                      <Input
                        value={editOppType}
                        onChange={(e) => setEditOppType(e.target.value)}
                        placeholder="e.g. Internship, Hackathon, Research"
                        className="rounded-xl border-outline-variant text-xs"
                      />
                    </div>
                  </div>

                  {/* Participation Type (Optional: Individual vs Team) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold text-on-surface">Participation Type</Label>
                      <span className="text-[10px] text-on-surface-variant font-mono">Optional</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setEditParticipationType('')}
                        className={cn(
                          'py-2 px-3 rounded-xl border text-xs font-medium transition-all text-center',
                          !editParticipationType
                            ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                            : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                        )}
                      >
                        Unspecified
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditParticipationType(editParticipationType === 'Individual' ? '' : 'Individual')}
                        className={cn(
                          'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                          editParticipationType === 'Individual'
                            ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                            : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                        )}
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>Individual</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditParticipationType(editParticipationType === 'Team' ? '' : 'Team')}
                        className={cn(
                          'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                          editParticipationType === 'Team'
                            ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                            : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                        )}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Team</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Reward / Stipend</Label>
                      <Input
                        value={editReward}
                        onChange={(e) => setEditReward(e.target.value)}
                        placeholder="e.g. ₹15,000/mo, Certificate"
                        className="rounded-xl border-outline-variant text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Deadline</Label>
                      <Input
                        value={editDeadline}
                        onChange={(e) => setEditDeadline(e.target.value)}
                        placeholder="e.g. Oct 30, 2026 or Rolling"
                        className="rounded-xl border-outline-variant text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">Tags (Comma-separated)</Label>
                    <Input
                      value={editTags}
                      onChange={(e) => setEditTags(e.target.value)}
                      placeholder="e.g. Remote, Paid, Python"
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">Application / External URL</Label>
                    <Input
                      value={editApplyUrl}
                      onChange={(e) => setEditApplyUrl(e.target.value)}
                      placeholder="https://..."
                      className="rounded-xl border-outline-variant text-xs"
                    />
                  </div>
                </>
              )}

              {/* Notice specific fields */}
              {editItem.type === 'notice' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Target Section</Label>
                      <select
                        value={editTargetSection}
                        onChange={(e) => setEditTargetSection(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                      >
                        <option value="ALL">All Sections (ALL)</option>
                        <option value="A">Section A</option>
                        <option value="B">Section B</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Venue / Room</Label>
                      <Input
                        value={editSessionVenue}
                        onChange={(e) => setEditSessionVenue(e.target.value)}
                        placeholder="e.g. Seminar Hall 2, Lab 202"
                        className="rounded-xl border-outline-variant text-xs"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          <DialogFooter className="pt-3 gap-2 flex-col sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditItem(null)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleSaveEdit(false)}
              disabled={isSaving}
              className="rounded-xl text-xs gap-1"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Changes
            </Button>
            <Button
              type="button"
              onClick={() => handleSaveEdit(true)}
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs gap-1.5 shadow-xs"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Save &amp; Approve Live
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
