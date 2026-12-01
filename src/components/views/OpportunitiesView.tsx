'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase,
  Search,
  ExternalLink,
  Calendar,
  DollarSign,
  Building2,
  CheckCircle2,
  Sparkles,
  Heart,
  Flag,
  Plus,
  Trash2,
  Edit3,
  Loader2,
  AlertCircle,
  Clock,
  ShieldCheck,
  X,
  User,
  Users,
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
import { formatDeadlineDisplay, parseToDateInput } from '@/lib/dateUtils';
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export type OpportunitySortOption = 'newest' | 'oldest' | 'deadline-asc' | 'title-asc' | 'likes-desc';

const OPPORTUNITY_SORT_OPTIONS: SortOption<OpportunitySortOption>[] = [
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
  { value: 'deadline-asc', label: 'Deadline: Soonest First' },
  { value: 'title-asc', label: 'Role Title: A–Z' },
  { value: 'likes-desc', label: 'Most Liked' },
];

export interface OpportunityItem {
  id: string;
  title: string;
  issuer: string;
  type: 'internship' | 'hackathon' | 'research' | 'fellowship';
  participation_type?: 'Individual' | 'Team' | null;
  reward: string;
  deadline: string;
  description: string;
  tags: string[];
  apply_url: string;
  status: 'published' | 'pending_review';
  likes_count: number;
  liked_by: string[];
  created_by?: string | null;
  creator?: { id: string; full_name: string; avatar_url?: string } | null;
  accepted_by?: string | null;
  approver?: { id: string; full_name: string } | null;
  created_at: string;
}

const POPULAR_OPPORTUNITY_TAGS = [
  'Remote',
  'Paid',
  'Frontend',
  'Backend',
  'AI / ML',
  'Full Stack',
  'Cybersecurity',
  'Web3',
  'Cloud',
  'UI/UX',
  'Open Source',
  'Python',
];

let opportunitiesMemoryCache: OpportunityItem[] | null = null;

