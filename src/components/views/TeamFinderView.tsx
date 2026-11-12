'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Compass,
  Search,
  Users,
  Plus,
  Send,
  Sparkles,
  CheckCircle2,
  Trash2,
  Edit3,
  Flag,
  MessageSquare,
  Clock,
  ShieldCheck,
  UserCheck,
  UserX,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Crown,
  Calendar,
  Layers,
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

export interface TeamMember {
  id?: string;
  name: string;
  roll_no?: string;
  role?: string;
}

export interface TeamPost {
  id: string;
  project_name: string;
  event: string;
  description: string;
  looking_for: string[];
  current_members: number;
  slots_capacity: number | null;
  members: TeamMember[];
  author_id: string | null;
  author_name: string;
  author_role: string;
  author_section: string | null;
  created_at: string;
  updated_at: string;
}

export interface JoinRequest {
  id: string;
  post_id: string;
  applicant_id: string;
  applicant_name: string;
  applicant_roll_no: string | null;
  applicant_section: string | null;
  message: string | null;
  status: 'pending' | 'accepted' | 'rejected' | 'waitlist';
  created_at: string;
}

export interface PostMessage {
  id: string;
  post_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  message: string;
  created_at: string;
}

export function TeamFinderView() {
  const { user, isDeveloper } = useAuth();
  const isFaculty = user?.system_role === 'faculty';
  const [supabase] = useState(() => createClient());

  // Check if current user is General Club President
  const [isGeneralPresident, setIsGeneralPresident] = useState(false);

  useEffect(() => {
    async function checkGeneralPresident() {
      if (!user) return;
      if (user.system_role === 'president') {
        setIsGeneralPresident(true);
        return;
      }
      try {
        const { data } = await supabase
          .from('clubs')
          .select('id, president_id, tag, slug')
          .or('tag.eq.General,slug.eq.general-council');
        if (data && data.some((c) => c.president_id === user.id)) {
          setIsGeneralPresident(true);
        }
      } catch (err) {
        console.error('Error checking general president:', err);
      }
    }
    checkGeneralPresident();
  }, [user, supabase]);

  const [posts, setPosts] = useState<TeamPost[]>([]);
  const [joinRequests, setJoinRequests] = useState<Record<string, JoinRequest[]>>({});
  const [postMessages, setPostMessages] = useState<Record<string, PostMessage[]>>({});

  // Dedicated Discussion Page View State
  const [activeDiscussionPost, setActiveDiscussionPost] = useState<TeamPost | null>(null);
  const [discussionMessageInput, setDiscussionMessageInput] = useState('');
  const [isSendingDiscussionMessage, setIsSendingDiscussionMessage] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [toasts, setToasts] = useState<{ id: string; message: string; isExiting?: boolean }[]>([]);

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createProjectName, setCreateProjectName] = useState('');
  const [createEvent, setCreateEvent] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createLookingFor, setCreateLookingFor] = useState('');
  const [createCurrentMembers, setCreateCurrentMembers] = useState('1');
  const [createSlotsCapacity, setCreateSlotsCapacity] = useState(''); // empty by default
  const [createAuthorRole, setCreateAuthorRole] = useState('Project Lead');

  const [editingPost, setEditingPost] = useState<TeamPost | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [deletingPost, setDeletingPost] = useState<TeamPost | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);

  // Manage Requests Modal
  const [managingPost, setManagingPost] = useState<TeamPost | null>(null);
  const [isManageRequestsOpen, setIsManageRequestsOpen] = useState(false);

  // Reporting Post
  const [reportingPost, setReportingPost] = useState<TeamPost | null>(null);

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

  const fetchPosts = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('team_finder_posts')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching team finder posts:', error);
      } else if (data) {
        const typedData = data as unknown as TeamPost[];
        setPosts(typedData);
        // If a discussion post is currently active, sync it with latest data
        setActiveDiscussionPost((current) => {
          if (!current) return null;
          return typedData.find((p) => p.id === current.id) || current;
        });
      }
    } catch (err) {
      console.error('Failed to load team posts:', err);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  const fetchRequestsAndMessages = useCallback(async () => {
    try {
      const [reqRes, msgRes] = await Promise.all([
        supabase.from('team_join_requests').select('*'),
        supabase.from('team_post_messages').select('*').order('created_at', { ascending: true }),
      ]);

      if (reqRes.data) {
        const groupedReq: Record<string, JoinRequest[]> = {};
        reqRes.data.forEach((r: any) => {
          if (!groupedReq[r.post_id]) groupedReq[r.post_id] = [];
          groupedReq[r.post_id].push(r);
        });
        setJoinRequests(groupedReq);
      }

      if (msgRes.data) {
        const groupedMsg: Record<string, PostMessage[]> = {};
        msgRes.data.forEach((m: any) => {
          if (!groupedMsg[m.post_id]) groupedMsg[m.post_id] = [];
          groupedMsg[m.post_id].push(m);
        });
        setPostMessages(groupedMsg);
      }
    } catch (err) {
      console.error('Failed to load requests and messages:', err);
    }
  }, [supabase]);

  useEffect(() => {
    fetchPosts();
    fetchRequestsAndMessages();

    const channel1 = supabase
      .channel('realtime:team_finder_posts')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_finder_posts' },
        () => fetchPosts()
      )
      .subscribe();

    const channel2 = supabase
      .channel('realtime:team_join_requests')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_join_requests' },
        () => fetchRequestsAndMessages()
      )
      .subscribe();

    const channel3 = supabase
      .channel('realtime:team_post_messages')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_post_messages' },
        () => fetchRequestsAndMessages()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel1);
      supabase.removeChannel(channel2);
      supabase.removeChannel(channel3);
    };
  }, [supabase, fetchPosts, fetchRequestsAndMessages]);

  // Handle URL hash changes for deep linking to discussion page (e.g. #discussion-{id})
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleHash = () => {
      const hash = window.location.hash;
      if (hash && hash.startsWith('#discussion-')) {
        const postId = hash.replace('#discussion-', '');
        const target = posts.find((p) => p.id === postId);
        if (target) {
          setActiveDiscussionPost(target);
        }
      } else if (hash === '' || !hash.startsWith('#discussion-')) {
        if (activeDiscussionPost) {
          setActiveDiscussionPost(null);
        }
      }
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [posts, activeDiscussionPost]);

  // Auto scroll chat to bottom when new messages arrive
  useEffect(() => {
    if (activeDiscussionPost && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeDiscussionPost, postMessages]);

  const handleOpenDiscussion = (post: TeamPost) => {
    setActiveDiscussionPost(post);
    setDiscussionMessageInput('');
    if (typeof window !== 'undefined') {
      window.location.hash = `#discussion-${post.id}`;
    }
  };

  const handleCloseDiscussion = () => {
    setActiveDiscussionPost(null);
    setDiscussionMessageInput('');
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#discussion-')) {
      window.history.pushState(null, '', window.location.pathname);
    }
  };

  const handleSendDiscussionMessage = async () => {
    const text = discussionMessageInput.trim();
    if (!text || !activeDiscussionPost || !user) return;

    setIsSendingDiscussionMessage(true);
    try {
      const { error } = await supabase.from('team_post_messages').insert({
        post_id: activeDiscussionPost.id,
        sender_id: user.id,
        sender_name: user.full_name || 'Campus Student',
        sender_role:
          user.system_role === 'developer'
            ? 'Developer'
            : user.system_role === 'faculty'
            ? 'Faculty'
            : user.id === activeDiscussionPost.author_id
            ? 'Squad Lead'
            : 'Student',
        message: text,
      });

      if (error) throw error;

      setDiscussionMessageInput('');
      fetchRequestsAndMessages();
    } catch (err: any) {
      showToast(err.message || 'Failed to send message.');
    } finally {
      setIsSendingDiscussionMessage(false);
    }
  };

  const handleRequestJoin = async (post: TeamPost) => {
    if (!user) {
      showToast('Please log in to send a join request.');
      return;
    }

    // Check if capacity limit reached -> go to waitlist
    const isFull = post.slots_capacity !== null && post.current_members >= post.slots_capacity;
    const requestStatus: 'pending' | 'waitlist' = isFull ? 'waitlist' : 'pending';

    try {
      const { error } = await supabase.from('team_join_requests').insert({
        post_id: post.id,
        applicant_id: user.id,
        applicant_name: user.full_name || 'Campus Student',
        applicant_roll_no: user.roll_no || null,
        applicant_section: user.section || null,
        message: `Interested in joining squad for ${post.project_name}`,
        status: requestStatus,
      });

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'account.update',
        category: 'club',
        description: `Requested to join team "${post.project_name}" (${requestStatus})`,
      });

      showToast(
        isFull
          ? 'Squad is currently at capacity. You have been placed on the priority waitlist!'
          : `Join request sent to ${post.author_name}!`
      );
      fetchRequestsAndMessages();
    } catch (err: any) {
      showToast(err.message || 'Failed to send join request.');
    }
  };

  const handleAcceptRequest = async (request: JoinRequest, post: TeamPost) => {
    try {
      // 1. Mark request accepted
      const { error: reqErr } = await supabase
        .from('team_join_requests')
        .update({ status: 'accepted' })
        .eq('id', request.id);

      if (reqErr) throw reqErr;

      // 2. Increment post current_members count e.g. 2/6 -> 3/6
      const newCurrentMembers = post.current_members + 1;
      const existingMembers = Array.isArray(post.members) ? post.members : [];
      const updatedMembers = [
        ...existingMembers,
        {
          id: request.applicant_id,
          name: request.applicant_name,
          roll_no: request.applicant_roll_no || undefined,
          role: 'Team Member',
        },
      ];

      const { error: postErr } = await supabase
        .from('team_finder_posts')
        .update({
          current_members: newCurrentMembers,
          members: updatedMembers as any,
          updated_at: new Date().toISOString(),
        })
        .eq('id', post.id);

      if (postErr) throw postErr;

      await logClientAction(supabase, {
        actionType: 'account.update',
        category: 'club',
        description: `Accepted ${request.applicant_name} into team "${post.project_name}"`,
      });

      showToast(`Accepted ${request.applicant_name}! Squad size updated.`);
      fetchPosts();
      fetchRequestsAndMessages();
    } catch (err: any) {
      showToast(err.message || 'Failed to accept applicant.');
    }
  };

  const handleRejectRequest = async (request: JoinRequest) => {
    try {
      const { error } = await supabase
        .from('team_join_requests')
        .update({ status: 'rejected' })
        .eq('id', request.id);

      if (error) throw error;

      showToast(`Rejected request from ${request.applicant_name}.`);
      fetchRequestsAndMessages();
    } catch (err: any) {
      showToast(err.message || 'Failed to reject applicant.');
    }
  };

  const handleOpenCreate = () => {
    setCreateProjectName('');
    setCreateEvent('Smart India Hackathon 2026');
    setCreateDescription('');
    setCreateLookingFor('Next.js, Tailwind, AI/ML');
    setCreateCurrentMembers('1');
    setCreateSlotsCapacity(''); // Empty by default
    setCreateAuthorRole('Project Lead');
    setModalError(null);
    setIsCreateOpen(true);
  };

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createProjectName.trim() || !createEvent.trim() || !createDescription.trim()) {
      setModalError('Project Name, Event, and Description are required.');
      return;
    }

    const currentCount = parseInt(createCurrentMembers.trim(), 10) || 1;
    let capNum: number | null = null;
    if (createSlotsCapacity.trim()) {
      capNum = parseInt(createSlotsCapacity.trim(), 10);
      if (isNaN(capNum) || capNum < 1) {
        setModalError('Slots / Capacity Limit must be a positive number if provided.');
        return;
      }
    }

    setModalLoading(true);
    setModalError(null);

    const rolesArray = createLookingFor
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);

    try {
      const { error } = await supabase.from('team_finder_posts').insert({
        project_name: createProjectName.trim(),
        event: createEvent.trim(),
        description: createDescription.trim(),
        looking_for: rolesArray,
        current_members: currentCount,
        slots_capacity: capNum,
        author_id: user?.id || null,
        author_name: user?.full_name || 'Campus Student',
        author_role: createAuthorRole.trim() || 'Project Lead',
        author_section: user?.section || 'A',
        members: [
          {
            id: user?.id,
            name: user?.full_name || 'Campus Student',
            roll_no: user?.roll_no || undefined,
            role: createAuthorRole.trim() || 'Project Lead',
          },
        ] as any,
      });

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'account.update',
        category: 'club',
        description: `Created team recruitment post: "${createProjectName.trim()}"`,
      });

      setIsCreateOpen(false);
      showToast(`Team post "${createProjectName}" published to Squad Finder!`);
      fetchPosts();
    } catch (err: any) {
      setModalError(err.message || 'Failed to create team post.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleOpenEdit = (post: TeamPost) => {
    setEditingPost(post);
    setCreateProjectName(post.project_name);
    setCreateEvent(post.event);
    setCreateDescription(post.description);
    setCreateLookingFor((post.looking_for || []).join(', '));
    setCreateCurrentMembers(String(post.current_members));
    setCreateSlotsCapacity(post.slots_capacity !== null ? String(post.slots_capacity) : '');
    setCreateAuthorRole(post.author_role);
    setModalError(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;

    const currentCount = parseInt(createCurrentMembers.trim(), 10) || 1;
    let capNum: number | null = null;
    if (createSlotsCapacity.trim()) {
      capNum = parseInt(createSlotsCapacity.trim(), 10);
      if (isNaN(capNum) || capNum < 1) {
        setModalError('Slots / Capacity Limit must be a positive number if provided.');
        return;
      }
    }

    setModalLoading(true);
    setModalError(null);

    const rolesArray = createLookingFor
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);

    try {
      const { error } = await supabase
        .from('team_finder_posts')
        .update({
          project_name: createProjectName.trim(),
          event: createEvent.trim(),
          description: createDescription.trim(),
          looking_for: rolesArray,
          current_members: currentCount,
          slots_capacity: capNum,
          author_role: createAuthorRole.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingPost.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'account.update',
        category: 'club',
        description: `Updated team post: "${createProjectName.trim()}"`,
      });

      setIsEditOpen(false);
      showToast(`Team post "${createProjectName}" updated.`);
      fetchPosts();
    } catch (err: any) {
      setModalError(err.message || 'Failed to update team post.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPost) return;
    setModalLoading(true);
    try {
      const { error } = await supabase
        .from('team_finder_posts')
        .delete()
        .eq('id', deletingPost.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'account.update',
        category: 'club',
        description: `Deleted team post: "${deletingPost.project_name}"`,
      });

      // If currently inside the discussion of this deleted post, close it
      if (activeDiscussionPost?.id === deletingPost.id) {
        handleCloseDiscussion();
      }

      setIsDeleteOpen(false);
      showToast(`Team post "${deletingPost.project_name}" deleted.`);
      fetchPosts();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete team post.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    if (!isDeveloper) return;
    setModalLoading(true);
    try {
      const { error } = await supabase
        .from('team_finder_posts')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'account.update',
        category: 'club',
        description: 'Purged all team finder posts (Developer Bulk Action)',
      });

      handleCloseDiscussion();
      setIsDeleteAllOpen(false);
      showToast('All team finder posts have been deleted.');
      fetchPosts();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete all team posts.');
    } finally {
      setModalLoading(false);
    }
  };

  const filtered = posts.filter((team) => {
    const query = searchTerm.toLowerCase();
    return (
      team.project_name.toLowerCase().includes(query) ||
      team.event.toLowerCase().includes(query) ||
      team.description.toLowerCase().includes(query) ||
      (team.looking_for || []).some((role) => role.toLowerCase().includes(query))
    );
  });

  // =========================================================================
  // DEDICATED SQUAD DISCUSSION PAGE VIEW
  // =========================================================================
  if (activeDiscussionPost) {
    const post = activeDiscussionPost;
    const isAuthor = user?.id && post.author_id === user.id;
    const canModify = isDeveloper || isAuthor;
    const canDelete = isDeveloper || isFaculty || isGeneralPresident || isAuthor;

    const postRequests = joinRequests[post.id] || [];
    const userRequest = user ? postRequests.find((r) => r.applicant_id === user.id) : null;
    const isFull = post.slots_capacity !== null && post.current_members >= post.slots_capacity;
    const pendingReqCount = postRequests.filter((r) => r.status === 'pending' || r.status === 'waitlist').length;
    const messages = postMessages[post.id] || [];

    return (
      <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
        {/* Top Navigation & Breadcrumb Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-container pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCloseDiscussion}
              className="p-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-primary transition-colors flex items-center gap-1.5 text-xs font-semibold"
              title="Return to Squad Listings"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Squads</span>
            </button>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                  {post.event}
                </span>

                {/* Raw Count (No "Members filled", empty if capacity null) */}
                {post.slots_capacity !== null && (
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-surface-container text-on-surface">
                    {post.current_members}/{post.slots_capacity}
                  </span>
                )}
              </div>
              <h1 className="text-xl font-bold font-sans text-primary tracking-tight mt-0.5">
                {post.project_name}
              </h1>
            </div>
          </div>

          {/* Quick Actions in Header */}
          <div className="flex items-center gap-2 flex-wrap">
            {(isAuthor || isDeveloper) ? (
              <button
                type="button"
                onClick={() => {
                  setManagingPost(post);
                  setIsManageRequestsOpen(true);
                }}
                className="py-1.5 px-3 rounded-xl bg-primary/10 hover:bg-primary/20 text-xs font-semibold text-primary flex items-center gap-1.5 transition-all"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Manage Requests ({postRequests.length})</span>
                {pendingReqCount > 0 && <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />}
              </button>
            ) : userRequest ? (
              <span className="font-mono text-xs px-3 py-1.5 rounded-xl bg-surface-container text-secondary font-medium flex items-center gap-1.5">
                {userRequest.status === 'accepted' ? (
                  <span className="text-emerald-700 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Accepted Member</span>
                  </span>
                ) : userRequest.status === 'waitlist' ? (
                  <span className="text-amber-700 font-semibold flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>On Waitlist</span>
                  </span>
                ) : userRequest.status === 'rejected' ? (
                  <span className="text-rose-700 font-semibold">Declined</span>
                ) : (
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Request Pending</span>
                  </span>
                )}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => handleRequestJoin(post)}
                className="py-1.5 px-3.5 rounded-xl bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isFull ? 'Join Waitlist' : 'Request to Join Squad'}</span>
              </button>
            )}

            {canModify && (
              <button
                type="button"
                onClick={() => handleOpenEdit(post)}
                className="p-2 rounded-xl text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                title="Edit Post"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={() => {
                  setDeletingPost(post);
                  setIsDeleteOpen(true);
                }}
                className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                title="Delete Post"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            {!canModify && (
              <button
                type="button"
                onClick={() => setReportingPost(post)}
                className="p-2 rounded-xl text-on-surface-variant hover:text-amber-600 transition-colors"
                title="Report Post"
              >
                <Flag className="w-4 h-4" />
              </button>
            )}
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

        {/* Main 2-Column Discussion Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* LEFT 2 COLUMNS: Dedicated Communication Thread */}
          <div className="lg:col-span-2 bg-surface-container-lowest rounded-2xl border border-surface-container shadow-xs overflow-hidden flex flex-col h-[700px]">
            {/* Chat Room Banner */}
            <div className="p-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-primary">Squad Discussion Room</h3>
                  <p className="text-[11px] text-on-surface-variant">
                    Realtime strategy, role inquiries, and collaboration notes
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-surface-container text-on-surface font-semibold">
                {messages.length} messages
              </span>
            </div>

            {/* Scrollable Messages Thread */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-surface-container flex items-center justify-center text-outline">
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <h4 className="font-semibold text-sm text-primary">No messages yet</h4>
                  <p className="text-xs text-on-surface-variant max-w-sm">
                    Start the conversation! Introduce yourself, ask about required skillsets, or coordinate your hackathon submission.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isSelf = user?.id && msg.sender_id === user.id;
                  const isPostAuthor = msg.sender_id === post.author_id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px]">
                        <span className="font-semibold text-on-surface">{msg.sender_name}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-md font-mono text-[9px] font-semibold ${
                            isPostAuthor
                              ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300'
                              : msg.sender_role === 'Developer'
                              ? 'bg-purple-100 text-purple-900 dark:bg-purple-950/80 dark:text-purple-300'
                              : msg.sender_role === 'Faculty'
                              ? 'bg-blue-100 text-blue-900 dark:bg-blue-950/80 dark:text-blue-300'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {isPostAuthor ? 'Squad Lead' : msg.sender_role}
                        </span>
                        <span className="text-outline text-[10px]">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div
                        className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed font-sans shadow-xs ${
                          isSelf
                            ? 'bg-primary text-on-primary rounded-tr-xs'
                            : 'bg-surface-container-low text-on-surface border border-surface-container rounded-tl-xs'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Sticky Chat Input Bar */}
            <div className="p-3 bg-surface-container-low border-t border-surface-container">
              <div className="flex items-center gap-2">
                <Input
                  value={discussionMessageInput}
                  onChange={(e) => setDiscussionMessageInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendDiscussionMessage();
                    }
                  }}
                  placeholder={`Write a message to ${post.project_name} squad...`}
                  className="rounded-xl text-xs bg-surface-container-lowest h-10 border-outline-variant/60"
                  disabled={!user || isSendingDiscussionMessage}
                />
                <Button
                  type="button"
                  onClick={handleSendDiscussionMessage}
                  disabled={!user || !discussionMessageInput.trim() || isSendingDiscussionMessage}
                  className="rounded-xl bg-primary text-on-primary h-10 px-4 flex items-center gap-1.5 shrink-0"
                >
                  {isSendingDiscussionMessage ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Send</span>
                      <Send className="w-3.5 h-3.5" />
                    </>
                  )}
                </Button>
              </div>
              {!user && (
                <p className="text-[10px] text-amber-700 dark:text-amber-400 mt-1.5 px-1">
                  Please log in to participate in the squad discussion thread.
                </p>
              )}
            </div>
          </div>

          {/* RIGHT 1 COLUMN: Squad Details & Roster Info */}
          <div className="space-y-4">
            {/* Squad Pitch Card */}
            <div className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-primary" />
                <h3 className="font-bold text-sm text-primary">Squad Pitch &amp; Vision</h3>
              </div>
              <p className="text-xs text-on-surface-variant font-sans leading-relaxed">
                {post.description}
              </p>

              <div className="space-y-1.5 pt-2 border-t border-surface-container">
                <span className="font-mono text-[10px] uppercase font-bold text-on-surface-variant block">
                  Seeking Roles &amp; Skillsets:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(post.looking_for || []).map((role) => (
                    <span
                      key={role}
                      className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium"
                    >
                      +{role}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Squad Lead Info */}
            <div className="bg-surface-container-lowest p-4 rounded-2xl border border-surface-container shadow-xs flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-[10px] text-on-surface-variant font-medium block">Squad Organizer</span>
                <p className="font-bold text-xs text-primary">{post.author_name}</p>
                <p className="text-[11px] text-secondary font-mono">
                  {post.author_role} {post.author_section && `• Sec-${post.author_section}`}
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                <Crown className="w-4 h-4" />
              </div>
            </div>

            {/* Accepted Squad Roster */}
            <div className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-primary" />
                  <h3 className="font-bold text-sm text-primary">Squad Roster</h3>
                </div>
                {post.slots_capacity !== null && (
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-surface-container">
                    {post.current_members}/{post.slots_capacity}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {Array.isArray(post.members) && post.members.length > 0 ? (
                  post.members.map((member, idx) => (
                    <div
                      key={member.id || idx}
                      className="p-2.5 rounded-xl bg-surface-container-low flex items-center justify-between text-xs"
                    >
                      <div className="space-y-0.5">
                        <span className="font-semibold text-on-surface block">{member.name}</span>
                        {member.roll_no && (
                          <span className="font-mono text-[10px] text-on-surface-variant block">
                            {member.roll_no}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-surface-container text-secondary font-medium">
                        {member.role || 'Member'}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-on-surface-variant italic py-2">
                    {post.author_name} (Lead)
                  </p>
                )}
              </div>
            </div>

            {/* Quick Requests Preview for Author */}
            {(isAuthor || isDeveloper) && postRequests.length > 0 && (
              <div className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-primary flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-secondary" />
                    <span>Pending Requests ({pendingReqCount})</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setManagingPost(post);
                      setIsManageRequestsOpen(true);
                    }}
                    className="text-[11px] text-primary font-semibold hover:underline"
                  >
                    View All
                  </button>
                </div>

                <div className="space-y-2">
                  {postRequests.slice(0, 3).map((req) => (
                    <div
                      key={req.id}
                      className="p-2.5 rounded-xl bg-surface-container-low flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="truncate">
                        <span className="font-semibold block truncate">{req.applicant_name}</span>
                        <span className="text-[10px] font-mono text-on-surface-variant">
                          Status: {req.status}
                        </span>
                      </div>

                      {req.status !== 'accepted' && (
                        <button
                          type="button"
                          onClick={() => handleAcceptRequest(req, post)}
                          className="px-2 py-1 bg-emerald-600 text-white rounded-lg text-[10px] font-semibold hover:bg-emerald-700"
                        >
                          Accept
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* MODALS RENDERED INSIDE DISCUSSION VIEW AS WELL */}
        {/* MANAGE JOIN REQUESTS MODAL */}
        <Dialog open={isManageRequestsOpen} onOpenChange={setIsManageRequestsOpen}>
          <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                <span>Squad Join Requests</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-on-surface-variant">
                Accept applicants to add them as members and update squad size.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between text-xs">
                <span className="font-semibold text-on-surface">Squad Members:</span>
                <span className="font-mono font-bold text-primary">
                  {post.slots_capacity !== null
                    ? `${post.current_members}/${post.slots_capacity}`
                    : `${post.current_members} members`}
                </span>
              </div>

              {postRequests.length === 0 ? (
                <p className="text-xs text-on-surface-variant text-center py-6 italic">
                  No applicants have requested to join this squad yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {postRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-xl border border-surface-container bg-surface-container-lowest flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 font-semibold text-on-surface">
                          <span>{req.applicant_name}</span>
                          {req.applicant_section && (
                            <span className="font-mono text-[10px] text-secondary">
                              (Sec-{req.applicant_section})
                            </span>
                          )}
                          {req.status === 'waitlist' && (
                            <span className="px-2 py-0.2 rounded-full text-[10px] bg-amber-100 text-amber-800 font-semibold">
                              Waitlist
                            </span>
                          )}
                          {req.status === 'accepted' && (
                            <span className="px-2 py-0.2 rounded-full text-[10px] bg-emerald-100 text-emerald-800 font-semibold">
                              Accepted
                            </span>
                          )}
                        </div>
                        {req.message && (
                          <p className="text-[11px] text-on-surface-variant italic">
                            &ldquo;{req.message}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {req.status !== 'accepted' && (
                          <button
                            type="button"
                            onClick={() => handleAcceptRequest(req, post)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold text-[11px] flex items-center gap-1 hover:bg-emerald-700 shadow-xs"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                        )}

                        {req.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => handleRejectRequest(req)}
                            className="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold text-[11px] flex items-center gap-1"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsManageRequestsOpen(false)}
                className="rounded-xl"
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* DELETE MODAL */}
        <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
          <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold font-sans text-rose-600 flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-600" />
                <span>Delete Squad Post</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-on-surface-variant">
                Are you sure you want to delete this squad listing?
              </DialogDescription>
            </DialogHeader>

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
                <span>Delete Post</span>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* REPORT MODAL */}
        {reportingPost && (
          <ReportIssueDialog
            open={Boolean(reportingPost)}
            onOpenChange={(open) => {
              if (!open) setReportingPost(null);
            }}
            targetType="team"
            targetId={reportingPost.id}
            targetTitle={reportingPost.project_name}
            targetIssuer={reportingPost.author_name}
            onSubmitSuccess={(msg) => showToast(msg)}
          />
        )}
      </div>
    );
  }

  // =========================================================================
  // MAIN SQUAD LISTINGS VIEW
  // =========================================================================
  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      {/* Top Header */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-sans text-on-surface">
              Campus Team Finder
            </h2>
            <p className="text-sm text-on-surface-variant font-sans">
              Form multi-disciplinary squads for hackathons, engineering competitions, and capstones
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isDeveloper && posts.length > 0 && (
            <button
              type="button"
              onClick={() => setIsDeleteAllOpen(true)}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95"
              title="Delete all posts (Developer Only)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All</span>
            </button>
          )}

          {/* Everyone has the ability to write / create post */}
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2 bg-primary text-on-primary hover:bg-primary-container rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Create Squad Post</span>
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

      {/* Search Input */}
      <div className="relative w-full max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
        <Input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search required roles (e.g. Next.js, AI/ML, Flutter)..."
          className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
        />
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="p-12 text-center text-xs text-on-surface-variant flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Loading recruiting squads...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-surface-container-lowest rounded-2xl border border-surface-container space-y-2">
          <Compass className="w-10 h-10 text-outline mx-auto" />
          <h3 className="font-semibold text-sm text-primary">No squads found</h3>
          <p className="text-xs text-on-surface-variant">Be the first to create a team post for upcoming competitions!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((team) => {
            const isAuthor = user?.id && team.author_id === user.id;
            const canModify = isDeveloper || isAuthor;
            const canDelete = isDeveloper || isFaculty || isGeneralPresident || isAuthor;

            const postRequests = joinRequests[team.id] || [];
            const userRequest = user ? postRequests.find((r) => r.applicant_id === user.id) : null;
            const isFull = team.slots_capacity !== null && team.current_members >= team.slots_capacity;
            const pendingReqCount = postRequests.filter((r) => r.status === 'pending' || r.status === 'waitlist').length;
            const messages = postMessages[team.id] || [];

            return (
              <div
                key={team.id}
                className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                      {team.event}
                    </span>

                    {/* Capacity Count: IF slots_capacity is provided, show raw count e.g. 2/4 (NO "Members filled"). If null, show NOTHING! */}
                    {team.slots_capacity !== null && team.slots_capacity !== undefined && (
                      <div className="flex items-center gap-1 font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-surface-container text-on-surface">
                        <Users className="w-3.5 h-3.5 text-secondary" />
                        <span>
                          {team.current_members}/{team.slots_capacity}
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base font-bold font-sans text-primary">
                      {team.project_name}
                    </h3>
                    <p className="font-sans text-xs text-secondary font-medium mt-0.5 flex items-center gap-1">
                      <span>Lead: {team.author_name}</span>
                      <span className="text-outline">•</span>
                      <span>{team.author_role}</span>
                      {team.author_section && <span>(Sec-{team.author_section})</span>}
                    </p>
                  </div>

                  <p className="text-xs text-on-surface-variant font-sans leading-relaxed line-clamp-3">
                    {team.description}
                  </p>

                  <div className="space-y-1.5 pt-1">
                    <span className="font-mono text-[10px] uppercase font-bold text-on-surface-variant block">
                      Seeking Teammates In:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(team.looking_for || []).map((role) => (
                        <span
                          key={role}
                          className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium"
                        >
                          +{role}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-surface-container space-y-3">
                  {/* Actions Bar: Request to Join, Discussion Button & Management */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    {/* If user is Author or Developer: Show Manage Requests button if there are requests */}
                    {(isAuthor || isDeveloper) ? (
                      <button
                        type="button"
                        onClick={() => {
                          setManagingPost(team);
                          setIsManageRequestsOpen(true);
                        }}
                        className="py-1.5 px-3 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-primary flex items-center gap-1.5 transition-all"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Requests ({postRequests.length})</span>
                        {pendingReqCount > 0 && (
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        )}
                      </button>
                    ) : userRequest ? (
                      <div className="font-mono text-xs px-3 py-1.5 rounded-xl bg-surface-container flex items-center gap-1.5">
                        {userRequest.status === 'accepted' ? (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Accepted</span>
                          </span>
                        ) : userRequest.status === 'waitlist' ? (
                          <span className="text-amber-700 font-semibold flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span>Waitlist</span>
                          </span>
                        ) : userRequest.status === 'rejected' ? (
                          <span className="text-rose-700 font-semibold">Declined</span>
                        ) : (
                          <span className="text-secondary font-medium flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Pending</span>
                          </span>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRequestJoin(team)}
                        className="py-1.5 px-3 rounded-xl bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isFull ? 'Waitlist' : 'Join'}</span>
                      </button>
                    )}

                    {/* Dedicated Discussion Page Button */}
                    <button
                      type="button"
                      onClick={() => handleOpenDiscussion(team)}
                      className="py-1.5 px-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-primary flex items-center gap-1.5 transition-all"
                      title="Open dedicated discussion page"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-secondary" />
                      <span>Chat ({messages.length})</span>
                    </button>

                    {/* Authority & Management Buttons */}
                    <div className="flex items-center gap-1">
                      {/* Edit button: Strictly Developer and Author only */}
                      {canModify && (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(team)}
                          className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                          title="Modify post (Author/Developer)"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Delete button: Devs, Faculties, General Club President, and Author */}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeletingPost(team);
                            setIsDeleteOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          title="Delete post"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Report button for other students */}
                      {!canModify && (
                        <button
                          type="button"
                          onClick={() => setReportingPost(team)}
                          className="p-1.5 rounded-lg text-on-surface-variant hover:text-amber-600 transition-colors"
                          title="Report post"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE TEAM POST MODAL (Everyone can write) */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Compass className="w-5 h-5 text-primary" />
              <span>Create Squad Recruitment Post</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Post your hackathon or capstone project and find peers to team up with.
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
              <Label className="text-xs font-semibold">Project Name *</Label>
              <Input
                value={createProjectName}
                onChange={(e) => setCreateProjectName(e.target.value)}
                placeholder="e.g. Autonomous Agriculture Rover"
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Target Event / Hackathon *</Label>
                <Input
                  value={createEvent}
                  onChange={(e) => setCreateEvent(e.target.value)}
                  placeholder="e.g. Smart India Hackathon 2026"
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Your Role *</Label>
                <Input
                  value={createAuthorRole}
                  onChange={(e) => setCreateAuthorRole(e.target.value)}
                  placeholder="e.g. Project Lead / Embedded Dev"
                  required
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Current Members Count</Label>
                <Input
                  type="number"
                  min="1"
                  value={createCurrentMembers}
                  onChange={(e) => setCreateCurrentMembers(e.target.value)}
                  placeholder="1"
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              {/* Slots / Capacity limit: EMPTY by default */}
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Slots / Capacity Limit <span className="text-[10px] text-secondary font-normal">(optional)</span>
                </Label>
                <Input
                  type="number"
                  min="1"
                  value={createSlotsCapacity}
                  onChange={(e) => setCreateSlotsCapacity(e.target.value)}
                  placeholder="Leave empty for unspecified"
                  className="rounded-xl text-xs"
                />
                <p className="text-[10px] text-on-surface-variant">
                  If left empty, no capacity label will be displayed.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Seeking Roles / Skills (comma separated) *</Label>
              <Input
                value={createLookingFor}
                onChange={(e) => setCreateLookingFor(e.target.value)}
                placeholder="e.g. Next.js Developer, Computer Vision Specialist, UI/UX"
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Project Description &amp; Pitch *</Label>
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                rows={3}
                placeholder="Describe your solution, hardware/software stack, and who you want on the squad..."
                required
                className="rounded-xl text-xs"
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button type="submit" disabled={modalLoading} className="rounded-xl bg-primary text-on-primary">
                {modalLoading && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
                <span>Post Squad Listing</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT TEAM POST MODAL (Author and Developer Only) */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-blue-600" />
              <span>Modify Squad Post</span>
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
              <Label className="text-xs font-semibold">Project Name *</Label>
              <Input
                value={createProjectName}
                onChange={(e) => setCreateProjectName(e.target.value)}
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Event *</Label>
                <Input
                  value={createEvent}
                  onChange={(e) => setCreateEvent(e.target.value)}
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Your Role</Label>
                <Input
                  value={createAuthorRole}
                  onChange={(e) => setCreateAuthorRole(e.target.value)}
                  required
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Current Members Count</Label>
                <Input
                  type="number"
                  min="1"
                  value={createCurrentMembers}
                  onChange={(e) => setCreateCurrentMembers(e.target.value)}
                  required
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Slots / Capacity Limit</Label>
                <Input
                  type="number"
                  min="1"
                  value={createSlotsCapacity}
                  onChange={(e) => setCreateSlotsCapacity(e.target.value)}
                  placeholder="Leave empty for none"
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Seeking Roles</Label>
              <Input
                value={createLookingFor}
                onChange={(e) => setCreateLookingFor(e.target.value)}
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Description</Label>
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                rows={3}
                required
                className="rounded-xl text-xs"
              />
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

      {/* MANAGE JOIN REQUESTS & WAITLIST MODAL */}
      <Dialog open={isManageRequestsOpen} onOpenChange={setIsManageRequestsOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              <span>Squad Join Requests: {managingPost?.project_name}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Accept applicants to add them as members and update squad size, or manage waitlisted students.
            </DialogDescription>
          </DialogHeader>

          {managingPost && (
            <div className="space-y-4 py-2">
              {/* Current capacity status */}
              <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between text-xs">
                <span className="font-semibold text-on-surface">Squad Members:</span>
                <span className="font-mono font-bold text-primary">
                  {managingPost.slots_capacity !== null
                    ? `${managingPost.current_members}/${managingPost.slots_capacity}`
                    : `${managingPost.current_members} members`}
                </span>
              </div>

              {/* Requests list */}
              {(!joinRequests[managingPost.id] || joinRequests[managingPost.id].length === 0) ? (
                <p className="text-xs text-on-surface-variant text-center py-6 italic">
                  No applicants have requested to join this squad yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {joinRequests[managingPost.id].map((req) => (
                    <div
                      key={req.id}
                      className="p-3 rounded-xl border border-surface-container bg-surface-container-lowest flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 font-semibold text-on-surface">
                          <span>{req.applicant_name}</span>
                          {req.applicant_section && (
                            <span className="font-mono text-[10px] text-secondary">
                              (Sec-{req.applicant_section})
                            </span>
                          )}
                          {req.status === 'waitlist' && (
                            <span className="px-2 py-0.2 rounded-full text-[10px] bg-amber-100 text-amber-800 font-semibold">
                              Waitlist
                            </span>
                          )}
                          {req.status === 'accepted' && (
                            <span className="px-2 py-0.2 rounded-full text-[10px] bg-emerald-100 text-emerald-800 font-semibold">
                              Accepted
                            </span>
                          )}
                        </div>
                        {req.message && (
                          <p className="text-[11px] text-on-surface-variant italic">
                            &ldquo;{req.message}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {req.status !== 'accepted' && (
                          <button
                            type="button"
                            onClick={() => handleAcceptRequest(req, managingPost)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold text-[11px] flex items-center gap-1 hover:bg-emerald-700 shadow-xs"
                            title="Accept into squad"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                        )}

                        {req.status !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => handleRejectRequest(req)}
                            className="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 font-semibold text-[11px] flex items-center gap-1"
                            title="Reject"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsManageRequestsOpen(false)}
              className="rounded-xl"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE SINGLE POST MODAL */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>Delete Team Recruitment Post</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Are you sure you want to delete this squad listing?
            </DialogDescription>
          </DialogHeader>

          {deletingPost && (
            <div className="p-3 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
              <p className="font-semibold text-on-surface">{deletingPost.project_name}</p>
              <p className="text-on-surface-variant font-mono">{deletingPost.event} • Lead: {deletingPost.author_name}</p>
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
              <span>Delete Post</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE ALL TEAM POSTS (Developer Only) */}
      <Dialog open={isDeleteAllOpen} onOpenChange={setIsDeleteAllOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>Purge All Team Finder Posts</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Are you sure you want to permanently delete ALL {posts.length} squad listings? This developer action cannot be undone.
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
              <span>Delete All Posts</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* REPORT ISSUE DIALOG */}
      {reportingPost && (
        <ReportIssueDialog
          open={Boolean(reportingPost)}
          onOpenChange={(open) => {
            if (!open) setReportingPost(null);
          }}
          targetType="team"
          targetId={reportingPost.id}
          targetTitle={reportingPost.project_name}
          targetIssuer={reportingPost.author_name}
          onSubmitSuccess={(msg) => showToast(msg)}
        />
      )}
    </div>
  );
}