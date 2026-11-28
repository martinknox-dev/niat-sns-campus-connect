'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Archive,
  Search,
  Github,
  ExternalLink,
  Code2,
  FolderGit2,
  Sparkles,
  Plus,
  Trash2,
  Edit3,
  Heart,
  Flag,
  Loader2,
  AlertCircle,
  Clock,
  ShieldCheck,
  CheckCircle2,
  X,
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
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import { usePostViews } from '@/hooks/usePostViews';
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown';
import { toast } from 'sonner';

export type ShowcaseSortOption = 'stars-desc' | 'newest' | 'oldest' | 'title-asc';

const SHOWCASE_SORT_OPTIONS: SortOption<ShowcaseSortOption>[] = [
  { value: 'stars-desc', label: 'Most Stars' },
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
  { value: 'title-asc', label: 'Title: A–Z' },
];

export interface ShowcaseProject {
  id: string;
  title: string;
  team: string;
  category: string;
  description: string;
  tech_stack: string[];
  github_url: string;
  demo_url?: string | null;
  stars: number;
  liked_by: string[];
  status: 'published' | 'pending_review';
  created_by?: string | null;
  creator?: { id: string; full_name: string; avatar_url?: string } | null;
  accepted_by?: string | null;
  approver?: { id: string; full_name: string } | null;
  created_at: string;
}

const BASE_CATEGORIES = [
  'Full-Stack Web',
  'AI & Machine Learning',
  'Mobile App',
  'IoT & Sustainability',
  'Robotics & Hardware',
  'Game Dev',
  'Open Source',
] as const;

const SUGGESTED_TECH = [
  'Next.js',
  'TypeScript',
  'React',
  'Tailwind CSS',
  'Supabase',
  'Python',
  'Node.js',
  'PostgreSQL',
  'FastAPI',
  'Docker',
];

let showcaseMemoryCache: ShowcaseProject[] | null = null;

