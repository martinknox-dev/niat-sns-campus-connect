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
  created_at: string;
}

export function ShowcaseVaultView() {
  const { user, isDeveloper, canAccessReports } = useAuth();
  const isFaculty = user?.system_role === 'faculty';
  const canManage = isDeveloper || isFaculty;
  const isStudent = !user || user.system_role === 'student';
  const canReport = !canAccessReports && !isDeveloper && !isFaculty;
  const [supabase] = useState(() => createClient());

  const [projects, setProjects] = useState<ShowcaseProject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [toasts, setToasts] = useState<{ id: string; message: string; isExiting?: boolean }[]>([]);

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createTeam, setCreateTeam] = useState('');
  const [createCategory, setCreateCategory] = useState('Full-Stack Web');
  const [createDescription, setCreateDescription] = useState('');
  const [createTechStack, setCreateTechStack] = useState('');
  const [createGithubUrl, setCreateGithubUrl] = useState('');
  const [createDemoUrl, setCreateDemoUrl] = useState('');
  const [createPublishDirectly, setCreatePublishDirectly] = useState(canManage);

  const [editingItem, setEditingItem] = useState<ShowcaseProject | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<ShowcaseProject | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [reportingItem, setReportingItem] = useState<ShowcaseProject | null>(null);

  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const showToast = (message: string) => {
    const id = `toast-${Date.now()}`;
    setToasts((prev) => [{ id, message }, ...prev]);
    setTimeout(() => {
      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, isExiting: true } : t))
      );
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 300);
    }, 4500);
  };

  const fetchProjects = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('campus_showcases')
        .select('*')
        .order('stars', { ascending: false });

      if (error) {
        console.error('Error fetching showcase projects:', error);
      } else if (data) {
        setProjects(data as ShowcaseProject[]);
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
      showToast('Please log in to star projects.');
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
      await supabase
        .from('campus_showcases')
        .update({
          stars: newStars,
          liked_by: updatedLikedBy,
        })
        .eq('id', item.id);
    } catch (err) {
      console.error('Failed to update project star:', err);
      fetchProjects();
    }
  };

  const handleOpenCreate = () => {
    setCreateTitle('');
    setCreateTeam(user?.full_name ? `${user.full_name}'s Team` : 'Campus Innovators');
    setCreateCategory('Full-Stack Web');
    setCreateDescription('');
    setCreateTechStack('Next.js, TypeScript, Tailwind');
    setCreateGithubUrl('https://github.com/');
    setCreateDemoUrl('');
    setCreatePublishDirectly(canManage);
    setModalError(null);
    setIsCreateOpen(true);
  };

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTitle.trim() || !createTeam.trim() || !createGithubUrl.trim()) {
      setModalError('Title, Team/Author, and GitHub URL are required.');
      return;
    }

    setModalLoading(true);
    setModalError(null);

    const status = canManage && createPublishDirectly ? 'published' : 'pending_review';
    const techArray = createTechStack
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      const { data, error } = await supabase
        .from('campus_showcases')
        .insert({
          title: createTitle.trim(),
          team: createTeam.trim(),
          category: createCategory.trim(),
          description: createDescription.trim(),
          tech_stack: techArray,
          github_url: createGithubUrl.trim(),
          demo_url: createDemoUrl.trim() || null,
          status,
          created_by: user?.id || null,
        })
        .select()
        .single();

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'account.update',
        category: 'club',
        description: `Created showcase project: "${createTitle.trim()}" (${status})`,
      });

      setIsCreateOpen(false);
      showToast(
        status === 'published'
          ? `Project "${createTitle}" published to Campus Vault.`
          : `Project submitted for review! Authority verification pending.`
      );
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
    setCreateCategory(item.category);
    setCreateDescription(item.description);
    setCreateTechStack((item.tech_stack || []).join(', '));
    setCreateGithubUrl(item.github_url);
    setCreateDemoUrl(item.demo_url || '');
    setCreatePublishDirectly(item.status === 'published');
    setModalError(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    setModalLoading(true);
    setModalError(null);
    const techArray = createTechStack
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      const { error } = await supabase
        .from('campus_showcases')
        .update({
          title: createTitle.trim(),
          team: createTeam.trim(),
          category: createCategory.trim(),
          description: createDescription.trim(),
          tech_stack: techArray,
          github_url: createGithubUrl.trim(),
          demo_url: createDemoUrl.trim() || null,
          status: createPublishDirectly ? 'published' : 'pending_review',
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingItem.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'account.update',
        category: 'club',
        description: `Updated showcase project: "${createTitle.trim()}"`,
      });

      setIsEditOpen(false);
      showToast(`Project "${createTitle}" updated.`);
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
        .update({ status: 'published', updated_at: new Date().toISOString() })
        .eq('id', item.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'account.update',
        category: 'club',
        description: `Approved showcase project: "${item.title}"`,
      });

      showToast(`Approved & published "${item.title}" to Campus Vault!`);
      fetchProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to approve project.');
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
        actionType: 'account.update',
        category: 'club',
        description: `Deleted showcase project: "${deletingItem.title}"`,
      });

      setIsDeleteOpen(false);
      showToast(`Project "${deletingItem.title}" deleted.`);
      fetchProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete project.');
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
        actionType: 'account.update',
        category: 'club',
        description: 'Purged all showcase projects (Developer Bulk Action)',
      });

      setIsDeleteAllOpen(false);
      showToast('All projects in Campus Vault have been deleted.');
      fetchProjects();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete all projects.');
    } finally {
      setModalLoading(false);
    }
  };

  const pendingCount = projects.filter((p) => p.status === 'pending_review').length;

  const categories = ['All', 'Full-Stack Web', 'Robotics & Hardware', 'IoT & Sustainability', 'AI & Machine Learning'];

  const filtered = projects.filter((item) => {
    const query = searchTerm.toLowerCase();
    const matchesSearch =
      item.title.toLowerCase().includes(query) ||
      item.team.toLowerCase().includes(query) ||
      (item.tech_stack || []).some((t) => t.toLowerCase().includes(query));

    if (!matchesSearch) return false;

    if (selectedCategory === 'pending') {
      return item.status === 'pending_review';
    }

    if (item.status === 'pending_review' && selectedCategory !== 'pending') {
      return canManage;
    }

    if (selectedCategory !== 'All' && item.category !== selectedCategory) {
      return false;
    }

    return true;
  });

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

      {/* Floating Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col-reverse gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-emerald-300 dark:border-emerald-600/70 shadow-2xl rounded-2xl p-3.5 px-4 overflow-hidden relative transition-all duration-300 ${
                toast.isExiting ? 'toast-animate-out' : 'toast-animate-in'
              }`}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="font-sans text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {toast.message}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filter Bar & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all ${
                selectedCategory === cat
                  ? 'bg-primary text-on-primary font-medium shadow-xs'
                  : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              {cat}
            </button>
          ))}

          {canManage && pendingCount > 0 && (
            <button
              type="button"
              onClick={() => setSelectedCategory('pending')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                selectedCategory === 'pending'
                  ? 'bg-amber-600 text-white font-semibold shadow-xs'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Pending Review ({pendingCount})</span>
            </button>
          )}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search projects, technologies, teams..."
            className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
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
              <div
                key={item.id}
                className={`bg-surface-container-lowest p-5 rounded-2xl border shadow-xs flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all ${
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
                    <p className="font-sans text-xs text-secondary font-medium mt-0.5">
                      By {item.team}
                    </p>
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
                        className="px-3 py-1.5 rounded-full bg-primary text-on-primary hover:bg-primary-container font-sans text-xs flex items-center gap-1.5 transition-colors shadow-2xs"
                      >
                        <span>Demo</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}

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
                <Label className="text-xs font-semibold">Category</Label>
                <select
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface"
                >
                  <option value="Full-Stack Web">Full-Stack Web</option>
                  <option value="Robotics & Hardware">Robotics &amp; Hardware</option>
                  <option value="IoT & Sustainability">IoT &amp; Sustainability</option>
                  <option value="AI & Machine Learning">AI &amp; Machine Learning</option>
                </select>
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

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Tech Stack (comma separated)</Label>
              <Input
                value={createTechStack}
                onChange={(e) => setCreateTechStack(e.target.value)}
                placeholder="e.g. Next.js, TypeScript, Supabase, Tailwind"
                className="rounded-xl text-xs"
              />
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
                <Label className="text-xs font-semibold">Category</Label>
                <select
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface"
                >
                  <option value="Full-Stack Web">Full-Stack Web</option>
                  <option value="Robotics & Hardware">Robotics &amp; Hardware</option>
                  <option value="IoT & Sustainability">IoT &amp; Sustainability</option>
                  <option value="AI & Machine Learning">AI &amp; Machine Learning</option>
                </select>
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

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Tech Stack (comma separated)</Label>
              <Input
                value={createTechStack}
                onChange={(e) => setCreateTechStack(e.target.value)}
                className="rounded-xl text-xs"
              />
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
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>Delete Showcase Project</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Are you sure you want to permanently delete this project entry?
            </DialogDescription>
          </DialogHeader>

          {deletingItem && (
            <div className="p-3 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
              <p className="font-semibold text-on-surface">{deletingItem.title}</p>
              <p className="text-on-surface-variant font-mono">{deletingItem.team} • {deletingItem.category}</p>
            </div>
          )}

          <DialogFooter className="gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setIsDeleteOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={modalLoading}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white"
            >
              {modalLoading && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              <span>Delete Project</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE ALL SHOWCASES (Developer Only) */}
      <Dialog open={isDeleteAllOpen} onOpenChange={setIsDeleteAllOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>Purge All Showcase Projects</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Are you sure you want to permanently delete ALL {projects.length} showcase projects? This developer action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setIsDeleteAllOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDeleteAll}
              disabled={modalLoading}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white"
            >
              {modalLoading && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              <span>Delete All Projects</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
          onSubmitSuccess={(msg) => showToast(msg)}
        />
      )}
    </div>
  );
}