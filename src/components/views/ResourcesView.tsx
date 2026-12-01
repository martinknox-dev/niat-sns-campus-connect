'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BookOpen,
  Search,
  Plus,
  ThumbsUp,
  FileText,
  Youtube,
  ExternalLink,
  Download,
  Sparkles,
  Share2,
  Trash2,
  AlertCircle,
  Filter,
  User,
  Clock,
  Loader2,
  X,
  Play,
  Globe,
  HardDrive,
  FolderOpen,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import { usePostViews } from '@/hooks/usePostViews';
import { formatRelativeTime } from '@/lib/dateUtils';
import { SupabaseFileDropzone } from '@/components/ui/supabase-file-dropzone';
import {
  deleteDriveFileByUrlOrId,
  extractDriveFileId,
  getDrivePreviewUrl,
} from '@/lib/storage';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export type ResourceTypeFilter = 'all' | 'youtube' | 'pdf' | 'article' | 'drive';

export interface ResourceItem {
  id: string;
  title: string;
  description: string | null;
  resource_type: 'youtube' | 'pdf' | 'article' | 'drive';
  url: string;
  subject_tag: string;
  semester_target: string | null;
  upvotes_count: number;
  upvoted_by: string[] | null;
  created_by: string | null;
  creator?: { id: string; full_name: string; avatar_url?: string } | null;
  created_at: string;
  updated_at: string;
}

export const POPULAR_SUBJECTS = [
  'All',
  'AI / ML',
  'Web Development',
  'Data Structures & Algorithms',
  'Core Engineering',
  'Cloud & DevOps',
  'Mathematics & Stats',
  'Competitive Coding',
  'Cybersecurity',
];

/**
 * Extracts YouTube video ID from various YouTube URL formats.
 */
export function extractYouTubeVideoId(url: string): string | null {
  if (!url) return null;
  const regExp =
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/;
  const match = url.match(regExp);
  return match && match[1] ? match[1] : null;
}

