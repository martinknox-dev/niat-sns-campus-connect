'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { registerCacheReset } from '@/lib/cacheRegistry';
import { logClientAction } from '@/lib/auditLogger';
import { usePostViews } from '@/hooks/usePostViews';
import { useHashHighlight } from '@/hooks/useHashHighlight';
import { getErrorMessage } from '@/lib/utils';
import { extractDistinctOptions } from '@/lib/filterUtils';
import type { ShowcaseProject, ShowcaseSortOption } from '../types';

let showcaseMemoryCache: ShowcaseProject[] | null = null;

export function clearShowcaseMemoryCache() {
  showcaseMemoryCache = null;
}

registerCacheReset(clearShowcaseMemoryCache);

export function useShowcaseVault() {
  const { user, isDeveloper, canAccessReports, hasPermission } = useAuth();
  const isFaculty = user?.system_role === 'faculty';
  const canManage = isDeveloper || hasPermission('action.vault.manage');
  const canReport = isDeveloper || (!canAccessReports && !isFaculty);
  const [supabase] = useState(() => createClient());

  const [projects, setProjects] = useState<ShowcaseProject[]>(
    () => showcaseMemoryCache || []
  );
  const projectIds = useMemo(() => projects.map((p) => p.id), [projects]);
  const { statsById: showcaseViewStats, recordView: recordShowcaseView } =
    usePostViews('showcase', projectIds);

  const [isLoading, setIsLoading] = useState<boolean>(
    () => !showcaseMemoryCache
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<ShowcaseSortOption>('stars-desc');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [techFilter, setTechFilter] = useState('all');
  const [teamFilter, setTeamFilter] = useState('all');

  const [formDialogMode, setFormDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editingItem, setEditingItem] = useState<ShowcaseProject | null>(null);
  const [deletingItem, setDeletingItem] = useState<ShowcaseProject | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [reportingItem, setReportingItem] = useState<ShowcaseProject | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  const fetchProjects = useCallback(async () => {
    if (!showcaseMemoryCache) {
      setIsLoading(true);
    }
    try {
      const { data, error } = await supabase
        .from('campus_showcases')
        .select('*')
        .order('stars', { ascending: false });

      if (error) {
        console.error('Error fetching showcase projects:', error);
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
        })) as ShowcaseProject[];
        showcaseMemoryCache = castData;
        setProjects(castData);
      }
    } catch (err) {
      console.error('Failed to load showcase vault:', err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchProjects();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void fetchProjects();
      }, 300);
    };

    const channel = supabase
      .channel('realtime:campus_showcases')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_showcases' },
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
  }, [supabase, fetchProjects]);

  useHashHighlight({
    prefix: '#item-',
    onBeforeHighlight: () => {
      if (searchTerm) setSearchTerm('');
      if (selectedCategories.length > 0) setSelectedCategories([]);
    },
    deps: [projects.length],
  });

  const handleToggleLike = async (item: ShowcaseProject) => {
    const currentUserId = user?.id;
    if (!currentUserId) {
      toast.error('Please log in to star projects.');
      return;
    }

    const hasLiked = item.liked_by?.includes(currentUserId);
    const updatedLikedBy = hasLiked
      ? (item.liked_by || []).filter((id) => id !== currentUserId)
      : [...(item.liked_by || []), currentUserId];
    const newStars = hasLiked ? Math.max(0, item.stars - 1) : item.stars + 1;

    setProjects((prev) =>
      prev.map((p) =>
        p.id === item.id
          ? { ...p, stars: newStars, liked_by: updatedLikedBy }
          : p
      )
    );

    try {
      const { data, error } = await supabase.rpc('toggle_showcase_star', {
        p_showcase_id: item.id,
      });
      if (error) throw error;
      toast.success(data ? 'Project starred!' : 'Project unstarred');
    } catch (err: unknown) {
      console.error('Failed to update project star:', err);
      toast.error(getErrorMessage(err, 'Failed to update star'));
      fetchProjects();
    }
  };

  const handleOpenCreate = () => {
    setEditingItem(null);
    setFormDialogMode('create');
  };

  const handleOpenEdit = (item: ShowcaseProject) => {
    setEditingItem(item);
    setFormDialogMode('edit');
  };

  const handleApprovePublish = async (item: ShowcaseProject) => {
    if (!canManage) return;
    try {
      const { data: updatedRows, error } = await supabase
        .from('campus_showcases')
        .update({
          status: 'published',
          accepted_by: user?.id || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id)
        .select('id');

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Showcase could not be approved or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'showcase.status_change',
        category: 'club',
        description: `Approved showcase project: "${item.title}"`,
      });

      toast.success(`Approved & published "${item.title}" to Campus Vault!`);
      fetchProjects();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to approve project.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem || !canManage) return;
    setModalLoading(true);
    try {
      const { data: deletedRows, error } = await supabase
        .from('campus_showcases')
        .delete()
        .eq('id', deletingItem.id)
        .select('id');

      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error('Showcase could not be deleted or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'showcase.delete',
        category: 'club',
        description: `Deleted showcase project: "${deletingItem.title}"`,
      });

      setIsDeleteOpen(false);
      toast.success(`Project "${deletingItem.title}" deleted.`);
      fetchProjects();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete project.'));
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    if (!isDeveloper) return;
    setModalLoading(true);
    try {
      const { data: deletedRows, error } = await supabase
        .from('campus_showcases')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')
        .select('id');

      if (error) throw error;
      if (!deletedRows) {
        throw new Error('Bulk delete could not be completed or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'showcase.delete',
        category: 'system',
        description: 'Purged all showcase projects (Developer Bulk Action)',
      });

      setIsDeleteAllOpen(false);
      toast.success('All projects in Campus Vault have been deleted.');
      fetchProjects();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete all projects.'));
    } finally {
      setModalLoading(false);
    }
  };

  const handleToggleCategory = (cat: string) => {
    if (cat === 'All') {
      setSelectedCategories([]);
      return;
    }
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const pendingCount = useMemo(
    () => projects.filter((p) => p.status === 'pending_review').length,
    [projects]
  );

  const dynamicCategories = useMemo(
    () => [
      'All',
      ...extractDistinctOptions(
        projects
          .filter((p) => p.status === 'published' || canManage)
          .map((p) => p.category)
      ),
    ],
    [projects, canManage]
  );

  const techOptions = useMemo(
    () =>
      extractDistinctOptions(
        projects
          .filter((p) => p.status === 'published' || canManage)
          .flatMap((p) => p.tech_stack || [])
      ).map((tech) => ({ value: tech, label: tech })),
    [projects, canManage]
  );

  const teamOptions = useMemo(
    () =>
      extractDistinctOptions(
        projects
          .filter((p) => p.status === 'published' || canManage)
          .map((p) => p.team)
      ).map((team) => ({ value: team, label: team })),
    [projects, canManage]
  );

  const filtered = useMemo(() => {
    return projects
      .filter((item) => {
        const query = searchTerm.toLowerCase();
        const matchesSearch =
          item.title.toLowerCase().includes(query) ||
          item.team.toLowerCase().includes(query) ||
          (item.tech_stack || []).some((t) => t.toLowerCase().includes(query));

        if (!matchesSearch) return false;

        const hasPendingFilter = selectedCategories.includes('pending');
        const nonPendingCategories = selectedCategories.filter(
          (c) => c !== 'pending'
        );

        if (selectedCategories.length > 0) {
          const matchesPending = hasPendingFilter && item.status === 'pending_review';
          const matchesNonPending =
            nonPendingCategories.length > 0 &&
            (item.status === 'published' || (canManage && !hasPendingFilter)) &&
            nonPendingCategories.includes(item.category);

          if (!matchesPending && !matchesNonPending) {
            return false;
          }
        } else if (item.status === 'pending_review' && !canManage) {
          return false;
        }

        if (
          techFilter !== 'all' &&
          !(item.tech_stack || []).some((t) => t.toLowerCase() === techFilter.toLowerCase())
        ) {
          return false;
        }

        if (teamFilter !== 'all' && item.team !== teamFilter) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (sortOption) {
          case 'stars-desc':
            return (b.stars || 0) - (a.stars || 0);
          case 'newest':
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
          case 'oldest':
            return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          case 'title-asc':
            return a.title.localeCompare(b.title);
          default:
            return 0;
        }
      });
  }, [projects, searchTerm, selectedCategories, techFilter, teamFilter, canManage, sortOption]);

  return {
    user,
    isDeveloper,
    canManage,
    canReport,
    projects,
    filtered,
    showcaseViewStats,
    recordShowcaseView,
    isLoading,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    selectedCategories,
    techFilter,
    setTechFilter,
    techOptions,
    teamFilter,
    setTeamFilter,
    teamOptions,
    dynamicCategories,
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
    fetchProjects,
    handleToggleLike,
    handleOpenCreate,
    handleOpenEdit,
    handleApprovePublish,
    handleConfirmDelete,
    handleConfirmDeleteAll,
    handleToggleCategory,
  };
}