export function ShowcaseVaultView() {
  const { user, isDeveloper, canAccessReports, hasPermission } = useAuth();
  const isFaculty = user?.system_role === 'faculty';
  const canManage = isDeveloper || hasPermission('action.vault.manage');
  const isStudent = !user || user.system_role === 'student';
  const canReport = !canAccessReports && !isDeveloper && !isFaculty;
  const [supabase] = useState(() => createClient());

  const [projects, setProjects] = useState<ShowcaseProject[]>(() => showcaseMemoryCache || []);
  const projectIds = React.useMemo(() => projects.map((p) => p.id), [projects]);
  const { statsById: showcaseViewStats, recordView: recordShowcaseView } = usePostViews(
    'showcase',
    projectIds
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => !showcaseMemoryCache);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<ShowcaseSortOption>('stars-desc');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createTeam, setCreateTeam] = useState('');
  const [createCategory, setCreateCategory] = useState('');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createTechStack, setCreateTechStack] = useState<string[]>([]);
  const [customTechInput, setCustomTechInput] = useState('');
  const [createGithubUrl, setCreateGithubUrl] = useState('');
  const [createDemoUrl, setCreateDemoUrl] = useState('');
  const [createPublishDirectly, setCreatePublishDirectly] = useState(canManage);

  const handleAddTech = (tech: string) => {
    const trimmed = tech.trim();
    if (!trimmed) return;
    if (!createTechStack.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setCreateTechStack((prev) => [...prev, trimmed]);
    }
    setCustomTechInput('');
  };

  const handleRemoveTech = (tech: string) => {
    setCreateTechStack((prev) => prev.filter((t) => t !== tech));
  };

  const [editingItem, setEditingItem] = useState<ShowcaseProject | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<ShowcaseProject | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [reportingItem, setReportingItem] = useState<ShowcaseProject | null>(null);

  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const fetchProjects = useCallback(async () => {
    if (!showcaseMemoryCache) {
      setIsLoading(true);
    }
    try {
      const { data, error } = await supabase
        .from('campus_showcases')
        .select(`
          *,
          creator:profiles!created_by (
            id,
            full_name,
            avatar_url
          ),
          approver:profiles!accepted_by (
            id,
            full_name
          )
        `)
        .order('stars', { ascending: false });

      if (error) {
        console.error('Error fetching showcase projects:', error);
      } else if (data) {
        const castData = data as ShowcaseProject[];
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

    const channel = supabase
      .channel('realtime:campus_showcases')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_showcases' },
        () => fetchProjects()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchProjects]);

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
    } catch (err: any) {
      console.error('Failed to update project star:', err);
      toast.error(err.message || 'Failed to update star');
      fetchProjects();
    }
  };

  const handleOpenCreate = () => {
    setCreateTitle('');
    setCreateTeam('');
    setCreateCategory('');
    setCustomCategoryInput('');
    setCreateDescription('');
    setCreateTechStack([]);
    setCustomTechInput('');
    setCreateGithubUrl('');
    setCreateDemoUrl('');
    setCreatePublishDirectly(canManage);
    setModalError(null);
    setIsCreateOpen(true);
  };

  const isValidUrl = (url: string) => {
    if (!url) return true;
    try {
      const full = url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
      const parsed = new URL(full);
      return Boolean(parsed.hostname && parsed.hostname.includes('.'));
    } catch {
      return false;
    }
  };

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalCategory = createCategory === 'custom' ? customCategoryInput.trim() : createCategory.trim();
    if (!createTitle.trim() || !createTeam.trim() || !createGithubUrl.trim()) {
      setModalError('Title, Team/Author, and GitHub URL are required.');
      return;
    }
    if (!isValidUrl(createGithubUrl.trim())) {
      setModalError('Please enter a valid GitHub repository URL.');
      return;
    }
    if (createDemoUrl.trim() && !isValidUrl(createDemoUrl.trim())) {
      setModalError('Please enter a valid live demo URL.');
      return;
    }
    if (!isValidUrl(createGithubUrl.trim())) {
      setModalError('Please enter a valid GitHub repository URL.');
      return;
    }
    if (createDemoUrl.trim() && !isValidUrl(createDemoUrl.trim())) {
      setModalError('Please enter a valid live demo URL.');
      return;
    }
    if (!finalCategory) {
      setModalError('Please select or enter a project category.');
      return;
    }
    if (createTechStack.length === 0) {
      setModalError('Please add at least one technology tag.');
      return;
    }

    setModalLoading(true);
    setModalError(null);

    const status = canManage && createPublishDirectly ? 'published' : 'pending_review';

    try {
      const { data, error } = await supabase
        .from('campus_showcases')
        .insert({
          title: createTitle.trim(),
          team: createTeam.trim(),
          category: finalCategory,
          description: createDescription.trim(),
          tech_stack: createTechStack,
          github_url: createGithubUrl.trim(),
          demo_url: createDemoUrl.trim() || null,
          status,
          created_by: user?.id || null,
        })
        .select()
        .single();

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'showcase.create',
        category: 'club',
        description: `Created showcase project: "${createTitle.trim()}" (${status})`,
      });

      setIsCreateOpen(false);
      if (status === 'published') {
        toast.success(`Project "${createTitle}" published to Campus Vault.`);
      } else {
        toast.info(`Project submitted for review! Authority verification pending.`);
      }
      fetchProjects();
    } catch (err: any) {
      setModalError(err.message || 'Failed to submit project.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleOpenEdit = (item: ShowcaseProject) => {
    setEditingItem(item);
    setCreateTitle(item.title);
    setCreateTeam(item.team);
    if ((BASE_CATEGORIES as readonly string[]).includes(item.category)) {
      setCreateCategory(item.category);
      setCustomCategoryInput('');
    } else {
      setCreateCategory('custom');
      setCustomCategoryInput(item.category);
    }
    setCreateDescription(item.description);
    setCreateTechStack(item.tech_stack || []);
    setCustomTechInput('');
    setCreateGithubUrl(item.github_url);
    setCreateDemoUrl(item.demo_url || '');
    setCreatePublishDirectly(item.status === 'published');
    setModalError(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const finalCategory = createCategory === 'custom' ? customCategoryInput.trim() : createCategory.trim();
    if (!createTitle.trim() || !createTeam.trim() || !createGithubUrl.trim()) {
      setModalError('Title, Team/Author, and GitHub URL are required.');
      return;
    }
    if (!isValidUrl(createGithubUrl.trim())) {
      setModalError('Please enter a valid GitHub repository URL.');
      return;
    }
    if (createDemoUrl.trim() && !isValidUrl(createDemoUrl.trim())) {
      setModalError('Please enter a valid live demo URL.');
      return;
    }
    if (!finalCategory) {
      setModalError('Please select or enter a project category.');
      return;
    }
    if (createTechStack.length === 0) {
      setModalError('Please add at least one technology tag.');
      return;
    }

    setModalLoading(true);
    setModalError(null);

    try {
      const { error } = await supabase
        .from('campus_showcases')
        .update({
          title: createTitle.trim(),
          team: createTeam.trim(),
          category: finalCategory,
          description: createDescription.trim(),
          tech_stack: createTechStack,
          github_url: createGithubUrl.trim(),
          demo_url: createDemoUrl.trim() || null,
          status: createPublishDirectly ? 'published' : 'pending_review',
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingItem.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'showcase.update',
        category: 'club',
        description: `Updated showcase project: "${createTitle.trim()}"`,
      });

      setIsEditOpen(false);
      toast.success(`Project "${createTitle}" updated.`);
      fetchProjects();
    } catch (err: any) {
      setModalError(err.message || 'Failed to update project.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleApprovePublish = async (item: ShowcaseProject) => {
    if (!canManage) return;
    try {
      const { error } = await supabase
        .from('campus_showcases')
        .update({
          status: 'published',
          accepted_by: user?.id || null,
          updated_at: new Date().toISOString()
        })
        .eq('id', item.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'showcase.status_change',
        category: 'club',
        description: `Approved showcase project: "${item.title}"`,
      });

      toast.success(`Approved & published "${item.title}" to Campus Vault!`);
      fetchProjects();
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve project.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem || !canManage) return;
    setModalLoading(true);
    try {
      const { error } = await supabase
        .from('campus_showcases')
        .delete()
        .eq('id', deletingItem.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'showcase.delete',
        category: 'club',
        description: `Deleted showcase project: "${deletingItem.title}"`,
      });

      setIsDeleteOpen(false);
      toast.success(`Project "${deletingItem.title}" deleted.`);
      fetchProjects();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete project.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    if (!isDeveloper) return;
    setModalLoading(true);
    try {
      const { error } = await supabase
        .from('campus_showcases')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'showcase.delete',
        category: 'system',
        description: 'Purged all showcase projects (Developer Bulk Action)',
      });

      setIsDeleteAllOpen(false);
      toast.success('All projects in Campus Vault have been deleted.');
      fetchProjects();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete all projects.');
    } finally {
      setModalLoading(false);
    }
  };

  const pendingCount = projects.filter((p) => p.status === 'pending_review').length;

  const dynamicCategories = [
    'All',
    ...Array.from(
      new Set(
        projects
          .filter((p) => p.status === 'published' || canManage)
          .map((p) => p.category)
          .filter(Boolean)
      )
    ),
  ];

  const filtered = projects
    .filter((item) => {
      const query = searchTerm.toLowerCase();
      const matchesSearch =
        item.title.toLowerCase().includes(query) ||
        item.team.toLowerCase().includes(query) ||
        (item.tech_stack || []).some((t) => t.toLowerCase().includes(query));

      if (!matchesSearch) return false;

      const hasPendingFilter = selectedCategories.includes('pending');
      const nonPendingCategories = selectedCategories.filter((c) => c !== 'pending');

      if (selectedCategories.length > 0) {
        const matchesPending = hasPendingFilter && item.status === 'pending_review';
        const matchesNonPending =
          nonPendingCategories.length > 0 &&
          (item.status === 'published' || (canManage && !hasPendingFilter)) &&
          nonPendingCategories.includes(item.category);

        if (!matchesPending && !matchesNonPending) {
          return false;
        }
      } else {
        if (item.status === 'pending_review' && !canManage) {
          return false;
        }
      }

      return true;
    })
    .sort((a, b) => {
      switch (sortOption) {
        case 'stars-desc':
          return (b.stars || 0) - (a.stars || 0);
        case 'newest': {
          const timeA = new Date(a.created_at).getTime();
          const timeB = new Date(b.created_at).getTime();
          return timeB - timeA;
        }
        case 'oldest': {
          const timeA = new Date(a.created_at).getTime();
          const timeB = new Date(b.created_at).getTime();
          return timeA - timeB;
        }
        case 'title-asc':
          return a.title.localeCompare(b.title);
        default:
          return 0;
      }
    });

  const handleToggleCategory = (cat: string) => {
    if (cat === 'All') {
      setSelectedCategories([]);
      return;
    }
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      {/* Top Header */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Archive className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-sans text-on-surface">
              Showcase &amp; Resource Vault
            </h2>
            <p className="text-sm text-on-surface-variant font-sans">
              Archived repositories, award-winning capstones, and open-source student contributions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isDeveloper && projects.length > 0 && (
            <button
              type="button"
              onClick={() => setIsDeleteAllOpen(true)}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
              title="Delete all projects (Developer Only)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2 bg-primary text-on-primary hover:bg-primary-container rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>{canManage ? 'Add Project' : 'Submit Project'}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {dynamicCategories.map((cat) => {
            const isAll = cat === 'All';
            const isSelected = isAll
              ? selectedCategories.length === 0
              : selectedCategories.includes(cat);
            const count = isAll
              ? projects.filter((p) => p.status === 'published').length
              : projects.filter((p) => p.status === 'published' && p.category === cat).length;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleToggleCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-primary text-on-primary font-medium shadow-xs'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          {canManage && pendingCount > 0 && (
            <button
              type="button"
              onClick={() => handleToggleCategory('pending')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                selectedCategories.includes('pending')
                  ? 'bg-amber-600 text-white font-semibold shadow-xs'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Pending Review</span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                  selectedCategories.includes('pending')
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-200 text-amber-900 dark:bg-amber-900/80 dark:text-amber-200'
                }`}
              >
                {pendingCount}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search projects, technologies, teams..."
              className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
            />
          </div>
          <SortDropdown
            options={SHOWCASE_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
      </div>

      {/* Project Grid */}
      {isLoading ? (
        <div className="p-12 text-center text-xs text-on-surface-variant flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Loading project vault...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-surface-container-lowest rounded-2xl border border-surface-container space-y-2">
          <Archive className="w-10 h-10 text-outline mx-auto" />
          <h3 className="font-semibold text-sm text-primary">No projects found</h3>
          <p className="text-xs text-on-surface-variant">Try searching for other technologies or resetting category filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const isLiked = user?.id && item.liked_by?.includes(user.id);
            const isPending = item.status === 'pending_review';

            return (
              <PostVisibilityTracker
                key={item.id}
                postId={item.id}
                recordView={recordShowcaseView}
                className="h-full"
              >
                <div
                  className={`h-full bg-surface-container-lowest p-5 rounded-2xl border shadow-xs flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all ${
                    isPending ? 'border-amber-300 bg-amber-50/20 dark:border-amber-700/60' : 'border-surface-container'
                  }`}
                >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                        {item.category}
                      </span>
                      {isPending && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-700 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>Pending Review</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleLike(item)}
                      className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border transition-colors ${
                        isLiked
                          ? 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                          : 'border-surface-container bg-surface-container text-on-surface-variant hover:border-amber-400'
                      }`}
                      title={isLiked ? 'Starred' : 'Star project'}
                    >
                      <span>⭐</span>
                      <span className="font-mono text-[11px] font-semibold">{item.stars || 0}</span>
                    </button>
                  </div>

                  <div>
                    <h3 className="text-base font-bold font-sans text-primary">
                      {item.title}
                    </h3>
                    <div className="flex items-center gap-2 flex-wrap text-xs text-secondary mt-0.5">
                      <span className="font-medium">By {item.team}</span>
                      {isDeveloper && item.creator?.full_name && (
                        <span className="font-mono text-[11px] text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-md">
                          Author: {item.creator.full_name}
                        </span>
                      )}
                      {isDeveloper && item.approver?.full_name && (
                        <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md font-medium">
                          Accepted by: {item.approver.full_name}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-on-surface-variant font-sans leading-relaxed line-clamp-3">
                    {item.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(item.tech_stack || []).map((tech) => (
                      <span
                        key={tech}
                        className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <a
                      href={item.github_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => recordShowcaseView(item.id)}
                      className="px-3 py-1.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface font-sans text-xs flex items-center gap-1.5 transition-colors"
                    >
                      <Github className="w-3.5 h-3.5" />
                      <span>Code</span>
                    </a>

                    {item.demo_url && (
                      <a
                        href={item.demo_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => recordShowcaseView(item.id)}
                        className="px-3 py-1.5 rounded-full bg-primary text-on-primary hover:bg-primary-container font-sans text-xs flex items-center gap-1.5 transition-colors shadow-2xs"
                      >
                        <span>Demo</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}

                    <PostViewBadge
                      targetType="showcase"
                      targetId={item.id}
                      targetTitle={item.title}
                      stat={showcaseViewStats[item.id]}
                    />

                    {/* Report Button (Hidden for Developer, Faculty, and Authorities with Report Access) */}
                    {canReport && (
                      <button
                        type="button"
                        onClick={() => setReportingItem(item)}
                        className="p-1.5 text-on-surface-variant hover:text-amber-600 rounded-lg transition-colors"
                        title="Report project"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1">
                      {isPending && (
                        <button
                          type="button"
                          onClick={() => handleApprovePublish(item)}
                          className="px-2 py-1 rounded-full bg-emerald-600 text-white font-sans text-[11px] font-semibold hover:bg-emerald-700 flex items-center gap-1 shadow-xs"
                          title="Approve & Publish"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>Approve</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                        title="Edit Project"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeletingItem(item);
                          setIsDeleteOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        title="Delete Project"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              </PostVisibilityTracker>
            );
          })}
        </div>
      )}

      {/* CREATE / SUBMIT PROJECT MODAL */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Archive className="w-5 h-5 text-primary" />
              <span>{canManage ? 'Add Showcase Project' : 'Submit Project to Campus Vault'}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              {canManage
                ? 'Register verified student projects, hackathon winners, or club repos.'
                : 'Submit your capstone or side project for authority review and campus showcase.'}
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveCreate} className="space-y-3.5 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Project Title *</Label>
              <Input
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                placeholder="e.g. Autonomous Campus Navigation Drone"
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Author / Team *</Label>
                <Input
                  value={createTeam}
                  onChange={(e) => setCreateTeam(e.target.value)}
                  placeholder="e.g. Aero Club SNSCT"
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Category *</Label>
                <select
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface"
                >
                  <option value="" disabled>Select One...</option>
                  {BASE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                  <option value="custom">Other / Custom Category...</option>
                </select>
                {createCategory === 'custom' && (
                  <Input
                    value={customCategoryInput}
                    onChange={(e) => setCustomCategoryInput(e.target.value)}
                    placeholder="Enter custom category..."
                    className="rounded-xl text-xs mt-1.5"
                    required
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">GitHub Repository URL *</Label>
                <Input
                  value={createGithubUrl}
                  onChange={(e) => setCreateGithubUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Live Demo URL (Optional)</Label>
                <Input
                  value={createDemoUrl}
                  onChange={(e) => setCreateDemoUrl(e.target.value)}
                  placeholder="https://..."
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Tech Stack *</Label>
              <div className="flex flex-wrap gap-1.5 min-h-[36px] p-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus-within:border-primary">
                {createTechStack.map((tech) => (
                  <span
                    key={tech}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-primary/10 text-primary"
                  >
                    <span>{tech}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTech(tech)}
                      className="text-rose-500 hover:text-rose-700 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  value={customTechInput}
                  onChange={(e) => setCustomTechInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTech(customTechInput);
                    }
                  }}
                  placeholder={createTechStack.length === 0 ? 'Type tech and press Enter...' : '+ Add tech...'}
                  className="flex-1 min-w-[120px] bg-transparent text-xs outline-none text-on-surface placeholder:text-outline"
                />
              </div>

              {/* Suggested Tech */}
              <div className="space-y-1">
                <span className="text-[10px] text-on-surface-variant font-medium block">
                  Suggested tech (click to add):
                </span>
                <div className="flex flex-wrap gap-1">
                  {SUGGESTED_TECH.filter((t) => !createTechStack.includes(t))
                    .slice(0, 8)
                    .map((tech) => (
                      <button
                        key={tech}
                        type="button"
                        onClick={() => handleAddTech(tech)}
                        className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors"
                      >
                        <Plus className="w-2.5 h-2.5 text-secondary" />
                        <span>{tech}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description</Label>
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                rows={3}
                placeholder="Summary of the architecture, problem solved, and key features..."
                className="rounded-xl text-xs"
              />
            </div>

            {canManage && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-surface-container-low border border-surface-container text-xs">
                <input
                  type="checkbox"
                  id="vault-direct-publish"
                  checked={createPublishDirectly}
                  onChange={(e) => setCreatePublishDirectly(e.target.checked)}
                  className="w-4 h-4 rounded text-primary focus:ring-primary"
                />
                <label htmlFor="vault-direct-publish" className="cursor-pointer font-medium text-on-surface">
                  Publish directly to campus vault
                </label>
              </div>
            )}

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button type="submit" disabled={modalLoading} className="rounded-xl bg-primary text-on-primary">
                {modalLoading && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
                <span>{canManage && createPublishDirectly ? 'Publish Now' : 'Submit for Review'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT PROJECT MODAL (Authority Only) */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-blue-600" />
              <span>Edit Showcase Project</span>
            </DialogTitle>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveEdit} className="space-y-3.5 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Project Title *</Label>
              <Input
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Author / Team *</Label>
                <Input
                  value={createTeam}
                  onChange={(e) => setCreateTeam(e.target.value)}
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Category *</Label>
                <select
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface"
                >
                  <option value="" disabled>Select One...</option>
                  {BASE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                  <option value="custom">Other / Custom Category...</option>
                </select>
                {createCategory === 'custom' && (
                  <Input
                    value={customCategoryInput}
                    onChange={(e) => setCustomCategoryInput(e.target.value)}
                    placeholder="Enter custom category..."
                    className="rounded-xl text-xs mt-1.5"
                    required
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">GitHub Repository URL *</Label>
                <Input
                  value={createGithubUrl}
                  onChange={(e) => setCreateGithubUrl(e.target.value)}
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Live Demo URL</Label>
                <Input
                  value={createDemoUrl}
                  onChange={(e) => setCreateDemoUrl(e.target.value)}
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Tech Stack *</Label>
              <div className="flex flex-wrap gap-1.5 min-h-[36px] p-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus-within:border-primary">
                {createTechStack.map((tech) => (
                  <span
                    key={tech}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-primary/10 text-primary"
                  >
                    <span>{tech}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTech(tech)}
                      className="text-rose-500 hover:text-rose-700 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  value={customTechInput}
                  onChange={(e) => setCustomTechInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTech(customTechInput);
                    }
                  }}
                  placeholder={createTechStack.length === 0 ? 'Type tech and press Enter...' : '+ Add tech...'}
                  className="flex-1 min-w-[120px] bg-transparent text-xs outline-none text-on-surface placeholder:text-outline"
                />
              </div>

              {/* Suggested Tech */}
              <div className="space-y-1">
                <span className="text-[10px] text-on-surface-variant font-medium block">
                  Suggested tech (click to add):
                </span>
                <div className="flex flex-wrap gap-1">
                  {SUGGESTED_TECH.filter((t) => !createTechStack.includes(t))
                    .slice(0, 8)
                    .map((tech) => (
                      <button
                        key={tech}
                        type="button"
                        onClick={() => handleAddTech(tech)}
                        className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors"
                      >
                        <Plus className="w-2.5 h-2.5 text-secondary" />
                        <span>{tech}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description</Label>
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                rows={3}
                className="rounded-xl text-xs"
              />
            </div>

            <div className="flex items-center gap-2 p-3 rounded-xl bg-surface-container-low border border-surface-container text-xs">
              <input
                type="checkbox"
                id="edit-vault-publish"
                checked={createPublishDirectly}
                onChange={(e) => setCreatePublishDirectly(e.target.checked)}
                className="w-4 h-4 rounded text-primary focus:ring-primary"
              />
              <label htmlFor="edit-vault-publish" className="cursor-pointer font-medium text-on-surface">
                Published publicly in Campus Vault
              </label>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button type="submit" disabled={modalLoading} className="rounded-xl bg-primary text-on-primary">
                {modalLoading && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
                <span>Save Changes</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DELETE MODAL (Authority Only) */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Showcase Project"
        confirmLabel="Delete Project"
        isLoading={modalLoading}
        description={
          deletingItem ? (
            <div className="space-y-2">
              <p>Are you sure you want to permanently delete this project entry?</p>
              <div className="p-3 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
                <p className="font-semibold text-on-surface">{deletingItem.title}</p>
                <p className="text-on-surface-variant font-mono">
                  {deletingItem.team} • {deletingItem.category}
                </p>
              </div>
            </div>
          ) : (
            'Are you sure you want to permanently delete this project entry?'
          )
        }
      />

      {/* DELETE ALL SHOWCASES (Developer Only) */}
      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Showcase Projects"
        confirmLabel="Delete All Projects"
        isLoading={modalLoading}
        description={`Are you sure you want to permanently delete ALL ${projects.length} showcase projects? This developer action cannot be undone.`}
      />

      {/* REPORT ISSUE DIALOG */}
      {reportingItem && (
        <ReportIssueDialog
          open={Boolean(reportingItem)}
          onOpenChange={(open) => {
            if (!open) setReportingItem(null);
          }}
          targetType="vault"
          targetId={reportingItem.id}
          targetTitle={reportingItem.title}
          targetIssuer={reportingItem.team}
          onSubmitSuccess={(msg) => toast.success(msg)}
        />
      )}
    </div>
  );
}