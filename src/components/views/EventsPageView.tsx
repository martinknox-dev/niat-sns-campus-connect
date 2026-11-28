'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarDays,
  Search,
  Plus,
  MoreVertical,
  Edit3,
  Trash2,
  Bookmark,
  BookmarkCheck,
  Flag,
  Clock,
  MapPin,
  Users,
  User,
  Eye,
  Loader2,
  AlertCircle,
  X,
  Ticket,
  UserCheck,
  CheckCircle2,
} from 'lucide-react';
import { EventAttendanceModal } from '@/components/modals/EventAttendanceModal';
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
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { eventSchema } from '@/lib/validations';
import { EventsGridSkeleton } from '@/components/skeletons/CampusSkeletons';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import { usePostViews } from '@/hooks/usePostViews';
import { formatEventDateTime, parseDateToPicker, isEventEnded } from '@/lib/dateUtils';
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown';
import { toast } from 'sonner';
import type { EventPass, StudentProfile } from '@/types';

export type EventSortOption = 'soonest' | 'latest' | 'title-asc' | 'capacity-desc';

const EVENT_SORT_OPTIONS: SortOption<EventSortOption>[] = [
  { value: 'soonest', label: 'Date: Soonest First' },
  { value: 'latest', label: 'Date: Latest First' },
  { value: 'title-asc', label: 'Title: A–Z' },
  { value: 'capacity-desc', label: 'Capacity: Highest' },
];

export const PRESET_VENUES = ['M-202', 'M-207', 'M-208'] as const;

export const SUGGESTED_EVENT_TAGS = [
  'Workshop',
  'Hackathon',
  'Seminar',
  'Webinar',
  'Cultural',
  'Sports',
  'GenAI',
  'Robotics',
  'Coding',
  'Tech',
] as const;

interface ClubOption {
  id: string;
  name: string;
  tag: string | null;
}

interface EventsPageViewProps {
  student: StudentProfile;
  events: EventPass[];
  onAddEvent?: (event: EventPass) => void;
  onEditEvent?: (event: EventPass) => void;
  onDeleteEvent?: (eventId: string) => void;
  onClearAllEvents?: () => void;
  onToggleSaveEvent?: (eventId: string) => void;
  onViewPass?: (pass: EventPass) => void;
  onRegisterEvent?: (eventId: string) => Promise<{ success: boolean; passCode?: string; message?: string }>;
  onCancelRegistration?: (eventId: string) => Promise<boolean>;
  isLoading?: boolean;
}

