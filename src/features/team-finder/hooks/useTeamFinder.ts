'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { usePostViews } from '@/hooks/usePostViews';
import { createClient } from '@/lib/supabase/client';
import { registerCacheReset } from '@/lib/cacheRegistry';
import { logClientAction } from '@/lib/auditLogger';
import { getErrorMessage, isValidUuid } from '@/lib/utils';
import { dispatchTargetedPushNotification } from '@/app/actions/notifications';
import { extractDistinctOptions } from '@/lib/filterUtils';
import type { Json } from '@/types/database.types';
import {
  type TeamSortOption,
  type TeamMember,
  type TeamPost,
  type JoinRequest,
  type PostMessage,
  type ProfileSummary,
  type TeamReportingTarget,
  toTeamPost,
  toJoinRequest,
  toPostMessage,
  parseTeamMembers,
  getRealMemberCount,
} from '../types';

let teamPostsMemoryCache: TeamPost[] | null = null;
let teamAuxiliaryMemoryCache: {
  clubPresidentMap: Record<string, string>;
  allProfiles: ProfileSummary[];
  profileMap: Record<string, ProfileSummary>;
} | null = null;

export function clearTeamMemoryCache() {
  teamPostsMemoryCache = null;
  teamAuxiliaryMemoryCache = null;
}

registerCacheReset(clearTeamMemoryCache);

function serializeTeamMembers(members: TeamMember[]): Json {
  return members.map((m) => ({
    ...(m.id !== undefined ? { id: m.id } : {}),
    name: m.name,
    ...(m.roll_no !== undefined ? { roll_no: m.roll_no } : {}),
    ...(m.section !== undefined ? { section: m.section } : {}),
    ...(m.role !== undefined ? { role: m.role } : {}),
    ...(m.status !== undefined ? { status: m.status } : {}),
  }));
}

