'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { logClientAction } from '@/lib/auditLogger';
import { dispatchCampusPushNotification } from '@/app/actions/notifications';
import { getErrorMessage } from '@/lib/utils';
import { extractDistinctOptions } from '@/lib/filterUtils';
import {
  optionalHttpUrlSchema,
  requiredFlexibleHttpUrlSchema,
} from '@/lib/validations';
import type {
  Json,
  PostStatus,
  TablesUpdate,
  TargetAudience,
} from '@/types/database.types';
import type {
  ReviewSortOption,
  ReviewStatusFilter,
  ReviewTypeFilter,
  UnifiedReviewItem,
} from '../types';

export function isReviewItemPending(item: UnifiedReviewItem): boolean {
  return (
    item.status === 'pending_review' ||
    item.status === 'pending_faculty_review' ||
    item.status === 'pending_general_review'
  );
}

export function useReviews() {
  const [supabase] = useState(() => createClient());
  const { user, isDeveloper, isFaculty, hasPermission } = useAuth();
  const canModerateReviews =
    isDeveloper || hasPermission('action.reviews.moderate');
  const canDirectPublishNotice =
    isDeveloper || isFaculty || hasPermission('action.notices.publish');

  const [items, setItems] = useState<UnifiedReviewItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<ReviewSortOption>('newest');
  const [statusFilter, setStatusFilter] =
    useState<ReviewStatusFilter>('pending');
  const [typeFilter, setTypeFilter] = useState<ReviewTypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [issuerFilter, setIssuerFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');

  const [deleteTarget, setDeleteTarget] = useState<UnifiedReviewItem | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);

  const [editItem, setEditItem] = useState<UnifiedReviewItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editTeam, setEditTeam] = useState('');
  const [editTechStack, setEditTechStack] = useState<string[]>([]);
  const [editGithubUrl, setEditGithubUrl] = useState('');
  const [editDemoUrl, setEditDemoUrl] = useState('');
  const [editIssuer, setEditIssuer] = useState('');
  const [editOppType, setEditOppType] = useState('');
  const [editParticipationType, setEditParticipationType] = useState<
    'Individual' | 'Team' | ''
  >('');
  const [editReward, setEditReward] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editApplyUrl, setEditApplyUrl] = useState('');
  const [editTargetSection, setEditTargetSection] = useState('ALL');
  const [editTargetClassIds, setEditTargetClassIds] = useState<string[]>([]);
  const [editSessionVenue, setEditSessionVenue] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [actionInProgressId, setActionInProgressId] = useState<string | null>(
    null
  );

  const fetchSubmissions = useCallback(async () => {
    try {
      const [
        { data: showcasesData, error: showcasesErr },
        { data: oppsData, error: oppsErr },
        { data: noticesData, error: noticesErr },
      ] = await Promise.all([
        supabase
          .from('campus_showcases')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('campus_opportunities')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('notices')
          .select('*')
          .order('created_at', { ascending: false }),
      ]);

      if (showcasesErr) console.error('Error fetching showcases:', showcasesErr);
      if (oppsErr) console.error('Error fetching opportunities:', oppsErr);
      if (noticesErr) console.error('Error fetching notices:', noticesErr);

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

      const profileMap = new Map<
        string,
        {
          full_name: string | null;
          roll_no: string | null;
          system_role: string | null;
          avatar_url: string | null;
        }
      >();
      if (profileIds.size > 0) {
        const { data: profiles } = await supabase
          .from('public_profile_directory')
          .select('id, full_name, roll_no, system_role, avatar_url')
          .in('id', Array.from(profileIds));

        (profiles || []).forEach((p) => {
          if (p.id) {
            profileMap.set(p.id, {
              full_name: p.full_name,
              roll_no: p.roll_no,
              system_role: p.system_role,
              avatar_url: p.avatar_url,
            });
          }
        });
      }

      const unified: UnifiedReviewItem[] = [];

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
          authorAvatarUrl: author?.avatar_url || null,
          acceptedBy: s.accepted_by,
          acceptedByName: accepted?.full_name || null,
          team: s.team,
          category: s.category,
          techStack: s.tech_stack,
          githubUrl: s.github_url,
          demoUrl: s.demo_url,
        });
      });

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
          authorAvatarUrl: author?.avatar_url || null,
          acceptedBy: o.accepted_by,
          acceptedByName: accepted?.full_name || null,
          issuer: o.issuer,
          oppType: o.type,
          participationType:
            o.participation_type === 'Individual' || o.participation_type === 'Team'
              ? o.participation_type
              : null,
          reward: o.reward,
          deadline: o.deadline,
          tags: o.tags,
          applyUrl: o.apply_url,
        });
      });

      (noticesData || []).forEach((n) => {
        const author = n.author_id ? profileMap.get(n.author_id) : null;
        const specs =
          n.session_specs &&
          typeof n.session_specs === 'object' &&
          !Array.isArray(n.session_specs)
            ? (n.session_specs as Record<string, Json | undefined>)
            : {};
        const specStr = (key: string) =>
          typeof specs[key] === 'string' ? (specs[key] as string) : null;
        unified.push({
          id: n.id,
          type: 'notice',
          title: n.title,
          description: n.content || '',
          status: n.status,
          createdAt: n.created_at,
          authorId: n.author_id,
          authorName:
            specStr('author_name') || author?.full_name || 'Campus Member',
          authorRoll: author?.roll_no || null,
          authorRole:
            specStr('author_role') || author?.system_role || 'student',
          authorAvatarUrl:
            specStr('author_avatar_url') || author?.avatar_url || null,
          circularNo: n.circular_no,
          targetSection: n.target_section,
          targetClassIds: n.target_class_ids,
          sessionVenue: specStr('venue_location') || specStr('venue') || null,
          category: specStr('category') || 'General',
          sessionSpecs: specs,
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
    void fetchSubmissions();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void fetchSubmissions();
      }, 350);
    };

    const channel = supabase
      .channel('realtime:reviews_queue_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notices' }, scheduleSync)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_showcases' },
        scheduleSync
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_opportunities' },
        scheduleSync
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, scheduleSync)
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [fetchSubmissions, supabase]);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    fetchSubmissions();
  };

  const handleApprove = async (item: UnifiedReviewItem) => {
    if (!user) return;
    setActionInProgressId(item.id);

    try {
      if (item.type === 'showcase') {
        const { data: updatedRows, error } = await supabase
          .from('campus_showcases')
          .update({
            status: 'published',
            accepted_by: user.id,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.id)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('Showcase could not be approved or permission was denied.');
        }

        await logClientAction(supabase, {
          actionType: 'showcase.approve',
          category: 'post',
          description: `Approved showcase project "${item.title}"`,
          metadata: { showcase_id: item.id },
        });
        void dispatchCampusPushNotification({
          category: 'resources',
          title: `New Vault Project: ${item.title}`,
          body: item.description.slice(0, 140),
          url: '/vault',
          tag: `showcase-${item.id}`,
        });
      } else if (item.type === 'opportunity') {
        const { data: updatedRows, error } = await supabase
          .from('campus_opportunities')
          .update({
            status: 'published',
            accepted_by: user.id,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.id)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('Opportunity could not be approved or permission was denied.');
        }

        await logClientAction(supabase, {
          actionType: 'opportunity.approve',
          category: 'post',
          description: `Approved opportunity "${item.title}"`,
          metadata: { opportunity_id: item.id },
        });
        void dispatchCampusPushNotification({
          category: 'opportunities',
          title: `New Opportunity: ${item.title}`,
          body: `${item.issuer || 'Campus Hub'} · ${item.description.slice(0, 120)}`,
          url: `/opportunities#opportunity-${item.id}`,
          tag: `opportunity-${item.id}`,
        });
      } else if (item.type === 'notice') {
        if (!canDirectPublishNotice && !canModerateReviews) {
          throw new Error(
            'Permission denied: Publish Notices or Review Moderation permission required.'
          );
        }
        const { data: updatedRows, error } = await supabase
          .from('notices')
          .update({ status: 'published' })
          .eq('id', item.id)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error(
            'Notice could not be published or permission was denied.'
          );
        }

        await logClientAction(supabase, {
          actionType: 'notice.approve',
          category: 'post',
          description: `Approved notice circular "${item.title}"`,
          metadata: { notice_id: item.id },
        });
        void dispatchCampusPushNotification({
          category: 'notices',
          title: `New Circular: ${item.title}`,
          body: item.description.slice(0, 140),
          url: `/#notice-${item.id}`,
          targetSection: item.targetSection,
          targetClassIds:
            item.targetClassIds && item.targetClassIds.length > 0
              ? item.targetClassIds
              : undefined,
          tag: `notice-${item.id}`,
        });
      }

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
    } catch (err: unknown) {
      console.error('Approval failed:', err);
      toast.error(`Approval failed: ${getErrorMessage(err, 'Unknown error')}`);
    } finally {
      setActionInProgressId(null);
    }
  };

  const handleOpenEdit = (item: UnifiedReviewItem) => {
    setEditItem(item);
    setEditTitle(item.title);
    setEditDescription(item.description);
    setEditCategory(item.category || '');
    setEditTeam(item.team || '');
    setEditTechStack(item.techStack || []);
    setEditGithubUrl(item.githubUrl || '');
    setEditDemoUrl(item.demoUrl || '');
    setEditIssuer(item.issuer || '');
    setEditOppType(item.oppType || '');
    setEditParticipationType(
      (item.participationType as 'Individual' | 'Team') || ''
    );
    setEditReward(item.reward || '');
    setEditDeadline(item.deadline || '');
    setEditTags(item.tags || []);
    setEditApplyUrl(item.applyUrl || '');
    setEditTargetSection(item.targetSection || 'ALL');
    setEditTargetClassIds(item.targetClassIds || []);
    setEditSessionVenue(item.sessionVenue || '');
  };

  const handleSaveEdit = async (publishImmediately: boolean) => {
    if (!editItem || !user) return;
    if (
      editItem.type === 'notice' &&
      publishImmediately &&
      !canDirectPublishNotice
    ) {
      toast.error('Permission denied: Publish Notices permission required.');
      return;
    }

    if (editItem.type === 'showcase') {
      const githubCheck = requiredFlexibleHttpUrlSchema.safeParse(
        editGithubUrl.trim()
      );
      if (!githubCheck.success) {
        toast.error(
          githubCheck.error.issues[0]?.message || 'Please enter a valid GitHub URL.'
        );
        return;
      }
      const demoCheck = optionalHttpUrlSchema.safeParse(editDemoUrl.trim());
      if (!demoCheck.success) {
        toast.error(
          demoCheck.error.issues[0]?.message ||
            'Demo URL must begin with http:// or https://'
        );
        return;
      }
    } else if (editItem.type === 'opportunity') {
      const applyCheck = requiredFlexibleHttpUrlSchema.safeParse(
        editApplyUrl.trim()
      );
      if (!applyCheck.success) {
        toast.error(
          applyCheck.error.issues[0]?.message ||
            'Please enter a valid Application URL.'
        );
        return;
      }
    }

    setIsSaving(true);

    try {
      const reviewStatus = publishImmediately
        ? 'published'
        : editItem.status.includes('pending')
          ? editItem.status
          : 'published';

      let nextNoticeSpecs = editItem.sessionSpecs || undefined;

      if (editItem.type === 'showcase') {
        const updatePayload: TablesUpdate<'campus_showcases'> = {
          title: editTitle.trim(),
          description: editDescription.trim(),
          category: editCategory.trim() || 'Software',
          team: editTeam.trim() || 'Solo Contributor',
          tech_stack: editTechStack,
          github_url: editGithubUrl.trim(),
          demo_url: editDemoUrl.trim() || null,
          status: reviewStatus,
          updated_at: new Date().toISOString(),
        };

        if (publishImmediately) {
          updatePayload.accepted_by = user.id;
        }

        const { data: updatedRows, error } = await supabase
          .from('campus_showcases')
          .update(updatePayload)
          .eq('id', editItem.id)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('Showcase could not be updated or permission was denied.');
        }

        await logClientAction(supabase, {
          actionType: publishImmediately
            ? 'showcase.edit_and_approve'
            : 'showcase.edit',
          category: 'post',
          description: `Updated showcase "${editTitle}" (Status: ${reviewStatus})`,
          metadata: { showcase_id: editItem.id },
        });
        if (publishImmediately) {
          void dispatchCampusPushNotification({
            category: 'resources',
            title: `New Vault Project: ${editTitle.trim()}`,
            body: editDescription.trim().slice(0, 140),
            url: '/vault',
            tag: `showcase-${editItem.id}`,
          });
        }
      } else if (editItem.type === 'opportunity') {
        const updatePayload: TablesUpdate<'campus_opportunities'> = {
          title: editTitle.trim(),
          issuer: editIssuer.trim() || 'Campus Hub',
          type: editOppType.trim() || 'internship',
          participation_type: editParticipationType || null,
          reward: editReward.trim() || 'Certificate / Stipend',
          deadline: editDeadline.trim() || 'Rolling',
          description: editDescription.trim(),
          tags: editTags,
          apply_url: editApplyUrl.trim(),
          status: reviewStatus,
          updated_at: new Date().toISOString(),
        };

        if (publishImmediately) {
          updatePayload.accepted_by = user.id;
        }

        const { data: updatedRows, error } = await supabase
          .from('campus_opportunities')
          .update(updatePayload)
          .eq('id', editItem.id)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('Opportunity could not be updated or permission was denied.');
        }

        await logClientAction(supabase, {
          actionType: publishImmediately
            ? 'opportunity.edit_and_approve'
            : 'opportunity.edit',
          category: 'post',
          description: `Updated opportunity "${editTitle}" (Status: ${reviewStatus})`,
          metadata: { opportunity_id: editItem.id },
        });
        if (publishImmediately) {
          void dispatchCampusPushNotification({
            category: 'opportunities',
            title: `New Opportunity: ${editTitle.trim()}`,
            body: `${editIssuer.trim() || 'Campus Hub'} · ${editDescription.trim().slice(0, 120)}`,
            url: `/opportunities#opportunity-${editItem.id}`,
            tag: `opportunity-${editItem.id}`,
          });
        }
      } else if (editItem.type === 'notice') {
        const targetStatus: PostStatus = publishImmediately
          ? 'published'
          : editItem.status === 'pending_faculty_review' ||
              editItem.status === 'pending_general_review' ||
              editItem.status === 'archived'
            ? editItem.status
            : 'published';

        const currentSpecs = editItem.sessionSpecs || {};
        const updatedSpecs = {
          ...currentSpecs,
          category: editCategory.trim() || currentSpecs.category,
          venue_location:
            editSessionVenue.trim() || currentSpecs.venue_location,
        };
        nextNoticeSpecs = updatedSpecs;

        const updatePayload: TablesUpdate<'notices'> = {
          title: editTitle.trim(),
          content: editDescription.trim(),
          target_section: editTargetSection as TargetAudience,
          target_class_ids:
            editTargetClassIds.length > 0 ? editTargetClassIds : null,
          session_specs: updatedSpecs,
          status: targetStatus,
        };

        const { data: updatedRows, error } = await supabase
          .from('notices')
          .update(updatePayload)
          .eq('id', editItem.id)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('Notice could not be updated or permission was denied.');
        }

        await logClientAction(supabase, {
          actionType: publishImmediately ? 'notice.edit_and_approve' : 'notice.edit',
          category: 'post',
          description: `Updated notice "${editTitle}" (Status: ${targetStatus})`,
          metadata: { notice_id: editItem.id },
        });
        if (publishImmediately) {
          void dispatchCampusPushNotification({
            category: 'notices',
            title: `New Circular: ${editTitle.trim()}`,
            body: editDescription.trim().slice(0, 140),
            url: `/#notice-${editItem.id}`,
            targetSection: editTargetSection,
            targetClassIds:
              editTargetClassIds.length > 0 ? editTargetClassIds : undefined,
            tag: `notice-${editItem.id}`,
          });
        }
      }

      setItems((prev) =>
        prev.map((it) => {
          if (it.id === editItem.id) {
            return {
              ...it,
              title: editTitle.trim(),
              description: editDescription.trim(),
              category: editCategory.trim() || it.category,
              team: editTeam.trim() || it.team,
              techStack: editTechStack,
              githubUrl: editGithubUrl.trim() || null,
              demoUrl: editDemoUrl.trim() || null,
              issuer: editIssuer.trim() || it.issuer,
              oppType: editOppType.trim() || it.oppType,
              reward: editReward.trim() || it.reward,
              deadline: editDeadline.trim() || it.deadline,
              tags: editTags,
              applyUrl: editApplyUrl.trim() || null,
              targetSection: editTargetSection,
              targetClassIds:
                editItem.type === 'notice'
                  ? editTargetClassIds.length > 0
                    ? editTargetClassIds
                    : null
                  : it.targetClassIds,
              sessionVenue: editSessionVenue.trim() || it.sessionVenue,
              sessionSpecs: nextNoticeSpecs ?? it.sessionSpecs,
              status:
                editItem.type === 'notice'
                  ? publishImmediately
                    ? 'published'
                    : editItem.status
                  : reviewStatus,
              acceptedBy: publishImmediately ? user.id : it.acceptedBy,
              acceptedByName: publishImmediately
                ? user.full_name || 'You'
                : it.acceptedByName,
            };
          }
          return it;
        })
      );

      toast.success(
        publishImmediately
          ? 'Changes saved and submission approved live!'
          : 'Changes saved successfully.'
      );
      setEditItem(null);
    } catch (err: unknown) {
      console.error('Failed to save edited submission:', err);
      toast.error(`Save failed: ${getErrorMessage(err, 'Unknown error')}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);

    try {
      let error: { message: string } | null = null;
      let deletedCount = 0;
      let actionType = 'showcase.reject';

      if (deleteTarget.type === 'opportunity') {
        actionType = 'opportunity.reject';
        const res = await supabase
          .from('campus_opportunities')
          .delete()
          .eq('id', deleteTarget.id)
          .select('id');
        error = res.error;
        deletedCount = res.data?.length ?? 0;
      } else if (deleteTarget.type === 'notice') {
        actionType = 'notice.reject';
        const res = await supabase
          .from('notices')
          .delete()
          .eq('id', deleteTarget.id)
          .select('id');
        error = res.error;
        deletedCount = res.data?.length ?? 0;
      } else {
        const res = await supabase
          .from('campus_showcases')
          .delete()
          .eq('id', deleteTarget.id)
          .select('id');
        error = res.error;
        deletedCount = res.data?.length ?? 0;
      }

      if (error) throw error;
      if (deletedCount === 0) {
        throw new Error('Submission could not be deleted or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType,
        category: 'post',
        description: `Rejected and removed ${deleteTarget.type} "${deleteTarget.title}"`,
        metadata: { item_id: deleteTarget.id, item_type: deleteTarget.type },
      });

      setItems((prev) => prev.filter((it) => it.id !== deleteTarget.id));
      toast.success(`Submission "${deleteTarget.title}" rejected and deleted.`);
      setDeleteTarget(null);
    } catch (err: unknown) {
      console.error('Rejection failed:', err);
      toast.error(
        `Failed to reject submission: ${getErrorMessage(err, 'Unknown error')}`
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const totalPendingCount = useMemo(
    () => items.filter(isReviewItemPending).length,
    [items]
  );
  const showcasePendingCount = useMemo(
    () => items.filter((i) => i.type === 'showcase' && isReviewItemPending(i)).length,
    [items]
  );
  const oppPendingCount = useMemo(
    () => items.filter((i) => i.type === 'opportunity' && isReviewItemPending(i)).length,
    [items]
  );
  const noticePendingCount = useMemo(
    () => items.filter((i) => i.type === 'notice' && isReviewItemPending(i)).length,
    [items]
  );
  const totalPublishedCount = useMemo(
    () => items.filter((i) => i.status === 'published').length,
    [items]
  );

  const categoryOptions = useMemo(
    () =>
      extractDistinctOptions(items.map((i) => i.category)).map((c) => ({
        value: c,
        label: c,
      })),
    [items]
  );

  const issuerOptions = useMemo(
    () =>
      extractDistinctOptions(items.map((i) => i.issuer)).map((issuer) => ({
        value: issuer,
        label: issuer,
      })),
    [items]
  );

  const sectionOptions = useMemo(
    () =>
      extractDistinctOptions(items.map((i) => i.targetSection)).map((sec) => ({
        value: sec,
        label: sec === 'ALL' ? 'All Sections' : `Section ${sec}`,
      })),
    [items]
  );

  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        if (statusFilter === 'pending' && !isReviewItemPending(item)) return false;
        if (statusFilter === 'published' && item.status !== 'published') return false;
        if (typeFilter !== 'all' && item.type !== typeFilter) return false;
        if (categoryFilter !== 'all' && (item.category || '') !== categoryFilter) {
          return false;
        }
        if (issuerFilter !== 'all' && (item.issuer || '') !== issuerFilter) {
          return false;
        }
        if (sectionFilter !== 'all' && (item.targetSection || '') !== sectionFilter) {
          return false;
        }

        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase();
          const matchesTitle = item.title.toLowerCase().includes(q);
          const matchesDesc = item.description.toLowerCase().includes(q);
          const matchesAuthor = (item.authorName || '').toLowerCase().includes(q);
          const matchesCategory = (item.category || '').toLowerCase().includes(q);
          const matchesIssuer = (item.issuer || '').toLowerCase().includes(q);
          const matchesTags = (item.tags || []).some((t) =>
            t.toLowerCase().includes(q)
          );
          const matchesTech = (item.techStack || []).some((t) =>
            t.toLowerCase().includes(q)
          );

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
  }, [
    items,
    statusFilter,
    typeFilter,
    categoryFilter,
    issuerFilter,
    sectionFilter,
    searchTerm,
    sortOption,
  ]);

  return {
    canModerateReviews,
    canDirectPublishNotice,
    items,
    filteredItems,
    isLoading,
    isRefreshing,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    statusFilter,
    setStatusFilter,
    typeFilter,
    setTypeFilter,
    categoryFilter,
    setCategoryFilter,
    categoryOptions,
    issuerFilter,
    setIssuerFilter,
    issuerOptions,
    sectionFilter,
    setSectionFilter,
    sectionOptions,
    totalPendingCount,
    showcasePendingCount,
    oppPendingCount,
    noticePendingCount,
    totalPublishedCount,
    actionInProgressId,
    deleteTarget,
    setDeleteTarget,
    isDeleting,
    editItem,
    setEditItem,
    editTitle,
    setEditTitle,
    editDescription,
    setEditDescription,
    editCategory,
    setEditCategory,
    editTeam,
    setEditTeam,
    editTechStack,
    setEditTechStack,
    editGithubUrl,
    setEditGithubUrl,
    editDemoUrl,
    setEditDemoUrl,
    editIssuer,
    setEditIssuer,
    editOppType,
    setEditOppType,
    editParticipationType,
    setEditParticipationType,
    editReward,
    setEditReward,
    editDeadline,
    setEditDeadline,
    editTags,
    setEditTags,
    editApplyUrl,
    setEditApplyUrl,
    editTargetSection,
    setEditTargetSection,
    editTargetClassIds,
    setEditTargetClassIds,
    editSessionVenue,
    setEditSessionVenue,
    isSaving,
    handleManualRefresh,
    handleApprove,
    handleOpenEdit,
    handleSaveEdit,
    handleConfirmDelete,
  };
}
