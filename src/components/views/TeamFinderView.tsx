'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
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
  X,
  UserPlus,
  Check,
  EyeOff,
  CornerDownRight,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { getInitials } from '@/lib/utils';
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown';

export type TeamSortOption = 'newest' | 'oldest' | 'name-asc' | 'slots-desc';

const TEAM_SORT_OPTIONS: SortOption<TeamSortOption>[] = [
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
  { value: 'name-asc', label: 'Squad Name: A–Z' },
  { value: 'slots-desc', label: 'Most Capacity' },
];
import { toast } from 'sonner';

// =========================================================================
// TYPES & DATA STRUCTURES
// =========================================================================

export interface TeamMember {
  id?: string;
  name: string;
  roll_no?: string;
  section?: string;
  role?: string;
  status?: 'accepted' | 'invited' | 'rejected';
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
  status: 'pending' | 'accepted' | 'rejected' | 'waitlist' | 'invited';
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
  is_deleted?: boolean;
  deleted_by_name?: string | null;
  deleted_by_role?: string | null;
  is_edited?: boolean;
}

export interface ProfileSummary {
  id: string;
  full_name: string;
  roll_no: string | null;
  section: string | null;
  system_role: string;
}

const POPULAR_SKILLS = [
  'Next.js',
  'React',
  'TypeScript',
  'Tailwind CSS',
  'Python',
  'AI/ML',
  'PyTorch',
  'UI/UX Design',
  'Figma',
  'Node.js',
  'FastAPI',
  'Flutter',
  'Cloud / DevOps',
  'Docker',
  'Cybersecurity',
  'Data Analytics',
  'Robotics',
  'Embedded / IoT',
  'AR/VR',
  'Blockchain',
  'Marketing',
  'Pitch Deck',
];

// Helper to compute honest real member counts (Author + accepted members)
export function getRealMemberCount(post: TeamPost): number {
  if (!Array.isArray(post.members) || post.members.length === 0) {
    return 1;
  }
  const acceptedOthers = post.members.filter(
    (m) => m.id !== post.author_id && (m.status === 'accepted' || !m.status)
  ).length;
  return 1 + acceptedOthers;
}

// =========================================================================
// MAIN TEAM FINDER VIEW COMPONENT
// =========================================================================

let teamPostsMemoryCache: TeamPost[] | null = null;
let teamAuxiliaryMemoryCache: {
  clubPresidentMap: Record<string, string>;
  allProfiles: ProfileSummary[];
  profileMap: Record<string, ProfileSummary>;
} | null = null;

