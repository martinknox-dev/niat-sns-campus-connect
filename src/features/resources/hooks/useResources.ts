'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { dispatchCampusPushNotification } from '@/app/actions/notifications';
import { usePostViews } from '@/hooks/usePostViews';
import {
  deleteDriveFileByUrlOrId,
  extractDriveFileId,
  removeFileByPublicUrl,
} from '@/lib/storage';
import { optionalHttpUrlSchema } from '@/lib/validations';
import { getErrorMessage } from '@/lib/utils';
import { extractDistinctOptions } from '@/lib/filterUtils';
import type { ResourceItem, ResourceSortOption, ResourceTypeFilter } from '../types';

export function useResources() {
  const { user, isDeveloper, hasPermission } = useAuth();
  const canModerateResources = isDeveloper || hasPermission('action.resources.moderate');
  const [supabase] = useState(() => createClient());

  const [resources, setResources] = useState<ResourceItem[]>([]);
  const resourceIds = useMemo(() => resources.map((r) => r.id), [resources]);
  const { statsById: resourceViewStats, recordView: recordResourceView } =
    usePostViews('resource', resourceIds);

  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<ResourceTypeFilter>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [semesterFilter, setSemesterFilter] = useState<string>('all');
  const [sortOption, setSortOption] = useState<ResourceSortOption>('newest');

  const [activeVideo, setActiveVideo] = useState<{
    id: string;
    title: string;
    youtubeId: string;
  } | null>(null);
  const [activeDrivePreview, setActiveDrivePreview] = useState<{
    title: string;
    previewUrl: string;
  } | null>(null);

  const [isShareOpen, setIsShareOpen] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<'youtube' | 'pdf' | 'article' | 'drive' | ''>('');
  const [formUrl, setFormUrl] = useState('');
  const [formSubject, setFormSubject] = useState('');
  const [customSubject, setCustomSubject] = useState('');
  const [formSemester, setFormSemester] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deletingItem, setDeletingItem] = useState<ResourceItem | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchResources = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('learning_resources')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      const rows = (data || []) as ResourceItem[];
      const creatorIds = Array.from(
        new Set(rows.map((r) => r.created_by).filter((id): id is string => Boolean(id)))
      );
      const creatorMap = new Map<
        string,
        { id: string; full_name: string | null; avatar_url: string | null }
      >();
      if (creatorIds.length > 0) {
        const { data: dirProfiles } = await supabase
          .from('public_profile_directory')
          .select('id, full_name, avatar_url')
          .in('id', creatorIds);

        (dirProfiles || []).forEach((p) => {
          if (p.id) {
            creatorMap.set(p.id, {
              id: p.id,
              full_name: p.full_name,
              avatar_url: p.avatar_url,
            });
          }
        });
      }

      setResources(
        rows.map((r) => {
          const found = r.created_by ? creatorMap.get(r.created_by) : undefined;
          return {
            ...r,
            creator: found
              ? {
                  id: found.id,
                  full_name: found.full_name || 'Campus Member',
                  avatar_url: found.avatar_url || undefined,
                }
              : null,
          };
        })
      );
    } catch (err: unknown) {
      console.error('Error fetching learning resources:', err);
      toast.error('Failed to load learning resources.');
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchResources();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void fetchResources();
      }, 300);
    };

    const channel = supabase
      .channel('realtime:learning_resources')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'learning_resources' },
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
  }, [supabase, fetchResources]);

  const handleToggleUpvote = async (item: ResourceItem) => {
    const currentUserId = user?.id;
    if (!currentUserId) {
      toast.error('Please log in to upvote resources.');
      return;
    }

    const hasUpvoted = item.upvoted_by?.includes(currentUserId);
    const updatedUpvotedBy = hasUpvoted
      ? (item.upvoted_by || []).filter((id) => id !== currentUserId)
      : [...(item.upvoted_by || []), currentUserId];
    const newUpvotesCount = hasUpvoted
      ? Math.max(0, item.upvotes_count - 1)
      : item.upvotes_count + 1;

    setResources((prev) =>
      prev.map((r) =>
        r.id === item.id
          ? { ...r, upvotes_count: newUpvotesCount, upvoted_by: updatedUpvotedBy }
          : r
      )
    );

    try {
      const { error } = await supabase.rpc('toggle_resource_upvote', {
        p_resource_id: item.id,
      });

      if (error) throw error;
      toast.success(hasUpvoted ? 'Upvote removed' : 'Marked as helpful!');
    } catch (err: unknown) {
      console.error('Failed to toggle upvote:', err);
      toast.error(getErrorMessage(err, 'Failed to update upvote.'));
      fetchResources();
    }
  };

  const handleOpenShare = () => {
    setFormTitle('');
    setFormType('');
    setFormUrl('');
    setFormSubject('');
    setCustomSubject('');
    setFormSemester('');
    setFormDescription('');
    setFormError(null);
    setIsShareOpen(true);
  };

  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formType) {
      setFormError('Please select a resource format.');
      return;
    }
    if (!formTitle.trim() || !formUrl.trim()) {
      setFormError('Title and URL are required.');
      return;
    }

    const urlValidation = optionalHttpUrlSchema
      .refine((val) => Boolean(val), {
        message: 'Resource URL must begin with http:// or https://',
      })
      .safeParse(formUrl.trim());
    if (!urlValidation.success) {
      setFormError(
        urlValidation.error.issues[0]?.message ||
          'Please enter a valid http:// or https:// URL.'
      );
      return;
    }

    const resolvedSubject =
      formSubject === 'Custom' ? customSubject.trim() : formSubject.trim();

    if (!resolvedSubject) {
      setFormError('Please provide a subject topic tag.');
      return;
    }

    setFormLoading(true);
    setFormError(null);

    try {
      const { error } = await supabase.from('learning_resources').insert({
        title: formTitle.trim(),
        description: formDescription.trim() || null,
        resource_type: formType,
        url: urlValidation.data,
        subject_tag: resolvedSubject,
        semester_target: formSemester || 'ALL',
        created_by: user?.id || null,
      });

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'resource.create',
        category: 'post',
        description: `Shared learning resource: "${formTitle.trim()}" (${formType})`,
      });

      void dispatchCampusPushNotification({
        category: 'resources',
        title: `New Study Resource: ${formTitle.trim()}`,
        body: `${resolvedSubject} · ${formType}`,
        url: '/resources',
        tag: `resource-${Date.now()}`,
      });

      setIsShareOpen(false);
      toast.success(`Resource "${formTitle.trim()}" shared successfully!`);
      fetchResources();
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, 'Failed to share resource.'));
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeleteResource = async () => {
    if (!deletingItem) return;
    setDeleteLoading(true);

    try {
      const { data: deletedRows, error } = await supabase
        .from('learning_resources')
        .delete()
        .eq('id', deletingItem.id)
        .select('id');

      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error('Resource could not be deleted or permission was denied.');
      }

      if (extractDriveFileId(deletingItem.url)) {
        await deleteDriveFileByUrlOrId(deletingItem.url);
      } else if (deletingItem.url?.includes('/learning-resources/')) {
        await removeFileByPublicUrl(supabase, 'learning-resources', deletingItem.url);
      }

      await logClientAction(supabase, {
        actionType: 'resource.delete',
        category: 'post',
        description: `Deleted resource: "${deletingItem.title}"`,
      });

      setIsDeleteOpen(false);
      setDeletingItem(null);
      toast.success('Resource deleted successfully.');
      fetchResources();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete resource.'));
    } finally {
      setDeleteLoading(false);
    }
  };

  const availableTypes = useMemo(
    () => extractDistinctOptions(resources.map((r) => r.resource_type)),
    [resources]
  );

  const subjectOptions = useMemo(
    () =>
      extractDistinctOptions(resources.map((r) => r.subject_tag)).map((subj) => ({
        value: subj,
        label: subj,
      })),
    [resources]
  );

  const semesterOptions = useMemo(
    () =>
      extractDistinctOptions(resources.map((r) => r.semester_target)).map((sem) => ({
        value: sem,
        label: sem === 'ALL' ? 'All Semesters' : sem,
      })),
    [resources]
  );

  const filteredResources = useMemo(() => {
    return resources
      .filter((item) => {
        const query = searchTerm.toLowerCase();
        const matchesSearch =
          item.title.toLowerCase().includes(query) ||
          (item.description && item.description.toLowerCase().includes(query)) ||
          item.subject_tag.toLowerCase().includes(query) ||
          (item.creator?.full_name && item.creator.full_name.toLowerCase().includes(query));

        if (!matchesSearch) return false;

        if (selectedType !== 'all' && item.resource_type !== selectedType) {
          return false;
        }

        if (selectedSubject !== 'all' && item.subject_tag !== selectedSubject) {
          return false;
        }

        if (semesterFilter !== 'all' && (item.semester_target || '') !== semesterFilter) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortOption === 'upvotes') {
          return (b.upvotes_count || 0) - (a.upvotes_count || 0);
        }
        if (sortOption === 'title') {
          return a.title.localeCompare(b.title);
        }
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [resources, searchTerm, selectedType, selectedSubject, semesterFilter, sortOption]);

  return {
    user,
    canModerateResources,
    availableTypes,
    subjectOptions,
    semesterOptions,
    filteredResources,
    resourceViewStats,
    recordResourceView,
    isLoading,
    searchTerm,
    setSearchTerm,
    selectedType,
    setSelectedType,
    selectedSubject,
    setSelectedSubject,
    semesterFilter,
    setSemesterFilter,
    sortOption,
    setSortOption,
    activeVideo,
    setActiveVideo,
    activeDrivePreview,
    setActiveDrivePreview,
    isShareOpen,
    setIsShareOpen,
    formTitle,
    setFormTitle,
    formType,
    setFormType,
    formUrl,
    setFormUrl,
    formSubject,
    setFormSubject,
    customSubject,
    setCustomSubject,
    formSemester,
    setFormSemester,
    formDescription,
    setFormDescription,
    formLoading,
    formError,
    deletingItem,
    setDeletingItem,
    isDeleteOpen,
    setIsDeleteOpen,
    deleteLoading,
    handleToggleUpvote,
    handleOpenShare,
    handleSaveResource,
    handleDeleteResource,
  };
}