export function EventsPageView({
  student,
  events,
  onAddEvent,
  onEditEvent,
  onDeleteEvent,
  onClearAllEvents,
  onToggleSaveEvent,
  onViewPass,
  onRegisterEvent,
  onCancelRegistration,
  isLoading = false,
}: EventsPageViewProps) {
  const { user, isDeveloper, isFaculty, isPresident, isVicePresident, memberships, canAccessReports, hasPermission } = useAuth();
  const [supabase] = useState(() => createClient());
  const eventIds = useMemo(() => events.map((e) => e.id), [events]);
  const { statsById: eventViewStats, recordView: recordEventView } = usePostViews(
    'event',
    eventIds
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategories, setFilterCategories] = useState<string[]>([]);
  const [availableClubs, setAvailableClubs] = useState<ClubOption[]>([]);
  const [statusTab, setStatusTab] = useState<'upcoming' | 'ended'>('upcoming');
  const [sortOption, setSortOption] = useState<EventSortOption>('soonest');

  // Attendance & Registration states
  const [attendanceEvent, setAttendanceEvent] = useState<EventPass | null>(null);
  const [cancellingEvent, setCancellingEvent] = useState<EventPass | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [registeringEventId, setRegisteringEventId] = useState<string | null>(null);

  // Leadership identification
  const userLedMembership = memberships.find(
    (m) => m.role === 'president' || m.role === 'vice_president'
  );
  const matchedLeaderClub = userLedMembership
    ? availableClubs.find((c) => c.id === userLedMembership.club_id)
    : undefined;
  const canManageEventsPermission = hasPermission('action.events.manage');
  const isClubLocked = !isDeveloper && !isFaculty && (isPresident || isVicePresident);
  const lockedClubName =
    matchedLeaderClub?.name || (userLedMembership as any)?.club?.name || '';
  const canCreateEvent = isDeveloper || canManageEventsPermission;
  const canReport = !canAccessReports && !isDeveloper && !isFaculty;
  const canManageAttendance = isDeveloper || canManageEventsPermission || canAccessReports;

  // Create event modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createClub, setCreateClub] = useState('');
  const [customClubInput, setCustomClubInput] = useState('');
  const [createCategory, setCreateCategory] = useState<string>('General');
  const [createVenueType, setCreateVenueType] = useState<string>('');
  const [customVenueInput, setCustomVenueInput] = useState('');
  const [createTimePicker, setCreateTimePicker] = useState('');
  const [createEndTimePicker, setCreateEndTimePicker] = useState('');
  const [createHasEndTime, setCreateHasEndTime] = useState(false);
  const [createSlotsCapacity, setCreateSlotsCapacity] = useState('');
  const [createEntryType, setCreateEntryType] = useState('');
  const [createParticipationType, setCreateParticipationType] = useState<string>('');
  const [createDescription, setCreateDescription] = useState('');
  const [createTags, setCreateTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Edit event modal state
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventPass | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editClub, setEditClub] = useState('');
  const [editCustomClubInput, setEditCustomClubInput] = useState('');
  const [editCategory, setEditCategory] = useState<string>('General');
  const [editVenueType, setEditVenueType] = useState<string>('');
  const [editCustomVenueInput, setEditCustomVenueInput] = useState('');
  const [editTimePicker, setEditTimePicker] = useState('');
  const [editEndTimePicker, setEditEndTimePicker] = useState('');
  const [editHasEndTime, setEditHasEndTime] = useState(false);
  const [editSlotsCapacity, setEditSlotsCapacity] = useState('');
  const [editEntryType, setEditEntryType] = useState('');
  const [editParticipationType, setEditParticipationType] = useState<string>('');
  const [editDescription, setEditDescription] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editCustomTagInput, setEditCustomTagInput] = useState('');

  // Read More / Details dialog
  const [selectedEventForDetails, setSelectedEventForDetails] = useState<EventPass | null>(null);

  // Delete event confirmation modal state
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState<EventPass | null>(null);

  // Bulk Delete All state (Strictly Developer only)
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [deleteAllLoading, setDeleteAllLoading] = useState(false);

  // Report modal state
  const [reportingEvent, setReportingEvent] = useState<EventPass | null>(null);

  // Tag helpers for Create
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

  // Tag helpers for Edit
  const handleAddEditTag = (tag: string) => {
    const trimmed = tag.trim().replace(/^#/, '');
    if (!trimmed) return;
    if (!editTags.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setEditTags((prev) => [...prev, trimmed]);
    }
    setEditCustomTagInput('');
  };

  const handleRemoveEditTag = (tag: string) => {
    setEditTags((prev) => prev.filter((t) => t !== tag));
  };

  // Load registered clubs to populate tags and dropdowns
  useEffect(() => {
    async function loadClubs() {
      try {
        const { data, error } = await supabase
          .from('clubs')
          .select('id, name, tag')
          .order('name', { ascending: true });
        if (!error && data) {
          setAvailableClubs(data);
        }
      } catch (err) {
        console.error('Failed to load clubs for events:', err);
      }
    }
    loadClubs();
  }, [supabase]);

  // Hash highlight double blink effect on mount/hash changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const triggerHighlight = () => {
      const hash = window.location.hash;
      if (hash && hash.startsWith('#event-')) {
        if (searchTerm) {
          setSearchTerm('');
        }
        setTimeout(() => {
          const el = document.getElementById(hash.slice(1));
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('animate-double-blink');
            setTimeout(() => {
              el.classList.remove('animate-double-blink');
            }, 1800);
          }
        }, 250);
      }
    };

    triggerHighlight();
    window.addEventListener('hashchange', triggerHighlight);
    return () => window.removeEventListener('hashchange', triggerHighlight);
  }, [events.length, searchTerm]);

  // Open Create Dialog with clean state (prefilling ONLY the club if locked to president/VP)
  const handleOpenCreate = () => {
    setCreateTitle('');
    if (isClubLocked && lockedClubName) {
      setCreateClub(lockedClubName);
      const match = availableClubs.find(
        (c) => c.name.toLowerCase() === lockedClubName.toLowerCase()
      );
      setCreateCategory(match?.tag || 'General');
    } else {
      setCreateClub('');
      setCreateCategory('General');
    }
    setCustomClubInput('');
    setCreateVenueType('');
    setCustomVenueInput('');
    setCreateTimePicker('');
    setCreateEndTimePicker('');
    setCreateHasEndTime(false);
    setCreateSlotsCapacity('');
    setCreateEntryType('');
    setCreateParticipationType('');
    setCreateDescription('');
    setCreateTags([]);
    setCustomTagInput('');
    setModalError(null);
    setIsCreateOpen(true);
  };

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();

    const finalClub = isClubLocked
      ? lockedClubName
      : createClub === 'custom'
      ? customClubInput.trim()
      : createClub.trim();

    const finalVenue =
      createVenueType === 'custom' ? customVenueInput.trim() : createVenueType.trim();

    if (!finalClub) {
      setModalError('Please select or specify the organizing club.');
      toast.error('Please select or specify the organizing club.');
      return;
    }

    if (!finalVenue) {
      setModalError('Please select or enter a venue location.');
      toast.error('Please select or enter a venue location.');
      return;
    }

    if (!createTimePicker) {
      setModalError('Please select a start date and time.');
      toast.error('Please select a start date and time.');
      return;
    }

    const startDate = new Date(createTimePicker);
    if (isNaN(startDate.getTime())) {
      setModalError('Invalid start date and time.');
      toast.error('Invalid start date and time.');
      return;
    }

    if (startDate.getTime() < Date.now() - 60000) {
      setModalError('Start date and time cannot be in the past.');
      toast.error('Start date and time cannot be in the past.');
      return;
    }

    if (createHasEndTime) {
      if (!createEndTimePicker) {
        setModalError('Please specify an end date and time, or uncheck "Include End Time".');
        toast.error('Please specify an end date and time.');
        return;
      }
      const endDate = new Date(createEndTimePicker);
      if (isNaN(endDate.getTime())) {
        setModalError('Invalid end date and time.');
        toast.error('Invalid end date and time.');
        return;
      }
      if (endDate.getTime() <= startDate.getTime()) {
        setModalError('End date and time must be after the start time.');
        toast.error('End date and time must be after the start time.');
        return;
      }
    }

    if (!createDescription.trim() || createDescription.trim().length < 10) {
      setModalError('Description is mandatory and must be at least 10 characters long.');
      toast.error('Description must be at least 10 characters long.');
      return;
    }

    const parsedCapacity = createSlotsCapacity.trim()
      ? parseInt(createSlotsCapacity.trim(), 10)
      : null;

    const parseResult = eventSchema.safeParse({
      title: createTitle,
      club: finalClub,
      venue: finalVenue,
      category: createCategory || 'General',
      tags: createTags,
      startTime: createTimePicker,
      endTime: createHasEndTime ? createEndTimePicker : null,
      hasEndTime: createHasEndTime,
      slotsCapacity: isNaN(parsedCapacity as number) ? null : parsedCapacity,
      description: createDescription,
      entryType: createEntryType.trim() || null,
      participationType: createParticipationType || null,
    });

    if (!parseResult.success) {
      const msg = parseResult.error.issues[0].message;
      setModalError(msg);
      toast.error(msg);
      return;
    }

    const capNum = parseResult.data.slotsCapacity ?? null;

    setModalLoading(true);
    setModalError(null);

    try {
      const timeString = formatEventDateTime(
        createTimePicker,
        createEndTimePicker,
        createHasEndTime
      );
      const isWaitlist = capNum !== null && 0 >= capNum;
      let slotsInfo = 'Open Entry';
      if (capNum !== null) {
        slotsInfo = isWaitlist ? 'Waitlist' : `0/${capNum} slots`;
      }

      const newEvent: EventPass = {
        id: `event-${Date.now()}`,
        title: createTitle.trim(),
        club: finalClub,
        venue: finalVenue,
        time: timeString,
        startTime: new Date(createTimePicker).toISOString(),
        endTime:
          createHasEndTime && createEndTimePicker
            ? new Date(createEndTimePicker).toISOString()
            : null,
        hasEndTime: createHasEndTime,
        slotsCapacity: capNum,
        registeredCount: 0,
        isWaitlist,
        slotsInfo,
        entryType: createEntryType.trim() || undefined,
        participationType: createParticipationType || null,
        category: createCategory || 'General',
        tags: createTags,
        actionLabel: 'View',
        description: createDescription.trim(),
        attendeeName: student.fullName,
        attendeeRollNo: student.rollNo,
        attendeeSection: `Sec-${student.section}`,
        passCode: `SNSCT-PASS-${Math.floor(100 + Math.random() * 900)}`,
      };

      if (onAddEvent) {
        onAddEvent(newEvent);
      }

      await logClientAction(supabase, {
        actionType: 'event.create',
        category: 'club',
        description: `Created campus event: "${newEvent.title}"`,
        metadata: { event_id: newEvent.id, title: newEvent.title },
      });

      setIsCreateOpen(false);
      toast.success(`Event "${newEvent.title}" published to campus calendar.`);
    } catch (err: any) {
      setModalError(err.message || 'Failed to create event.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleOpenEdit = (event: EventPass) => {
    setEditingEvent(event);
    setEditTitle(event.title);

    // Club selection in edit
    if (isClubLocked && lockedClubName) {
      setEditClub(lockedClubName);
      setEditCustomClubInput('');
    } else {
      const matchedClub = availableClubs.find((c) => c.name === event.club);
      if (matchedClub) {
        setEditClub(matchedClub.name);
        setEditCustomClubInput('');
      } else {
        setEditClub('custom');
        setEditCustomClubInput(event.club);
      }
    }

    setEditCategory(event.category || 'General');

    // Venue in edit
    if ((PRESET_VENUES as readonly string[]).includes(event.venue)) {
      setEditVenueType(event.venue);
      setEditCustomVenueInput('');
    } else {
      setEditVenueType('custom');
      setEditCustomVenueInput(event.venue);
    }

    const startPicker = event.startTime
      ? parseDateToPicker(event.startTime)
      : parseDateToPicker(event.time);
    setEditTimePicker(startPicker);
    const hasEnd = event.hasEndTime ?? Boolean(event.endTime);
    setEditHasEndTime(hasEnd);
    setEditEndTimePicker(
      event.endTime ? parseDateToPicker(event.endTime) : startPicker
    );
    setEditSlotsCapacity(
      event.slotsCapacity !== null && event.slotsCapacity !== undefined
        ? String(event.slotsCapacity)
        : ''
    );
    setEditEntryType(event.entryType || '');
    setEditParticipationType(event.participationType || '');
    setEditDescription(event.description || '');
    setEditTags(event.tags || []);
    setEditCustomTagInput('');
    setModalError(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;

    const finalClub = isClubLocked
      ? lockedClubName
      : editClub === 'custom'
      ? editCustomClubInput.trim()
      : editClub.trim();

    const finalVenue =
      editVenueType === 'custom' ? editCustomVenueInput.trim() : editVenueType.trim();

    if (!finalClub) {
      setModalError('Please select or specify the organizing club.');
      toast.error('Please select or specify the organizing club.');
      return;
    }

    if (!finalVenue) {
      setModalError('Please select or enter a venue location.');
      toast.error('Please select or enter a venue location.');
      return;
    }

    if (!editTimePicker) {
      setModalError('Please select a start date and time.');
      toast.error('Please select a start date and time.');
      return;
    }

    const startDate = new Date(editTimePicker);
    if (isNaN(startDate.getTime())) {
      setModalError('Invalid start date and time.');
      toast.error('Invalid start date and time.');
      return;
    }

    if (editHasEndTime) {
      if (!editEndTimePicker) {
        setModalError('Please specify an end date and time, or uncheck "Include End Time".');
        toast.error('Please specify an end date and time.');
        return;
      }
      const endDate = new Date(editEndTimePicker);
      if (isNaN(endDate.getTime())) {
        setModalError('Invalid end date and time.');
        toast.error('Invalid end date and time.');
        return;
      }
      if (endDate.getTime() <= startDate.getTime()) {
        setModalError('End date and time must be after the start time.');
        toast.error('End date and time must be after the start time.');
        return;
      }
    }

    if (!editDescription.trim() || editDescription.trim().length < 10) {
      setModalError('Description is mandatory and must be at least 10 characters long.');
      toast.error('Description must be at least 10 characters long.');
      return;
    }

    const parsedCapacity = editSlotsCapacity.trim()
      ? parseInt(editSlotsCapacity.trim(), 10)
      : null;

    const parseResult = eventSchema.safeParse({
      title: editTitle,
      club: finalClub,
      venue: finalVenue,
      category: editCategory || 'General',
      tags: editTags,
      startTime: editTimePicker,
      endTime: editHasEndTime ? editEndTimePicker : null,
      hasEndTime: editHasEndTime,
      slotsCapacity: isNaN(parsedCapacity as number) ? null : parsedCapacity,
      description: editDescription,
      entryType: editEntryType.trim() || 'Digital Pass Required',
    });

    if (!parseResult.success) {
      const msg = parseResult.error.issues[0].message;
      setModalError(msg);
      toast.error(msg);
      return;
    }

    const capNum = parseResult.data.slotsCapacity ?? null;

    setModalLoading(true);
    setModalError(null);

    try {
      const timeString = formatEventDateTime(
        editTimePicker,
        editEndTimePicker,
        editHasEndTime
      );
      const regCount = editingEvent.registeredCount || 0;
      const isWaitlist = capNum !== null && regCount >= capNum;
      let slotsInfo = 'Open Entry';
      if (capNum !== null) {
        slotsInfo = isWaitlist ? 'Waitlist' : `${regCount}/${capNum} slots`;
      }

      const updated: EventPass = {
        ...editingEvent,
        title: editTitle.trim(),
        club: finalClub,
        venue: finalVenue,
        time: timeString,
        startTime: new Date(editTimePicker).toISOString(),
        endTime:
          editHasEndTime && editEndTimePicker
            ? new Date(editEndTimePicker).toISOString()
            : null,
        hasEndTime: editHasEndTime,
        slotsCapacity: capNum,
        registeredCount: regCount,
        isWaitlist,
        slotsInfo,
        entryType: editEntryType.trim() || undefined,
        participationType: editParticipationType ? (editParticipationType as 'Individual' | 'Team') : null,
        category: editCategory || 'General',
        tags: editTags,
        description: editDescription.trim(),
      };

      if (onEditEvent) {
        onEditEvent(updated);
      }

      await logClientAction(supabase, {
        actionType: 'event.update',
        category: 'club',
        description: `Updated campus event: "${updated.title}"`,
        metadata: { event_id: updated.id, title: updated.title },
      });

      setIsEditOpen(false);
      toast.success(`Event "${updated.title}" updated successfully.`);
    } catch (err: any) {
      setModalError(err.message || 'Failed to update event.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleOpenDelete = (event: EventPass) => {
    setDeletingEvent(event);
    setModalError(null);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingEvent) return;

    setModalLoading(true);
    try {
      if (onDeleteEvent) {
        onDeleteEvent(deletingEvent.id);
      }

      await logClientAction(supabase, {
        actionType: 'event.delete',
        category: 'club',
        description: `Deleted campus event: "${deletingEvent.title}"`,
        metadata: { event_id: deletingEvent.id, title: deletingEvent.title },
      });

      setIsDeleteOpen(false);
      toast.success(`Event "${deletingEvent.title}" removed from calendar.`);
    } catch (err: any) {
      setModalError(err.message || 'Failed to delete event.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    setDeleteAllLoading(true);
    try {
      const { error } = await supabase
        .from('campus_events')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'event.delete',
        category: 'club',
        description: 'Purged all campus events (Developer Bulk Action)',
      });

      onClearAllEvents?.();
      setIsDeleteAllOpen(false);
      toast.success('All campus events have been deleted.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete all events.');
    } finally {
      setDeleteAllLoading(false);
    }
  };

  const handleToggleSave = (eventId: string, title: string) => {
    if (onToggleSaveEvent) {
      onToggleSaveEvent(eventId);
    }
    const current = events.find((e) => e.id === eventId);
    toast.success(
      current?.saved ? `Removed "${title}" from saved passes.` : `Saved "${title}" to your passes.`
    );
  };

  const handleRegisterClick = async (event: EventPass) => {
    if (!onRegisterEvent) return;
    setRegisteringEventId(event.id);
    try {
      const res = await onRegisterEvent(event.id);
      if (res.success) {
        toast.success(`Registered for "${event.title}"! Your digital pass is ready.`);
        if (onViewPass) {
          onViewPass({
            ...event,
            isRegistered: true,
            userPassCode: res.passCode,
            passCode: res.passCode || event.passCode,
            registrationStatus: 'registered',
          });
        }
      } else {
        toast.error(res.message || 'Registration failed.');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error completing registration');
    } finally {
      setRegisteringEventId(null);
    }
  };

  const handleConfirmCancelRegistration = async () => {
    if (!cancellingEvent || !onCancelRegistration) return;
    setIsCancelling(true);
    try {
      const ok = await onCancelRegistration(cancellingEvent.id);
      if (ok) {
        toast.success(`Cancelled registration for "${cancellingEvent.title}".`);
        setCancellingEvent(null);
      } else {
        toast.error('Failed to cancel registration.');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error cancelling registration');
    } finally {
      setIsCancelling(false);
    }
  };

  // Separate events into Upcoming and Ended based on systematic 7-hour rule or explicit end time
  const upcomingEventsList = useMemo(
    () => events.filter((e) => !isEventEnded(e)),
    [events]
  );
  const endedEventsList = useMemo(
    () => events.filter((e) => isEventEnded(e)),
    [events]
  );
  const upcomingCount = upcomingEventsList.length;
  const endedCount = endedEventsList.length;

  const currentStatusEvents = statusTab === 'upcoming' ? upcomingEventsList : endedEventsList;

  // Dynamic categories: based on currently visible status tab events
  const dynamicCategories: string[] = useMemo(() => [
    'All',
    ...Array.from(
      new Set(
        currentStatusEvents
          .map((e) => e.category)
          .filter((c): c is string => Boolean(c))
      )
    ),
  ], [currentStatusEvents]);

  const filteredEvents = useMemo(() => {
    const list = currentStatusEvents.filter((event) => {
      const query = searchTerm.toLowerCase();
      const matchesSearch =
        event.title.toLowerCase().includes(query) ||
        event.club.toLowerCase().includes(query) ||
        event.venue.toLowerCase().includes(query) ||
        (event.category && event.category.toLowerCase().includes(query)) ||
        (event.participationType && event.participationType.toLowerCase().includes(query)) ||
        (event.entryType && event.entryType.toLowerCase().includes(query)) ||
        (event.tags && event.tags.some((t) => t.toLowerCase().includes(query)));

      if (!matchesSearch) return false;

      if (filterCategories.length > 0) {
        const matchesCat = filterCategories.some(
          (c) => (event.category || '').toLowerCase() === c.toLowerCase()
        );
        if (!matchesCat) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOption === 'soonest') {
        const aTime = new Date(a.startTime || a.time).getTime() || 0;
        const bTime = new Date(b.startTime || b.time).getTime() || 0;
        return aTime - bTime;
      }
      if (sortOption === 'latest') {
        const aTime = new Date(a.startTime || a.time).getTime() || 0;
        const bTime = new Date(b.startTime || b.time).getTime() || 0;
        return bTime - aTime;
      }
      if (sortOption === 'title-asc') {
        return a.title.localeCompare(b.title);
      }
      if (sortOption === 'capacity-desc') {
        const aCap = a.slotsCapacity ?? -1;
        const bCap = b.slotsCapacity ?? -1;
        return bCap - aCap;
      }
      return 0;
    });
  }, [currentStatusEvents, searchTerm, filterCategories, sortOption]);

  const handleToggleCategory = (cat: string) => {
    if (cat === 'All') {
      setFilterCategories([]);
      return;
    }
    setFilterCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-space-lg">
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-sans text-headline-xl font-semibold text-primary tracking-tight flex items-center gap-2.5">
            <CalendarDays className="w-7 h-7 text-primary" />
            <span>Campus Events &amp; Passes</span>
          </h1>
          <p className="font-sans text-body-md text-on-surface-variant">
            Discover upcoming hackathons, autonomous flight trials, workshops, and guest lectures.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {isDeveloper && events.length > 0 && (
            <button
              type="button"
              onClick={() => setIsDeleteAllOpen(true)}
              className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 shrink-0"
              title="Delete all campus events (Developer Only)"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete All</span>
            </button>
          )}

          {canCreateEvent && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-4 py-2.5 bg-primary text-on-primary hover:bg-primary-container rounded-xl font-sans text-xs font-semibold flex items-center gap-2 shadow-xs transition-all active:scale-95 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create Event</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Status Segmented Tabs: Upcoming vs Ended & Sort/Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-full bg-surface-container-low border border-outline-variant/40 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setStatusTab('upcoming');
              setFilterCategories([]);
            }}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-2 ${
              statusTab === 'upcoming'
                ? 'bg-surface-container-lowest text-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span>Upcoming Events</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-medium ${
                statusTab === 'upcoming'
                  ? 'bg-primary/10 text-primary'
                  : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {upcomingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusTab('ended');
              setFilterCategories([]);
            }}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-2 ${
              statusTab === 'ended'
                ? 'bg-surface-container-lowest text-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span>Ended Events</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-medium ${
                statusTab === 'ended'
                  ? 'bg-primary/10 text-primary'
                  : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {endedCount}
            </span>
          </button>
        </div>

        {/* Sort & Search Controls */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search events, clubs, venues, tags..."
              className="pl-9 bg-surface-container-lowest rounded-full sm:rounded-xl border-outline-variant/60 text-xs"
            />
          </div>

          <SortDropdown
            options={EVENT_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
      </div>

      {/* 3. Filter Bar & Categories */}
      <div className="flex items-center overflow-x-auto gap-2 no-scrollbar py-1 border-b border-surface-container pb-3">
        {dynamicCategories.map((cat) => {
          const count =
            cat === 'All'
              ? currentStatusEvents.length
              : currentStatusEvents.filter(
                  (e) => (e.category || '').toLowerCase() === cat.toLowerCase()
                ).length;

          const isAll = cat === 'All';
          const isSelected = isAll
            ? filterCategories.length === 0
            : filterCategories.includes(cat);

          return (
            <button
              key={cat}
              type="button"
              onClick={() => handleToggleCategory(cat)}
              className={`px-3.5 py-1.5 rounded-full font-sans text-xs font-medium transition-all whitespace-nowrap flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-primary text-on-primary shadow-xs font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
              }`}
            >
              <span>{cat}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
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
      </div>

      {/* 3. Events Grid */}
      {isLoading && events.length === 0 ? (
        <EventsGridSkeleton count={6} />
      ) : filteredEvents.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-surface-container p-12 text-center space-y-2">
          <CalendarDays className="w-12 h-12 text-outline mx-auto" />
          <h3 className="text-base font-semibold text-primary font-sans">
            {statusTab === 'upcoming' ? 'No upcoming events found' : 'No ended events found'}
          </h3>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
            {statusTab === 'upcoming'
              ? 'Try adjusting your search query or tab filters to view other scheduled campus activities.'
              : 'Past events and concluded campus sessions will appear archived here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEvents.map((event) => {
            const canManageThisEvent =
              isDeveloper ||
              (isFaculty && canManageEventsPermission) ||
              (!isClubLocked && canManageEventsPermission) ||
              (isClubLocked &&
                canManageEventsPermission &&
                event.club.toLowerCase() === lockedClubName.toLowerCase());

            const isEnded = isEventEnded(event);

            return (
              <PostVisibilityTracker
                key={event.id}
                postId={event.id}
                recordView={recordEventView}
                className="h-full"
              >
                <div
                  id={`event-${event.id}`}
                  className={`h-full bg-surface-container-lowest rounded-2xl border p-5 shadow-xs transition-all flex flex-col justify-between space-y-4 ${
                    isEnded
                      ? 'border-surface-container opacity-90'
                      : 'border-surface-container hover:border-primary/40'
                  }`}
                >
                <div className="space-y-3">
                  {/* Header row: Entry type badge, Category, Slots & 3-dot menu */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {event.entryType && (
                        <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                          {event.entryType}
                        </span>
                      )}
                      {event.participationType && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant/40 flex items-center gap-1 font-sans">
                          {event.participationType === 'Team' ? (
                            <Users className="w-2.5 h-2.5 text-secondary" />
                          ) : (
                            <User className="w-2.5 h-2.5 text-secondary" />
                          )}
                          <span>{event.participationType}</span>
                        </span>
                      )}
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                        {event.category || 'General'}
                      </span>
                      {isEnded && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 font-semibold border border-rose-300 dark:border-rose-800">
                          Ended
                        </span>
                      )}
                      {event.slotsInfo && (
                        <span
                          className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-medium ${
                            event.isWaitlist || event.slotsInfo === 'Waitlist'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300 dark:border-amber-700 font-semibold'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {event.slotsInfo}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {/* Save bookmark shortcut icon */}
                      <button
                        type="button"
                        onClick={() => handleToggleSave(event.id, event.title)}
                        className="p-1 rounded-lg text-on-surface-variant hover:text-primary transition-colors"
                        title={event.saved ? 'Remove Bookmark' : 'Save Event'}
                      >
                        {event.saved ? (
                          <BookmarkCheck className="w-4 h-4 text-primary fill-primary/20" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>

                      {/* 3-Dot Actions Menu */}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="p-1 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors"
                            title="More Actions"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 rounded-xl">
                          <DropdownMenuItem
                            onClick={() => handleToggleSave(event.id, event.title)}
                            className="text-xs cursor-pointer gap-2"
                          >
                            <Bookmark className="w-3.5 h-3.5 text-secondary" />
                            <span>{event.saved ? 'Remove Bookmark' : 'Save Event'}</span>
                          </DropdownMenuItem>

                          {canManageAttendance && (
                            <DropdownMenuItem
                              onClick={() => setAttendanceEvent(event)}
                              className="text-xs cursor-pointer gap-2 text-emerald-700 dark:text-emerald-400"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Manage Attendance</span>
                            </DropdownMenuItem>
                          )}

                          {event.isRegistered && !isEnded && event.registrationStatus !== 'attended' && (
                            <DropdownMenuItem
                              onClick={() => setCancellingEvent(event)}
                              className="text-xs text-rose-600 hover:text-rose-700 cursor-pointer gap-2"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancel Registration</span>
                            </DropdownMenuItem>
                          )}

                          {canManageThisEvent && (
                            <>
                              <DropdownMenuItem
                                onClick={() => handleOpenEdit(event)}
                                className="text-xs cursor-pointer gap-2"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                                <span>Edit Event</span>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => handleOpenDelete(event)}
                                className="text-xs text-rose-600 hover:text-rose-700 cursor-pointer gap-2"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete Event</span>
                              </DropdownMenuItem>
                            </>
                          )}

                          {/* Report Event (Hidden for Developer, Faculty, and Authorities with Report Access) */}
                          {canReport && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setReportingEvent(event)}
                                className="text-xs text-amber-700 cursor-pointer gap-2"
                              >
                                <Flag className="w-3.5 h-3.5 text-amber-600" />
                                <span>Report Event</span>
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  {/* Event Title & Club */}
                  <div>
                    <h3 className="text-base font-bold font-sans text-primary leading-tight">
                      {event.title}
                    </h3>
                    <div className="flex items-center gap-1.5 font-sans text-xs text-secondary font-medium mt-1">
                      <Users className="w-3.5 h-3.5" />
                      <span>Organized by {event.club}</span>
                    </div>
                  </div>

                  {/* Description with Read More Dialog trigger */}
                  {event.description && (
                    <div className="space-y-1">
                      <p className="text-xs text-on-surface-variant font-sans line-clamp-2 leading-relaxed">
                        {event.description}
                      </p>
                      {event.description.length > 90 && (
                        <button
                          type="button"
                          onClick={() => {
                            recordEventView(event.id);
                            setSelectedEventForDetails(event);
                          }}
                          className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center"
                        >
                          Read more
                        </button>
                      )}
                    </div>
                  )}

                  {/* Tags Badges */}
                  {event.tags && event.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {event.tags.map((tag) => (
                        <span
                          key={tag}
                          className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Schedule & Venue Details */}
                  <div className="p-3 bg-surface-container-low rounded-xl space-y-1.5 border border-surface-container/60 text-xs font-mono">
                    <div className="flex items-center gap-2 text-on-surface">
                      <Clock className="w-3.5 h-3.5 text-secondary shrink-0" />
                      <span className="font-semibold text-primary">{event.time}</span>
                    </div>
                    <div className="flex items-center gap-2 text-on-surface-variant">
                      <MapPin className="w-3.5 h-3.5 text-secondary shrink-0" />
                      <span className="truncate">{event.venue}</span>
                    </div>
                  </div>
                </div>

                {/* Card Footer: Pass code / Status & Action buttons */}
                <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {event.isRegistered ? (
                      event.registrationStatus === 'attended' ? (
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>Attended</span>
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold border border-emerald-300/60 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>Registered</span>
                        </span>
                      )
                    ) : isEnded ? (
                      <span className="font-mono text-[11px] text-on-surface-variant">
                        Event Ended
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-on-surface-variant">
                        {event.slotsInfo || (event.slotsCapacity ? `${event.registeredCount || 0}/${event.slotsCapacity} slots` : 'Open Entry')}
                      </span>
                    )}

                    {event.isRegistered && (
                      <span className="font-mono text-[10px] text-on-surface-variant hidden sm:inline">
                        • Pass: {event.userPassCode || event.passCode}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 ml-auto">
                    <PostViewBadge
                      targetType="event"
                      targetId={event.id}
                      targetTitle={event.title}
                      stat={eventViewStats[event.id]}
                    />
                    {/* Authority Attendance Management Button */}
                    {canManageAttendance && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setAttendanceEvent(event)}
                        className="rounded-full text-xs h-7 px-3 gap-1 border-primary/20 hover:bg-primary/10 text-primary"
                        title="Manage attendee check-in and attendance"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Attendance</span>
                      </Button>
                    )}

                    {/* Student Registration / Pass Actions */}
                    {event.isRegistered ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onViewPass && onViewPass(event)}
                          className="px-3.5 py-1.5 bg-primary text-on-primary hover:bg-primary-container rounded-full font-sans text-xs font-medium flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Pass</span>
                        </button>
                        {!isEnded && event.registrationStatus !== 'attended' && (
                          <button
                            type="button"
                            onClick={() => setCancellingEvent(event)}
                            className="px-2 py-1 text-[11px] font-sans text-on-surface-variant hover:text-rose-600 transition-colors"
                            title="Cancel registration"
                          >
                            Cancel
                          </button>
                        )}
                      </>
                    ) : isEnded ? (
                      <span className="font-mono text-[11px] px-3 py-1 rounded-full bg-surface-container text-on-surface-variant">
                        Completed
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={registeringEventId === event.id}
                        onClick={() => handleRegisterClick(event)}
                        className="px-3.5 py-1.5 bg-primary text-on-primary hover:bg-primary-container rounded-full font-sans text-xs font-medium flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 whitespace-nowrap"
                      >
                        {registeringEventId === event.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Ticket className="w-3.5 h-3.5" />
                        )}
                        <span>{event.isWaitlist ? 'Join Waitlist' : 'Register'}</span>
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

      {/* READ MORE / EVENT DETAILS DIALOG */}
      <Dialog
        open={Boolean(selectedEventForDetails)}
        onOpenChange={(open) => !open && setSelectedEventForDetails(null)}
      >
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          {selectedEventForDetails && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-1.5 flex-wrap pb-1">
                  {selectedEventForDetails.entryType && (
                    <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                      {selectedEventForDetails.entryType}
                    </span>
                  )}
                  {selectedEventForDetails.participationType && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant/40 flex items-center gap-1 font-sans">
                      {selectedEventForDetails.participationType === 'Team' ? (
                        <Users className="w-2.5 h-2.5 text-secondary" />
                      ) : (
                        <User className="w-2.5 h-2.5 text-secondary" />
                      )}
                      <span>{selectedEventForDetails.participationType}</span>
                    </span>
                  )}
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                    {selectedEventForDetails.category || 'General'}
                  </span>
                  {isEventEnded(selectedEventForDetails) && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 font-semibold border border-rose-300 dark:border-rose-800">
                      Ended
                    </span>
                  )}
                  {selectedEventForDetails.slotsInfo && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-medium">
                      {selectedEventForDetails.slotsInfo}
                    </span>
                  )}
                </div>
                <DialogTitle className="text-xl font-bold font-sans text-primary leading-tight">
                  {selectedEventForDetails.title}
                </DialogTitle>
                <DialogDescription className="text-xs text-secondary font-medium">
                  Organized by {selectedEventForDetails.club}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-xs">
                {/* Schedule & Venue Details */}
                <div className="p-3 bg-surface-container-low rounded-xl space-y-2 border border-surface-container/60 font-mono">
                  <div className="flex items-center gap-2 text-on-surface">
                    <Clock className="w-4 h-4 text-secondary shrink-0" />
                    <span className="font-semibold text-primary">
                      {selectedEventForDetails.time}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-on-surface-variant">
                    <MapPin className="w-4 h-4 text-secondary shrink-0" />
                    <span>{selectedEventForDetails.venue}</span>
                  </div>
                </div>

                {/* Tags */}
                {selectedEventForDetails.tags && selectedEventForDetails.tags.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-on-surface">Tags</span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedEventForDetails.tags.map((tag) => (
                        <span
                          key={tag}
                          className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-primary font-medium"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Full Description */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-on-surface">
                    Event Description &amp; Agenda
                  </span>
                  <div className="p-3.5 bg-surface-container-low border border-surface-container rounded-xl font-sans text-xs text-on-surface leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto">
                    {selectedEventForDetails.description || 'No description provided.'}
                  </div>
                </div>

                <div className="text-[11px] text-on-surface-variant font-mono">
                  Pass Reference Code:{' '}
                  <span className="font-semibold text-primary">
                    {selectedEventForDetails.passCode}
                  </span>
                </div>
              </div>

              <DialogFooter className="gap-2 pt-2 flex-wrap">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedEventForDetails(null)}
                  className="rounded-xl text-xs"
                >
                  Close
                </Button>

                {canManageAttendance && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const ev = selectedEventForDetails;
                      setSelectedEventForDetails(null);
                      setAttendanceEvent(ev);
                    }}
                    className="rounded-xl text-xs gap-1.5 border-primary/20 text-primary hover:bg-primary/10"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Manage Attendance</span>
                  </Button>
                )}

                {selectedEventForDetails.isRegistered ? (
                  <>
                    {!isEventEnded(selectedEventForDetails) &&
                      selectedEventForDetails.registrationStatus !== 'attended' && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            const ev = selectedEventForDetails;
                            setSelectedEventForDetails(null);
                            setCancellingEvent(ev);
                          }}
                          className="rounded-xl text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                        >
                          Cancel Registration
                        </Button>
                      )}

                    {onViewPass && (
                      <Button
                        type="button"
                        onClick={() => {
                          const ev = selectedEventForDetails;
                          setSelectedEventForDetails(null);
                          onViewPass(ev);
                        }}
                        className="rounded-xl bg-primary text-on-primary text-xs flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Digital Pass</span>
                      </Button>
                    )}
                  </>
                ) : !isEventEnded(selectedEventForDetails) ? (
                  <Button
                    type="button"
                    disabled={registeringEventId === selectedEventForDetails.id}
                    onClick={async () => {
                      const ev = selectedEventForDetails;
                      setSelectedEventForDetails(null);
                      await handleRegisterClick(ev);
                    }}
                    className="rounded-xl bg-primary text-on-primary text-xs flex items-center gap-1.5"
                  >
                    {registeringEventId === selectedEventForDetails.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Ticket className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {selectedEventForDetails.isWaitlist ? 'Join Waitlist' : 'Register for Event'}
                    </span>
                  </Button>
                ) : null}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* CREATE EVENT DIALOG (Authorities Only) */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" />
              <span>Create Campus Event</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Publish an event to the campus schedule and generate digital passes.
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveCreate} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Event Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={createTitle}
                onChange={(e) => setCreateTitle(e.target.value)}
                placeholder="e.g. Autonomous Drone Flight Trials"
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            </div>

            {/* Organizing Club: Locked for President/VP, Selectable for Faculty/Developer */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface flex items-center justify-between">
                <span>
                  Organizing Club <span className="text-rose-500">*</span>
                </span>
                {isClubLocked && (
                  <span className="text-[10px] text-primary font-medium">
                    (Locked to your assigned club)
                  </span>
                )}
              </Label>
              {isClubLocked ? (
                <Input
                  value={createClub}
                  disabled
                  className="rounded-xl border-outline-variant bg-surface-container/60 text-xs font-semibold text-on-surface cursor-not-allowed"
                />
              ) : (
                <div className="space-y-1.5">
                  <select
                    value={createClub}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCreateClub(val);
                      if (val !== 'custom') {
                        const match = availableClubs.find((c) => c.name === val);
                        setCreateCategory(match?.tag || 'General');
                      } else {
                        setCreateCategory('General');
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  >
                    <option value="" disabled>
                      Select organizing club...
                    </option>
                    {availableClubs.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                    <option value="custom">Other / Custom Club...</option>
                  </select>
                  {createClub === 'custom' && (
                    <Input
                      value={customClubInput}
                      onChange={(e) => setCustomClubInput(e.target.value)}
                      placeholder="Enter custom club name"
                      className="rounded-xl border-outline-variant text-xs mt-1.5"
                      required
                    />
                  )}
                </div>
              )}
            </div>

            {/* Venue Location Dropdown (M-202, M-207, M-208, Custom) */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Venue Location <span className="text-rose-500">*</span>
              </Label>
              <select
                value={createVenueType}
                onChange={(e) => setCreateVenueType(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                required
              >
                <option value="" disabled>
                  Select venue location...
                </option>
                {PRESET_VENUES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
                <option value="custom">Other / Custom Location...</option>
              </select>
              {createVenueType === 'custom' && (
                <Input
                  value={customVenueInput}
                  onChange={(e) => setCustomVenueInput(e.target.value)}
                  placeholder="Enter custom venue (e.g. Seminar Hall 1, Ground South)"
                  className="rounded-xl border-outline-variant text-xs mt-1.5"
                  required
                />
              )}
            </div>

            {/* Start Date & Time */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface flex items-center justify-between">
                <span>Start Date &amp; Time</span>
                <span className="text-rose-500">*</span>
              </Label>
              <Input
                type="datetime-local"
                value={createTimePicker}
                onChange={(e) => {
                  const val = e.target.value;
                  setCreateTimePicker(val);
                  if (!createEndTimePicker || createEndTimePicker === createTimePicker) {
                    setCreateEndTimePicker(val);
                  }
                }}
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            </div>

            {/* End Date & Time with Checkbox on the right */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">
                  End Date &amp; Time {createHasEndTime && <span className="text-rose-500">*</span>}
                </Label>
                <div className="flex items-center gap-1.5">
                  <Checkbox
                    id="create-has-end-time"
                    checked={createHasEndTime}
                    onCheckedChange={(val) => setCreateHasEndTime(Boolean(val))}
                  />
                  <label
                    htmlFor="create-has-end-time"
                    className="text-[11px] text-on-surface-variant font-normal cursor-pointer select-none"
                  >
                    Include End Time
                  </label>
                </div>
              </div>
              {createHasEndTime && (
                <Input
                  type="datetime-local"
                  value={createEndTimePicker}
                  onChange={(e) => setCreateEndTimePicker(e.target.value)}
                  className="rounded-xl border-outline-variant text-xs"
                  required
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">
                  Slots / Capacity{' '}
                  <span className="text-[10px] text-secondary font-normal">
                    (unfilled = unlimited)
                  </span>
                </Label>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={createSlotsCapacity}
                  onChange={(e) => setCreateSlotsCapacity(e.target.value)}
                  placeholder="Unlimited capacity"
                  className="rounded-xl border-outline-variant text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">
                  Entry Requirement (Optional)
                </Label>
                <Input
                  value={createEntryType}
                  onChange={(e) => setCreateEntryType(e.target.value)}
                  placeholder="e.g. Digital Pass Required"
                  className="rounded-xl border-outline-variant text-xs"
                />
              </div>
            </div>

            {/* Participation Type (Optional: Individual vs Team) */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Participation Type (Optional)
              </Label>
              <select
                value={createParticipationType}
                onChange={(e) => setCreateParticipationType(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Select format (Optional)</option>
                <option value="Individual">Individual</option>
                <option value="Team">Team</option>
              </select>
            </div>

            {/* Mandatory Description (Min 10 characters) */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Description <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                placeholder="Guidelines, agenda, and rules for attendees (minimum 10 characters)..."
                className="rounded-xl border-outline-variant text-xs"
                rows={3}
                required
              />
            </div>

            {/* Interactive Tags Input */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-on-surface">Tags</Label>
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
                  placeholder={
                    createTags.length === 0
                      ? 'Type tag and press Enter...'
                      : '+ Add tag...'
                  }
                  className="flex-1 min-w-[120px] bg-transparent text-xs outline-none text-on-surface placeholder:text-outline"
                />
              </div>

              {/* Suggested Tags */}
              <div className="space-y-1">
                <span className="text-[10px] text-on-surface-variant font-medium block">
                  Suggested tags (click to add):
                </span>
                <div className="flex flex-wrap gap-1">
                  {SUGGESTED_EVENT_TAGS.filter((t) => !createTags.includes(t))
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

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-xl text-xs"
                disabled={modalLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={modalLoading}
                className="rounded-xl bg-primary hover:bg-primary/90 text-on-primary flex items-center gap-1.5 text-xs font-semibold"
              >
                {modalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Publish Event</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT EVENT DIALOG (Authorities Only) */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-blue-600" />
              <span>Edit Campus Event</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Update schedule, venue, capacity, tags, or entry rules.
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveEdit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Event Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            </div>

            {/* Organizing Club: Locked for President/VP, Selectable for Faculty/Developer */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface flex items-center justify-between">
                <span>
                  Organizing Club <span className="text-rose-500">*</span>
                </span>
                {isClubLocked && (
                  <span className="text-[10px] text-primary font-medium">
                    (Locked to your assigned club)
                  </span>
                )}
              </Label>
              {isClubLocked ? (
                <Input
                  value={editClub}
                  disabled
                  className="rounded-xl border-outline-variant bg-surface-container/60 text-xs font-semibold text-on-surface cursor-not-allowed"
                />
              ) : (
                <div className="space-y-1.5">
                  <select
                    value={editClub}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditClub(val);
                      if (val !== 'custom') {
                        const match = availableClubs.find((c) => c.name === val);
                        setEditCategory(match?.tag || 'General');
                      } else {
                        setEditCategory('General');
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  >
                    <option value="" disabled>
                      Select organizing club...
                    </option>
                    {availableClubs.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                    <option value="custom">Other / Custom Club...</option>
                  </select>
                  {editClub === 'custom' && (
                    <Input
                      value={editCustomClubInput}
                      onChange={(e) => setEditCustomClubInput(e.target.value)}
                      placeholder="Enter custom club name"
                      className="rounded-xl border-outline-variant text-xs mt-1.5"
                      required
                    />
                  )}
                </div>
              )}
            </div>

            {/* Venue Location Dropdown (M-202, M-207, M-208, Custom) */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Venue Location <span className="text-rose-500">*</span>
              </Label>
              <select
                value={editVenueType}
                onChange={(e) => setEditVenueType(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                required
              >
                <option value="" disabled>
                  Select venue location...
                </option>
                {PRESET_VENUES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
                <option value="custom">Other / Custom Location...</option>
              </select>
              {editVenueType === 'custom' && (
                <Input
                  value={editCustomVenueInput}
                  onChange={(e) => setEditCustomVenueInput(e.target.value)}
                  placeholder="Enter custom venue (e.g. Seminar Hall 1, Ground South)"
                  className="rounded-xl border-outline-variant text-xs mt-1.5"
                  required
                />
              )}
            </div>

            {/* Start Date & Time */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface flex items-center justify-between">
                <span>Start Date &amp; Time</span>
                <span className="text-rose-500">*</span>
              </Label>
              <Input
                type="datetime-local"
                value={editTimePicker}
                onChange={(e) => {
                  const val = e.target.value;
                  setEditTimePicker(val);
                  if (!editEndTimePicker || editEndTimePicker === editTimePicker) {
                    setEditEndTimePicker(val);
                  }
                }}
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            </div>

            {/* End Date & Time with Checkbox on the right */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">
                  End Date &amp; Time {editHasEndTime && <span className="text-rose-500">*</span>}
                </Label>
                <div className="flex items-center gap-1.5">
                  <Checkbox
                    id="edit-has-end-time"
                    checked={editHasEndTime}
                    onCheckedChange={(val) => setEditHasEndTime(Boolean(val))}
                  />
                  <label
                    htmlFor="edit-has-end-time"
                    className="text-[11px] text-on-surface-variant font-normal cursor-pointer select-none"
                  >
                    Include End Time
                  </label>
                </div>
              </div>
              {editHasEndTime && (
                <Input
                  type="datetime-local"
                  value={editEndTimePicker}
                  onChange={(e) => setEditEndTimePicker(e.target.value)}
                  className="rounded-xl border-outline-variant text-xs"
                  required
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">
                  Slots / Capacity{' '}
                  <span className="text-[10px] text-secondary font-normal">
                    (unfilled = unlimited)
                  </span>
                </Label>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={editSlotsCapacity}
                  onChange={(e) => setEditSlotsCapacity(e.target.value)}
                  placeholder="Unlimited capacity"
                  className="rounded-xl border-outline-variant text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">
                  Entry Requirement (Optional)
                </Label>
                <Input
                  value={editEntryType}
                  onChange={(e) => setEditEntryType(e.target.value)}
                  placeholder="e.g. Digital Pass Required"
                  className="rounded-xl border-outline-variant text-xs"
                />
              </div>
            </div>

            {/* Participation Type (Optional: Individual vs Team) */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Participation Type (Optional)
              </Label>
              <select
                value={editParticipationType}
                onChange={(e) => setEditParticipationType(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Select format (Optional)</option>
                <option value="Individual">Individual</option>
                <option value="Team">Team</option>
              </select>
            </div>

            {/* Mandatory Description (Min 10 characters) */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Description <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Guidelines, agenda, and rules for attendees (minimum 10 characters)..."
                className="rounded-xl border-outline-variant text-xs"
                rows={3}
                required
              />
            </div>

            {/* Interactive Tags Input */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-on-surface">Tags</Label>
              <div className="flex flex-wrap gap-1.5 min-h-[36px] p-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus-within:border-primary">
                {editTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-primary/10 text-primary"
                  >
                    <span>#{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveEditTag(tag)}
                      className="text-rose-500 hover:text-rose-700 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <input
                  value={editCustomTagInput}
                  onChange={(e) => setEditCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddEditTag(editCustomTagInput);
                    }
                  }}
                  placeholder={
                    editTags.length === 0
                      ? 'Type tag and press Enter...'
                      : '+ Add tag...'
                  }
                  className="flex-1 min-w-[120px] bg-transparent text-xs outline-none text-on-surface placeholder:text-outline"
                />
              </div>

              {/* Suggested Tags */}
              <div className="space-y-1">
                <span className="text-[10px] text-on-surface-variant font-medium block">
                  Suggested tags (click to add):
                </span>
                <div className="flex flex-wrap gap-1">
                  {SUGGESTED_EVENT_TAGS.filter((t) => !editTags.includes(t))
                    .slice(0, 8)
                    .map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleAddEditTag(tag)}
                        className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors"
                      >
                        <Plus className="w-2.5 h-2.5 text-secondary" />
                        <span>{tag}</span>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                className="rounded-xl text-xs"
                disabled={modalLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={modalLoading}
                className="rounded-xl bg-primary hover:bg-primary/90 text-on-primary flex items-center gap-1.5 text-xs font-semibold"
              >
                {modalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Changes</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DELETE EVENT DIALOG */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Campus Event"
        confirmLabel="Delete Event"
        isLoading={modalLoading}
        description={
          deletingEvent ? (
            <div className="space-y-2">
              <p>Are you sure you want to delete this event from the campus calendar?</p>
              <div className="p-3.5 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
                <p className="font-semibold text-on-surface">{deletingEvent.title}</p>
                <p className="text-on-surface-variant font-mono">
                  {deletingEvent.club} • {deletingEvent.time}
                </p>
              </div>
            </div>
          ) : (
            'Are you sure you want to delete this event from the campus calendar?'
          )
        }
      />

      {/* DELETE ALL EVENTS DIALOG (Developer Only) */}
      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Campus Events"
        confirmLabel="Delete All Events"
        isLoading={deleteAllLoading}
        description="Are you sure you want to permanently delete ALL campus events? All upcoming events and passes will be cleared from the database immediately. This developer action cannot be undone."
      />

      {/* Student Report Modal */}
      {reportingEvent && (
        <ReportIssueDialog
          open={Boolean(reportingEvent)}
          onOpenChange={(open) => {
            if (!open) setReportingEvent(null);
          }}
          targetType="event"
          targetId={reportingEvent.id}
          targetTitle={reportingEvent.title}
          targetIssuer={reportingEvent.club}
          onSubmitSuccess={(msg) => {
            toast.success(msg);
          }}
        />
      )}

      {/* Authority Event Attendance & Check-in Modal */}
      <EventAttendanceModal
        isOpen={Boolean(attendanceEvent)}
        event={attendanceEvent}
        onClose={() => setAttendanceEvent(null)}
      />

      {/* Student Cancel Registration Dialog */}
      <ConfirmDeleteDialog
        isOpen={Boolean(cancellingEvent)}
        onClose={() => setCancellingEvent(null)}
        onConfirm={handleConfirmCancelRegistration}
        title="Cancel Event Registration?"
        confirmLabel="Yes, Cancel Registration"
        isLoading={isCancelling}
        description={
          <div>
            Are you sure you want to cancel your registration for{' '}
            <strong className="text-on-surface">&ldquo;{cancellingEvent?.title}&rdquo;</strong>?
            Your digital pass will be revoked and your slot will be returned to the pool.
          </div>
        }
      />
    </div>
  );
}