export function OpportunitiesView() {
  const { user, isDeveloper, canAccessReports, hasPermission } = useAuth();
  const isFaculty = user?.system_role === 'faculty';
  const canManage = isDeveloper || hasPermission('action.opportunities.manage');
  const isStudent = !user || user.system_role === 'student';
  const canReport = !canAccessReports && !isDeveloper && !isFaculty;
  const [supabase] = useState(() => createClient());

  const [opportunities, setOpportunities] = useState<OpportunityItem[]>(() => opportunitiesMemoryCache || []);
  const opportunityIds = React.useMemo(() => opportunities.map((o) => o.id), [opportunities]);
  const { statsById: oppViewStats, recordView: recordOppView } = usePostViews(
    'opportunity',
    opportunityIds
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => !opportunitiesMemoryCache);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<OpportunitySortOption>('newest');
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createIssuer, setCreateIssuer] = useState('');
  const [createType, setCreateType] = useState<'internship' | 'hackathon' | 'research' | 'fellowship' | ''>('');
  const [createParticipationType, setCreateParticipationType] = useState<'Individual' | 'Team' | ''>('');
  const [createReward, setCreateReward] = useState('');
  const [createDeadline, setCreateDeadline] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createTags, setCreateTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [createApplyUrl, setCreateApplyUrl] = useState('');
  const [createPublishDirectly, setCreatePublishDirectly] = useState(canManage);

  const [editingItem, setEditingItem] = useState<OpportunityItem | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<OpportunityItem | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [reportingItem, setReportingItem] = useState<OpportunityItem | null>(null);

  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const fetchOpportunities = useCallback(async () => {
    if (!opportunitiesMemoryCache) {
      setIsLoading(true);
    }
    try {
      const { data, error } = await supabase
        .from('campus_opportunities')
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
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching opportunities:', error);
      } else if (data) {
        const castData = data as OpportunityItem[];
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

    const channel = supabase
      .channel('realtime:campus_opportunities')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_opportunities' },
        () => fetchOpportunities()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchOpportunities]);

  const handleApply = (id: string, url: string) => {
    setAppliedIds((prev) => new Set(prev).add(id));
    if (url.startsWith('http://') || url.startsWith('https://')) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      window.open(`https://${url}`, '_blank', 'noopener,noreferrer');
    }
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
    const newLikesCount = hasLiked ? Math.max(0, item.likes_count - 1) : item.likes_count + 1;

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
    } catch (err: any) {
      console.error('Failed to update like:', err);
      toast.error(err.message || 'Failed to update like');
      fetchOpportunities();
    }
  };

  const handleAddTag = (tag: string) => {
    const trimmed = tag.trim().replace(/^#/, '');
    if (!trimmed) return;
    if (!createTags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setCreateTags((prev) => [...prev, trimmed]);
    }
    setCustomTagInput('');
  };

  const handleRemoveTag = (tag: string) => {
    setCreateTags((prev) => prev.filter((t) => t !== tag));
  };

  const handleOpenCreate = () => {
    setCreateTitle('');
    setCreateIssuer('');
    setCreateType('');
    setCreateParticipationType('');
    setCreateReward('');
    setCreateDeadline('');
    setCreateDescription('');
    setCreateTags([]);
    setCustomTagInput('');
    setCreateApplyUrl('');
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
    if (
      !createTitle.trim() ||
      !createIssuer.trim() ||
      !createType ||
      !createApplyUrl.trim() ||
      !createDeadline.trim() ||
      !createDescription.trim()
    ) {
      setModalError('Please complete all mandatory fields (Title, Issuer, Category Type, Deadline, Application URL, and Description).');
      return;
    }

    if (!isValidUrl(createApplyUrl.trim())) {
      setModalError('Please enter a valid application URL (e.g. https://... or http://...)');
      return;
    }

    if (!isValidUrl(createApplyUrl.trim())) {
      setModalError('Please enter a valid application URL (e.g. https://... or http://...)');
      return;
    }

    setModalLoading(true);
    setModalError(null);

    const status = canManage && createPublishDirectly ? 'published' : 'pending_review';

    try {
      const { data, error } = await supabase
        .from('campus_opportunities')
        .insert({
          title: createTitle.trim(),
          issuer: createIssuer.trim(),
          type: createType as 'internship' | 'hackathon' | 'research' | 'fellowship',
          participation_type: createParticipationType || null,
          reward: createReward.trim(),
          deadline: createDeadline.trim(),
          description: createDescription.trim(),
          tags: createTags,
          apply_url: createApplyUrl.trim(),
          status,
          created_by: user?.id || null,
        })
        .select()
        .single();

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'opportunity.create',
        category: 'club',
        description: `Created opportunity listing: "${createTitle.trim()}" (${status})`,
      });

      setIsCreateOpen(false);
      if (status === 'published') {
        toast.success(`Opportunity "${createTitle}" published directly to campus.`);
      } else {
        toast.info(`Opportunity submitted for review! Authority verification pending.`);
      }
      fetchOpportunities();
    } catch (err: any) {
      setModalError(err.message || 'Failed to submit opportunity.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleOpenEdit = (item: OpportunityItem) => {
    setEditingItem(item);
    setCreateTitle(item.title);
    setCreateIssuer(item.issuer);
    setCreateType(item.type);
    setCreateParticipationType((item.participation_type as 'Individual' | 'Team') || '');
    setCreateReward(item.reward || '');
    setCreateDeadline(parseToDateInput(item.deadline));
    setCreateDescription(item.description || '');
    setCreateTags(Array.isArray(item.tags) ? item.tags : []);
    setCustomTagInput('');
    setCreateApplyUrl(item.apply_url);
    setCreatePublishDirectly(item.status === 'published');
    setModalError(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    if (
      !createTitle.trim() ||
      !createIssuer.trim() ||
      !createType ||
      !createApplyUrl.trim() ||
      !createDeadline.trim() ||
      !createDescription.trim()
    ) {
      setModalError('Please complete all mandatory fields (Title, Issuer, Category Type, Deadline, Application URL, and Description).');
      return;
    }

    if (!isValidUrl(createApplyUrl.trim())) {
      setModalError('Please enter a valid application URL (e.g. https://... or http://...)');
      return;
    }

    setModalLoading(true);
    setModalError(null);

    try {
      const { error } = await supabase
        .from('campus_opportunities')
        .update({
          title: createTitle.trim(),
          issuer: createIssuer.trim(),
          type: createType as 'internship' | 'hackathon' | 'research' | 'fellowship',
          participation_type: createParticipationType || null,
          reward: createReward.trim(),
          deadline: createDeadline.trim(),
          description: createDescription.trim(),
          tags: createTags,
          apply_url: createApplyUrl.trim(),
          status: createPublishDirectly ? 'published' : 'pending_review',
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingItem.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'opportunity.update',
        category: 'club',
        description: `Updated opportunity: "${createTitle.trim()}"`,
      });

      setIsEditOpen(false);
      toast.success(`Opportunity "${createTitle}" updated successfully.`);
      fetchOpportunities();
    } catch (err: any) {
      setModalError(err.message || 'Failed to update opportunity.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleApprovePublish = async (item: OpportunityItem) => {
    if (!canManage) return;
    try {
      const { error } = await supabase
        .from('campus_opportunities')
        .update({
          status: 'published',
          accepted_by: user?.id || null,
          updated_at: new Date().toISOString()
        })
        .eq('id', item.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'opportunity.status_change',
        category: 'club',
        description: `Approved and published opportunity: "${item.title}"`,
      });

      toast.success(`Approved & published "${item.title}" to campus!`);
      fetchOpportunities();
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve listing.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem || !canManage) return;
    setModalLoading(true);
    try {
      const { error } = await supabase
        .from('campus_opportunities')
        .delete()
        .eq('id', deletingItem.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'opportunity.delete',
        category: 'club',
        description: `Deleted opportunity listing: "${deletingItem.title}"`,
      });

      setIsDeleteOpen(false);
      toast.success(`Opportunity "${deletingItem.title}" deleted.`);
      fetchOpportunities();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete listing.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    if (!isDeveloper) return;
    setModalLoading(true);
    try {
      const { error } = await supabase
        .from('campus_opportunities')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'opportunity.delete',
        category: 'system',
        description: 'Purged all campus opportunities (Developer Bulk Action)',
      });

      setIsDeleteAllOpen(false);
      toast.success('All campus opportunities have been deleted.');
      fetchOpportunities();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete all opportunities.');
    } finally {
      setModalLoading(false);
    }
  };

  const pendingCount = opportunities.filter((o) => o.status === 'pending_review').length;

  const filtered = opportunities
    .filter((item) => {
      const query = searchTerm.toLowerCase();
      const matchesSearch =
        item.title.toLowerCase().includes(query) ||
        item.issuer.toLowerCase().includes(query) ||
        (item.participation_type && item.participation_type.toLowerCase().includes(query)) ||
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
      } else {
        if (item.status === 'pending_review' && !canManage) {
          return false;
        }
      }

      return true;
    })
    .sort((a, b) => {
      switch (sortOption) {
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

  const handleToggleType = (typeId: string) => {
    if (typeId === 'all') {
      setSelectedTypes([]);
      return;
    }
    setSelectedTypes((prev) =>
      prev.includes(typeId) ? prev.filter((t) => t !== typeId) : [...prev, typeId]
    );
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      {/* Top Header */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-sans text-on-surface">
              Opportunities &amp; Career Hub
            </h2>
            <p className="text-sm text-on-surface-variant font-sans">
              Verified campus internships, research fellowships, and hackathon programs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isDeveloper && opportunities.length > 0 && (
            <button
              type="button"
              onClick={() => setIsDeleteAllOpen(true)}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
              title="Delete all opportunities (Developer Only)"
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
            <span>{canManage ? 'Post Opportunity' : 'Submit Opportunity'}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            {
              id: 'all',
              label: 'All Opportunities',
              count: opportunities.filter((o) => o.status === 'published').length,
            },
            ...[
              { id: 'internship', label: 'Internships' },
              { id: 'hackathon', label: 'Hackathons' },
              { id: 'research', label: 'Research' },
              { id: 'fellowship', label: 'Fellowships' },
            ]
              .map((tab) => ({
                ...tab,
                count: opportunities.filter((o) => o.status === 'published' && o.type === tab.id).length,
              }))
              .filter((tab) => tab.count > 0),
          ].map((tab) => {
            const isAll = tab.id === 'all';
            const isSelected = isAll ? selectedTypes.length === 0 : selectedTypes.includes(tab.id);

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleToggleType(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-primary text-on-primary font-medium shadow-xs'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}

          {canManage && pendingCount > 0 && (
            <button
              type="button"
              onClick={() => handleToggleType('pending')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                selectedTypes.includes('pending')
                  ? 'bg-amber-600 text-white font-semibold shadow-xs'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Pending Review</span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                  selectedTypes.includes('pending')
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
              placeholder="Search roles, skills, clubs..."
              className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
            />
          </div>
          <SortDropdown
            options={OPPORTUNITY_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
      </div>

      {/* Opportunities Grid */}
      {isLoading ? (
        <div className="p-12 text-center text-xs text-on-surface-variant flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Loading campus opportunities...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-surface-container-lowest rounded-2xl border border-surface-container space-y-2">
          <Briefcase className="w-10 h-10 text-outline mx-auto" />
          <h3 className="font-semibold text-sm text-primary">No opportunities found</h3>
          <p className="text-xs text-on-surface-variant">Try searching for other keywords or clear filter categories.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isApplied = appliedIds.has(item.id);
            const isLiked = user?.id && item.liked_by?.includes(user.id);
            const isPending = item.status === 'pending_review';

            return (
              <PostVisibilityTracker
                key={item.id}
                postId={item.id}
                recordView={recordOppView}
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
                        {item.type}
                      </span>
                      {item.participation_type && (
                        <span className="font-mono text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface border border-outline-variant/40 flex items-center gap-1">
                          {item.participation_type === 'Team' ? (
                            <Users className="w-3 h-3 text-primary" />
                          ) : (
                            <User className="w-3 h-3 text-secondary" />
                          )}
                          <span>{item.participation_type}</span>
                        </span>
                      )}
                      {isPending && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 font-semibold border border-amber-300 dark:border-amber-700 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>Pending Review</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 font-mono text-xs text-on-surface-variant">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Closes {formatDeadlineDisplay(item.deadline)}</span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base font-bold font-sans text-primary">
                      {item.title}
                    </h3>
                    <div className="flex items-center gap-2 flex-wrap text-xs text-secondary font-medium mt-0.5">
                      <div className="flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5" />
                        <span>{item.issuer}</span>
                      </div>
                      {item.creator?.full_name && (
                        <span className="font-mono text-[11px] text-on-surface-variant">
                          • Posted by {item.creator.full_name}
                        </span>
                      )}
                      {isDeveloper && item.approver?.full_name && (
                        <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md font-medium">
                          Accepted by: {item.approver.full_name}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-on-surface-variant font-sans leading-relaxed">
                    {item.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {(item.tags || []).map((tag) => (
                      <span
                        key={tag}
                        className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    {item.reward && item.reward.trim() && (
                      <div className="flex items-center gap-1 font-mono text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                        <DollarSign className="w-3.5 h-3.5" />
                        <span>{item.reward}</span>
                      </div>
                    )}

                    {/* Like Action Button */}
                    <button
                      type="button"
                      onClick={() => handleToggleLike(item)}
                      className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition-colors ${
                        isLiked
                          ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/40'
                          : 'text-on-surface-variant hover:text-rose-500 hover:bg-surface-container'
                      }`}
                      title={isLiked ? 'Unlike' : 'Like'}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                      <span className="font-mono text-[11px] font-semibold">{item.likes_count || 0}</span>
                    </button>

                    {/* Report Button (Hidden for Developer, Faculty, and Authorities with Report Access) */}
                    {canReport && (
                      <button
                        type="button"
                        onClick={() => setReportingItem(item)}
                        className="p-1.5 text-on-surface-variant hover:text-amber-600 rounded-lg transition-colors"
                        title="Report this opportunity"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Authority Actions: Approve, Edit, Delete */}
                    {canManage && isPending && (
                      <button
                        type="button"
                        onClick={() => handleApprovePublish(item)}
                        className="px-2.5 py-1 rounded-full bg-emerald-600 text-white font-sans text-xs font-semibold hover:bg-emerald-700 flex items-center gap-1 shadow-xs"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                    )}

                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                          title="Edit Opportunity"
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
                          title="Delete Opportunity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}

                    {/* Apply Button */}
                    <PostViewBadge
                      targetType="opportunity"
                      targetId={item.id}
                      targetTitle={item.title}
                      stat={oppViewStats[item.id]}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        recordOppView(item.id);
                        handleApply(item.id, item.apply_url);
                      }}
                      className={`px-4 py-1.5 rounded-full font-sans text-xs flex items-center gap-1.5 font-medium transition-all active:scale-95 ${
                        isApplied
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-primary text-on-primary hover:bg-primary-container shadow-2xs'
                      }`}
                    >
                      {isApplied ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Applied</span>
                        </>
                      ) : (
                        <>
                          <span>Apply</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
              </PostVisibilityTracker>
            );
          })}
        </div>
      )}

      {/* CREATE / SUBMIT OPPORTUNITY MODAL */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-primary" />
              <span>{canManage ? 'Post New Opportunity' : 'Submit Opportunity for Review'}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              {canManage
                ? 'Create a verified internship, hackathon, fellowship or research posting.'
                : 'Share an opportunity with the campus. Faculty or developer authority will review and publish it.'}
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveCreate} className="space-y-3.5 py-2">
            {/* Form Guidance Tip */}
            <div className="flex items-center gap-2 p-3 rounded-xl bg-primary/5 border border-primary/15 text-xs text-on-surface-variant">
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <span>Tip: All fields are mandatory to submit or publish an opportunity, except Reward / Stipend and Participation Type.</span>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Title</Label>
              <Input
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                placeholder="e.g. Summer AI Research Fellow"
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Issuer / Organization</Label>
                <Input
                  value={createIssuer}
                  onChange={(e) => setCreateIssuer(e.target.value)}
                  placeholder="eg., Unstop"
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Category Type</Label>
                <select
                  value={createType}
                  onChange={(e) => setCreateType(e.target.value as any)}
                  required
                  className={`w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs ${
                    !createType ? 'text-on-surface-variant/60' : 'text-on-surface'
                  }`}
                >
                  <option value="" disabled>
                    Select One...
                  </option>
                  <option value="internship">Internship</option>
                  <option value="hackathon">Hackathon</option>
                  <option value="research">Research Fellowship</option>
                  <option value="fellowship">Campus Fellowship</option>
                </select>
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
                  onClick={() => setCreateParticipationType('')}
                  className={cn(
                    'py-2 px-3 rounded-xl border text-xs font-medium transition-all text-center',
                    !createParticipationType
                      ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                      : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                  )}
                >
                  Unspecified
                </button>
                <button
                  type="button"
                  onClick={() => setCreateParticipationType(createParticipationType === 'Individual' ? '' : 'Individual')}
                  className={cn(
                    'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                    createParticipationType === 'Individual'
                      ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                      : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                  )}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Individual</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateParticipationType(createParticipationType === 'Team' ? '' : 'Team')}
                  className={cn(
                    'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                    createParticipationType === 'Team'
                      ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                      : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                  )}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Team</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Reward / Stipend</Label>
                  <span className="text-[10px] text-on-surface-variant">Optional</span>
                </div>
                <Input
                  value={createReward}
                  onChange={(e) => setCreateReward(e.target.value)}
                  placeholder="e.g. ₹15,000 / month"
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Application Deadline</Label>
                <Input
                  type="date"
                  value={createDeadline}
                  onChange={(e) => setCreateDeadline(e.target.value)}
                  required
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Application Link / URL</Label>
              <Input
                value={createApplyUrl}
                onChange={(e) => setCreateApplyUrl(e.target.value)}
                placeholder="https://..."
                required
                className="rounded-xl text-xs"
              />
            </div>

            {/* TAGS WITH ENTER-KEY CREATION */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Tags</Label>
              <div className="flex flex-wrap gap-1.5 min-h-[36px] p-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus-within:border-primary">
                {createTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-primary/10 text-primary"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="text-rose-500 hover:text-rose-700 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTag(customTagInput);
                    }
                  }}
                  placeholder={createTags.length === 0 ? 'Type tag and press Enter...' : '+ Add tag...'}
                  className="flex-1 min-w-[120px] bg-transparent text-xs outline-none text-on-surface placeholder:text-outline"
                />
              </div>

              {/* Suggested Tags */}
              <div className="space-y-1">
                <span className="text-[10px] text-on-surface-variant font-medium block">
                  Suggested tags (click to add):
                </span>
                <div className="flex flex-wrap gap-1">
                  {POPULAR_OPPORTUNITY_TAGS.filter((t) => !createTags.includes(t))
                    .slice(0, 8)
                    .map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleAddTag(tag)}
                        className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors"
                      >
                        <Plus className="w-2.5 h-2.5 text-secondary" />
                        <span>{tag}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description &amp; Requirements</Label>
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                rows={3}
                placeholder="Role summary, qualifications, and submission instructions..."
                required
                className="rounded-xl text-xs"
              />
            </div>

            {canManage && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-surface-container-low border border-surface-container text-xs">
                <input
                  type="checkbox"
                  id="direct-publish"
                  checked={createPublishDirectly}
                  onChange={(e) => setCreatePublishDirectly(e.target.checked)}
                  className="w-4 h-4 rounded text-primary focus:ring-primary"
                />
                <label htmlFor="direct-publish" className="cursor-pointer font-medium text-on-surface">
                  Publish directly to campus (bypass authority review queue)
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

      {/* EDIT OPPORTUNITY MODAL (Authority Only) */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-blue-600" />
              <span>Edit Opportunity</span>
            </DialogTitle>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          {/* Guidance Tip */}
          <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs text-on-surface-variant flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <span>
              <strong className="text-primary font-semibold">Tip:</strong> All fields are mandatory, except Reward / Stipend and Participation Type.
            </span>
          </div>

          <form onSubmit={handleSaveEdit} className="space-y-3.5 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Title</Label>
              <Input
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                placeholder="e.g. Google Summer of Code 2026"
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Issuer</Label>
                <Input
                  value={createIssuer}
                  onChange={(e) => setCreateIssuer(e.target.value)}
                  placeholder="eg., Unstop"
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Category Type</Label>
                <select
                  value={createType}
                  onChange={(e) => setCreateType(e.target.value as any)}
                  required
                  className={`w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs ${
                    !createType ? 'text-on-surface-variant/60' : 'text-on-surface'
                  }`}
                >
                  <option value="" disabled>
                    Select One...
                  </option>
                  <option value="internship">Internship</option>
                  <option value="hackathon">Hackathon</option>
                  <option value="research">Research Fellowship</option>
                  <option value="fellowship">Campus Fellowship</option>
                </select>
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
                  onClick={() => setCreateParticipationType('')}
                  className={cn(
                    'py-2 px-3 rounded-xl border text-xs font-medium transition-all text-center',
                    !createParticipationType
                      ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                      : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                  )}
                >
                  Unspecified
                </button>
                <button
                  type="button"
                  onClick={() => setCreateParticipationType(createParticipationType === 'Individual' ? '' : 'Individual')}
                  className={cn(
                    'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                    createParticipationType === 'Individual'
                      ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                      : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                  )}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Individual</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateParticipationType(createParticipationType === 'Team' ? '' : 'Team')}
                  className={cn(
                    'py-2 px-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-center gap-1.5',
                    createParticipationType === 'Team'
                      ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                      : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                  )}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Team</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Reward / Stipend</Label>
                  <span className="text-[10px] text-on-surface-variant">Optional</span>
                </div>
                <Input
                  value={createReward}
                  onChange={(e) => setCreateReward(e.target.value)}
                  placeholder="e.g. ₹15,000 / month, ₹1 Lakh Pool"
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Application Deadline</Label>
                <Input
                  type="date"
                  value={createDeadline}
                  onChange={(e) => setCreateDeadline(e.target.value)}
                  required
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Application Link / URL</Label>
              <Input
                value={createApplyUrl}
                onChange={(e) => setCreateApplyUrl(e.target.value)}
                placeholder="https://..."
                required
                className="rounded-xl text-xs"
              />
            </div>

            {/* TAGS WITH ENTER-KEY CREATION */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold">Tags</Label>
              <div className="flex flex-wrap gap-1.5 min-h-[36px] p-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus-within:border-primary">
                {createTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-primary/10 text-primary"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="text-rose-500 hover:text-rose-700 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTag(customTagInput);
                    }
                  }}
                  placeholder={createTags.length === 0 ? 'Type tag and press Enter...' : '+ Add tag...'}
                  className="flex-1 min-w-[120px] bg-transparent text-xs outline-none text-on-surface placeholder:text-outline"
                />
              </div>

              {/* Suggested Tags */}
              <div className="space-y-1">
                <span className="text-[10px] text-on-surface-variant font-medium block">
                  Suggested tags (click to add):
                </span>
                <div className="flex flex-wrap gap-1">
                  {POPULAR_OPPORTUNITY_TAGS.filter((t) => !createTags.includes(t))
                    .slice(0, 8)
                    .map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleAddTag(tag)}
                        className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors"
                      >
                        <Plus className="w-2.5 h-2.5 text-secondary" />
                        <span>{tag}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description &amp; Requirements</Label>
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                rows={3}
                placeholder="Role summary, qualifications, and submission instructions..."
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="flex items-center gap-2 p-3 rounded-xl bg-surface-container-low border border-surface-container text-xs">
              <input
                type="checkbox"
                id="edit-direct-publish"
                checked={createPublishDirectly}
                onChange={(e) => setCreatePublishDirectly(e.target.checked)}
                className="w-4 h-4 rounded text-primary focus:ring-primary"
              />
              <label htmlFor="edit-direct-publish" className="cursor-pointer font-medium text-on-surface">
                Published publicly to all campus students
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
        title="Delete Opportunity"
        confirmLabel="Delete Opportunity"
        isLoading={modalLoading}
        description={
          deletingItem ? (
            <div className="space-y-2">
              <p>Are you sure you want to permanently delete this opportunity listing?</p>
              <div className="p-3 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
                <p className="font-semibold text-on-surface">{deletingItem.title}</p>
                <p className="text-on-surface-variant font-mono">
                  {deletingItem.issuer} • {deletingItem.type}
                </p>
              </div>
            </div>
          ) : (
            'Are you sure you want to permanently delete this opportunity listing?'
          )
        }
      />

      {/* DELETE ALL OPPORTUNITIES (Developer Only) */}
      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Opportunities"
        confirmLabel="Delete All Opportunities"
        isLoading={modalLoading}
        description={`Are you sure you want to permanently delete ALL ${opportunities.length} opportunities? This developer action cannot be undone.`}
      />

      {/* REPORT ISSUE DIALOG */}
      {reportingItem && (
        <ReportIssueDialog
          open={Boolean(reportingItem)}
          onOpenChange={(open) => {
            if (!open) setReportingItem(null);
          }}
          targetType="opportunity"
          targetId={reportingItem.id}
          targetTitle={reportingItem.title}
          targetIssuer={reportingItem.issuer}
          onSubmitSuccess={(msg) => toast.success(msg)}
        />
      )}
    </div>
  );
}