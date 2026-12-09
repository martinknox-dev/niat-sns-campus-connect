'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { registerCacheReset } from '@/lib/cacheRegistry';
import { logClientAction } from '@/lib/auditLogger';
import { usePostViews } from '@/hooks/usePostViews';
import { useHashHighlight } from '@/hooks/useHashHighlight';
import { getErrorMessage, safeExternalUrl } from '@/lib/utils';
import { extractDistinctOptions } from '@/lib/filterUtils';
import type { OpportunityItem, OpportunitySortOption } from '../types';

let opportunitiesMemoryCache: OpportunityItem[] | null = null;

export function clearOpportunitiesMemoryCache() {
  opportunitiesMemoryCache = null;
}

registerCacheReset(clearOpportunitiesMemoryCache);

export function useOpportunities() {
  const { user, isDeveloper, canAccessReports, hasPermission } = useAuth();
  const isFaculty = user?.system_role === 'faculty';
  const canManage = isDeveloper || hasPermission('action.opportunities.manage');
  const canReport = isDeveloper || (!canAccessReports && !isFaculty);
  const [supabase] = useState(() => createClient());

  const [opportunities, setOpportunities] = useState<OpportunityItem[]>(
    () => opportunitiesMemoryCache || []
  );
  const opportunityIds = useMemo(
    () => opportunities.map((o) => o.id),
    [opportunities]
  );
  const { statsById: oppViewStats, recordView: recordOppView } = usePostViews(
    'opportunity',
    opportunityIds
  );

  const [isLoading, setIsLoading] = useState<boolean>(
    () => !opportunitiesMemoryCache
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<OpportunitySortOption>('newest');
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [participationFilter, setParticipationFilter] = useState('all');
  const [issuerFilter, setIssuerFilter] = useState('all');
  const [urgencyFilter, setUrgencyFilter] = useState('all');
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());

  const [formDialogMode, setFormDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editingItem, setEditingItem] = useState<OpportunityItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<OpportunityItem | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [reportingItem, setReportingItem] = useState<OpportunityItem | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  const fetchOpportunities = useCallback(async () => {
    if (!opportunitiesMemoryCache) {
      setIsLoading(true);
    }
    try {
      const { data, error } = await supabase
        .from('campus_opportunities')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching opportunities:', error);
      } else if (data) {
        const profileIds = Array.from(
          new Set(
            data
              .flatMap((row) => [row.created_by, row.accepted_by])
              .filter((id): id is string => Boolean(id))
          )
        );
        const dirMap = new Map<
          string,
          { id: string; full_name: string | null; avatar_url: string | null }
        >();
        if (profileIds.length > 0) {
          const { data: dirProfiles } = await supabase
            .from('public_profile_directory')
            .select('id, full_name, avatar_url')
            .in('id', profileIds);
          (dirProfiles || []).forEach((p) => {
            if (p.id) {
              dirMap.set(p.id, {
                id: p.id,
                full_name: p.full_name,
                avatar_url: p.avatar_url,
              });
            }
          });
        }

        const castData = data.map((row) => ({
          ...row,
          creator: (row.created_by ? dirMap.get(row.created_by) : null) || null,
          approver: (row.accepted_by ? dirMap.get(row.accepted_by) : null) || null,
        })) as OpportunityItem[];
        opportunitiesMemoryCache = castData;
        setOpportunities(castData);
      }
    } catch (err) {
      console.error('Failed to load opportunities:', err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchOpportunities();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void fetchOpportunities();
      }, 300);
    };

    const channel = supabase
      .channel('realtime:campus_opportunities')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_opportunities' },
        scheduleSync
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        scheduleSync
      )
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchOpportunities]);

  useHashHighlight({
    prefix: '#opportunity-',
    onBeforeHighlight: () => {
      if (searchTerm) setSearchTerm('');
      if (selectedTypes.length > 0) setSelectedTypes([]);
    },
    deps: [opportunities.length],
  });

  const handleApply = (id: string, url: string) => {
    const candidate = /^https?:\/\//i.test(url.trim())
      ? url.trim()
      : `https://${url.trim()}`;
    const safeUrl = safeExternalUrl(candidate);
    if (!safeUrl) {
      toast.error('Invalid or unsafe application URL.');
      return;
    }
    setAppliedIds((prev) => new Set(prev).add(id));
    window.open(safeUrl, '_blank', 'noopener,noreferrer');
  };

  const handleToggleLike = async (item: OpportunityItem) => {
    const currentUserId = user?.id;
    if (!currentUserId) {
      toast.error('Please log in to like opportunities.');
      return;
    }

    const hasLiked = item.liked_by?.includes(currentUserId);
    const updatedLikedBy = hasLiked
      ? (item.liked_by || []).filter((id) => id !== currentUserId)
      : [...(item.liked_by || []), currentUserId];
    const newLikesCount = hasLiked
      ? Math.max(0, item.likes_count - 1)
      : item.likes_count + 1;

    setOpportunities((prev) =>
      prev.map((op) =>
        op.id === item.id
          ? { ...op, likes_count: newLikesCount, liked_by: updatedLikedBy }
          : op
      )
    );

    try {
      const { data, error } = await supabase.rpc('toggle_opportunity_like', {
        p_opportunity_id: item.id,
      });
      if (error) throw error;
      toast.success(data ? 'Opportunity liked!' : 'Opportunity unliked');
    } catch (err: unknown) {
      console.error('Failed to update like:', err);
      toast.error(getErrorMessage(err, 'Failed to update like'));
      fetchOpportunities();
    }
  };

  const handleOpenCreate = () => {
    setEditingItem(null);
    setFormDialogMode('create');
  };

  const handleOpenEdit = (item: OpportunityItem) => {
    setEditingItem(item);
    setFormDialogMode('edit');
  };

  const handleApprovePublish = async (item: OpportunityItem) => {
    if (!canManage) return;
    try {
      const { data: updatedRows, error } = await supabase
        .from('campus_opportunities')
        .update({
          status: 'published',
          accepted_by: user?.id || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id)
        .select('id');

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Opportunity could not be approved or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'opportunity.status_change',
        category: 'club',
        description: `Approved and published opportunity: "${item.title}"`,
      });

      toast.success(`Approved & published "${item.title}" to campus!`);
      fetchOpportunities();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to approve listing.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem || !canManage) return;
    setModalLoading(true);
    try {
      const { data: deletedRows, error } = await supabase
        .from('campus_opportunities')
        .delete()
        .eq('id', deletingItem.id)
        .select('id');

      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error('Opportunity could not be deleted or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'opportunity.delete',
        category: 'club',
        description: `Deleted opportunity listing: "${deletingItem.title}"`,
      });

      setIsDeleteOpen(false);
      toast.success(`Opportunity "${deletingItem.title}" deleted.`);
      fetchOpportunities();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete listing.'));
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    if (!isDeveloper) return;
    setModalLoading(true);
    try {
      const { data: deletedRows, error } = await supabase
        .from('campus_opportunities')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')
        .select('id');

      if (error) throw error;
      if (!deletedRows) {
        throw new Error('Bulk delete could not be completed or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'opportunity.delete',
        category: 'system',
        description: 'Purged all campus opportunities (Developer Bulk Action)',
      });

      setIsDeleteAllOpen(false);
      toast.success('All campus opportunities have been deleted.');
      fetchOpportunities();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete all opportunities.'));
    } finally {
      setModalLoading(false);
    }
  };

  const handleToggleType = (typeId: string) => {
    if (typeId === 'all') {
      setSelectedTypes([]);
      return;
    }
    setSelectedTypes((prev) =>
      prev.includes(typeId) ? prev.filter((t) => t !== typeId) : [...prev, typeId]
    );
  };

  const pendingCount = useMemo(
    () => opportunities.filter((o) => o.status === 'pending_review').length,
    [opportunities]
  );

  const participationOptions = useMemo(
    () =>
      extractDistinctOptions(opportunities.map((o) => o.participation_type)).map((val) => ({
        value: val,
        label: val,
      })),
    [opportunities]
  );

  const issuerOptions = useMemo(
    () =>
      extractDistinctOptions(opportunities.map((o) => o.issuer)).map((val) => ({
        value: val,
        label: val,
      })),
    [opportunities]
  );

  const urgencyOptions = useMemo(() => {
    const now = Date.now();
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    let hasActive = false;
    let hasSoon = false;
    let hasExpired = false;

    for (const o of opportunities) {
      if (!o.deadline) {
        hasActive = true;
        continue;
      }
      const ts = new Date(o.deadline).getTime();
      if (Number.isNaN(ts)) {
        hasActive = true;
      } else if (ts < now) {
        hasExpired = true;
      } else if (ts - now <= weekMs) {
        hasSoon = true;
        hasActive = true;
      } else {
        hasActive = true;
      }
    }

    const opts: Array<{ value: string; label: string }> = [];
    if (hasActive) opts.push({ value: 'active', label: 'Open / Active' });
    if (hasSoon) opts.push({ value: 'soon', label: 'Closing Within 7d' });
    if (hasExpired) opts.push({ value: 'expired', label: 'Deadline Passed' });
    return opts;
  }, [opportunities]);

  const filtered = useMemo(() => {
    const now = Date.now();
    const weekMs = 7 * 24 * 60 * 60 * 1000;

    return opportunities
      .filter((item) => {
        const query = searchTerm.toLowerCase();
        const matchesSearch =
          item.title.toLowerCase().includes(query) ||
          item.issuer.toLowerCase().includes(query) ||
          (item.participation_type &&
            item.participation_type.toLowerCase().includes(query)) ||
          (item.tags || []).some((t) => t.toLowerCase().includes(query));

        if (!matchesSearch) return false;

        const hasPendingFilter = selectedTypes.includes('pending');
        const nonPendingTypes = selectedTypes.filter((t) => t !== 'pending');

        if (selectedTypes.length > 0) {
          const matchesPending = hasPendingFilter && item.status === 'pending_review';
          const matchesNonPending =
            nonPendingTypes.length > 0 &&
            (item.status === 'published' || (canManage && !hasPendingFilter)) &&
            nonPendingTypes.includes(item.type);

          if (!matchesPending && !matchesNonPending) {
            return false;
          }
        } else if (item.status === 'pending_review' && !canManage) {
          return false;
        }

        if (
          participationFilter !== 'all' &&
          (item.participation_type || '') !== participationFilter
        ) {
          return false;
        }

        if (issuerFilter !== 'all' && item.issuer !== issuerFilter) {
          return false;
        }

        if (urgencyFilter !== 'all') {
          const ts = item.deadline ? new Date(item.deadline).getTime() : NaN;
          const isExpired = !Number.isNaN(ts) && ts < now;
          const isSoon = !Number.isNaN(ts) && ts >= now && ts - now <= weekMs;
          if (urgencyFilter === 'expired' && !isExpired) return false;
          if (urgencyFilter === 'soon' && !isSoon) return false;
          if (urgencyFilter === 'active' && isExpired) return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (sortOption) {
          case 'newest':
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
          case 'oldest':
            return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          case 'deadline-asc': {
            const timeA = a.deadline ? new Date(a.deadline).getTime() : Infinity;
            const timeB = b.deadline ? new Date(b.deadline).getTime() : Infinity;
            return timeA - timeB;
          }
          case 'title-asc':
            return a.title.localeCompare(b.title);
          case 'likes-desc':
            return (b.likes_count || 0) - (a.likes_count || 0);
          default:
            return 0;
        }
      });
  }, [
    opportunities,
    searchTerm,
    selectedTypes,
    participationFilter,
    issuerFilter,
    urgencyFilter,
    canManage,
    sortOption,
  ]);

  return {
    user,
    isDeveloper,
    canManage,
    canReport,
    opportunities,
    filtered,
    oppViewStats,
    recordOppView,
    isLoading,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    selectedTypes,
    participationFilter,
    setParticipationFilter,
    participationOptions,
    issuerFilter,
    setIssuerFilter,
    issuerOptions,
    urgencyFilter,
    setUrgencyFilter,
    urgencyOptions,
    appliedIds,
    pendingCount,
    formDialogMode,
    setFormDialogMode,
    editingItem,
    setEditingItem,
    deletingItem,
    setDeletingItem,
    isDeleteOpen,
    setIsDeleteOpen,
    isDeleteAllOpen,
    setIsDeleteAllOpen,
    reportingItem,
    setReportingItem,
    modalLoading,
    fetchOpportunities,
    handleApply,
    handleToggleLike,
    handleOpenCreate,
    handleOpenEdit,
    handleApprovePublish,
    handleConfirmDelete,
    handleConfirmDeleteAll,
    handleToggleType,
  };
}