export function ResourcesView() {
  const { user, isDeveloper, hasPermission } = useAuth();
  const isFaculty = user?.system_role === 'faculty';
  const canModerateResources = isDeveloper || hasPermission('action.resources.moderate');
  const [supabase] = useState(() => createClient());

  const [resources, setResources] = useState<ResourceItem[]>([]);
  const resourceIds = useMemo(() => resources.map((r) => r.id), [resources]);
  const { statsById: resourceViewStats, recordView: recordResourceView } = usePostViews(
    'resource',
    resourceIds
  );
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<ResourceTypeFilter>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [sortOption, setSortOption] = useState<'newest' | 'upvotes' | 'title'>('newest');

  // Video & Drive PDF Preview Modal State
  const [activeVideo, setActiveVideo] = useState<{ id: string; title: string; youtubeId: string } | null>(null);
  const [activeDrivePreview, setActiveDrivePreview] = useState<{ title: string; previewUrl: string } | null>(null);

  // Share Resource Dialog State
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formType, setFormType] = useState<'youtube' | 'pdf' | 'article' | 'drive'>('youtube');
  const [formUrl, setFormUrl] = useState('');
  const [formSubject, setFormSubject] = useState('Web Development');
  const [customSubject, setCustomSubject] = useState('');
  const [formSemester, setFormSemester] = useState('ALL');
  const [formDescription, setFormDescription] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete Dialog State
  const [deletingItem, setDeletingItem] = useState<ResourceItem | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Fetch Resources from Supabase
  const fetchResources = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('learning_resources')
        .select(`
          *,
          creator:profiles!created_by (
            id,
            full_name,
            avatar_url
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setResources((data || []) as ResourceItem[]);
    } catch (err: any) {
      console.error('Error fetching learning resources:', err);
      toast.error('Failed to load learning resources.');
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchResources();

    // Subscribe to realtime updates
    const channel = supabase
      .channel('realtime:learning_resources')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'learning_resources' },
        () => fetchResources()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchResources]);

  // Handle Upvote Toggle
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

    // Optimistic UI update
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
    } catch (err: any) {
      console.error('Failed to toggle upvote:', err);
      toast.error(err.message || 'Failed to update upvote.');
      fetchResources();
    }
  };

  // Open Share Dialog
  const handleOpenShare = () => {
    setFormTitle('');
    setFormType('youtube');
    setFormUrl('');
    setFormSubject('Web Development');
    setCustomSubject('');
    setFormSemester('ALL');
    setFormDescription('');
    setFormError(null);
    setIsShareOpen(true);
  };

  // Save / Share Resource
  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formUrl.trim()) {
      setFormError('Title and URL are required.');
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
        url: formUrl.trim(),
        subject_tag: resolvedSubject,
        semester_target: formSemester,
        created_by: user?.id || null,
      });

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'resource.create',
        category: 'post',
        description: `Shared learning resource: "${formTitle.trim()}" (${formType})`,
      });

      setIsShareOpen(false);
      toast.success(`Resource "${formTitle.trim()}" shared successfully!`);
      fetchResources();
    } catch (err: any) {
      setFormError(err.message || 'Failed to share resource.');
    } finally {
      setFormLoading(false);
    }
  };

  // Delete Resource
  const handleDeleteResource = async () => {
    if (!deletingItem) return;
    setDeleteLoading(true);

    try {
      await deleteDriveFileByUrlOrId(deletingItem.url);
      const { error } = await supabase
        .from('learning_resources')
        .delete()
        .eq('id', deletingItem.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'resource.delete',
        category: 'post',
        description: `Deleted resource: "${deletingItem.title}"`,
      });

      setIsDeleteOpen(false);
      setDeletingItem(null);
      toast.success('Resource deleted successfully.');
      fetchResources();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete resource.');
    } finally {
      setDeleteLoading(false);
    }
  };

  // Filter & Sort Resources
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

        if (selectedSubject !== 'All' && item.subject_tag !== selectedSubject) {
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
  }, [resources, searchTerm, selectedType, selectedSubject, sortOption]);

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      {/* 1. Header & Actions */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-sans text-on-surface">
              Learning &amp; Resource Hub
            </h2>
            <p className="text-sm text-on-surface-variant font-sans">
              Peer-curated PDF study notes, video tutorials, and interactive topic guides
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenShare}
          className="px-4 py-2 bg-primary text-on-primary hover:bg-primary-container rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Share Resource</span>
        </button>
      </div>

      {/* 2. Search & Filter Bar */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by topic, keyword, or contributor..."
              className="pl-9 bg-surface-container-lowest rounded-xl text-xs border-outline-variant"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as any)}
              className="h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="newest">Newest First</option>
              <option value="upvotes">Most Helpful</option>
              <option value="title">Title: A–Z</option>
            </select>
          </div>
        </div>

        {/* Resource Type Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {[
            { id: 'all', label: 'All Resources', icon: Globe },
            { id: 'youtube', label: 'YouTube Videos', icon: Youtube },
            { id: 'pdf', label: 'PDF Documents', icon: FileText },
            { id: 'article', label: 'Articles & Docs', icon: Sparkles },
            { id: 'drive', label: 'Drive Folders', icon: HardDrive },
          ].map((tab) => {
            const Icon = tab.icon;
            const isSelected = selectedType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedType(tab.id as ResourceTypeFilter)}
                className={cn(
                  'px-3 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 shrink-0',
                  isSelected
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'bg-surface-container-lowest border border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Subject Topic Tag Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {POPULAR_SUBJECTS.map((subj) => {
            const isSelected = selectedSubject === subj;
            return (
              <button
                key={subj}
                type="button"
                onClick={() => setSelectedSubject(subj)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-sans font-medium transition-all shrink-0',
                  isSelected
                    ? 'bg-secondary text-on-secondary font-semibold'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                )}
              >
                {subj}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Resources Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-24 space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-xs text-on-surface-variant font-mono">Loading learning resources...</p>
        </div>
      ) : filteredResources.length === 0 ? (
        <div className="bg-surface-container-lowest p-12 rounded-2xl border border-dashed border-outline-variant text-center space-y-3">
          <BookOpen className="w-10 h-10 text-outline mx-auto" />
          <h3 className="font-semibold text-sm text-primary">No learning resources found</h3>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
            Try adjusting your search query, selecting different topic filters, or be the first to share a resource!
          </p>
          <button
            type="button"
            onClick={handleOpenShare}
            className="px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Share a Guide or Tutorial</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredResources.map((item) => {
            const youtubeId = item.resource_type === 'youtube' ? extractYouTubeVideoId(item.url) : null;
            const hasUpvoted = user?.id && item.upvoted_by?.includes(user.id);
            const canDelete =
              canModerateResources || (user?.id && item.created_by === user.id);

            return (
              <PostVisibilityTracker
                key={item.id}
                postId={item.id}
                recordView={recordResourceView}
                className="h-full"
              >
                <div
                  className="h-full bg-surface-container-lowest rounded-2xl border border-outline-variant/70 shadow-xs flex flex-col justify-between overflow-hidden hover:border-primary/40 transition-all group"
                >
                  {/* Media Preview or Banner */}
                  {item.resource_type === 'youtube' && youtubeId ? (
                    <div
                      onClick={() => {
                        recordResourceView(item.id);
                        setActiveVideo({ id: item.id, title: item.title, youtubeId });
                      }}
                      className="relative aspect-video bg-black cursor-pointer overflow-hidden group/thumb"
                    >
                    <img
                      src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/30 group-hover/thumb:bg-black/10 transition-colors flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg group-hover/thumb:scale-110 transition-transform">
                        <Play className="w-5 h-5 ml-0.5 fill-current" />
                      </div>
                    </div>
                    <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white font-mono text-[10px] flex items-center gap-1">
                      <Youtube className="w-3 h-3 text-rose-400" />
                      <span>YouTube</span>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-surface-container/40 border-b border-outline-variant/40 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {item.resource_type === 'pdf' ? (
                        <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                          <FileText className="w-4 h-4" />
                        </div>
                      ) : item.resource_type === 'drive' ? (
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                          <HardDrive className="w-4 h-4" />
                        </div>
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                          <Sparkles className="w-4 h-4" />
                        </div>
                      )}
                      <div>
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                          {item.resource_type === 'pdf' ? 'PDF Document' : item.resource_type === 'drive' ? 'Drive Vault' : 'Article / Web'}
                        </span>
                        <div className="text-[11px] font-medium text-on-surface">
                          {item.subject_tag}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {(item.resource_type === 'pdf' || item.resource_type === 'drive') &&
                        extractDriveFileId(item.url) && (
                          <button
                            type="button"
                            onClick={() => {
                              recordResourceView(item.id);
                              const driveId = extractDriveFileId(item.url);
                              if (driveId) {
                                setActiveDrivePreview({
                                  title: item.title,
                                  previewUrl: getDrivePreviewUrl(driveId),
                                });
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 text-[11px] font-semibold transition-colors"
                            title="Preview in viewer"
                          >
                            Preview
                          </button>
                        )}
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors"
                        title="Open external link"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Card Content */}
                <div className="p-4 space-y-2.5 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-sans font-bold text-sm text-on-surface line-clamp-2 leading-snug">
                      {item.title}
                    </h3>
                  </div>

                  {item.description && (
                    <p className="font-sans text-xs text-on-surface-variant line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface font-medium">
                      #{item.subject_tag}
                    </span>
                    {item.semester_target && item.semester_target !== 'ALL' && (
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-secondary/10 text-secondary font-medium">
                        {item.semester_target}
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Footer: Contributor & Upvoting */}
                <div className="px-4 py-3 bg-surface-container/20 border-t border-outline-variant/40 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-on-surface-variant truncate max-w-[55%]">
                    <User className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate text-[11px]">
                      {item.creator?.full_name || 'Anonymous Student'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <PostViewBadge
                      targetType="resource"
                      targetId={item.id}
                      targetTitle={item.title}
                      stat={resourceViewStats[item.id]}
                    />
                    {/* Upvote Button */}
                    <button
                      type="button"
                      onClick={() => handleToggleUpvote(item)}
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all active:scale-95',
                        hasUpvoted
                          ? 'bg-primary/10 text-primary border border-primary/20 shadow-2xs'
                          : 'bg-surface-container text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
                      )}
                      title={hasUpvoted ? 'Remove upvote' : 'Mark as helpful'}
                    >
                      <ThumbsUp className={cn('w-3.5 h-3.5', hasUpvoted && 'fill-current')} />
                      <span>{item.upvotes_count || 0}</span>
                    </button>

                    {/* Direct Action Link */}
                    {item.resource_type === 'youtube' && youtubeId ? (
                      <button
                        type="button"
                        onClick={() => {
                          recordResourceView(item.id);
                          setActiveVideo({ id: item.id, title: item.title, youtubeId });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Watch</span>
                      </button>
                    ) : (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => recordResourceView(item.id)}
                        className="px-2.5 py-1 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold flex items-center gap-1 transition-all shadow-2xs"
                      >
                        {item.resource_type === 'pdf' ? (
                          <>
                            <Download className="w-3 h-3" />
                            <span>Read</span>
                          </>
                        ) : (
                          <>
                            <ExternalLink className="w-3 h-3" />
                            <span>Open</span>
                          </>
                        )}
                      </a>
                    )}

                    {/* Delete Option */}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeletingItem(item);
                          setIsDeleteOpen(true);
                        }}
                        className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        title="Delete resource"
                      >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              </div>
              </PostVisibilityTracker>
            );
          })}
        </div>
      )}

      {/* 4. Inline YouTube Player Modal */}
      {activeVideo && (
        <Dialog open={Boolean(activeVideo)} onOpenChange={(open) => !open && setActiveVideo(null)}>
          <DialogContent className="max-w-3xl rounded-2xl bg-surface-container-lowest p-4 border border-outline-variant/60 shadow-2xl">
            <DialogHeader className="pb-2">
              <DialogTitle className="text-base font-bold font-sans text-on-surface flex items-center gap-2">
                <Youtube className="w-5 h-5 text-rose-600 shrink-0" />
                <span className="truncate">{activeVideo.title}</span>
              </DialogTitle>
            </DialogHeader>

            <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black shadow-inner">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?autoplay=1&rel=0`}
                title={activeVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>

            <DialogFooter className="pt-2 flex justify-end">
              <Button
                variant="outline"
                onClick={() => setActiveVideo(null)}
                className="rounded-xl text-xs"
              >
                Close Player
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* 4b. Inline Google Drive PDF / Document Preview Modal */}
      {activeDrivePreview && (
        <Dialog
          open={Boolean(activeDrivePreview)}
          onOpenChange={(open) => !open && setActiveDrivePreview(null)}
        >
          <DialogContent className="max-w-4xl rounded-2xl bg-surface-container-lowest p-4 border border-outline-variant/60 shadow-2xl">
            <DialogHeader className="pb-2">
              <DialogTitle className="text-base font-bold font-sans text-on-surface flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                <span className="truncate">{activeDrivePreview.title}</span>
              </DialogTitle>
            </DialogHeader>

            <div className="relative w-full h-[72vh] rounded-xl overflow-hidden bg-black/5 border border-outline-variant/40">
              <iframe
                src={activeDrivePreview.previewUrl}
                title={activeDrivePreview.title}
                allow="autoplay"
                className="w-full h-full border-0"
              />
            </div>

            <DialogFooter className="pt-2 flex justify-between items-center gap-2">
              <a
                href={activeDrivePreview.previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Google Drive</span>
              </a>
              <Button
                variant="outline"
                onClick={() => setActiveDrivePreview(null)}
                className="rounded-xl text-xs"
              >
                Close Viewer
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* 5. Share Resource Modal */}
      <Dialog open={isShareOpen} onOpenChange={setIsShareOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-primary" />
              <span>Share Learning Resource</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Share a high-quality YouTube video lecture, PDF summary, or study drive link with campus peers.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSaveResource} className="space-y-3.5 py-2">
            {/* Resource Type Selection */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Resource Format</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'youtube', label: 'YouTube', icon: Youtube },
                  { id: 'pdf', label: 'PDF Notes', icon: FileText },
                  { id: 'article', label: 'Article', icon: Sparkles },
                  { id: 'drive', label: 'Drive', icon: HardDrive },
                ].map((t) => {
                  const Icon = t.icon;
                  const isSelected = formType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setFormType(t.id as any)}
                      className={cn(
                        'py-2 px-2 rounded-xl border text-xs font-medium transition-all flex flex-col items-center gap-1',
                        isSelected
                          ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                          : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Title */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">
                Resource Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Complete System Design Primer in 45 Minutes"
                required
                className="rounded-xl text-xs"
              />
            </div>

            {/* URL or PDF Dropbox */}
            {formType === 'pdf' ? (
              <div className="space-y-1">
                <SupabaseFileDropzone
                  bucket="learning-resources"
                  folder={user?.id || 'shared-pdfs'}
                  value={formUrl}
                  onChange={setFormUrl}
                  acceptMode="pdf"
                  previewShape="document"
                  label="Upload PDF Document *"
                  hint="PDF documents up to 25 MB (or toggle to paste external URL)"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Resource URL / Link <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder={
                    formType === 'youtube'
                      ? 'https://www.youtube.com/watch?v=...'
                      : 'https://...'
                  }
                  required
                  className="rounded-xl text-xs"
                />
              </div>
            )}

            {/* Subject Topic Tag */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Subject / Domain</Label>
                <select
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface"
                >
                  {POPULAR_SUBJECTS.filter((s) => s !== 'All').map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                  <option value="Custom">+ Custom Topic</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Target Semester</Label>
                <select
                  value={formSemester}
                  onChange={(e) => setFormSemester(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface"
                >
                  <option value="ALL">All Semesters</option>
                  <option value="Sem 1">Semester 1</option>
                  <option value="Sem 2">Semester 2</option>
                  <option value="Sem 3">Semester 3</option>
                  <option value="Sem 4">Semester 4</option>
                  <option value="Sem 5">Semester 5</option>
                  <option value="Sem 6">Semester 6</option>
                  <option value="Sem 7">Semester 7</option>
                  <option value="Sem 8">Semester 8</option>
                </select>
              </div>
            </div>

            {formSubject === 'Custom' && (
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Custom Topic Name</Label>
                <Input
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="e.g. Quantum Computing"
                  className="rounded-xl text-xs"
                  required
                />
              </div>
            )}

            {/* Description */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">
                Brief Description / Why it helps <span className="text-[10px] text-on-surface-variant font-normal">(Optional)</span>
              </Label>
              <Textarea
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Key takeaways, chapters covered, or why this explanation clicked for you..."
                rows={3}
                className="rounded-xl text-xs resize-none"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsShareOpen(false)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={formLoading}
                className="rounded-xl text-xs bg-primary text-on-primary font-semibold"
              >
                {formLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                    Publishing...
                  </>
                ) : (
                  'Share with Campus'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 6. Confirm Delete Dialog */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setDeletingItem(null);
        }}
        onConfirm={handleDeleteResource}
        title="Delete Learning Resource"
        description={`Are you sure you want to remove "${deletingItem?.title}"? This action cannot be undone.`}
        isLoading={deleteLoading}
      />
    </div>
  );
}