export function TeamFinderView() {
  const { user, isDeveloper, canAccessReports } = useAuth();
  const isFaculty = user?.system_role === 'faculty';
  const canReport = !canAccessReports && !isDeveloper && !isFaculty;
  const [supabase] = useState(() => createClient());

  // Club president & profiles mapping
  const [isGeneralPresident, setIsGeneralPresident] = useState(false);
  const [clubPresidentMap, setClubPresidentMap] = useState<Record<string, string>>(
    () => teamAuxiliaryMemoryCache?.clubPresidentMap || {}
  );
  const [allProfiles, setAllProfiles] = useState<ProfileSummary[]>(
    () => teamAuxiliaryMemoryCache?.allProfiles || []
  );
  const [profileMap, setProfileMap] = useState<Record<string, ProfileSummary>>(
    () => teamAuxiliaryMemoryCache?.profileMap || {}
  );

  // Core Data
  const [posts, setPosts] = useState<TeamPost[]>(() => teamPostsMemoryCache || []);
  const teamPostIds = useMemo(() => posts.map((t) => t.id), [posts]);
  const { statsById: teamViewStats, recordView: recordTeamView } = usePostViews(
    'team',
    teamPostIds
  );
  const [joinRequests, setJoinRequests] = useState<Record<string, JoinRequest[]>>({});
  const [postMessages, setPostMessages] = useState<Record<string, PostMessage[]>>({});

  // Dedicated Discussion Page View State
  const [activeDiscussionPost, setActiveDiscussionPost] = useState<TeamPost | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [discussionMessageInput, setDiscussionMessageInput] = useState('');
  const [isSendingDiscussionMessage, setIsSendingDiscussionMessage] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Message Editing state
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageText, setEditingMessageText] = useState('');
  const [isSavingMessageEdit, setIsSavingMessageEdit] = useState(false);

  // Developer Delete Message Choice Modal
  const [developerDeleteMsg, setDeveloperDeleteMsg] = useState<PostMessage | null>(null);
  const [isDevDeleteModalOpen, setIsDevDeleteModalOpen] = useState(false);

  // Common UI State
  const [isLoading, setIsLoading] = useState(() => !teamPostsMemoryCache);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<TeamSortOption>('newest');

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<TeamPost | null>(null);

  const [deletingPost, setDeletingPost] = useState<TeamPost | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);

  // Manage Requests Modal
  const [managingPost, setManagingPost] = useState<TeamPost | null>(null);
  const [isManageRequestsOpen, setIsManageRequestsOpen] = useState(false);

  // Reporting Dialog
  const [reportingTarget, setReportingTarget] = useState<{
    open: boolean;
    type: string;
    id: string;
    title: string;
    issuer?: string;
  }>({
    open: false,
    type: 'team_finder_post',
    id: '',
    title: '',
  });

  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [viewingMembersPost, setViewingMembersPost] = useState<TeamPost | null>(null);

  // Form Field State (Shared between Create & Edit)
  const [formProjectName, setFormProjectName] = useState('');
  const [formEvent, setFormEvent] = useState('Smart India Hackathon 2026');
  const [formDescription, setFormDescription] = useState('');
  const [formSkills, setFormSkills] = useState<string[]>(['Next.js', 'Tailwind CSS', 'AI/ML']);
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [formAuthorRole, setFormAuthorRole] = useState(''); // Optional!
  const [formHasExistingMembers, setFormHasExistingMembers] = useState(false);
  const [formCurrentMembersCount, setFormCurrentMembersCount] = useState<number>(2);
  const [formSelectedMembers, setFormSelectedMembers] = useState<ProfileSummary[]>([]);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [formSlotsCapacity, setFormSlotsCapacity] = useState('');

  // -----------------------------------------------------------------------
  // TOAST HANDLER (Sonner)
  // -----------------------------------------------------------------------
  const showToast = (message: string) => {
    toast(message);
  };

  // -----------------------------------------------------------------------
  // FETCH PROFILES & CLUBS
  // -----------------------------------------------------------------------
  useEffect(() => {
    async function loadAuxiliaryData() {
      try {
        const [clubsRes, profilesRes] = await Promise.all([
          supabase.from('clubs').select('id, name, tag, slug, president_id'),
          supabase.from('profiles').select('id, full_name, roll_no, section, system_role'),
        ]);

        if (clubsRes.data) {
          const presMap: Record<string, string> = {};
          clubsRes.data.forEach((c) => {
            if (c.president_id) {
              presMap[c.president_id] = c.tag || c.name;
            }
          });
          setClubPresidentMap(presMap);

          if (user) {
            if (user.system_role === 'president') {
              setIsGeneralPresident(true);
            } else {
              const isGenPres = clubsRes.data.some(
                (c) =>
                  c.president_id === user.id &&
                  (c.tag?.toLowerCase() === 'general' || c.slug === 'general-council')
              );
              if (isGenPres) setIsGeneralPresident(true);
            }
          }
        }

        if (profilesRes.data) {
          const list = profilesRes.data as ProfileSummary[];
          setAllProfiles(list);
          const pMap: Record<string, ProfileSummary> = {};
          list.forEach((p) => {
            pMap[p.id] = p;
          });
          setProfileMap(pMap);

          if (clubsRes.data) {
            const presMap: Record<string, string> = {};
            clubsRes.data.forEach((c) => {
              if (c.president_id) {
                presMap[c.president_id] = c.tag || c.name;
              }
            });
            teamAuxiliaryMemoryCache = {
              clubPresidentMap: presMap,
              allProfiles: list,
              profileMap: pMap,
            };
          }
        }
      } catch (err) {
        console.error('Error loading auxiliary data:', err);
      }
    }
    loadAuxiliaryData();
  }, [supabase, user]);

  // -----------------------------------------------------------------------
  // FETCH POSTS, REQUESTS, AND MESSAGES
  // -----------------------------------------------------------------------
  const fetchPosts = useCallback(async () => {
    if (!teamPostsMemoryCache) {
      setIsLoading(true);
    }
    try {
      const { data, error } = await supabase
        .from('team_finder_posts')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching team finder posts:', error);
      } else if (data) {
        const typedData = data as unknown as TeamPost[];
        teamPostsMemoryCache = typedData;
        setPosts(typedData);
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
        supabase
          .from('team_post_messages')
          .select('*')
          .order('created_at', { ascending: true }),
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

  // Real-time Subscriptions without page reload
  useEffect(() => {
    fetchPosts();
    fetchRequestsAndMessages();

    const channel = supabase
      .channel('realtime:team_finder_hub')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_finder_posts' },
        () => fetchPosts()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_join_requests' },
        () => fetchRequestsAndMessages()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_post_messages' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const newMsg = payload.new as PostMessage;
            setPostMessages((prev) => {
              const list = prev[newMsg.post_id] || [];
              if (list.some((m) => m.id === newMsg.id)) return prev;
              return { ...prev, [newMsg.post_id]: [...list, newMsg] };
            });
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as PostMessage;
            setPostMessages((prev) => {
              const list = prev[updated.post_id] || [];
              return {
                ...prev,
                [updated.post_id]: list.map((m) => (m.id === updated.id ? updated : m)),
              };
            });
          } else if (payload.eventType === 'DELETE') {
            const oldMsg = payload.old as { id: string };
            setPostMessages((prev) => {
              const nextState: Record<string, PostMessage[]> = {};
              for (const pid in prev) {
                nextState[pid] = prev[pid].filter((m) => m.id !== oldMsg.id);
              }
              return nextState;
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchPosts, fetchRequestsAndMessages]);

  // URL Hash Deep Linking & Message Targeting
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleHash = () => {
      const hash = window.location.hash;
      if (hash && hash.startsWith('#discussion-')) {
        let raw = hash.replace('#discussion-', '');
        let postId = raw;
        let msgId: string | null = null;

        if (raw.includes('&') || raw.includes('?') || raw.includes('#')) {
          const parts = raw.split(/[&?#]/);
          postId = parts[0];
          for (let i = 1; i < parts.length; i++) {
            const p = parts[i];
            if (p.startsWith('msg=')) {
              msgId = decodeURIComponent(p.replace('msg=', ''));
            } else if (p.startsWith('highlight=')) {
              msgId = decodeURIComponent(p.replace('highlight=', ''));
            }
          }
        }

        const target = posts.find((p) => p.id === postId);
        if (target) {
          setActiveDiscussionPost(target);
        }
        if (msgId) {
          setHighlightedMessageId(msgId);
        }
      } else if (hash && hash.startsWith('#msg-')) {
        const msgId = hash.replace('#msg-', '');
        setHighlightedMessageId(msgId);
        for (const pid in postMessages) {
          if (postMessages[pid].some((m) => m.id === msgId)) {
            const target = posts.find((p) => p.id === pid);
            if (target) {
              setActiveDiscussionPost(target);
              break;
            }
          }
        }
      } else if (hash === '' || !hash.startsWith('#discussion-')) {
        if (activeDiscussionPost) {
          setActiveDiscussionPost(null);
        }
        setHighlightedMessageId(null);
      }
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [posts, activeDiscussionPost, postMessages]);

  // Listen for reset-team-finder from sidebar navigation to return to main squads list
  useEffect(() => {
    const handleReset = () => {
      setActiveDiscussionPost(null);
      setHighlightedMessageId(null);
      if (typeof window !== 'undefined' && window.location.hash.startsWith('#discussion-')) {
        window.history.pushState(null, '', window.location.pathname);
      }
    };
    window.addEventListener('reset-team-finder', handleReset);
    return () => window.removeEventListener('reset-team-finder', handleReset);
  }, []);

  // Auto scroll chat: if a message is highlighted, scroll into view & center; else scroll to bottom
  useEffect(() => {
    if (activeDiscussionPost && highlightedMessageId) {
      const scrollTimer = setTimeout(() => {
        const el = document.getElementById(`msg-${highlightedMessageId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 350);

      const clearTimer = setTimeout(() => {
        setHighlightedMessageId(null);
      }, 7000);

      return () => {
        clearTimeout(scrollTimer);
        clearTimeout(clearTimer);
      };
    } else if (activeDiscussionPost && !highlightedMessageId && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeDiscussionPost, postMessages, highlightedMessageId]);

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

  // -----------------------------------------------------------------------
  // SENDER ROLE & SECTION FORMATTER (Requirement 6)
  // -----------------------------------------------------------------------
  const getSenderMeta = (senderId: string, currentPostAuthorId: string | null) => {
    const profile = profileMap[senderId];
    const presidentClubTag = clubPresidentMap[senderId];

    let roleBadge: string | null = null;
    let showSection: boolean = true;

    if (profile?.system_role === 'faculty') {
      roleBadge = 'Faculty';
      showSection = false; // Faculty does not display section
    } else if (presidentClubTag) {
      roleBadge = `President, ${presidentClubTag}`;
    } else if (profile?.system_role === 'developer') {
      roleBadge = 'Developer';
    } else if (senderId === currentPostAuthorId) {
      roleBadge = 'Squad Organizer';
    } else {
      // Regular student: do NOT show role
      roleBadge = null;
    }

    const sectionText = showSection && profile?.section ? `Sec-${profile.section}` : null;
    const displayName = profile?.full_name || 'Campus Student';

    return { roleBadge, sectionText, displayName };
  };

  // -----------------------------------------------------------------------
  // SEND DISCUSSION MESSAGE
  // -----------------------------------------------------------------------
  const handleSendDiscussionMessage = async () => {
    const text = discussionMessageInput.trim();
    if (!text || !activeDiscussionPost || !user) return;

    setIsSendingDiscussionMessage(true);
    try {
      const meta = getSenderMeta(user.id, activeDiscussionPost.author_id);
      const computedRole = meta.roleBadge || 'Student';

      const optimisticMsg: PostMessage = {
        id: `temp-${Date.now()}`,
        post_id: activeDiscussionPost.id,
        sender_id: user.id,
        sender_name: user.full_name || 'Campus Student',
        sender_role: computedRole,
        message: text,
        created_at: new Date().toISOString(),
      };

      // Optimistic push for instant response
      setPostMessages((prev) => ({
        ...prev,
        [activeDiscussionPost.id]: [...(prev[activeDiscussionPost.id] || []), optimisticMsg],
      }));
      setDiscussionMessageInput('');

      const { data, error } = await supabase
        .from('team_post_messages')
        .insert({
          post_id: activeDiscussionPost.id,
          sender_id: user.id,
          sender_name: user.full_name || 'Campus Student',
          sender_role: computedRole,
          message: text,
        })
        .select()
        .single();

      if (error) throw error;

      if (data) {
        setPostMessages((prev) => ({
          ...prev,
          [activeDiscussionPost.id]: (prev[activeDiscussionPost.id] || []).map((m) =>
            m.id === optimisticMsg.id ? (data as unknown as PostMessage) : m
          ),
        }));
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to send message.');
    } finally {
      setIsSendingDiscussionMessage(false);
    }
  };

  // -----------------------------------------------------------------------
  // MESSAGE CRUD HANDLERS (Requirement 8)
  // -----------------------------------------------------------------------
  const handleStartEditMessage = (msg: PostMessage) => {
    setEditingMessageId(msg.id);
    setEditingMessageText(msg.message);
  };

  const handleCancelEditMessage = () => {
    setEditingMessageId(null);
    setEditingMessageText('');
  };

  const handleSaveMessageEdit = async (msgId: string) => {
    if (!editingMessageText.trim() || !activeDiscussionPost) return;
    setIsSavingMessageEdit(true);

    try {
      const { error } = await supabase
        .from('team_post_messages')
        .update({
          message: editingMessageText.trim(),
          is_edited: true,
        })
        .eq('id', msgId);

      if (error) throw error;

      setPostMessages((prev) => ({
        ...prev,
        [activeDiscussionPost.id]: (prev[activeDiscussionPost.id] || []).map((m) =>
          m.id === msgId ? { ...m, message: editingMessageText.trim(), is_edited: true } : m
        ),
      }));

      setEditingMessageId(null);
      setEditingMessageText('');
      showToast('Message updated.');
    } catch (err: any) {
      showToast(err.message || 'Failed to edit message.');
    } finally {
      setIsSavingMessageEdit(false);
    }
  };

  // Normal / Faculty User Delete (or Dev delete trigger)
  const handleDeleteMessage = async (msg: PostMessage) => {
    if (!user || !activeDiscussionPost) return;

    // Developer: Prompt choice (Anonymous vs Public)
    if (isDeveloper) {
      setDeveloperDeleteMsg(msg);
      setIsDevDeleteModalOpen(true);
      return;
    }

    // Faculty delete
    if (isFaculty) {
      try {
        const facultyName = user.full_name || 'Faculty Member';
        const { error } = await supabase
          .from('team_post_messages')
          .update({
            is_deleted: true,
            deleted_by_name: facultyName,
            deleted_by_role: 'faculty',
          })
          .eq('id', msg.id);

        if (error) throw error;

        setPostMessages((prev) => ({
          ...prev,
          [activeDiscussionPost.id]: (prev[activeDiscussionPost.id] || []).map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  is_deleted: true,
                  deleted_by_name: facultyName,
                  deleted_by_role: 'faculty',
                }
              : m
          ),
        }));
        showToast('Message removed by Faculty moderation.');
      } catch (err: any) {
        showToast(err.message || 'Failed to remove message.');
      }
      return;
    }

    // Author self-delete
    if (msg.sender_id === user.id) {
      try {
        const { error } = await supabase
          .from('team_post_messages')
          .update({
            is_deleted: true,
            deleted_by_name: user.full_name,
            deleted_by_role: 'author',
          })
          .eq('id', msg.id);

        if (error) throw error;

        setPostMessages((prev) => ({
          ...prev,
          [activeDiscussionPost.id]: (prev[activeDiscussionPost.id] || []).map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  is_deleted: true,
                  deleted_by_name: user.full_name,
                  deleted_by_role: 'author',
                }
              : m
          ),
        }));
        showToast('Message deleted.');
      } catch (err: any) {
        showToast(err.message || 'Failed to delete message.');
      }
    }
  };

  // Developer Anonymous Delete (Hard delete, no placeholder)
  const handleDeveloperAnonymousDelete = async () => {
    if (!developerDeleteMsg || !activeDiscussionPost) return;
    try {
      const { error } = await supabase
        .from('team_post_messages')
        .delete()
        .eq('id', developerDeleteMsg.id);

      if (error) throw error;

      setPostMessages((prev) => ({
        ...prev,
        [activeDiscussionPost.id]: (prev[activeDiscussionPost.id] || []).filter(
          (m) => m.id !== developerDeleteMsg.id
        ),
      }));

      setIsDevDeleteModalOpen(false);
      setDeveloperDeleteMsg(null);
      showToast('Message purged anonymously.');
    } catch (err: any) {
      showToast(err.message || 'Failed to anonymously delete message.');
    }
  };

  // Developer Public Delete (Soft delete with "deleted by the developer" tombstone)
  const handleDeveloperPublicDelete = async () => {
    if (!developerDeleteMsg || !activeDiscussionPost) return;
    try {
      const { error } = await supabase
        .from('team_post_messages')
        .update({
          is_deleted: true,
          deleted_by_name: 'the developer',
          deleted_by_role: 'developer',
        })
        .eq('id', developerDeleteMsg.id);

      if (error) throw error;

      setPostMessages((prev) => ({
        ...prev,
        [activeDiscussionPost.id]: (prev[activeDiscussionPost.id] || []).map((m) =>
          m.id === developerDeleteMsg.id
            ? {
                ...m,
                is_deleted: true,
                deleted_by_name: 'the developer',
                deleted_by_role: 'developer',
              }
            : m
        ),
      }));

      setIsDevDeleteModalOpen(false);
      setDeveloperDeleteMsg(null);
      showToast('Message marked as deleted by the developer.');
    } catch (err: any) {
      showToast(err.message || 'Failed to publicly delete message.');
    }
  };

  // -----------------------------------------------------------------------
  // JOIN REQUESTS & INVITATION ACCEPT / DECLINE (Requirement 2)
  // -----------------------------------------------------------------------
  const handleRequestJoin = async (post: TeamPost) => {
    if (!user) {
      showToast('Please log in to send a join request.');
      return;
    }

    const realCount = getRealMemberCount(post);
    const isFull = post.slots_capacity !== null && realCount >= post.slots_capacity;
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
        actionType: 'squad.request_join',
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

  // Accept user's join request (by Author/Lead)
  const handleAcceptRequest = async (request: JoinRequest, post: TeamPost) => {
    try {
      // 1. Insert into normalized team_post_members (DB trigger check_team_post_capacity prevents overbooking)
      const { error: memberErr } = await supabase
        .from('team_post_members')
        .insert({
          post_id: post.id,
          user_id: request.applicant_id,
          role: 'Team Member',
        });

      if (memberErr) {
        if (memberErr.message?.includes('capacity')) {
          toast.error('Squad has reached maximum capacity!');
          return;
        }
        throw memberErr;
      }

      // 2. Mark join request as accepted
      const { error: reqErr } = await supabase
        .from('team_join_requests')
        .update({ status: 'accepted' })
        .eq('id', request.id);

      if (reqErr) throw reqErr;

      const existingMembers = Array.isArray(post.members) ? post.members : [];
      const updatedMembers = [
        ...existingMembers.filter((m) => m.id !== request.applicant_id),
        {
          id: request.applicant_id,
          name: request.applicant_name,
          roll_no: request.applicant_roll_no || undefined,
          section: request.applicant_section || undefined,
          role: 'Team Member',
          status: 'accepted' as const,
        },
      ];

      await supabase
        .from('team_finder_posts')
        .update({
          members: updatedMembers as any,
          updated_at: new Date().toISOString(),
        })
        .eq('id', post.id);

      await logClientAction(supabase, {
        actionType: 'squad.request_accept',
        category: 'club',
        description: `Accepted applicant "${request.applicant_name}" into squad "${post.project_name}"`,
      });

      toast.success(`Accepted ${request.applicant_name}! Squad roster updated.`);
      fetchPosts();
      fetchRequestsAndMessages();
    } catch (err: any) {
      toast.error(err.message || 'Failed to accept applicant.');
    }
  };

  // Reject user's join request (by Author/Lead)
  const handleRejectRequest = async (request: JoinRequest) => {
    try {
      const { error } = await supabase
        .from('team_join_requests')
        .update({ status: 'rejected' })
        .eq('id', request.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'squad.request_reject',
        category: 'club',
        description: `Rejected squad join request from "${request.applicant_name}"`,
      });

      toast.info(`Rejected request from ${request.applicant_name}.`);
      fetchRequestsAndMessages();
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject applicant.');
    }
  };

  // Student accepts squad invitation sent to them
  const handleAcceptInvitation = async (post: TeamPost, request: JoinRequest) => {
    if (!user) return;
    try {
      const { error: memberErr } = await supabase
        .from('team_post_members')
        .insert({
          post_id: post.id,
          user_id: user.id,
          role: 'Team Member',
        });

      if (memberErr && !memberErr.message?.includes('duplicate key')) {
        if (memberErr.message?.includes('capacity')) {
          toast.error('Squad has reached maximum capacity!');
          return;
        }
        throw memberErr;
      }

      const { error: reqErr } = await supabase
        .from('team_join_requests')
        .update({ status: 'accepted' })
        .eq('id', request.id);

      if (reqErr) throw reqErr;

      const existingMembers = Array.isArray(post.members) ? post.members : [];
      const updatedMembers = existingMembers.map((m) =>
        m.id === user.id ? { ...m, status: 'accepted' as const } : m
      );

      await supabase
        .from('team_finder_posts')
        .update({
          members: updatedMembers as any,
          updated_at: new Date().toISOString(),
        })
        .eq('id', post.id);

      toast.success('Invitation accepted! Welcome to the squad.');
      fetchPosts();
      fetchRequestsAndMessages();
    } catch (err: any) {
      toast.error(err.message || 'Failed to accept invitation.');
    }
  };

  // Student declines squad invitation sent to them (Name strikethrough in roster)
  const handleDeclineInvitation = async (post: TeamPost, request: JoinRequest) => {
    if (!user) return;
    try {
      const { error: reqErr } = await supabase
        .from('team_join_requests')
        .update({ status: 'rejected' })
        .eq('id', request.id);

      if (reqErr) throw reqErr;

      const existingMembers = Array.isArray(post.members) ? post.members : [];
      const updatedMembers = existingMembers.map((m) =>
        m.id === user.id ? { ...m, status: 'rejected' as const } : m
      );

      const realCount = 1 + updatedMembers.filter((m) => m.id !== post.author_id && m.status === 'accepted').length;

      const { error: postErr } = await supabase
        .from('team_finder_posts')
        .update({
          current_members: realCount,
          members: updatedMembers as any,
          updated_at: new Date().toISOString(),
        })
        .eq('id', post.id);

      if (postErr) throw postErr;

      showToast('Invitation declined.');
      fetchPosts();
      fetchRequestsAndMessages();
    } catch (err: any) {
      showToast(err.message || 'Failed to decline invitation.');
    }
  };

  // -----------------------------------------------------------------------
  // SKILLS TAGS MANAGEMENT (Requirement 9)
  // -----------------------------------------------------------------------
  const handleAddSkill = (skill: string) => {
    const trimmed = skill.trim();
    if (!trimmed) return;
    if (!formSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setFormSkills((prev) => [...prev, trimmed]);
    }
    setCustomSkillInput('');
  };

  const handleRemoveSkill = (skill: string) => {
    setFormSkills((prev) => prev.filter((s) => s !== skill));
  };

  // -----------------------------------------------------------------------
  // EXISTING MEMBERS MULTI-SELECT (Requirement 2)
  // -----------------------------------------------------------------------
  const toggleSelectMember = (profile: ProfileSummary) => {
    setFormSelectedMembers((prev) => {
      const exists = prev.some((p) => p.id === profile.id);
      if (exists) {
        return prev.filter((p) => p.id !== profile.id);
      } else {
        return [...prev, profile];
      }
    });
  };

  const filteredCandidateProfiles = useMemo(() => {
    const query = memberSearchQuery.toLowerCase().trim();
    return allProfiles
      .filter((p) => p.id !== user?.id)
      .filter((p) => {
        if (!query) return true;
        return (
          p.full_name.toLowerCase().includes(query) ||
          (p.roll_no && p.roll_no.toLowerCase().includes(query)) ||
          (p.section && p.section.toLowerCase().includes(query))
        );
      })
      .slice(0, 10);
  }, [allProfiles, user, memberSearchQuery]);

  // -----------------------------------------------------------------------
  // OPEN CREATE & OPEN EDIT DIALOGS
  // -----------------------------------------------------------------------
  const handleOpenCreate = () => {
    setFormProjectName('');
    setFormEvent('Smart India Hackathon 2026');
    setFormDescription('');
    setFormSkills(['Next.js', 'Tailwind CSS', 'AI/ML']);
    setCustomSkillInput('');
    setFormAuthorRole(''); // Optional
    setFormHasExistingMembers(false);
    setFormCurrentMembersCount(2);
    setFormSelectedMembers([]);
    setMemberSearchQuery('');
    setFormSlotsCapacity('');
    setModalError(null);
    setIsCreateOpen(true);
  };

  const handleOpenEdit = (post: TeamPost) => {
    setEditingPost(post);
    setFormProjectName(post.project_name);
    setFormEvent(post.event);
    setFormDescription(post.description);
    setFormSkills(Array.isArray(post.looking_for) ? post.looking_for : []);
    setCustomSkillInput('');
    setFormAuthorRole(post.author_role || '');
    setFormSlotsCapacity(post.slots_capacity !== null ? String(post.slots_capacity) : '');

    // Existing members setup
    const existingOthers = (post.members || []).filter((m) => m.id && m.id !== post.author_id);
    if (existingOthers.length > 0) {
      setFormHasExistingMembers(true);
      setFormCurrentMembersCount(1 + existingOthers.length);
      const preselected: ProfileSummary[] = existingOthers.map((m) => ({
        id: m.id!,
        full_name: m.name,
        roll_no: m.roll_no || null,
        section: m.section || null,
        system_role: 'student',
      }));
      setFormSelectedMembers(preselected);
    } else {
      setFormHasExistingMembers(false);
      setFormCurrentMembersCount(2);
      setFormSelectedMembers([]);
    }

    setMemberSearchQuery('');
    setModalError(null);
    setIsEditOpen(true);
  };

  // -----------------------------------------------------------------------
  // SAVE CREATE POST
  // -----------------------------------------------------------------------
  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formProjectName.trim() || !formEvent.trim() || !formDescription.trim()) {
      setModalError('Project Name, Event, and Description are required.');
      return;
    }

    // Existing members count validation
    if (formHasExistingMembers) {
      const requiredInvites = formCurrentMembersCount - 1;
      if (requiredInvites < 1) {
        setModalError('Current members count must be at least 2 when including team members.');
        return;
      }
      if (formSelectedMembers.length !== requiredInvites) {
        setModalError(
          `Please select exactly ${requiredInvites} team members to match your current members count of ${formCurrentMembersCount}. (Currently selected: ${formSelectedMembers.length})`
        );
        return;
      }
    }

    let capNum: number | null = null;
    if (formSlotsCapacity.trim()) {
      capNum = parseInt(formSlotsCapacity.trim(), 10);
      if (isNaN(capNum) || capNum < 1) {
        setModalError('Slots / Capacity Limit must be a positive number if provided.');
        return;
      }
    }

    setModalLoading(true);
    setModalError(null);

    try {
      const authorMember: TeamMember = {
        id: user?.id,
        name: user?.full_name || 'Campus Student',
        roll_no: user?.roll_no || undefined,
        section: user?.section || undefined,
        role: formAuthorRole.trim() || 'Squad Organizer',
        status: 'accepted',
      };

      const invitedMembers: TeamMember[] = formHasExistingMembers
        ? formSelectedMembers.map((m) => ({
            id: m.id,
            name: m.full_name,
            roll_no: m.roll_no || undefined,
            section: m.section || undefined,
            role: 'Team Member',
            status: 'invited',
          }))
        : [];

      const initialMembers = [authorMember, ...invitedMembers];
      const initialCount = 1; // Real accepted count starts at 1 (Author)

      const { data: newPost, error } = await supabase
        .from('team_finder_posts')
        .insert({
          project_name: formProjectName.trim(),
          event: formEvent.trim(),
          description: formDescription.trim(),
          looking_for: formSkills,
          current_members: initialCount,
          slots_capacity: capNum,
          author_id: user?.id || null,
          author_name: user?.full_name || 'Campus Student',
          author_role: formAuthorRole.trim() || 'Squad Organizer',
          author_section: user?.section || 'A',
          members: initialMembers as any,
        })
        .select()
        .single();

      if (error) throw error;

      // Create invitations in team_join_requests
      if (newPost && formHasExistingMembers && formSelectedMembers.length > 0) {
        const inviteInserts = formSelectedMembers.map((m) => ({
          post_id: newPost.id,
          applicant_id: m.id,
          applicant_name: m.full_name,
          applicant_roll_no: m.roll_no || null,
          applicant_section: m.section || null,
          message: `Invited by ${user?.full_name || 'Lead'} to join ${formProjectName.trim()}`,
          status: 'invited',
        }));

        await supabase.from('team_join_requests').insert(inviteInserts);
      }

      await logClientAction(supabase, {
        actionType: 'squad.create',
        category: 'club',
        description: `Created squad post: "${formProjectName.trim()}"`,
      });

      setIsCreateOpen(false);
      showToast(`Squad "${formProjectName}" published!`);
      fetchPosts();
      fetchRequestsAndMessages();
    } catch (err: any) {
      setModalError(err.message || 'Failed to create team post.');
    } finally {
      setModalLoading(false);
    }
  };

  // -----------------------------------------------------------------------
  // SAVE EDIT POST
  // -----------------------------------------------------------------------
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;

    if (!formProjectName.trim() || !formEvent.trim() || !formDescription.trim()) {
      setModalError('Project Name, Event, and Description are required.');
      return;
    }

    if (formHasExistingMembers) {
      const requiredInvites = formCurrentMembersCount - 1;
      if (requiredInvites < 1) {
        setModalError('Current members count must be at least 2 when including team members.');
        return;
      }
      if (formSelectedMembers.length !== requiredInvites) {
        setModalError(
          `Please select exactly ${requiredInvites} team members to match your current members count of ${formCurrentMembersCount}. (Currently selected: ${formSelectedMembers.length})`
        );
        return;
      }
    }

    let capNum: number | null = null;
    if (formSlotsCapacity.trim()) {
      capNum = parseInt(formSlotsCapacity.trim(), 10);
      if (isNaN(capNum) || capNum < 1) {
        setModalError('Slots / Capacity Limit must be a positive number if provided.');
        return;
      }
    }

    setModalLoading(true);
    setModalError(null);

    try {
      const authorMember: TeamMember = {
        id: editingPost.author_id || user?.id,
        name: editingPost.author_name || user?.full_name || 'Campus Student',
        roll_no: user?.roll_no || undefined,
        section: editingPost.author_section || user?.section || undefined,
        role: formAuthorRole.trim() || editingPost.author_role || 'Squad Organizer',
        status: 'accepted',
      };

      const existingMembers = editingPost.members || [];
      const updatedMembers: TeamMember[] = [authorMember];

      if (formHasExistingMembers) {
        for (const sel of formSelectedMembers) {
          const match = existingMembers.find((m) => m.id === sel.id);
          if (match) {
            updatedMembers.push(match);
          } else {
            updatedMembers.push({
              id: sel.id,
              name: sel.full_name,
              roll_no: sel.roll_no || undefined,
              section: sel.section || undefined,
              role: 'Team Member',
              status: 'invited',
            });
            // Send new invite
            await supabase.from('team_join_requests').insert({
              post_id: editingPost.id,
              applicant_id: sel.id,
              applicant_name: sel.full_name,
              applicant_roll_no: sel.roll_no || null,
              applicant_section: sel.section || null,
              message: `Invited by ${editingPost.author_name} to join ${formProjectName.trim()}`,
              status: 'invited',
            });
          }
        }
      }

      const realCount = 1 + updatedMembers.filter((m) => m.id !== editingPost.author_id && m.status === 'accepted').length;

      const { error } = await supabase
        .from('team_finder_posts')
        .update({
          project_name: formProjectName.trim(),
          event: formEvent.trim(),
          description: formDescription.trim(),
          looking_for: formSkills,
          current_members: realCount,
          slots_capacity: capNum,
          author_role: formAuthorRole.trim() || 'Squad Organizer',
          members: updatedMembers as any,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingPost.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'squad.update',
        category: 'club',
        description: `Updated team post: "${formProjectName.trim()}"`,
      });

      setIsEditOpen(false);
      showToast(`Squad "${formProjectName}" updated.`);
      fetchPosts();
      fetchRequestsAndMessages();
    } catch (err: any) {
      setModalError(err.message || 'Failed to update squad post.');
    } finally {
      setModalLoading(false);
    }
  };

  // -----------------------------------------------------------------------
  // DELETE SQUAD (Single & All)
  // -----------------------------------------------------------------------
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
        actionType: 'squad.delete',
        category: 'club',
        description: `Deleted squad post: "${deletingPost.project_name}"`,
      });

      if (activeDiscussionPost && activeDiscussionPost.id === deletingPost.id) {
        handleCloseDiscussion();
      }

      setIsDeleteOpen(false);
      setDeletingPost(null);
      showToast(`Squad post "${deletingPost.project_name}" deleted.`);
      fetchPosts();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete squad post.');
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
        actionType: 'squad.delete',
        category: 'system',
        description: 'Developer executed bulk delete of all Team Finder posts.',
      });

      if (activeDiscussionPost) {
        handleCloseDiscussion();
      }

      setIsDeleteAllOpen(false);
      showToast('All squad posts deleted.');
      fetchPosts();
    } catch (err: any) {
      showToast(err.message || 'Failed to delete all squad listings.');
    } finally {
      setModalLoading(false);
    }
  };

  // Filtered Posts
  const filteredPosts = posts
    .filter((team) => {
      const q = searchTerm.toLowerCase();
      const matchProject = team.project_name.toLowerCase().includes(q);
      const matchEvent = team.event.toLowerCase().includes(q);
      const matchDesc = team.description.toLowerCase().includes(q);
      const matchAuthor = team.author_name.toLowerCase().includes(q);
      const matchLooking = (team.looking_for || []).some((role) =>
        role.toLowerCase().includes(q)
      );
      return matchProject || matchEvent || matchDesc || matchAuthor || matchLooking;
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
        case 'name-asc':
          return a.project_name.localeCompare(b.project_name);
        case 'slots-desc': {
          const capA = a.slots_capacity ?? 0;
          const capB = b.slots_capacity ?? 0;
          return capB - capA;
        }
        default:
          return 0;
      }
    });

  // =========================================================================
  // RENDER COMPONENT
  // =========================================================================

  return (
    <div className="w-full relative min-h-screen">
      {/* ===================================================================== */}
      {/* VIEW SWITCH: DEDICATED DISCUSSION PAGE vs MAIN LIST */}
      {/* ===================================================================== */}
      {activeDiscussionPost ? (
        // -------------------------------------------------------------------
        // DEDICATED SQUAD DISCUSSION PAGE
        // -------------------------------------------------------------------
        (() => {
          const post = activeDiscussionPost;
          const isAuthor = user?.id && post.author_id === user.id;
          const canModify = isDeveloper || isAuthor;
          const canDelete = isDeveloper || isFaculty || isGeneralPresident || isAuthor;

          const postRequests = joinRequests[post.id] || [];
          const userRequest = user ? postRequests.find((r) => r.applicant_id === user.id) : null;
          const realCount = getRealMemberCount(post);
          const isFull = post.slots_capacity !== null && realCount >= post.slots_capacity;
          const pendingReqCount = postRequests.filter(
            (r) => r.status === 'pending' || r.status === 'waitlist'
          ).length;
          const messages = postMessages[post.id] || [];
          const myInvite = postRequests.find(
            (r) => r.applicant_id === user?.id && r.status === 'invited'
          );

          return (
            <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
              {/* Header Navigation Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-container pb-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleCloseDiscussion}
                    className="p-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-1.5 text-xs font-semibold"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Squads</span>
                  </button>

                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-xl md:text-2xl font-bold font-sans text-primary">
                        {post.project_name}
                      </h1>
                      <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-secondary/10 text-secondary font-semibold">
                        {post.event}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant font-mono flex items-center gap-1.5 flex-wrap">
                      <span>Lead: <strong className="text-primary font-semibold">{post.author_name}</strong></span>{' '}
                      {post.author_section && <span>• Sec-{post.author_section}</span>}
                      <span>• Squad Size:</span>
                      <button
                        type="button"
                        onClick={() => setViewingMembersPost(post)}
                        className="inline-flex items-center gap-1 font-bold text-primary hover:underline cursor-pointer bg-primary/10 px-2 py-0.5 rounded-md transition-colors"
                        title="Click to view team members"
                      >
                        <Users className="w-3.5 h-3.5 text-primary" />
                        <span>
                          {realCount}
                          {post.slots_capacity !== null && `/${post.slots_capacity}`}
                        </span>
                      </button>
                    </p>
                  </div>
                </div>

                {/* Actions Toolbar */}
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Join Request / Waitlist Button */}
                  {!isAuthor && !myInvite && (
                    <Button
                      size="sm"
                      disabled={userRequest?.status === 'pending' || userRequest?.status === 'accepted'}
                      onClick={() => handleRequestJoin(post)}
                      className={`rounded-xl text-xs font-semibold ${
                        userRequest?.status === 'accepted'
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : userRequest?.status === 'waitlist'
                          ? 'bg-amber-600 hover:bg-amber-700 text-white'
                          : isFull
                          ? 'bg-secondary hover:bg-secondary/90 text-on-secondary'
                          : 'bg-primary text-on-primary hover:bg-primary/90'
                      }`}
                    >
                      {userRequest?.status === 'accepted' ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          <span>Squad Member</span>
                        </>
                      ) : userRequest?.status === 'waitlist' ? (
                        <>
                          <Clock className="w-3.5 h-3.5 mr-1" />
                          <span>On Waitlist</span>
                        </>
                      ) : userRequest?.status === 'pending' ? (
                        <>
                          <Clock className="w-3.5 h-3.5 mr-1" />
                          <span>Request Pending</span>
                        </>
                      ) : isFull ? (
                        <>
                          <Clock className="w-3.5 h-3.5 mr-1" />
                          <span>Join Waitlist</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5 mr-1" />
                          <span>Request to Join</span>
                        </>
                      )}
                    </Button>
                  )}

                  {/* Manage Requests Button for Author */}
                  {(isAuthor || isDeveloper) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setManagingPost(post);
                        setIsManageRequestsOpen(true);
                      }}
                      className="rounded-xl text-xs relative flex items-center gap-1.5"
                    >
                      <Users className="w-3.5 h-3.5 text-primary" />
                      <span>Requests</span>
                      {pendingReqCount > 0 && (
                        <span className="w-4 h-4 rounded-full bg-primary text-on-primary text-[10px] flex items-center justify-center font-bold">
                          {pendingReqCount}
                        </span>
                      )}
                    </Button>
                  )}

                  {/* Edit Squad Button */}
                  {canModify && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEdit(post)}
                      className="rounded-xl text-xs flex items-center gap-1.5 hover:bg-surface-container"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                      <span>Edit Squad</span>
                    </Button>
                  )}

                  {/* Delete Squad Button */}
                  {canDelete && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDeletingPost(post);
                        setIsDeleteOpen(true);
                      }}
                      className="rounded-xl text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}

                  {/* Report Button (Hidden for Developer, Faculty, and Authorities with Report Access) */}
                  {!isAuthor && canReport && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setReportingTarget({
                          open: true,
                          type: 'team_finder_post',
                          id: post.id,
                          title: post.project_name,
                          issuer: post.author_name,
                        })
                      }
                      className="rounded-xl text-xs text-on-surface-variant hover:text-rose-600"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {/* INVITATION CALLOUT BANNER (Requirement 2) */}
              {myInvite && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <h4 className="font-bold text-sm text-on-surface">
                        You were invited to join this squad!
                      </h4>
                    </div>
                    <p className="text-xs text-on-surface-variant font-sans">
                      {post.author_name} selected you as an existing member for {post.project_name}.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      onClick={() => handleAcceptInvitation(post, myInvite)}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept Invitation</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDeclineInvitation(post, myInvite)}
                      className="rounded-xl text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs"
                    >
                      <span>Decline</span>
                    </Button>
                  </div>
                </div>
              )}

              {/* 2-COLUMN WORKSPACE: LEFT 2 COLS FOR LIVE CHAT, RIGHT 1 COL FOR SQUAD DETAILS */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* LEFT 2 COLUMNS: Real-Time Discussion Thread */}
                <div className="lg:col-span-2 bg-surface-container-lowest rounded-2xl border border-surface-container shadow-xs flex flex-col h-[700px] overflow-hidden">
                  <div className="p-4 border-b border-surface-container bg-surface-container-low/50 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-primary" />
                      <h3 className="font-bold text-sm text-primary">Squad Discussion Thread</h3>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-surface-container text-secondary font-semibold">
                        {messages.length} messages
                      </span>
                    </div>
                  </div>

                  {/* Messages Feed */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {messages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2 text-on-surface-variant">
                        <MessageSquare className="w-8 h-8 text-outline-variant/60" />
                        <p className="text-xs font-medium">No messages yet in this squad thread.</p>
                        <p className="text-[11px] text-outline max-w-sm">
                          Ask about open roles, discuss project vision, or coordinate with the squad organizer!
                        </p>
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const meta = getSenderMeta(msg.sender_id, post.author_id);
                        const isOwn = user?.id === msg.sender_id;
                        const isEditingThis = editingMessageId === msg.id;

                        // Deleted Message Tombstone (Requirement 8)
                        if (msg.is_deleted) {
                          let tombstoneText = 'This message was deleted';
                          if (msg.deleted_by_role === 'faculty') {
                            tombstoneText = `This message was deleted by ${
                              msg.deleted_by_name || 'Faculty'
                            }`;
                          } else if (msg.deleted_by_role === 'developer') {
                            tombstoneText = 'This message was deleted by the developer';
                          }

                          return (
                            <div
                              key={msg.id}
                              className="p-3 rounded-xl bg-surface-container-low/40 border border-dashed border-outline-variant/40 text-xs italic text-on-surface-variant flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2">
                                <AlertCircle className="w-3.5 h-3.5 text-outline" />
                                <span>{tombstoneText}</span>
                              </div>
                              {/* Dev purge option */}
                              {isDeveloper && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeveloperDeleteMsg(msg);
                                    setIsDevDeleteModalOpen(true);
                                  }}
                                  className="text-[10px] text-rose-600 hover:underline font-mono not-italic"
                                >
                                  Purge
                                </button>
                              )}
                            </div>
                          );
                        }

                        const isHighlighted = highlightedMessageId === msg.id;

                        return (
                          <div
                            key={msg.id}
                            id={`msg-${msg.id}`}
                            className={`group relative p-3 rounded-2xl transition-all ${
                              isHighlighted
                                ? 'ring-2 ring-amber-500 dark:ring-amber-400 ring-offset-2 ring-offset-surface-container-lowest bg-amber-500/15 border-amber-500/50 shadow-md animate-double-blink'
                                : isOwn
                                ? 'bg-primary/5 border border-primary/15 ml-4 sm:ml-8'
                                : 'bg-surface-container-low border border-surface-container-high/60 mr-4 sm:mr-8'
                            }`}
                          >
                            {/* Reported Message Highlight Flag */}
                            {isHighlighted && (
                              <div className="flex items-center gap-1.5 mb-2 px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-300 font-mono text-[10px] font-bold w-fit border border-amber-500/30">
                                <Flag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                <span>REPORTED DISCUSSION MESSAGE</span>
                              </div>
                            )}

                            {/* Message Header */}
                            <div className="flex items-center justify-between text-xs gap-2 mb-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-on-surface">
                                  {meta.displayName}
                                </span>

                                {/* Role Badge: hidden if student (Requirement 6) */}
                                {meta.roleBadge && (
                                  <span
                                    className={`font-mono text-[10px] font-semibold px-2 py-0.2 rounded-full ${
                                      meta.roleBadge === 'Squad Organizer'
                                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                        : meta.roleBadge === 'Faculty'
                                        ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                                        : meta.roleBadge === 'Developer'
                                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                  >
                                    {meta.roleBadge}
                                  </span>
                                )}

                                {/* Section: shown for everyone EXCEPT faculty (Requirement 6) */}
                                {meta.sectionText && (
                                  <span className="font-mono text-[10px] text-secondary">
                                    • {meta.sectionText}
                                  </span>
                                )}

                                {msg.is_edited && (
                                  <span className="text-[10px] text-outline font-mono italic">
                                    (edited)
                                  </span>
                                )}
                              </div>

                              <span className="font-mono text-[10px] text-outline shrink-0">
                                {new Date(msg.created_at).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>

                            {/* Message Body or Inline Editor */}
                            {isEditingThis ? (
                              <div className="space-y-2 pt-1">
                                <Input
                                  value={editingMessageText}
                                  onChange={(e) => setEditingMessageText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      handleSaveMessageEdit(msg.id);
                                    } else if (e.key === 'Escape') {
                                      handleCancelEditMessage();
                                    }
                                  }}
                                  className="text-xs h-9 rounded-xl"
                                  autoFocus
                                />
                                <div className="flex items-center gap-2 justify-end">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={handleCancelEditMessage}
                                    className="h-7 text-xs rounded-lg"
                                  >
                                    Cancel
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={() => handleSaveMessageEdit(msg.id)}
                                    disabled={isSavingMessageEdit || !editingMessageText.trim()}
                                    className="h-7 text-xs rounded-lg bg-primary text-on-primary"
                                  >
                                    {isSavingMessageEdit ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <span>Save</span>
                                    )}
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-on-surface font-sans leading-relaxed whitespace-pre-wrap">
                                {msg.message}
                              </p>
                            )}

                            {/* Hover Actions Toolbar (Requirement 8) */}
                            {!isEditingThis && (
                              <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity bg-surface-container-lowest/90 backdrop-blur-sm border border-surface-container rounded-lg p-1 flex items-center gap-1 shadow-xs">
                                {/* Edit: Own message or Developer */}
                                {(isOwn || isDeveloper) && (
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditMessage(msg)}
                                    className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-surface-container text-xs"
                                    title="Edit message"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                )}

                                {/* Delete: Own message, Faculty, or Developer */}
                                {(isOwn || isFaculty || isDeveloper) && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMessage(msg)}
                                    className="p-1 rounded text-on-surface-variant hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs"
                                    title="Delete message"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}

                                {/* Report: Other users' messages (Hidden for Developer, Faculty, and Authorities with Report Access) */}
                                {!isOwn && canReport && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReportingTarget({
                                        open: true,
                                        type: 'team_post_message',
                                        id: msg.id,
                                        title: `Message by ${msg.sender_name} in ${post.project_name}`,
                                        issuer: msg.sender_name,
                                      })
                                    }
                                    className="p-1 rounded text-on-surface-variant hover:text-amber-600 hover:bg-surface-container text-xs"
                                    title="Report message"
                                  >
                                    <Flag className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Message Input Bottom Bar */}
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
                        placeholder={`Write message to ${post.project_name} squad...`}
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
                        {(post.looking_for || []).map((skill) => (
                          <span
                            key={skill}
                            className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Squad Organizer */}
                  <div className="bg-surface-container-lowest p-4 rounded-2xl border border-surface-container shadow-xs flex items-center justify-between">
                    <div className="space-y-0.5">
                      <span className="text-[10px] text-on-surface-variant font-medium block">
                        Squad Organizer
                      </span>
                      <p className="font-bold text-xs text-primary">{post.author_name}</p>
                      <p className="text-[11px] text-secondary font-mono">
                        {post.author_role || 'Squad Organizer'}{' '}
                        {post.author_section && `• Sec-${post.author_section}`}
                      </p>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                      <Crown className="w-4 h-4" />
                    </div>
                  </div>

                  {/* SQUAD ROSTER (Requirements 1, 2) */}
                  <div className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-primary" />
                        <h3 className="font-bold text-sm text-primary">Squad Roster</h3>
                      </div>
                      <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-surface-container">
                        {realCount}
                        {post.slots_capacity !== null && `/${post.slots_capacity}`}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {Array.isArray(post.members) && post.members.length > 0 ? (
                        post.members.map((member, idx) => {
                          const isAuthorMember = member.id === post.author_id;
                          const isDeclined = member.status === 'rejected';
                          const isInvited = member.status === 'invited';

                          return (
                            <div
                              key={member.id || idx}
                              className={`p-2.5 rounded-xl flex items-center justify-between text-xs transition-colors ${
                                isDeclined
                                  ? 'bg-surface-container-low/40 opacity-40'
                                  : isInvited
                                  ? 'bg-surface-container-low/70 opacity-75'
                                  : 'bg-surface-container-low'
                              }`}
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`font-semibold ${
                                      isDeclined
                                        ? 'line-through text-on-surface-variant'
                                        : isInvited
                                        ? 'italic text-on-surface-variant'
                                        : 'text-on-surface'
                                    }`}
                                  >
                                    {member.name}
                                  </span>
                                  {isAuthorMember && <Crown className="w-3 h-3 text-amber-500" />}
                                </div>
                                {member.roll_no && (
                                  <span
                                    className={`font-mono text-[10px] text-on-surface-variant block ${
                                      isDeclined ? 'line-through' : ''
                                    }`}
                                  >
                                    {member.roll_no}
                                  </span>
                                )}
                              </div>

                              {/* Member Status Badge */}
                              {isDeclined ? (
                                <span className="font-mono text-[9px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 font-semibold">
                                  Declined
                                </span>
                              ) : isInvited ? (
                                <span className="font-mono text-[9px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold">
                                  Pending Invite
                                </span>
                              ) : (
                                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-surface-container text-secondary font-medium">
                                  {member.role || (isAuthorMember ? 'Squad Organizer' : 'Member')}
                                </span>
                              )}
                            </div>
                          );
                        })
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
                          <span>Pending Requests</span>
                          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-secondary/15 text-primary font-medium">
                            {pendingReqCount}
                          </span>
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
                        {postRequests
                          .filter((r) => r.status === 'pending' || r.status === 'waitlist')
                          .slice(0, 3)
                          .map((req) => (
                            <div
                              key={req.id}
                              className="p-2.5 rounded-xl bg-surface-container-low flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="truncate">
                                <span className="font-semibold block truncate">
                                  {req.applicant_name}
                                </span>
                                <span className="text-[10px] font-mono text-on-surface-variant">
                                  Status: {req.status}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleAcceptRequest(req, post)}
                                className="px-2 py-1 bg-emerald-600 text-white rounded-lg text-[10px] font-semibold hover:bg-emerald-700"
                              >
                                Accept
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()
      ) : (
        // -------------------------------------------------------------------
        // MAIN SQUAD FINDER LIST VIEW
        // -------------------------------------------------------------------
        <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-container pb-6">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Compass className="w-6 h-6 text-primary" />
                <h1 className="text-2xl md:text-3xl font-bold font-sans text-primary">
                  Team Finder
                </h1>
              </div>
              <p className="text-xs md:text-sm text-on-surface-variant font-sans">
                Form or join squads for Hackathons, Smart India Hackathon, and Campus Competitions.
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Developer Bulk Delete All Button */}
              {isDeveloper && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsDeleteAllOpen(true)}
                  className="rounded-xl border-rose-300 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete All</span>
                </Button>
              )}

              {/* Everyone has ability to post a squad */}
              <Button
                type="button"
                size="sm"
                onClick={handleOpenCreate}
                className="rounded-xl bg-primary text-on-primary hover:bg-primary/90 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Create Team</span>
              </Button>
            </div>
          </div>

          {/* Search bar & Sort */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
                <Input
                  placeholder="Search squads, roles, events..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 h-10 rounded-xl bg-surface-container-lowest border-outline-variant/60 text-xs"
                />
              </div>
              <SortDropdown
                options={TEAM_SORT_OPTIONS}
                value={sortOption}
                onChange={setSortOption}
              />
            </div>
            <span className="text-xs text-on-surface-variant font-mono self-end sm:self-center">
              Showing {filteredPosts.length} squads
            </span>
          </div>

          {/* Squad Grid */}
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-64 rounded-2xl bg-surface-container-low animate-pulse"
                />
              ))}
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-surface-container-low border border-surface-container space-y-3">
              <Compass className="w-10 h-10 text-outline mx-auto" />
              <h3 className="font-bold text-base text-on-surface">No squads found</h3>
              <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                Be the first to create a team for an upcoming competition!
              </p>
              <Button
                size="sm"
                onClick={handleOpenCreate}
                className="rounded-xl bg-primary text-on-primary text-xs"
              >
                Create Squad
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredPosts.map((team) => {
                const isAuthor = user?.id && team.author_id === user.id;
                const canModify = isDeveloper || isAuthor;
                const canDelete =
                  isDeveloper || isFaculty || isGeneralPresident || isAuthor;

                const postRequests = joinRequests[team.id] || [];
                const userRequest = user
                  ? postRequests.find((r) => r.applicant_id === user.id)
                  : null;
                const messages = postMessages[team.id] || [];

                const realCount = getRealMemberCount(team);
                const isFull =
                  team.slots_capacity !== null && realCount >= team.slots_capacity;
                const pendingReqCount = postRequests.filter(
                  (r) => r.status === 'pending' || r.status === 'waitlist'
                ).length;
                const myInvite = postRequests.find(
                  (r) => r.applicant_id === user?.id && r.status === 'invited'
                );

                return (
                  <PostVisibilityTracker
                    key={team.id}
                    postId={team.id}
                    recordView={recordTeamView}
                    className="h-full"
                  >
                  <div
                    className="h-full group bg-surface-container-lowest rounded-2xl border border-surface-container p-5 hover:border-outline-variant transition-all hover:shadow-md flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      {/* Top Badges */}
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-secondary/10 text-secondary">
                          {team.event}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <PostViewBadge
                            targetType="team"
                            targetId={team.id}
                            targetTitle={team.project_name}
                            stat={teamViewStats[team.id]}
                          />
                          {/* Real Count ratio: Clickable to view team members */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              recordTeamView(team.id);
                              setViewingMembersPost(team);
                            }}
                            className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                            title="Click to view team members list"
                          >
                            <Users className="w-3.5 h-3.5 text-secondary shrink-0" />
                            <span>
                              {realCount}
                              {team.slots_capacity !== null && `/${team.slots_capacity}`}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Project Title */}
                      <h3 className="font-bold text-base text-primary font-sans leading-tight">
                        {team.project_name}
                      </h3>

                      {/* Description */}
                      <p className="text-xs text-on-surface-variant font-sans line-clamp-3">
                        {team.description}
                      </p>

                      {/* Seeking Skills Chips */}
                      <div className="space-y-1.5 pt-1">
                        <span className="font-mono text-[10px] text-on-surface-variant font-bold uppercase block">
                          Seeking:
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {(team.looking_for || []).map((skill) => (
                            <span
                              key={skill}
                              className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Area */}
                    <div className="pt-3 border-t border-surface-container space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <div className="space-y-0.5">
                          <span className="text-[10px] text-on-surface-variant font-mono block">
                            Squad Lead
                          </span>
                          <span className="font-semibold text-primary">{team.author_name}</span>
                          <span className="text-[10px] text-secondary font-mono block">
                            {team.author_role || 'Squad Organizer'}{' '}
                            {team.author_section && `• Sec-${team.author_section}`}
                          </span>
                        </div>

                        {/* Join / Waitlist Action Button */}
                        {!isAuthor && !myInvite && (
                          <Button
                            size="sm"
                            disabled={
                              userRequest?.status === 'pending' ||
                              userRequest?.status === 'accepted'
                            }
                            onClick={() => handleRequestJoin(team)}
                            className={`rounded-xl text-xs font-semibold ${
                              userRequest?.status === 'accepted'
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : userRequest?.status === 'waitlist'
                                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                : isFull
                                ? 'bg-secondary hover:bg-secondary/90 text-on-secondary'
                                : 'bg-primary text-on-primary hover:bg-primary/90'
                            }`}
                          >
                            {userRequest?.status === 'accepted' ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                <span>Member</span>
                              </>
                            ) : userRequest?.status === 'waitlist' ? (
                              <>
                                <Clock className="w-3.5 h-3.5 mr-1" />
                                <span>Waitlist</span>
                              </>
                            ) : userRequest?.status === 'pending' ? (
                              <>
                                <Clock className="w-3.5 h-3.5 mr-1" />
                                <span>Pending</span>
                              </>
                            ) : isFull ? (
                              <>
                                <Clock className="w-3.5 h-3.5 mr-1" />
                                <span>Join Waitlist</span>
                              </>
                            ) : (
                              <>
                                <UserPlus className="w-3.5 h-3.5 mr-1" />
                                <span>Join Squad</span>
                              </>
                            )}
                          </Button>
                        )}

                        {/* Invited button state */}
                        {!isAuthor && myInvite && (
                          <button
                            type="button"
                            onClick={() => handleOpenDiscussion(team)}
                            className="py-1 px-2.5 rounded-xl bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold text-xs flex items-center gap-1"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Invited</span>
                          </button>
                        )}

                        {/* Author Manage Requests */}
                        {(isAuthor || isDeveloper) && (
                          <button
                            type="button"
                            onClick={() => {
                              setManagingPost(team);
                              setIsManageRequestsOpen(true);
                            }}
                            className="py-1 px-2.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold flex items-center gap-1 transition-colors"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>Requests</span>
                            {pendingReqCount > 0 && (
                              <span className="w-4 h-4 rounded-full bg-primary text-on-primary text-[10px] flex items-center justify-center font-bold">
                                {pendingReqCount}
                              </span>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Bottom Footer Toolbar */}
                      <div className="flex items-center justify-between pt-1">
                        {/* Dedicated Discussion Page Button */}
                        <button
                          type="button"
                          onClick={() => {
                            recordTeamView(team.id);
                            handleOpenDiscussion(team);
                          }}
                          className="py-1.5 px-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-primary flex items-center gap-1.5 transition-all"
                          title="Open dedicated discussion page"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-secondary" />
                          <span>Chat</span>
                          <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-primary/10 text-primary font-medium">
                            {messages.length}
                          </span>
                        </button>

                        <div className="flex items-center gap-1">
                          {/* Edit button */}
                          {canModify && (
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(team)}
                              className="p-1.5 rounded-lg text-on-surface-variant hover:text-blue-600 hover:bg-surface-container transition-colors"
                              title="Modify Squad Listing"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Delete button */}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeletingPost(team);
                                setIsDeleteOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-on-surface-variant hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              title="Delete Squad"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Report button (Hidden for Developer, Faculty, and Authorities with Report Access) */}
                          {!isAuthor && canReport && (
                            <button
                              type="button"
                              onClick={() =>
                                setReportingTarget({
                                  open: true,
                                  type: 'team_finder_post',
                                  id: team.id,
                                  title: team.project_name,
                                  issuer: team.author_name,
                                })
                              }
                              className="p-1.5 rounded-lg text-on-surface-variant hover:text-rose-600 hover:bg-surface-container transition-colors"
                              title="Report Squad"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  </PostVisibilityTracker>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SHARED MODALS (Rendered at top-level so they work everywhere!) */}
      {/* ===================================================================== */}

      {/* 1. CREATE SQUAD MODAL */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Compass className="w-5 h-5 text-primary" />
              <span>Create Team / Squad</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Post your project vision and recruit campus teammates.
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Project Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={formProjectName}
                onChange={(e) => setFormProjectName(e.target.value)}
                placeholder="e.g. AI Crop Disease Predictor"
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Target Competition / Event <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={formEvent}
                onChange={(e) => setFormEvent(e.target.value)}
                placeholder="e.g. Smart India Hackathon 2026"
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Squad Pitch &amp; Description <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Describe your project goal, vision, and timeline..."
                className="rounded-xl border-outline-variant text-xs min-h-[80px]"
                required
              />
            </div>

            {/* TAGS-LIKE SKILLS INPUT (Requirement 9) */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-on-surface">
                Seeking Roles &amp; Skillsets <span className="text-rose-500">*</span>
              </Label>

              {/* Tag Badges Container */}
              <div className="flex flex-wrap gap-1.5 min-h-[36px] p-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus-within:border-primary">
                {formSkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-primary/10 text-primary"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="text-rose-500 hover:text-rose-700 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  value={customSkillInput}
                  onChange={(e) => setCustomSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddSkill(customSkillInput);
                    }
                  }}
                  placeholder={formSkills.length === 0 ? 'Type skill and press Enter...' : '+ Add skill...'}
                  className="flex-1 min-w-[120px] bg-transparent text-xs outline-none text-on-surface placeholder:text-outline"
                />
              </div>

              {/* Prefilled Popular Skills Picker */}
              <div className="space-y-1">
                <span className="text-[10px] text-on-surface-variant font-medium block">
                  Suggested Skill Tags (click to add):
                </span>
                <div className="flex flex-wrap gap-1">
                  {POPULAR_SKILLS.filter((s) => !formSkills.includes(s))
                    .slice(0, 10)
                    .map((skill) => (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => handleAddSkill(skill)}
                        className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors"
                      >
                        <Plus className="w-2.5 h-2.5 text-secondary" />
                        <span>{skill}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            {/* OPTIONAL YOUR ROLE FIELD (Requirement 3) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">Your Role in Squad</Label>
                <span className="text-[10px] text-on-surface-variant font-normal">Optional</span>
              </div>
              <Input
                value={formAuthorRole}
                onChange={(e) => setFormAuthorRole(e.target.value)}
                placeholder="e.g. Squad Organizer, Full Stack Dev (default: Squad Organizer)"
                className="rounded-xl border-outline-variant text-xs"
              />
            </div>

            {/* CURRENT MEMBERS COUNT CHECKBOX & TEAM SELECTOR (Requirement 2) */}
            <div className="space-y-3 p-3.5 rounded-2xl bg-surface-container-low border border-surface-container">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-xs font-semibold text-on-surface block">
                    Existing Team Members
                  </Label>
                  <p className="text-[11px] text-on-surface-variant font-normal">
                    Check if you already have confirmed teammates
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Checkbox
                    id="create-has-members"
                    checked={formHasExistingMembers}
                    onCheckedChange={(val) => setFormHasExistingMembers(Boolean(val))}
                  />
                  <label
                    htmlFor="create-has-members"
                    className="text-xs font-medium text-on-surface cursor-pointer select-none"
                  >
                    Include members
                  </label>
                </div>
              </div>

              {formHasExistingMembers && (
                <div className="space-y-3 pt-2 border-t border-surface-container">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold text-on-surface">
                        Current Members Count (including yourself)
                      </Label>
                      <span className="font-mono text-xs font-bold text-primary">
                        {formCurrentMembersCount} members
                      </span>
                    </div>
                    <Input
                      type="number"
                      min={2}
                      max={20}
                      value={formCurrentMembersCount}
                      onChange={(e) => setFormCurrentMembersCount(parseInt(e.target.value, 10) || 2)}
                      className="rounded-xl border-outline-variant text-xs h-9"
                    />
                  </div>

                  {/* Multi-Select Student Search */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Label className="text-xs font-semibold text-on-surface">
                          Select Team Members
                        </Label>
                        <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-surface-container-high text-on-surface-variant font-medium">
                          {formSelectedMembers.length} / {formCurrentMembersCount - 1}
                        </span>
                      </div>
                      {formSelectedMembers.length === formCurrentMembersCount - 1 ? (
                        <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Count matched
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-600 font-semibold">
                          Need {formCurrentMembersCount - 1 - formSelectedMembers.length} more
                        </span>
                      )}
                    </div>

                    {/* Selected Members Chips */}
                    {formSelectedMembers.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pb-1">
                        {formSelectedMembers.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary/10 text-primary"
                          >
                            <span>{m.full_name}</span>
                            {m.section && <span className="font-mono text-[10px]">(Sec-{m.section})</span>}
                            <button
                              type="button"
                              onClick={() => toggleSelectMember(m)}
                              className="hover:text-rose-600"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Search Input for Students */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-outline" />
                      <Input
                        value={memberSearchQuery}
                        onChange={(e) => setMemberSearchQuery(e.target.value)}
                        placeholder="Search student by name or roll number..."
                        className="pl-8 text-xs h-9 rounded-xl bg-surface-container-lowest"
                      />
                    </div>

                    {/* Candidate Profiles List */}
                    <div className="max-h-36 overflow-y-auto rounded-xl border border-surface-container bg-surface-container-lowest divide-y divide-surface-container">
                      {filteredCandidateProfiles.length === 0 ? (
                        <p className="text-[11px] text-on-surface-variant text-center py-2.5 italic">
                          No matching students found
                        </p>
                      ) : (
                        filteredCandidateProfiles.map((candidate) => {
                          const isSelected = formSelectedMembers.some((m) => m.id === candidate.id);
                          return (
                            <div
                              key={candidate.id}
                              onClick={() => toggleSelectMember(candidate)}
                              className={`p-2 flex items-center justify-between text-xs cursor-pointer hover:bg-surface-container-low transition-colors ${
                                isSelected ? 'bg-primary/5 font-semibold text-primary' : 'text-on-surface'
                              }`}
                            >
                              <div className="space-y-0.5">
                                <span className="block">{candidate.full_name}</span>
                                <span className="font-mono text-[10px] text-on-surface-variant block">
                                  {candidate.roll_no || 'No Roll #'} {candidate.section && `• Sec-${candidate.section}`}
                                </span>
                              </div>
                              <Checkbox checked={isSelected} />
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* CAPACITY SLOTS */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Slots / Capacity Limit{' '}
                <span className="text-[10px] text-secondary font-normal">(unfilled = unlimited)</span>
              </Label>
              <Input
                type="number"
                min={2}
                value={formSlotsCapacity}
                onChange={(e) => setFormSlotsCapacity(e.target.value)}
                placeholder="e.g. 4 (Leave blank if open squad)"
                className="rounded-xl border-outline-variant text-xs"
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  modalLoading ||
                  (formHasExistingMembers &&
                    formSelectedMembers.length !== formCurrentMembersCount - 1)
                }
                className="rounded-xl bg-primary text-on-primary"
              >
                {modalLoading && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
                <span>Publish Squad</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 2. EDIT SQUAD MODAL (Requirement 5: now works from inside discussion page!) */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-blue-600" />
              <span>Modify Squad Listing</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Update project details, skills, and squad settings.
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Project Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={formProjectName}
                onChange={(e) => setFormProjectName(e.target.value)}
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Target Competition / Event <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={formEvent}
                onChange={(e) => setFormEvent(e.target.value)}
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Squad Pitch &amp; Description <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                className="rounded-xl border-outline-variant text-xs min-h-[80px]"
                required
              />
            </div>

            {/* TAGS-LIKE SKILLS INPUT */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-on-surface">
                Seeking Roles &amp; Skillsets <span className="text-rose-500">*</span>
              </Label>

              <div className="flex flex-wrap gap-1.5 min-h-[36px] p-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus-within:border-primary">
                {formSkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-primary/10 text-primary"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      className="text-rose-500 hover:text-rose-700 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  value={customSkillInput}
                  onChange={(e) => setCustomSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddSkill(customSkillInput);
                    }
                  }}
                  placeholder={formSkills.length === 0 ? 'Type skill and press Enter...' : '+ Add skill...'}
                  className="flex-1 min-w-[120px] bg-transparent text-xs outline-none text-on-surface placeholder:text-outline"
                />
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-on-surface-variant font-medium block">
                  Suggested Skill Tags (click to add):
                </span>
                <div className="flex flex-wrap gap-1">
                  {POPULAR_SKILLS.filter((s) => !formSkills.includes(s))
                    .slice(0, 10)
                    .map((skill) => (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => handleAddSkill(skill)}
                        className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors"
                      >
                        <Plus className="w-2.5 h-2.5 text-secondary" />
                        <span>{skill}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            {/* OPTIONAL YOUR ROLE FIELD */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">Your Role in Squad</Label>
                <span className="text-[10px] text-on-surface-variant font-normal">Optional</span>
              </div>
              <Input
                value={formAuthorRole}
                onChange={(e) => setFormAuthorRole(e.target.value)}
                placeholder="e.g. Squad Organizer, Full Stack Dev"
                className="rounded-xl border-outline-variant text-xs"
              />
            </div>

            {/* EXISTING MEMBERS MANAGEMENT */}
            <div className="space-y-3 p-3.5 rounded-2xl bg-surface-container-low border border-surface-container">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-xs font-semibold text-on-surface block">
                    Existing Team Members
                  </Label>
                  <p className="text-[11px] text-on-surface-variant font-normal">
                    Check if you already have confirmed teammates
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Checkbox
                    id="edit-has-members"
                    checked={formHasExistingMembers}
                    onCheckedChange={(val) => setFormHasExistingMembers(Boolean(val))}
                  />
                  <label
                    htmlFor="edit-has-members"
                    className="text-xs font-medium text-on-surface cursor-pointer select-none"
                  >
                    Include members
                  </label>
                </div>
              </div>

              {formHasExistingMembers && (
                <div className="space-y-3 pt-2 border-t border-surface-container">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold text-on-surface">
                        Current Members Count (including yourself)
                      </Label>
                      <span className="font-mono text-xs font-bold text-primary">
                        {formCurrentMembersCount} members
                      </span>
                    </div>
                    <Input
                      type="number"
                      min={2}
                      max={20}
                      value={formCurrentMembersCount}
                      onChange={(e) => setFormCurrentMembersCount(parseInt(e.target.value, 10) || 2)}
                      className="rounded-xl border-outline-variant text-xs h-9"
                    />
                  </div>

                  {/* Multi-Select Student Search */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Label className="text-xs font-semibold text-on-surface">
                          Select Team Members
                        </Label>
                        <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-surface-container-high text-on-surface-variant font-medium">
                          {formSelectedMembers.length} / {formCurrentMembersCount - 1}
                        </span>
                      </div>
                      {formSelectedMembers.length === formCurrentMembersCount - 1 ? (
                        <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Count matched
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-600 font-semibold">
                          Need {formCurrentMembersCount - 1 - formSelectedMembers.length} more
                        </span>
                      )}
                    </div>

                    {/* Selected Members Chips */}
                    {formSelectedMembers.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pb-1">
                        {formSelectedMembers.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary/10 text-primary"
                          >
                            <span>{m.full_name}</span>
                            {m.section && <span className="font-mono text-[10px]">(Sec-{m.section})</span>}
                            <button
                              type="button"
                              onClick={() => toggleSelectMember(m)}
                              className="hover:text-rose-600"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Search Input for Students */}
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-outline" />
                      <Input
                        value={memberSearchQuery}
                        onChange={(e) => setMemberSearchQuery(e.target.value)}
                        placeholder="Search student by name or roll number..."
                        className="pl-8 text-xs h-9 rounded-xl bg-surface-container-lowest"
                      />
                    </div>

                    {/* Candidate Profiles List */}
                    <div className="max-h-36 overflow-y-auto rounded-xl border border-surface-container bg-surface-container-lowest divide-y divide-surface-container">
                      {filteredCandidateProfiles.length === 0 ? (
                        <p className="text-[11px] text-on-surface-variant text-center py-2.5 italic">
                          No matching students found
                        </p>
                      ) : (
                        filteredCandidateProfiles.map((candidate) => {
                          const isSelected = formSelectedMembers.some((m) => m.id === candidate.id);
                          return (
                            <div
                              key={candidate.id}
                              onClick={() => toggleSelectMember(candidate)}
                              className={`p-2 flex items-center justify-between text-xs cursor-pointer hover:bg-surface-container-low transition-colors ${
                                isSelected ? 'bg-primary/5 font-semibold text-primary' : 'text-on-surface'
                              }`}
                            >
                              <div className="space-y-0.5">
                                <span className="block">{candidate.full_name}</span>
                                <span className="font-mono text-[10px] text-on-surface-variant block">
                                  {candidate.roll_no || 'No Roll #'} {candidate.section && `• Sec-${candidate.section}`}
                                </span>
                              </div>
                              <Checkbox checked={isSelected} />
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Slots / Capacity Limit{' '}
                <span className="text-[10px] text-secondary font-normal">(unfilled = unlimited)</span>
              </Label>
              <Input
                type="number"
                min={2}
                value={formSlotsCapacity}
                onChange={(e) => setFormSlotsCapacity(e.target.value)}
                className="rounded-xl border-outline-variant text-xs"
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  modalLoading ||
                  (formHasExistingMembers &&
                    formSelectedMembers.length !== formCurrentMembersCount - 1)
                }
                className="rounded-xl bg-primary text-on-primary"
              >
                {modalLoading && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
                <span>Save Changes</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 3. MANAGE SQUAD JOIN REQUESTS MODAL */}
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

          {managingPost && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-xl bg-surface-container-low flex items-center justify-between text-xs">
                <span className="font-semibold text-on-surface">Active Members:</span>
                <span className="font-mono font-bold text-primary">
                  {getRealMemberCount(managingPost)}
                  {managingPost.slots_capacity !== null && `/${managingPost.slots_capacity}`}
                </span>
              </div>

              {(joinRequests[managingPost.id] || []).length === 0 ? (
                <p className="text-xs text-on-surface-variant text-center py-6 italic">
                  No applicants have requested to join this squad yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(joinRequests[managingPost.id] || []).map((req) => (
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
                          {req.status === 'invited' && (
                            <span className="px-2 py-0.2 rounded-full text-[10px] bg-blue-100 text-blue-800 font-semibold">
                              Invited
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

      {/* 4. DEVELOPER DELETE MESSAGE CHOICE MODAL (Requirement 8) */}
      <Dialog open={isDevDeleteModalOpen} onOpenChange={setIsDevDeleteModalOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>Developer Message Deletion</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              How would you like to delete this discussion message?
            </DialogDescription>
          </DialogHeader>

          {developerDeleteMsg && (
            <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-1 text-xs my-2">
              <span className="font-semibold text-primary block">
                {developerDeleteMsg.sender_name}:
              </span>
              <p className="text-on-surface italic">&ldquo;{developerDeleteMsg.message}&rdquo;</p>
            </div>
          )}

          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Option 1: Anonymous Delete */}
              <button
                type="button"
                onClick={handleDeveloperAnonymousDelete}
                className="p-3.5 rounded-xl border border-outline-variant hover:border-primary bg-surface-container-lowest hover:bg-primary/5 transition-all text-left space-y-1 flex flex-col justify-between"
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-primary">
                  <EyeOff className="w-4 h-4 text-secondary" />
                  <span>Delete Anonymously</span>
                </div>
                <p className="text-[11px] text-on-surface-variant font-normal leading-tight">
                  Hard deletes from database. No placeholder will appear in the thread.
                </p>
              </button>

              {/* Option 2: Public Delete */}
              <button
                type="button"
                onClick={handleDeveloperPublicDelete}
                className="p-3.5 rounded-xl border border-outline-variant hover:border-rose-500 bg-surface-container-lowest hover:bg-rose-500/5 transition-all text-left space-y-1 flex flex-col justify-between"
              >
                <div className="flex items-center gap-1.5 font-bold text-xs text-rose-600">
                  <AlertCircle className="w-4 h-4" />
                  <span>Delete Publicly</span>
                </div>
                <p className="text-[11px] text-on-surface-variant font-normal leading-tight">
                  Shows &ldquo;This message was deleted by the developer&rdquo; tombstone.
                </p>
              </button>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setIsDevDeleteModalOpen(false);
                setDeveloperDeleteMsg(null);
              }}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. SINGLE SQUAD DELETE MODAL */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Squad Listing"
        confirmLabel="Delete Squad"
        isLoading={modalLoading}
        description={
          deletingPost ? (
            <div className="space-y-2">
              <p>Are you sure you want to delete this squad listing?</p>
              <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container space-y-1">
                <p className="font-bold text-sm text-on-surface">{deletingPost.project_name}</p>
                <p className="text-xs text-on-surface-variant font-mono">{deletingPost.event}</p>
              </div>
            </div>
          ) : (
            'Are you sure you want to delete this squad listing?'
          )
        }
      />

      {/* 6. DEVELOPER BULK DELETE ALL MODAL */}
      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Developer: Delete All Squads"
        confirmLabel="Delete Everything"
        isLoading={modalLoading}
        description="Warning: This action permanently deletes ALL squad finder listings across campus. This developer action cannot be undone."
      />

      {/* 7. REPORT ISSUE MODAL */}
      <ReportIssueDialog
        open={reportingTarget.open}
        onOpenChange={(open) => setReportingTarget((prev) => ({ ...prev, open }))}
        targetType={reportingTarget.type}
        targetId={reportingTarget.id}
        targetTitle={reportingTarget.title}
        targetIssuer={reportingTarget.issuer}
        onSubmitSuccess={(msg) => toast.success(msg)}
      />

      {/* 8. SQUAD MEMBERS LIST MODAL */}
      <Dialog open={!!viewingMembersPost} onOpenChange={(open) => !open && setViewingMembersPost(null)}>
        <DialogContent className="max-w-md w-full bg-surface-container-lowest border border-outline-variant/60 rounded-3xl p-6 shadow-2xl space-y-4">
          <DialogHeader className="pb-3 border-b border-surface-container">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-base font-bold font-sans text-on-surface truncate">
                  {viewingMembersPost?.project_name} Squad
                </DialogTitle>
                <DialogDescription className="text-xs text-on-surface-variant font-sans truncate">
                  {viewingMembersPost?.event} •{' '}
                  <span className="font-mono font-semibold text-primary">
                    {viewingMembersPost ? getRealMemberCount(viewingMembersPost) : 0}
                    {viewingMembersPost?.slots_capacity !== null && `/${viewingMembersPost?.slots_capacity}`} members
                  </span>
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-2">
            {/* Squad Lead / Organizer */}
            {viewingMembersPost && (
              <div className="flex items-center justify-between p-3 rounded-2xl bg-surface-container-low border border-surface-container">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-xs shrink-0 font-sans">
                    {getInitials(viewingMembersPost.author_name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-on-surface truncate">
                        {viewingMembersPost.author_name}
                      </span>
                      {viewingMembersPost.author_section && (
                        <span className="font-mono text-[10px] text-on-surface-variant">
                          Sec-{viewingMembersPost.author_section}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-primary font-medium block truncate">
                      {viewingMembersPost.author_role || 'Squad Organizer'}
                    </span>
                  </div>
                </div>
                <span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold shrink-0 ml-2">
                  Lead
                </span>
              </div>
            )}

            {/* Other Accepted Squad Members */}
            {viewingMembersPost &&
              viewingMembersPost.members
                .filter(
                  (m) =>
                    m.id !== viewingMembersPost.author_id &&
                    (m.status === 'accepted' || !m.status)
                )
                .map((member, idx) => (
                  <div
                    key={member.id || idx}
                    className="flex items-center justify-between p-3 rounded-2xl bg-surface-container-lowest border border-outline-variant/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-secondary/15 text-secondary flex items-center justify-center font-bold text-xs shrink-0 font-sans">
                        {getInitials(member.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-on-surface truncate">
                            {member.name}
                          </span>
                          {member.section && (
                            <span className="font-mono text-[10px] text-on-surface-variant">
                              Sec-{member.section}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-on-surface-variant block truncate">
                          {member.role || 'Squad Member'}
                          {member.roll_no ? ` • ${member.roll_no}` : ''}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-semibold border border-emerald-200 dark:border-emerald-800 shrink-0 ml-2">
                      Active
                    </span>
                  </div>
                ))}

            {viewingMembersPost &&
              viewingMembersPost.members.filter(
                (m) =>
                  m.id !== viewingMembersPost.author_id &&
                  (m.status === 'accepted' || !m.status)
              ).length === 0 && (
                <div className="p-6 text-center rounded-2xl bg-surface-container-low border border-surface-container space-y-1">
                  <p className="text-xs font-medium text-on-surface">No additional members yet</p>
                  <p className="text-[11px] text-on-surface-variant">
                    Pending join requests will appear here once accepted by the squad organizer.
                  </p>
                </div>
              )}
          </div>

          <DialogFooter className="pt-2 border-t border-surface-container">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setViewingMembersPost(null)}
              className="w-full text-xs text-on-surface-variant hover:bg-surface-container rounded-xl"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