export function useTeamFinder() {
  const { user } = useAuth();
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  // Role & Profile Lookups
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

  // Core Data State
  const [posts, setPosts] = useState<TeamPost[]>(() => teamPostsMemoryCache || []);
  const [joinRequests, setJoinRequests] = useState<Record<string, JoinRequest[]>>({});
  const [postMessages, setPostMessages] = useState<Record<string, PostMessage[]>>({});

  // Dedicated Discussion Workspace State
  const [activeDiscussionPost, setActiveDiscussionPost] = useState<TeamPost | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [discussionMessageInput, setDiscussionMessageInput] = useState('');
  const [isSendingDiscussionMessage, setIsSendingDiscussionMessage] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Message Editing & Deletion State
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageText, setEditingMessageText] = useState('');
  const [isSavingMessageEdit, setIsSavingMessageEdit] = useState(false);

  // Developer Delete Choice Modal
  const [developerDeleteMsg, setDeveloperDeleteMsg] = useState<PostMessage | null>(null);
  const [isDevDeleteModalOpen, setIsDevDeleteModalOpen] = useState(false);

  // UI & Filters
  const [isLoading, setIsLoading] = useState(() => !teamPostsMemoryCache);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<TeamSortOption>('newest');
  const [eventFilter, setEventFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState('all');
  const [skillFilter, setSkillFilter] = useState('all');
  const [authorSectionFilter, setAuthorSectionFilter] = useState('all');

  // Modals State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<TeamPost | null>(null);

  const [deletingPost, setDeletingPost] = useState<TeamPost | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);

  // Manage Requests Modal
  const [managingPost, setManagingPost] = useState<TeamPost | null>(null);
  const [isManageRequestsOpen, setIsManageRequestsOpen] = useState(false);

  // Reporting Modal
  const [reportingTarget, setReportingTarget] = useState<TeamReportingTarget | null>(null);

  // Modal Form Loading & Error
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [viewingMembersPost, setViewingMembersPost] = useState<TeamPost | null>(null);

  // Form Field State (Shared between Create & Edit)
  const [formProjectName, setFormProjectName] = useState('');
  const [formEvent, setFormEvent] = useState('');
  const [formSourceType, setFormSourceType] = useState<'event' | 'opportunity' | null>(null);
  const [formSourceId, setFormSourceId] = useState<string | null>(null);
  const [formDescription, setFormDescription] = useState('');
  const [formSkills, setFormSkills] = useState<string[]>([]);
  const [customSkillInput, setCustomSkillInput] = useState('');
  const [formAuthorRole, setFormAuthorRole] = useState('');
  const [formHasExistingMembers, setFormHasExistingMembers] = useState(false);
  const [formCurrentMembersCount, setFormCurrentMembersCount] = useState<number>(2);
  const [formSelectedMembers, setFormSelectedMembers] = useState<ProfileSummary[]>([]);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [formSlotsCapacity, setFormSlotsCapacity] = useState('');

  const isDeveloper = user?.system_role === 'developer';
  const isFaculty = user?.system_role === 'faculty';
  const isAdminModerator = isDeveloper || isFaculty || isGeneralPresident;

  const showToast = useCallback((message: string) => {
    toast(message);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('create') !== '1') return;

    const eventParam = params.get('event')?.trim() || '';
    const rawType = params.get('sourceType');
    const sourceType: 'event' | 'opportunity' | null =
      rawType === 'event' || rawType === 'opportunity' ? rawType : null;
    const sourceId = params.get('sourceId')?.trim() || null;

    setEditingPost(null);
    setFormProjectName('');
    setFormEvent(eventParam);
    setFormSourceType(sourceType);
    setFormSourceId(sourceId);
    setFormDescription('');
    setFormSkills([]);
    setCustomSkillInput('');
    setFormAuthorRole('');
    setFormHasExistingMembers(false);
    setFormCurrentMembersCount(2);
    setFormSelectedMembers([]);
    setMemberSearchQuery('');
    setFormSlotsCapacity('');
    setModalError(null);
    setIsCreateOpen(true);

    router.replace('/teams', { scroll: false });
  }, [router]);

  // -----------------------------------------------------------------------
  // FETCH PROFILES & CLUBS
  // -----------------------------------------------------------------------
  const loadAuxiliaryData = useCallback(async () => {
    try {
      const [clubsRes, profilesRes] = await Promise.all([
        supabase.from('clubs').select('id, name, tag, slug, president_id'),
        supabase
          .from('public_profile_directory')
          .select('id, full_name, roll_no, section, system_role'),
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
          const isGenPres = clubsRes.data.some(
            (c) =>
              c.president_id === user.id &&
              (c.tag?.toLowerCase() === 'general' || c.slug === 'general-council')
          );
          setIsGeneralPresident(isGenPres);
        } else {
          setIsGeneralPresident(false);
        }
      }

      if (profilesRes.data) {
        const list: ProfileSummary[] = [];
        for (const row of profilesRes.data) {
          if (!row.id || !row.full_name) continue;
          list.push({
            id: row.id,
            full_name: row.full_name,
            roll_no: row.roll_no,
            section: row.section,
            system_role: row.system_role || 'student',
          });
        }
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
  }, [supabase, user]);

  useEffect(() => {
    void loadAuxiliaryData();
  }, [loadAuxiliaryData]);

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
        const typedData: TeamPost[] = data.map(toTeamPost);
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
        reqRes.data.forEach((r) => {
          const parsed = toJoinRequest(r);
          if (!parsed.post_id) return;
          if (!groupedReq[parsed.post_id]) groupedReq[parsed.post_id] = [];
          groupedReq[parsed.post_id].push(parsed);
        });
        setJoinRequests(groupedReq);
      }

      if (msgRes.data) {
        const groupedMsg: Record<string, PostMessage[]> = {};
        msgRes.data.forEach((m) => {
          const parsed = toPostMessage(m);
          if (!parsed.post_id) return;
          if (!groupedMsg[parsed.post_id]) groupedMsg[parsed.post_id] = [];
          groupedMsg[parsed.post_id].push(parsed);
        });
        setPostMessages(groupedMsg);
      }
    } catch (err) {
      console.error('Failed to fetch requests/messages:', err);
    }
  }, [supabase]);

  useEffect(() => {
    fetchPosts();
    fetchRequestsAndMessages();

    let postsTimer: ReturnType<typeof setTimeout> | null = null;
    let activityTimer: ReturnType<typeof setTimeout> | null = null;
    let auxiliaryTimer: ReturnType<typeof setTimeout> | null = null;

    const schedulePostsRefresh = () => {
      if (postsTimer) clearTimeout(postsTimer);
      postsTimer = setTimeout(() => {
        fetchPosts();
      }, 300);
    };

    const scheduleActivityRefresh = () => {
      if (activityTimer) clearTimeout(activityTimer);
      activityTimer = setTimeout(() => {
        fetchRequestsAndMessages();
      }, 300);
    };

    const scheduleAuxiliaryRefresh = () => {
      if (auxiliaryTimer) clearTimeout(auxiliaryTimer);
      auxiliaryTimer = setTimeout(() => {
        teamAuxiliaryMemoryCache = null;
        void loadAuxiliaryData();
      }, 350);
    };

    const channel = supabase
      .channel('realtime:team_finder_hub')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_finder_posts' },
        schedulePostsRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_post_members' },
        schedulePostsRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_join_requests' },
        scheduleActivityRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_post_messages' },
        scheduleActivityRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        scheduleAuxiliaryRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'clubs' },
        scheduleAuxiliaryRefresh
      )
      .subscribe();

    return () => {
      if (postsTimer) clearTimeout(postsTimer);
      if (activityTimer) clearTimeout(activityTimer);
      if (auxiliaryTimer) clearTimeout(auxiliaryTimer);
      supabase.removeChannel(channel);
    };
  }, [supabase, fetchPosts, fetchRequestsAndMessages, loadAuxiliaryData]);

  // Deep linking (#discussion-<postId>, #msg-<msgId>) & reset-team-finder event
  useEffect(() => {
    if (typeof window === 'undefined' || posts.length === 0) return;

    const handleHash = () => {
      const hash = window.location.hash;
      if (!hash) return;

      if (hash.startsWith('#discussion-')) {
        const raw = hash.slice('#discussion-'.length);
        const ampIdx = raw.indexOf('&msg=');
        const postId = (ampIdx >= 0 ? raw.slice(0, ampIdx) : raw).split('&')[0].trim();
        const msgId = ampIdx >= 0 ? raw.slice(ampIdx + '&msg='.length).split('&')[0].trim() : null;
        const found = posts.find((p) => p.id === postId);
        if (found) {
          setActiveDiscussionPost(found);
          if (msgId) setHighlightedMessageId(msgId);
        }
      } else if (hash.startsWith('#msg-')) {
        const msgId = hash.replace('#msg-', '').trim();
        for (const [postId, msgs] of Object.entries(postMessages)) {
          if (msgs.some((m) => m.id === msgId)) {
            const foundPost = posts.find((p) => p.id === postId);
            if (foundPost) {
              setActiveDiscussionPost(foundPost);
              setHighlightedMessageId(msgId);
              break;
            }
          }
        }
      }
    };

    handleHash();

    const handleReset = () => {
      setActiveDiscussionPost(null);
      setHighlightedMessageId(null);
      setDiscussionMessageInput('');
    };

    window.addEventListener('hashchange', handleHash);
    window.addEventListener('reset-team-finder', handleReset);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('reset-team-finder', handleReset);
    };
  }, [posts, postMessages]);

  // Scroll to highlighted message or end of chat
  useEffect(() => {
    if (highlightedMessageId && activeDiscussionPost) {
      const el = document.getElementById(`msg-${highlightedMessageId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const clearTimer = setTimeout(() => {
        setHighlightedMessageId(null);
      }, 3000);
      return () => {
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
  // SENDER ROLE & SECTION FORMATTER
  // -----------------------------------------------------------------------
  const getSenderMeta = useCallback(
    (senderId: string, currentPostAuthorId: string | null) => {
      const profile = profileMap[senderId];
      const presidentClubTag = clubPresidentMap[senderId];

      let roleBadge: string | null = null;
      let showSection = true;

      if (profile?.system_role === 'faculty') {
        roleBadge = 'Faculty';
        showSection = false;
      } else if (presidentClubTag) {
        roleBadge = `President, ${presidentClubTag}`;
      } else if (profile?.system_role === 'developer') {
        roleBadge = 'Developer';
      } else if (senderId === currentPostAuthorId) {
        roleBadge = 'Squad Organizer';
      } else {
        roleBadge = null;
      }

      const sectionText = showSection && profile?.section ? `Sec-${profile.section}` : null;
      const displayName = profile?.full_name || 'Campus Student';

      return { roleBadge, sectionText, displayName };
    },
    [profileMap, clubPresidentMap]
  );

  // -----------------------------------------------------------------------
  // DISCUSSION MESSAGE ACTIONS
  // -----------------------------------------------------------------------
  const handleSendDiscussionMessage = async () => {
    const text = discussionMessageInput.trim();
    if (!text || !activeDiscussionPost || !user) return;

    setIsSendingDiscussionMessage(true);
    try {
      const senderMeta = getSenderMeta(user.id, activeDiscussionPost.author_id);
      const { data, error } = await supabase
        .from('team_post_messages')
        .insert({
          post_id: activeDiscussionPost.id,
          sender_id: user.id,
          sender_name: user.full_name || 'Campus Student',
          sender_role: senderMeta.roleBadge || 'Student',
          message: text,
        })
        .select('*')
        .single();

      if (error) throw error;

      if (data) {
        const parsed = toPostMessage(data);
        setPostMessages((prev) => ({
          ...prev,
          [activeDiscussionPost.id]: [...(prev[activeDiscussionPost.id] || []), parsed],
        }));

        const memberIds = Array.from(
          new Set([
            ...(activeDiscussionPost.author_id ? [activeDiscussionPost.author_id] : []),
            ...(activeDiscussionPost.members || [])
              .filter((m) => m.status !== 'invited' && m.status !== 'rejected')
              .map((m) => m.id)
              .filter((id): id is string => Boolean(id)),
          ])
        ).filter((id) => id !== user.id && isValidUuid(id));

        if (memberIds.length > 0) {
          void dispatchTargetedPushNotification({
            category: 'teams',
            recipientUserIds: memberIds,
            title: `Squad Chat: ${activeDiscussionPost.project_name}`,
            body: `${user.full_name || 'Teammate'}: ${text.slice(0, 120)}`,
            url: '/teams',
            tag: `team-chat-${activeDiscussionPost.id}`,
          });
        }
      }
      setDiscussionMessageInput('');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to send message.'));
    } finally {
      setIsSendingDiscussionMessage(false);
    }
  };

  const handleStartEditMessage = (msg: PostMessage) => {
    setEditingMessageId(msg.id);
    setEditingMessageText(msg.message);
  };

  const handleCancelEditMessage = () => {
    setEditingMessageId(null);
    setEditingMessageText('');
  };

  const handleSaveMessageEdit = async (msg: PostMessage) => {
    const trimmed = editingMessageText.trim();
    if (!trimmed) return;
    if (trimmed === msg.message) {
      handleCancelEditMessage();
      return;
    }

    setIsSavingMessageEdit(true);
    try {
      const { data: updatedMsg, error } = await supabase
        .from('team_post_messages')
        .update({ message: trimmed, is_edited: true })
        .eq('id', msg.id)
        .select('id');

      if (error) throw error;
      if (!updatedMsg || updatedMsg.length === 0) {
        throw new Error('Message could not be updated or permission was denied.');
      }

      setPostMessages((prev) => ({
        ...prev,
        [msg.post_id]: (prev[msg.post_id] || []).map((m) =>
          m.id === msg.id ? { ...m, message: trimmed, is_edited: true } : m
        ),
      }));
      handleCancelEditMessage();
      showToast('Message updated.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to edit message.'));
    } finally {
      setIsSavingMessageEdit(false);
    }
  };

  const handleDeleteMessage = async (msg: PostMessage) => {
    if (!user) return;
    if (isDeveloper) {
      setDeveloperDeleteMsg(msg);
      setIsDevDeleteModalOpen(true);
      return;
    }

    if (isFaculty) {
      try {
        const { data: moderatedMsg, error } = await supabase
          .from('team_post_messages')
          .update({
            is_deleted: true,
            deleted_by_name: user.full_name || 'Faculty Moderator',
            deleted_by_role: 'faculty',
          })
          .eq('id', msg.id)
          .select('id');

        if (error) throw error;
        if (!moderatedMsg || moderatedMsg.length === 0) {
          throw new Error('Message could not be removed or permission was denied.');
        }

        setPostMessages((prev) => ({
          ...prev,
          [msg.post_id]: (prev[msg.post_id] || []).map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  is_deleted: true,
                  deleted_by_name: user.full_name || 'Faculty Moderator',
                  deleted_by_role: 'faculty',
                }
              : m
          ),
        }));
        showToast('Message removed by Faculty moderation.');
      } catch (err: unknown) {
        showToast(getErrorMessage(err, 'Failed to remove message.'));
      }
      return;
    }

    try {
      const { data: deletedMsg, error } = await supabase
        .from('team_post_messages')
        .delete()
        .eq('id', msg.id)
        .select('id');
      if (error) throw error;
      if (!deletedMsg || deletedMsg.length === 0) {
        throw new Error('Message could not be deleted or permission was denied.');
      }

      setPostMessages((prev) => ({
        ...prev,
        [msg.post_id]: (prev[msg.post_id] || []).filter((m) => m.id !== msg.id),
      }));
      showToast('Message deleted.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to delete message.'));
    }
  };

  const handleDeveloperAnonymousDelete = async () => {
    if (!developerDeleteMsg) return;
    const target = developerDeleteMsg;
    try {
      const { data: purgedMsg, error } = await supabase
        .from('team_post_messages')
        .delete()
        .eq('id', target.id)
        .select('id');
      if (error) throw error;
      if (!purgedMsg || purgedMsg.length === 0) {
        throw new Error('Message could not be purged or permission was denied.');
      }

      setPostMessages((prev) => ({
        ...prev,
        [target.post_id]: (prev[target.post_id] || []).filter((m) => m.id !== target.id),
      }));
      setIsDevDeleteModalOpen(false);
      setDeveloperDeleteMsg(null);
      showToast('Message purged anonymously.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to anonymously delete message.'));
    }
  };

  const handleDeveloperPublicDelete = async () => {
    if (!developerDeleteMsg || !user) return;
    const target = developerDeleteMsg;
    try {
      const { data: devDeletedMsg, error } = await supabase
        .from('team_post_messages')
        .update({
          is_deleted: true,
          deleted_by_name: user.full_name || 'System Developer',
          deleted_by_role: 'developer',
        })
        .eq('id', target.id)
        .select('id');

      if (error) throw error;
      if (!devDeletedMsg || devDeletedMsg.length === 0) {
        throw new Error('Message could not be removed or permission was denied.');
      }

      setPostMessages((prev) => ({
        ...prev,
        [target.post_id]: (prev[target.post_id] || []).map((m) =>
          m.id === target.id
            ? {
                ...m,
                is_deleted: true,
                deleted_by_name: user.full_name || 'System Developer',
                deleted_by_role: 'developer',
              }
            : m
        ),
      }));
      setIsDevDeleteModalOpen(false);
      setDeveloperDeleteMsg(null);
      showToast('Message marked as deleted by the developer.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to publicly delete message.'));
    }
  };

  // -----------------------------------------------------------------------
  // JOIN REQUESTS & INVITATION ACTIONS
  // -----------------------------------------------------------------------
  const handleRequestJoin = async (post: TeamPost) => {
    if (!user) {
      showToast('Please log in to send a join request.');
      return;
    }

    const existingReq = (joinRequests[post.id] || []).find((r) => r.applicant_id === user.id);
    if (existingReq) {
      showToast(`Your request status is already ${existingReq.status}.`);
      return;
    }

    try {
      const { data, error } = await supabase.rpc('request_team_join', {
        p_post_id: post.id,
      });

      if (error) throw error;

      if (data) {
        const parsed = toJoinRequest(data);
        setJoinRequests((prev) => ({
          ...prev,
          [post.id]: [...(prev[post.id] || []), parsed],
        }));
      }

      await logClientAction(supabase, {
        actionType: 'squad.request_join',
        category: 'club',
        description: `Requested to join squad "${post.project_name}"`,
        metadata: { post_id: post.id, project_name: post.project_name },
      });

      showToast(`Join request sent to ${post.author_name}!`);
      if (post.author_id && isValidUuid(post.author_id)) {
        void dispatchTargetedPushNotification({
          category: 'teams',
          recipientUserIds: [post.author_id],
          title: `Squad Join Request: ${post.project_name}`,
          body: `${user.full_name || 'A student'} requested to join your team.`,
          url: '/teams',
          tag: `team-join-${post.id}-${user.id}`,
        });
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to send join request.'));
    }
  };

  const applyPostMembershipUpdate = useCallback(
    (postId: string, updatedMembers: TeamMember[], nextCount: number) => {
      setPosts((prev) => {
        const next = prev.map((p) =>
          p.id === postId
            ? { ...p, members: updatedMembers, current_members: nextCount }
            : p
        );
        teamPostsMemoryCache = next;
        return next;
      });
      setManagingPost((prev) =>
        prev && prev.id === postId
          ? { ...prev, members: updatedMembers, current_members: nextCount }
          : prev
      );
      setActiveDiscussionPost((prev) =>
        prev && prev.id === postId
          ? { ...prev, members: updatedMembers, current_members: nextCount }
          : prev
      );
      setViewingMembersPost((prev) =>
        prev && prev.id === postId
          ? { ...prev, members: updatedMembers, current_members: nextCount }
          : prev
      );
    },
    []
  );

  const handleAcceptRequest = async (post: TeamPost, req: JoinRequest) => {
    try {
      const { data, error } = await supabase.rpc('accept_team_join_request', {
        p_request_id: req.id,
      });
      if (error) throw error;

      const payload = (data && typeof data === 'object' && !Array.isArray(data)
        ? data
        : {}) as { members?: Json; current_members?: number };
      const updatedMembers = parseTeamMembers(payload.members ?? null);
      const nextCount =
        typeof payload.current_members === 'number'
          ? payload.current_members
          : Math.max(1, updatedMembers.filter((m) => m.status !== 'invited' && m.status !== 'rejected').length);

      setJoinRequests((prev) => ({
        ...prev,
        [post.id]: (prev[post.id] || []).map((r) =>
          r.id === req.id ? { ...r, status: 'accepted' } : r
        ),
      }));

      applyPostMembershipUpdate(post.id, updatedMembers, nextCount);

      await logClientAction(supabase, {
        actionType: 'squad.request_accept',
        category: 'club',
        description: `Accepted ${req.applicant_name} into squad "${post.project_name}"`,
        metadata: { post_id: post.id, request_id: req.id, applicant_id: req.applicant_id },
      });

      showToast(`${req.applicant_name} accepted into the squad!`);
      if (req.applicant_id && isValidUuid(req.applicant_id)) {
        void dispatchTargetedPushNotification({
          category: 'teams',
          recipientUserIds: [req.applicant_id],
          title: 'Squad Request Accepted',
          body: `You were accepted into "${post.project_name}".`,
          url: '/teams',
          tag: `team-accept-${post.id}`,
        });
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to accept join request.'));
    }
  };

  const handleRejectRequest = async (req: JoinRequest) => {
    try {
      const { error } = await supabase.rpc('reject_team_join_request', {
        p_request_id: req.id,
      });
      if (error) throw error;

      setJoinRequests((prev) => ({
        ...prev,
        [req.post_id]: (prev[req.post_id] || []).map((r) =>
          r.id === req.id ? { ...r, status: 'rejected' } : r
        ),
      }));

      await logClientAction(supabase, {
        actionType: 'squad.request_reject',
        category: 'club',
        description: `Rejected join request from ${req.applicant_name}`,
        metadata: { post_id: req.post_id, request_id: req.id, applicant_id: req.applicant_id },
      });

      showToast(`Declined request from ${req.applicant_name}.`);
      if (req.applicant_id && isValidUuid(req.applicant_id)) {
        const postTitle =
          posts.find((p) => p.id === req.post_id)?.project_name || 'the squad';
        void dispatchTargetedPushNotification({
          category: 'teams',
          recipientUserIds: [req.applicant_id],
          title: 'Squad Request Update',
          body: `Your request to join "${postTitle}" was declined.`,
          url: '/teams',
          tag: `team-reject-${req.post_id}`,
        });
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to reject request.'));
    }
  };

  const handleAcceptInvitation = async (post: TeamPost) => {
    if (!user) return;
    try {
      const { data, error } = await supabase.rpc('respond_to_team_invitation', {
        p_post_id: post.id,
        p_accept: true,
      });
      if (error) throw error;

      const payload = (data && typeof data === 'object' && !Array.isArray(data)
        ? data
        : {}) as { members?: Json; current_members?: number };
      const updatedMembers = parseTeamMembers(payload.members ?? null);
      const nextCount =
        typeof payload.current_members === 'number'
          ? payload.current_members
          : Math.max(1, updatedMembers.filter((m) => m.status !== 'invited' && m.status !== 'rejected').length);

      applyPostMembershipUpdate(post.id, updatedMembers, nextCount);
      setJoinRequests((prev) => ({
        ...prev,
        [post.id]: (prev[post.id] || []).map((r) =>
          r.applicant_id === user.id && r.status === 'invited' ? { ...r, status: 'accepted' } : r
        ),
      }));
      showToast(`Joined "${post.project_name}"!`);
      if (post.author_id && isValidUuid(post.author_id)) {
        void dispatchTargetedPushNotification({
          category: 'teams',
          recipientUserIds: [post.author_id],
          title: 'Squad Invitation Accepted',
          body: `${user.full_name || 'A teammate'} joined "${post.project_name}".`,
          url: '/teams',
          tag: `team-invite-accept-${post.id}`,
        });
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to accept invitation.'));
    }
  };

  const handleDeclineInvitation = async (post: TeamPost) => {
    if (!user) return;
    try {
      const { data, error } = await supabase.rpc('respond_to_team_invitation', {
        p_post_id: post.id,
        p_accept: false,
      });
      if (error) throw error;

      const payload = (data && typeof data === 'object' && !Array.isArray(data)
        ? data
        : {}) as { members?: Json; current_members?: number };
      const updatedMembers = parseTeamMembers(payload.members ?? null);
      const nextCount =
        typeof payload.current_members === 'number'
          ? payload.current_members
          : Math.max(1, updatedMembers.filter((m) => m.status !== 'invited' && m.status !== 'rejected').length);

      applyPostMembershipUpdate(post.id, updatedMembers, nextCount);
      setJoinRequests((prev) => ({
        ...prev,
        [post.id]: (prev[post.id] || []).map((r) =>
          r.applicant_id === user.id && r.status === 'invited' ? { ...r, status: 'rejected' } : r
        ),
      }));
      showToast('Invitation declined.');
      if (post.author_id && isValidUuid(post.author_id)) {
        void dispatchTargetedPushNotification({
          category: 'teams',
          recipientUserIds: [post.author_id],
          title: 'Squad Invitation Declined',
          body: `${user.full_name || 'A peer'} declined your invite to "${post.project_name}".`,
          url: '/teams',
          tag: `team-invite-decline-${post.id}`,
        });
      }
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to decline invitation.'));
    }
  };

  const handleLeaveSquad = async (post: TeamPost) => {
    if (!user) return;
    try {
      const { data, error } = await supabase.rpc('leave_team_squad', {
        p_post_id: post.id,
      });
      if (error) throw error;

      const payload = (data && typeof data === 'object' && !Array.isArray(data)
        ? data
        : {}) as { members?: Json; current_members?: number };
      const updatedMembers = parseTeamMembers(payload.members ?? null);
      const nextCount =
        typeof payload.current_members === 'number'
          ? payload.current_members
          : Math.max(1, updatedMembers.filter((m) => m.status !== 'invited' && m.status !== 'rejected').length);

      applyPostMembershipUpdate(post.id, updatedMembers, nextCount);
      setJoinRequests((prev) => ({
        ...prev,
        [post.id]: (prev[post.id] || []).map((r) =>
          r.applicant_id === user.id && r.status === 'accepted' ? { ...r, status: 'withdrawn' } : r
        ),
      }));

      await logClientAction(supabase, {
        actionType: 'squad.leave',
        category: 'club',
        description: `Left squad "${post.project_name}"`,
        metadata: { post_id: post.id },
      });

      showToast(`You left "${post.project_name}".`);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to leave squad.'));
    }
  };

  // -----------------------------------------------------------------------
  // FORM HELPERS & CRUD MUTATIONS
  // -----------------------------------------------------------------------
  const handleAddSkill = (skill: string) => {
    const clean = skill.trim();
    if (!clean) return;
    if (!formSkills.includes(clean)) {
      setFormSkills((prev) => [...prev, clean]);
    }
    setCustomSkillInput('');
  };

  const handleRemoveSkill = (skill: string) => {
    setFormSkills((prev) => prev.filter((s) => s !== skill));
  };

  const toggleSelectMember = (profile: ProfileSummary) => {
    setFormSelectedMembers((prev) => {
      const exists = prev.some((m) => m.id === profile.id);
      if (exists) {
        return prev.filter((m) => m.id !== profile.id);
      }
      const maxAllowed = Math.max(1, formCurrentMembersCount - 1);
      if (prev.length >= maxAllowed) {
        return [...prev.slice(0, maxAllowed - 1), profile];
      }
      return [...prev, profile];
    });
  };

  const filteredCandidateProfiles = useMemo(() => {
    const q = memberSearchQuery.toLowerCase().trim();
    return allProfiles
      .filter((p) => p.id !== user?.id)
      .filter(
        (p) =>
          !q ||
          p.full_name.toLowerCase().includes(q) ||
          (p.roll_no && p.roll_no.toLowerCase().includes(q)) ||
          (p.section && p.section.toLowerCase().includes(q))
      )
      .slice(0, 20);
  }, [allProfiles, memberSearchQuery, user?.id]);

  const handleOpenCreate = () => {
    setEditingPost(null);
    setFormProjectName('');
    setFormEvent('');
    setFormSourceType(null);
    setFormSourceId(null);
    setFormDescription('');
    setFormSkills([]);
    setCustomSkillInput('');
    setFormAuthorRole('');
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
    setFormSourceType(post.source_type ?? null);
    setFormSourceId(post.source_id ?? null);
    setFormDescription(post.description);
    setFormSkills(post.looking_for || []);
    setCustomSkillInput('');
    setFormAuthorRole(post.author_role || '');
    setFormSlotsCapacity(post.slots_capacity !== null ? String(post.slots_capacity) : '');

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

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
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

      const membersPayload = [authorMember, ...invitedMembers];

      const { data, error } = await supabase
        .from('team_finder_posts')
        .insert({
          author_id: user?.id || null,
          author_name: user?.full_name || 'Campus Student',
          author_section: user?.section || null,
          author_role: formAuthorRole.trim() || 'Squad Organizer',
          project_name: formProjectName.trim(),
          event: formEvent.trim(),
          source_type: formSourceType,
          source_id: formSourceId,
          description: formDescription.trim(),
          looking_for: formSkills,
          current_members: 1,
          slots_capacity: capNum,
          members: serializeTeamMembers(membersPayload),
        })
        .select('*')
        .single();

      if (error) throw error;

      if (data) {
        const created = toTeamPost(data);
        setPosts((prev) => {
          const next = [created, ...prev];
          teamPostsMemoryCache = next;
          return next;
        });

        const inviteeIds = invitedMembers
          .map((m) => m.id)
          .filter((id): id is string => Boolean(id) && isValidUuid(id));
        if (inviteeIds.length > 0) {
          void dispatchTargetedPushNotification({
            category: 'teams',
            recipientUserIds: inviteeIds,
            title: `Squad Invitation: ${formProjectName.trim()}`,
            body: `${user?.full_name || 'A peer'} invited you to join their team.`,
            url: '/teams',
            tag: `team-invite-${data.id}`,
          });
        }
      }

      await logClientAction(supabase, {
        actionType: 'squad.create',
        category: 'club',
        description: `Created squad post "${formProjectName.trim()}"`,
        metadata: { project_name: formProjectName.trim(), event: formEvent.trim() },
      });

      setIsCreateOpen(false);
      showToast(`Squad "${formProjectName}" published!`);
    } catch (err: unknown) {
      setModalError(getErrorMessage(err, 'Failed to publish squad post.'));
    } finally {
      setModalLoading(false);
    }
  };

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
      const existingById = new Map<string, TeamMember>();
      (editingPost.members || []).forEach((m) => {
        if (m.id) existingById.set(m.id, m);
      });

      const existingLead = editingPost.author_id
        ? existingById.get(editingPost.author_id)
        : undefined;

      const leadMember: TeamMember = {
        id: editingPost.author_id || undefined,
        name: editingPost.author_name,
        roll_no: existingLead?.roll_no || (editingPost.author_id === user?.id ? user?.roll_no || undefined : undefined),
        section: editingPost.author_section || undefined,
        role: formAuthorRole.trim() || 'Squad Organizer',
        status: 'accepted',
      };

      const preservedMembers = (editingPost.members || []).filter(
        (m) => m.id && m.id !== editingPost.author_id
      );
      const preservedIds = new Set(preservedMembers.map((m) => m.id));

      const newlyInvited: TeamMember[] = formHasExistingMembers
        ? formSelectedMembers
            .filter((m) => !preservedIds.has(m.id) && m.id !== editingPost.author_id)
            .map((m) => ({
              id: m.id,
              name: m.full_name,
              roll_no: m.roll_no || undefined,
              section: m.section || undefined,
              role: 'Team Member',
              status: 'invited' as const,
            }))
        : [];

      const membersPayload = [leadMember, ...preservedMembers, ...newlyInvited];
      const acceptedCount = Math.max(
        1,
        membersPayload.filter((m) => m.status !== 'invited' && m.status !== 'rejected').length
      );

      if (capNum !== null && capNum < acceptedCount) {
        setModalError(
          `Capacity cannot be lower than the ${acceptedCount} currently accepted squad member(s).`
        );
        setModalLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from('team_finder_posts')
        .update({
          project_name: formProjectName.trim(),
          event: formEvent.trim(),
          source_type: formSourceType,
          source_id: formSourceId,
          description: formDescription.trim(),
          looking_for: formSkills,
          author_role: formAuthorRole.trim() || 'Squad Organizer',
          slots_capacity: capNum,
          members: serializeTeamMembers(membersPayload),
        })
        .eq('id', editingPost.id)
        .select('*');

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Squad could not be updated or permission was denied.');
      }

      const updated = toTeamPost(data[0]);
      setPosts((prev) => {
        const next = prev.map((p) => (p.id === updated.id ? updated : p));
        teamPostsMemoryCache = next;
        return next;
      });
      setActiveDiscussionPost((prev) => (prev && prev.id === updated.id ? updated : prev));

      await logClientAction(supabase, {
        actionType: 'squad.update',
        category: 'club',
        description: `Updated squad post "${formProjectName.trim()}"`,
        metadata: { post_id: editingPost.id, project_name: formProjectName.trim() },
      });

      setIsEditOpen(false);
      setEditingPost(null);
      showToast(`Squad "${formProjectName}" updated.`);
    } catch (err: unknown) {
      setModalError(getErrorMessage(err, 'Failed to update squad post.'));
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPost) return;
    setModalLoading(true);
    try {
      const { data: deletedPost, error } = await supabase
        .from('team_finder_posts')
        .delete()
        .eq('id', deletingPost.id)
        .select('id');
      if (error) throw error;
      if (!deletedPost || deletedPost.length === 0) {
        throw new Error('Squad post could not be deleted or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'squad.delete',
        category: 'club',
        description: `Deleted squad post "${deletingPost.project_name}"`,
        metadata: { post_id: deletingPost.id, project_name: deletingPost.project_name },
      });

      setPosts((prev) => {
        const next = prev.filter((p) => p.id !== deletingPost.id);
        teamPostsMemoryCache = next;
        return next;
      });
      if (activeDiscussionPost?.id === deletingPost.id) {
        handleCloseDiscussion();
      }
      showToast(`Squad post "${deletingPost.project_name}" deleted.`);
      setIsDeleteOpen(false);
      setDeletingPost(null);
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to delete squad post.'));
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    if (posts.length === 0) {
      setIsDeleteAllOpen(false);
      return;
    }
    setModalLoading(true);
    try {
      const ids = posts.map((p) => p.id);
      const { data: deletedAll, error } = await supabase
        .from('team_finder_posts')
        .delete()
        .in('id', ids)
        .select('id');
      if (error) throw error;
      if (!deletedAll || deletedAll.length === 0) {
        throw new Error('Squad listings could not be deleted or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'squad.delete',
        category: 'club',
        description: `Bulk deleted ${ids.length} squad posts`,
        metadata: { count: ids.length },
      });

      teamPostsMemoryCache = [];
      setPosts([]);
      handleCloseDiscussion();
      setIsDeleteAllOpen(false);
      showToast('All squad posts deleted.');
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Failed to delete all squad listings.'));
    } finally {
      setModalLoading(false);
    }
  };

  // Enrich cached/snapshot post & request author/member metadata with live profiles
  const livePosts = useMemo(() => {
    if (Object.keys(profileMap).length === 0) return posts;
    return posts.map((post) => {
      const authorProfile = post.author_id ? profileMap[post.author_id] : undefined;
      const enrichedMembers = (post.members || []).map((member) => {
        const mp = member.id ? profileMap[member.id] : undefined;
        if (!mp) return member;
        return {
          ...member,
          name: mp.full_name,
          roll_no: mp.roll_no ?? member.roll_no,
          section: mp.section ?? member.section,
        };
      });
      return {
        ...post,
        author_name: authorProfile?.full_name || post.author_name,
        author_section: authorProfile ? authorProfile.section : post.author_section,
        members: enrichedMembers,
      };
    });
  }, [posts, profileMap]);

  const liveJoinRequests = useMemo(() => {
    if (Object.keys(profileMap).length === 0) return joinRequests;
    const enriched: Record<string, JoinRequest[]> = {};
    for (const [postId, reqs] of Object.entries(joinRequests)) {
      enriched[postId] = reqs.map((req) => {
        const rp = req.applicant_id ? profileMap[req.applicant_id] : undefined;
        if (!rp) return req;
        return {
          ...req,
          applicant_name: rp.full_name || req.applicant_name,
          applicant_section: rp.section ?? req.applicant_section,
          applicant_roll_no: rp.roll_no ?? req.applicant_roll_no,
        };
      });
    }
    return enriched;
  }, [joinRequests, profileMap]);

  const liveActiveDiscussionPost = useMemo(
    () =>
      activeDiscussionPost
        ? livePosts.find((p) => p.id === activeDiscussionPost.id) || activeDiscussionPost
        : null,
    [livePosts, activeDiscussionPost]
  );

  const liveManagingPost = useMemo(
    () =>
      managingPost ? livePosts.find((p) => p.id === managingPost.id) || managingPost : null,
    [livePosts, managingPost]
  );

  const liveViewingMembersPost = useMemo(
    () =>
      viewingMembersPost
        ? livePosts.find((p) => p.id === viewingMembersPost.id) || viewingMembersPost
        : null,
    [livePosts, viewingMembersPost]
  );

  const { statsById: postViewStats, recordView: recordPostView } = usePostViews(
    'team',
    useMemo(() => livePosts.map((p) => p.id), [livePosts])
  );

  const eventOptions = useMemo(
    () =>
      extractDistinctOptions(livePosts.map((p) => p.event)).map((ev) => ({
        value: ev,
        label: ev,
      })),
    [livePosts]
  );

  const skillOptions = useMemo(
    () =>
      extractDistinctOptions(livePosts.flatMap((p) => p.looking_for || [])).map((skill) => ({
        value: skill,
        label: skill,
      })),
    [livePosts]
  );

  const authorSectionOptions = useMemo(
    () =>
      extractDistinctOptions(
        livePosts.map((p) => p.author_section),
        { uppercase: true }
      ).map((sec) => ({
        value: sec,
        label: `Section ${sec}`,
      })),
    [livePosts]
  );

  const availabilityOptions = useMemo(() => {
    const hasOpen = livePosts.some((p) => {
      const cap = p.slots_capacity ?? 999;
      return cap - getRealMemberCount(p) > 0;
    });
    const hasFull = livePosts.some((p) => {
      const cap = p.slots_capacity ?? 999;
      return cap - getRealMemberCount(p) <= 0;
    });
    const opts: Array<{ value: string; label: string }> = [];
    if (hasOpen) opts.push({ value: 'open', label: 'Open Spots' });
    if (hasFull) opts.push({ value: 'full', label: 'Full Squads' });
    return opts;
  }, [livePosts]);

  // Search & Sort
  const filteredPosts = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    const matched = livePosts.filter((p) => {
      if (q) {
        const matchesQuery =
          p.project_name.toLowerCase().includes(q) ||
          p.event.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.author_name.toLowerCase().includes(q) ||
          (p.looking_for || []).some((s) => s.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      if (eventFilter !== 'all' && p.event !== eventFilter) return false;
      if (
        skillFilter !== 'all' &&
        !(p.looking_for || []).some((s) => s.toLowerCase() === skillFilter.toLowerCase())
      ) {
        return false;
      }
      if (
        authorSectionFilter !== 'all' &&
        (p.author_section || '').trim().toUpperCase() !== authorSectionFilter
      ) {
        return false;
      }
      if (availabilityFilter !== 'all') {
        const isFull = (p.slots_capacity ?? 999) - getRealMemberCount(p) <= 0;
        if (availabilityFilter === 'full' && !isFull) return false;
        if (availabilityFilter === 'open' && isFull) return false;
      }

      return true;
    });

    return [...matched].sort((a, b) => {
      if (sortOption === 'oldest') {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortOption === 'name-asc') {
        return a.project_name.localeCompare(b.project_name);
      }
      if (sortOption === 'slots-desc') {
        const capA = a.slots_capacity ?? 999;
        const capB = b.slots_capacity ?? 999;
        const openA = capA - getRealMemberCount(a);
        const openB = capB - getRealMemberCount(b);
        return openB - openA;
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [
    livePosts,
    searchTerm,
    eventFilter,
    skillFilter,
    authorSectionFilter,
    availabilityFilter,
    sortOption,
  ]);

  return {
    user,
    isDeveloper,
    isFaculty,
    isAdminModerator,
    posts: livePosts,
    filteredPosts,
    postViewStats,
    recordPostView,
    joinRequests: liveJoinRequests,
    postMessages,
    activeDiscussionPost: liveActiveDiscussionPost,
    highlightedMessageId,
    discussionMessageInput,
    setDiscussionMessageInput,
    isSendingDiscussionMessage,
    messagesEndRef,
    editingMessageId,
    editingMessageText,
    setEditingMessageText,
    isSavingMessageEdit,
    developerDeleteMsg,
    isDevDeleteModalOpen,
    setIsDevDeleteModalOpen,
    setDeveloperDeleteMsg,
    isLoading,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    eventFilter,
    setEventFilter,
    eventOptions,
    availabilityFilter,
    setAvailabilityFilter,
    availabilityOptions,
    skillFilter,
    setSkillFilter,
    skillOptions,
    authorSectionFilter,
    setAuthorSectionFilter,
    authorSectionOptions,
    isCreateOpen,
    setIsCreateOpen,
    isEditOpen,
    setIsEditOpen,
    editingPost,
    deletingPost,
    setDeletingPost,
    isDeleteOpen,
    setIsDeleteOpen,
    isDeleteAllOpen,
    setIsDeleteAllOpen,
    managingPost: liveManagingPost,
    setManagingPost,
    isManageRequestsOpen,
    setIsManageRequestsOpen,
    reportingTarget,
    setReportingTarget,
    modalLoading,
    modalError,
    viewingMembersPost: liveViewingMembersPost,
    setViewingMembersPost,
    formProjectName,
    setFormProjectName,
    formEvent,
    setFormEvent,
    formSourceType,
    formSourceId,
    clearFormSource: () => {
      setFormSourceType(null);
      setFormSourceId(null);
    },
    formDescription,
    setFormDescription,
    formSkills,
    customSkillInput,
    setCustomSkillInput,
    formAuthorRole,
    setFormAuthorRole,
    formHasExistingMembers,
    setFormHasExistingMembers,
    formCurrentMembersCount,
    setFormCurrentMembersCount,
    formSelectedMembers,
    memberSearchQuery,
    setMemberSearchQuery,
    formSlotsCapacity,
    setFormSlotsCapacity,
    filteredCandidateProfiles,
    getSenderMeta,
    handleOpenDiscussion,
    handleCloseDiscussion,
    handleSendDiscussionMessage,
    handleStartEditMessage,
    handleCancelEditMessage,
    handleSaveMessageEdit,
    handleDeleteMessage,
    handleDeveloperAnonymousDelete,
    handleDeveloperPublicDelete,
    handleRequestJoin,
    handleAcceptRequest,
    handleRejectRequest,
    handleAcceptInvitation,
    handleDeclineInvitation,
    handleLeaveSquad,
    handleAddSkill,
    handleRemoveSkill,
    toggleSelectMember,
    handleOpenCreate,
    handleOpenEdit,
    handleSaveCreate,
    handleSaveEdit,
    handleConfirmDelete,
    handleConfirmDeleteAll,
  };
}
