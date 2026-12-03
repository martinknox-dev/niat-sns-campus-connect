'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { usePostViews } from '@/hooks/usePostViews';
import { useHashHighlight } from '@/hooks/useHashHighlight';
import { isEventEnded } from '@/lib/dateUtils';
import { getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';
import type { EventPass } from '@/types';
import type { ClubOption, EventSortOption, EventsPageViewProps } from '../types';

export function useEventsPage({
  events,
  onDeleteEvent,
  onClearAllEvents,
  onToggleSaveEvent,
  onViewPass,
  onRegisterEvent,
  onCancelRegistration,
}: Pick<
  EventsPageViewProps,
  | 'events'
  | 'onDeleteEvent'
  | 'onClearAllEvents'
  | 'onToggleSaveEvent'
  | 'onViewPass'
  | 'onRegisterEvent'
  | 'onCancelRegistration'
>) {
  const {
    isDeveloper,
    isFaculty,
    isPresident,
    isVicePresident,
    isScopedClassRep,
    memberships,
    canAccessReports,
    canManageClub,
    hasPermission,
    hasNonRepPermission,
  } = useAuth();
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

  // Create / Edit / Details / Delete modal states
  const [formDialogMode, setFormDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editingEvent, setEditingEvent] = useState<EventPass | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [selectedEventForDetails, setSelectedEventForDetails] = useState<EventPass | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState<EventPass | null>(null);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [deleteAllLoading, setDeleteAllLoading] = useState(false);
  const [reportingEvent, setReportingEvent] = useState<EventPass | null>(null);

  // Leadership identification
  const userLedMembership = memberships.find(
    (m) => m.role === 'president' || m.role === 'vice_president'
  );
  const matchedLeaderClub = userLedMembership
    ? availableClubs.find((c) => c.id === userLedMembership.club_id)
    : undefined;
  const canManageEventsPermission = hasPermission('action.events.manage');
  const isClubLocked = !isDeveloper && !isFaculty && (isPresident || isVicePresident);
  const lockedClubName = matchedLeaderClub?.name || userLedMembership?.club?.name || '';
  const canCreateEvent = isDeveloper || canManageEventsPermission;
  const canReport = !canAccessReports && !isDeveloper && !isFaculty;
  const canManageEvent = useCallback(
    (event: EventPass) =>
      isDeveloper ||
      (isFaculty && canManageEventsPermission) ||
      Boolean(event.clubId && canManageClub(event.clubId) && canManageEventsPermission),
    [isDeveloper, isFaculty, canManageClub, canManageEventsPermission]
  );

  const canManageAttendance = useCallback(
    (event: EventPass) =>
      isDeveloper ||
      isFaculty ||
      Boolean(event.clubId && canManageClub(event.clubId)) ||
      (isScopedClassRep && (canManageEventsPermission || canAccessReports)) ||
      (!event.clubId && hasNonRepPermission('action.events.manage')),
    [
      isDeveloper,
      isFaculty,
      canManageClub,
      isScopedClassRep,
      canManageEventsPermission,
      canAccessReports,
      hasNonRepPermission,
    ]
  );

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
  useHashHighlight({
    prefix: '#event-',
    onBeforeHighlight: () => {
      if (searchTerm) setSearchTerm('');
    },
    deps: [events.length, searchTerm],
  });

  const handleOpenCreate = () => {
    setEditingEvent(null);
    setFormDialogMode('create');
  };

  const handleOpenEdit = (event: EventPass) => {
    setEditingEvent(event);
    setFormDialogMode('edit');
  };

  const handleOpenDelete = (event: EventPass) => {
    setDeletingEvent(event);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingEvent) return;

    setModalLoading(true);
    try {
      if (onDeleteEvent) {
        const ok = await onDeleteEvent(deletingEvent.id);
        if (ok === false) {
          throw new Error('Failed to delete event in database.');
        }
      }

      await logClientAction(supabase, {
        actionType: 'event.delete',
        category: 'club',
        description: `Deleted campus event: "${deletingEvent.title}"`,
        metadata: { event_id: deletingEvent.id, title: deletingEvent.title },
      });

      setIsDeleteOpen(false);
      toast.success(`Event "${deletingEvent.title}" removed from calendar.`);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete event.'));
    } finally {
      setModalLoading(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    setDeleteAllLoading(true);
    try {
      const { data: deletedRows, error } = await supabase
        .from('campus_events')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')
        .select('id');
      if (error) throw error;
      if (events.length > 0 && (!deletedRows || deletedRows.length === 0)) {
        throw new Error('Events could not be deleted or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'event.delete',
        category: 'club',
        description: 'Purged all campus events (Developer Bulk Action)',
      });

      onClearAllEvents?.();
      setIsDeleteAllOpen(false);
      toast.success('All campus events have been deleted.');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete all events.'));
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
        const resolvedStatus = res.status || 'registered';
        if (resolvedStatus === 'waitlist') {
          toast.info(`Event is at capacity — added to priority waitlist for "${event.title}".`);
        } else {
          toast.success(`Registered for "${event.title}"! Your digital pass is ready.`);
        }
        if (onViewPass) {
          onViewPass({
            ...event,
            isRegistered: true,
            userPassCode: res.passCode,
            passCode: res.passCode || event.passCode,
            registrationStatus: resolvedStatus,
            registeredCount: res.registeredCount ?? event.registeredCount,
          });
        }
      } else {
        toast.error(res.message || 'Registration failed.');
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Error completing registration'));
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
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Error cancelling registration'));
    } finally {
      setIsCancelling(false);
    }
  };

  const upcomingEventsList = useMemo(() => events.filter((e) => !isEventEnded(e)), [events]);
  const endedEventsList = useMemo(() => events.filter((e) => isEventEnded(e)), [events]);
  const upcomingCount = upcomingEventsList.length;
  const endedCount = endedEventsList.length;

  const currentStatusEvents = statusTab === 'upcoming' ? upcomingEventsList : endedEventsList;

  const dynamicCategories: string[] = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set(
          currentStatusEvents.map((e) => e.category).filter((c): c is string => Boolean(c))
        )
      ),
    ],
    [currentStatusEvents]
  );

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

  return {
    isDeveloper,
    isClubLocked,
    lockedClubName,
    canCreateEvent,
    canReport,
    canManageAttendance,
    canManageEvent,
    availableClubs,
    searchTerm,
    setSearchTerm,
    filterCategories,
    statusTab,
    setStatusTab,
    setFilterCategories,
    sortOption,
    setSortOption,
    upcomingCount,
    endedCount,
    currentStatusEvents,
    dynamicCategories,
    filteredEvents,
    eventViewStats,
    recordEventView,
    attendanceEvent,
    setAttendanceEvent,
    cancellingEvent,
    setCancellingEvent,
    isCancelling,
    registeringEventId,
    formDialogMode,
    setFormDialogMode,
    editingEvent,
    setEditingEvent,
    modalLoading,
    selectedEventForDetails,
    setSelectedEventForDetails,
    isDeleteOpen,
    setIsDeleteOpen,
    deletingEvent,
    isDeleteAllOpen,
    setIsDeleteAllOpen,
    deleteAllLoading,
    reportingEvent,
    setReportingEvent,
    handleOpenCreate,
    handleOpenEdit,
    handleOpenDelete,
    handleConfirmDelete,
    handleConfirmDeleteAll,
    handleToggleSave,
    handleRegisterClick,
    handleConfirmCancelRegistration,
    handleToggleCategory,
  };
}
