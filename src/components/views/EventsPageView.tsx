'use client';

import React, { useState, useEffect } from 'react';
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
  Eye,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Ticket,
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
import { EventsGridSkeleton } from '@/components/skeletons/CampusSkeletons';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import type { EventPass, StudentProfile } from '@/types';

export const EVENT_CATEGORIES = [
  'All',
  'General',
  'Sports',
  'Media',
  'GenAI',
  'Robotics',
  'Arts',
  'Entrepreneurship',
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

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
  onToggleSaveEvent?: (eventId: string) => void;
  onViewPass?: (pass: EventPass) => void;
  isLoading?: boolean;
}

function formatEventRange(startVal: string, endVal?: string | null, hasEnd: boolean = true): string {
  if (!startVal) return '';
  const s = new Date(startVal);
  if (isNaN(s.getTime())) return startVal;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = monthNames[s.getMonth()];
  const day = s.getDate();
  let shours = s.getHours();
  const sminutes = String(s.getMinutes()).padStart(2, '0');
  const sampm = shours >= 12 ? 'PM' : 'AM';
  shours = shours % 12 || 12;
  const startStr = `${month} ${day}, ${String(shours).padStart(2, '0')}:${sminutes} ${sampm}`;

  if (hasEnd && endVal) {
    const e = new Date(endVal);
    if (!isNaN(e.getTime())) {
      let ehours = e.getHours();
      const eminutes = String(e.getMinutes()).padStart(2, '0');
      const eampm = ehours >= 12 ? 'PM' : 'AM';
      ehours = ehours % 12 || 12;

      if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth() && s.getDate() === e.getDate()) {
        return `${startStr} – ${String(ehours).padStart(2, '0')}:${eminutes} ${eampm}`;
      } else {
        const emonth = monthNames[e.getMonth()];
        const eday = e.getDate();
        return `${startStr} – ${emonth} ${eday}, ${String(ehours).padStart(2, '0')}:${eminutes} ${eampm}`;
      }
    }
  }
  return startStr;
}

function parseEventTimeToPicker(timeText: string): string {
  if (!timeText) return '';
  const parsed = Date.parse(timeText);
  if (!isNaN(parsed)) {
    const d = new Date(parsed);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return '';
}

export function EventsPageView({
  student,
  events,
  onAddEvent,
  onEditEvent,
  onDeleteEvent,
  onToggleSaveEvent,
  onViewPass,
  isLoading = false,
}: EventsPageViewProps) {
  const { user, canAccessReports } = useAuth();
  const isStudent = !user || user.system_role === 'student';
  const isDeveloper = user?.system_role === 'developer';
  const isFaculty = user?.system_role === 'faculty';
  const canReport = !canAccessReports && !isDeveloper && !isFaculty;
  const [supabase] = useState(() => createClient());

  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [availableClubs, setAvailableClubs] = useState<ClubOption[]>([]);
  const [toasts, setToasts] = useState<{ id: string; message: string; isExiting?: boolean }[]>([]);

  // Create event modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createClub, setCreateClub] = useState('');
  const [createCategory, setCreateCategory] = useState<string>('General');
  const [createVenue, setCreateVenue] = useState('');
  const [createTimePicker, setCreateTimePicker] = useState('');
  const [createEndTimePicker, setCreateEndTimePicker] = useState('');
  const [createHasEndTime, setCreateHasEndTime] = useState(true);
  const [createSlotsCapacity, setCreateSlotsCapacity] = useState('');
  const [createEntryType, setCreateEntryType] = useState('Digital Pass Required');
  const [createDescription, setCreateDescription] = useState('');
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Edit event modal state
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventPass | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editClub, setEditClub] = useState('');
  const [editCategory, setEditCategory] = useState<string>('General');
  const [editVenue, setEditVenue] = useState('');
  const [editTimePicker, setEditTimePicker] = useState('');
  const [editEndTimePicker, setEditEndTimePicker] = useState('');
  const [editHasEndTime, setEditHasEndTime] = useState(true);
  const [editSlotsCapacity, setEditSlotsCapacity] = useState('');
  const [editEntryType, setEditEntryType] = useState('');
  const [editDescription, setEditDescription] = useState('');

  // Delete event confirmation modal state
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState<EventPass | null>(null);

  // Bulk Delete All state (Strictly Developer only)
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [deleteAllLoading, setDeleteAllLoading] = useState(false);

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

  const dismissToast = (id: string) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, isExiting: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 300);
  };

  const showToast = (message: string) => {
    const id = `toast-${Date.now()}`;
    setToasts((prev) => [{ id, message }, ...prev]);
    setTimeout(() => {
      dismissToast(id);
    }, 4500);
  };

  const handleOpenCreate = () => {
    setCreateTitle('');
    setCreateClub(user?.full_name ? `${user.full_name}'s Club` : 'General Club Council');
    setCreateCategory('General');
    setCreateVenue('Seminar Hall 1');
    const defaultDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const defaultPicker = `${defaultDate.getFullYear()}-${pad(defaultDate.getMonth() + 1)}-${pad(defaultDate.getDate())}T10:00`;
    setCreateTimePicker(defaultPicker);
    setCreateEndTimePicker(defaultPicker);
    setCreateHasEndTime(true);
    setCreateSlotsCapacity('');
    setCreateEntryType('Digital Pass Required');
    setCreateDescription('');
    setModalError(null);
    setIsCreateOpen(true);
  };

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTitle.trim() || !createClub.trim() || !createVenue.trim() || !createTimePicker) {
      setModalError('Title, Club, Venue, and Start Time are required.');
      return;
    }

    if (createHasEndTime) {
      if (!createEndTimePicker) {
        setModalError('End date and time is required when "Include End Time" is checked.');
        return;
      }
      if (createTimePicker === createEndTimePicker) {
        setModalError('End time cannot be the exact same as start time. Please select an end time after the start time.');
        return;
      }
      if (new Date(createEndTimePicker).getTime() < new Date(createTimePicker).getTime()) {
        setModalError('End time must be after the start time.');
        return;
      }
    }

    let capNum: number | null = null;
    if (createSlotsCapacity.trim()) {
      capNum = parseInt(createSlotsCapacity.trim(), 10);
      if (isNaN(capNum) || capNum < 1) {
        setModalError('Slots / Capacity must be a positive number.');
        return;
      }
    }

    setModalLoading(true);
    setModalError(null);

    try {
      const timeString = formatEventRange(createTimePicker, createEndTimePicker, createHasEndTime);
      const isWaitlist = capNum !== null && 0 >= capNum;
      let slotsInfo = 'Open Entry';
      if (capNum !== null) {
        slotsInfo = isWaitlist ? 'Waitlist' : `0/${capNum} slots`;
      }

      const newEvent: EventPass = {
        id: `event-${Date.now()}`,
        title: createTitle.trim(),
        club: createClub.trim(),
        venue: createVenue.trim(),
        time: timeString,
        startTime: new Date(createTimePicker).toISOString(),
        endTime: createHasEndTime && createEndTimePicker ? new Date(createEndTimePicker).toISOString() : null,
        hasEndTime: createHasEndTime,
        slotsCapacity: capNum,
        registeredCount: 0,
        isWaitlist,
        slotsInfo,
        entryType: createEntryType.trim() || 'Digital Pass Required',
        category: createCategory || 'General',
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
      showToast(`Event "${newEvent.title}" published to campus calendar.`);
    } catch (err: any) {
      setModalError(err.message || 'Failed to create event.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleOpenEdit = (event: EventPass) => {
    setEditingEvent(event);
    setEditTitle(event.title);
    setEditClub(event.club);
    setEditCategory(event.category || 'General');
    setEditVenue(event.venue);
    const startPicker = event.startTime ? parseEventTimeToPicker(event.startTime) : parseEventTimeToPicker(event.time);
    setEditTimePicker(startPicker);
    const hasEnd = event.hasEndTime ?? Boolean(event.endTime);
    setEditHasEndTime(hasEnd);
    setEditEndTimePicker(
      event.endTime ? parseEventTimeToPicker(event.endTime) : startPicker
    );
    setEditSlotsCapacity(
      event.slotsCapacity !== null && event.slotsCapacity !== undefined
        ? String(event.slotsCapacity)
        : ''
    );
    setEditEntryType(event.entryType || 'Digital Pass Required');
    setEditDescription(event.description || '');
    setModalError(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;

    if (!editTitle.trim() || !editClub.trim() || !editVenue.trim() || !editTimePicker) {
      setModalError('Title, Club, Venue, and Start Time are required.');
      return;
    }

    if (editHasEndTime) {
      if (!editEndTimePicker) {
        setModalError('End date and time is required when "Include End Time" is checked.');
        return;
      }
      if (editTimePicker === editEndTimePicker) {
        setModalError('End time cannot be the exact same as start time. Please select an end time after the start time.');
        return;
      }
      if (new Date(editEndTimePicker).getTime() < new Date(editTimePicker).getTime()) {
        setModalError('End time must be after the start time.');
        return;
      }
    }

    let capNum: number | null = null;
    if (editSlotsCapacity.trim()) {
      capNum = parseInt(editSlotsCapacity.trim(), 10);
      if (isNaN(capNum) || capNum < 1) {
        setModalError('Slots / Capacity must be a positive number.');
        return;
      }
    }

    setModalLoading(true);
    setModalError(null);

    try {
      const timeString = formatEventRange(editTimePicker, editEndTimePicker, editHasEndTime);
      const regCount = editingEvent.registeredCount || 0;
      const isWaitlist = capNum !== null && regCount >= capNum;
      let slotsInfo = 'Open Entry';
      if (capNum !== null) {
        slotsInfo = isWaitlist ? 'Waitlist' : `${regCount}/${capNum} slots`;
      }

      const updated: EventPass = {
        ...editingEvent,
        title: editTitle.trim(),
        club: editClub.trim(),
        venue: editVenue.trim(),
        time: timeString,
        startTime: new Date(editTimePicker).toISOString(),
        endTime: editHasEndTime && editEndTimePicker ? new Date(editEndTimePicker).toISOString() : null,
        hasEndTime: editHasEndTime,
        slotsCapacity: capNum,
        registeredCount: regCount,
        isWaitlist,
        slotsInfo,
        entryType: editEntryType.trim(),
        category: editCategory || 'General',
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
      showToast(`Event "${updated.title}" updated successfully.`);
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
      showToast(`Event "${deletingEvent.title}" removed from calendar.`);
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

      if (onDeleteEvent) {
        events.forEach((ev) => onDeleteEvent(ev.id));
      }
      setIsDeleteAllOpen(false);
      showToast('All campus events have been deleted.');
    } catch (err: any) {
      showToast(err.message || 'Failed to delete all events.');
    } finally {
      setDeleteAllLoading(false);
    }
  };

  const handleToggleSave = (eventId: string, title: string) => {
    if (onToggleSaveEvent) {
      onToggleSaveEvent(eventId);
    }
    const current = events.find((e) => e.id === eventId);
    showToast(current?.saved ? `Removed "${title}" from saved passes.` : `Saved "${title}" to your passes.`);
  };

  const [reportingEvent, setReportingEvent] = useState<EventPass | null>(null);

  const handleReport = (event: EventPass) => {
    setReportingEvent(event);
  };

  const filteredEvents = events.filter((event) => {
    const query = searchTerm.toLowerCase();
    const matchesSearch =
      event.title.toLowerCase().includes(query) ||
      event.club.toLowerCase().includes(query) ||
      event.venue.toLowerCase().includes(query) ||
      (event.category && event.category.toLowerCase().includes(query));

    if (!matchesSearch) return false;

    if (filterCategory !== 'All') {
      const selected = filterCategory.toLowerCase();
      const cat = (event.category || '').toLowerCase();
      const club = (event.club || '').toLowerCase();

      if (selected === 'entrepreneurship' || selected === 'enterpunership') {
        const matches =
          cat.includes('entrepreneur') ||
          cat.includes('enterpuner') ||
          club.includes('entrepreneur') ||
          club.includes('startup');
        if (!matches) return false;
      } else if (selected === 'genai') {
        const matches =
          cat.includes('genai') ||
          cat === 'ai' ||
          club.includes('genai') ||
          club.includes('ai');
        if (!matches) return false;
      } else {
        const matches = cat === selected || cat.includes(selected) || club.includes(selected);
        if (!matches) return false;
      }
    }

    return true;
  });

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

          {!isStudent && (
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

      {/* 2. Floating Toasts */}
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

              {/* Progress indicator shrinking and fading to the left */}
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-100/70 dark:bg-emerald-950/40 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 animate-shrink-progress"
                  style={{
                    ['--toast-duration' as any]: '4500ms',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. Filter Bar & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-surface-container pb-3">
        <div className="flex items-center overflow-x-auto gap-2 no-scrollbar py-1">
          {EVENT_CATEGORIES.map((cat) => {
            const count =
              cat === 'All'
                ? events.length
                : events.filter((e) => {
                    const evCat = (e.category || '').toLowerCase();
                    const evClub = (e.club || '').toLowerCase();
                    const target = cat.toLowerCase();
                    if (target === 'entrepreneurship') {
                      return (
                        evCat.includes('entrepreneur') ||
                        evCat.includes('enterpuner') ||
                        evClub.includes('entrepreneur') ||
                        evClub.includes('startup')
                      );
                    }
                    if (target === 'genai') {
                      return (
                        evCat.includes('genai') ||
                        evCat === 'ai' ||
                        evClub.includes('genai') ||
                        evClub.includes('ai')
                      );
                    }
                    return (
                      evCat === target ||
                      evCat.includes(target) ||
                      evClub.includes(target)
                    );
                  }).length;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full font-sans text-xs font-medium transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  filterCategory === cat
                    ? 'bg-primary text-on-primary shadow-xs font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    filterCategory === cat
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

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search events, clubs, venues..."
            className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
          />
        </div>
      </div>

      {/* 4. Events Grid */}
      {isLoading && events.length === 0 ? (
        <EventsGridSkeleton count={6} />
      ) : filteredEvents.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-surface-container p-12 text-center space-y-2">
          <CalendarDays className="w-12 h-12 text-outline mx-auto" />
          <h3 className="text-base font-semibold text-primary font-sans">No events found</h3>
          <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
            Try adjusting your search query or tab filters to view other scheduled campus activities.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEvents.map((event) => (
            <div
              key={event.id}
              id={`event-${event.id}`}
              className="bg-surface-container-lowest rounded-2xl border border-surface-container p-5 shadow-xs hover:border-primary/40 transition-all flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                {/* Header row: Entry type badge, Slots & 3-dot menu */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                      {event.entryType || 'Event Pass'}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                      {event.category || 'General'}
                    </span>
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

                        {!isStudent && (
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
                              onClick={() => handleReport(event)}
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

                {/* Description if present */}
                {event.description && (
                  <p className="text-xs text-on-surface-variant font-sans line-clamp-2 leading-relaxed">
                    {event.description}
                  </p>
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

              {/* Card Footer: Pass code & View button */}
              <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-on-surface-variant">
                  Pass: {event.passCode}
                </span>

                <button
                  type="button"
                  onClick={() => onViewPass && onViewPass(event)}
                  className="px-4 py-1.5 bg-primary text-on-primary hover:bg-primary-container rounded-full font-sans text-xs font-medium flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>View Pass</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">
                  Organizing Club <span className="text-rose-500">*</span>
                </Label>
                {availableClubs.length > 0 ? (
                  <div className="space-y-1.5">
                    <select
                      value={createClub}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCreateClub(val);
                        const match = availableClubs.find((c) => c.name === val);
                        if (match && match.tag) {
                          const tagMatch = EVENT_CATEGORIES.find(
                            (c) => c.toLowerCase() === match.tag?.toLowerCase()
                          );
                          if (tagMatch) setCreateCategory(tagMatch);
                        }
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      {availableClubs.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name} {c.tag ? `[Tag: ${c.tag}]` : ''}
                        </option>
                      ))}
                      <option value="custom">Other / Custom Club...</option>
                    </select>
                    {!availableClubs.some((c) => c.name === createClub) && (
                      <Input
                        value={createClub === 'custom' ? '' : createClub}
                        onChange={(e) => setCreateClub(e.target.value)}
                        placeholder="Enter custom club name"
                        className="rounded-xl border-outline-variant text-xs"
                        required
                      />
                    )}
                  </div>
                ) : (
                  <Input
                    value={createClub}
                    onChange={(e) => setCreateClub(e.target.value)}
                    placeholder="e.g. General Club Council"
                    className="rounded-xl border-outline-variant text-xs"
                    required
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">
                  Category <span className="text-rose-500">*</span>
                </Label>
                <select
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {EVENT_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Venue / Location <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={createVenue}
                onChange={(e) => setCreateVenue(e.target.value)}
                placeholder="e.g. Ground South"
                className="rounded-xl border-outline-variant text-xs"
                required
              />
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
                  Slots / Capacity <span className="text-[10px] text-secondary font-normal">(unfilled = unlimited)</span>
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
                <Label className="text-xs font-semibold text-on-surface">Entry Requirement</Label>
                <Input
                  value={createEntryType}
                  onChange={(e) => setCreateEntryType(e.target.value)}
                  placeholder="e.g. Digital Pass Required"
                  className="rounded-xl border-outline-variant text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Description (Optional)</Label>
              <Textarea
                value={createDescription}
                onChange={(e) => setCreateDescription(e.target.value)}
                placeholder="Guidelines, requirements, or agenda for attendees..."
                className="rounded-xl border-outline-variant text-xs"
                rows={3}
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-xl"
                disabled={modalLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={modalLoading}
                className="rounded-xl bg-primary hover:bg-primary/90 text-on-primary flex items-center gap-1.5"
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
              Update schedule, venue, capacity, or entry rules.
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">
                  Organizing Club <span className="text-rose-500">*</span>
                </Label>
                {availableClubs.length > 0 ? (
                  <div className="space-y-1.5">
                    <select
                      value={editClub}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditClub(val);
                        const match = availableClubs.find((c) => c.name === val);
                        if (match && match.tag) {
                          const tagMatch = EVENT_CATEGORIES.find(
                            (c) => c.toLowerCase() === match.tag?.toLowerCase()
                          );
                          if (tagMatch) setEditCategory(tagMatch);
                        }
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      {availableClubs.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name} {c.tag ? `[Tag: ${c.tag}]` : ''}
                        </option>
                      ))}
                      <option value="custom">Other / Custom Club...</option>
                    </select>
                    {!availableClubs.some((c) => c.name === editClub) && (
                      <Input
                        value={editClub === 'custom' ? '' : editClub}
                        onChange={(e) => setEditClub(e.target.value)}
                        placeholder="Enter custom club name"
                        className="rounded-xl border-outline-variant text-xs"
                        required
                      />
                    )}
                  </div>
                ) : (
                  <Input
                    value={editClub}
                    onChange={(e) => setEditClub(e.target.value)}
                    className="rounded-xl border-outline-variant text-xs"
                    required
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">
                  Category <span className="text-rose-500">*</span>
                </Label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {EVENT_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Venue / Location <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={editVenue}
                onChange={(e) => setEditVenue(e.target.value)}
                className="rounded-xl border-outline-variant text-xs"
                required
              />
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
                  Slots / Capacity <span className="text-[10px] text-secondary font-normal">(unfilled = unlimited)</span>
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
                <Label className="text-xs font-semibold text-on-surface">Entry Requirement</Label>
                <Input
                  value={editEntryType}
                  onChange={(e) => setEditEntryType(e.target.value)}
                  placeholder="e.g. Digital Pass Required"
                  className="rounded-xl border-outline-variant text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Description (Optional)</Label>
              <Textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="rounded-xl border-outline-variant text-xs"
                rows={3}
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                className="rounded-xl"
                disabled={modalLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={modalLoading}
                className="rounded-xl bg-primary hover:bg-primary/90 text-on-primary flex items-center gap-1.5"
              >
                {modalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Changes</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DELETE EVENT DIALOG */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>Delete Campus Event</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Are you sure you want to delete this event from the campus calendar?
            </DialogDescription>
          </DialogHeader>

          {deletingEvent && (
            <div className="p-3.5 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
              <p className="font-semibold text-on-surface">{deletingEvent.title}</p>
              <p className="text-on-surface-variant font-mono">{deletingEvent.club} • {deletingEvent.time}</p>
            </div>
          )}

          <DialogFooter className="gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDeleteOpen(false)}
              className="rounded-xl"
              disabled={modalLoading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={modalLoading}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5"
            >
              {modalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Delete Event</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE ALL EVENTS DIALOG (Developer Only) */}
      <Dialog open={isDeleteAllOpen} onOpenChange={setIsDeleteAllOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>Purge All Campus Events</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Are you sure you want to permanently delete ALL {events.length} campus events? This developer action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300">
            <strong>Warning:</strong> All upcoming events and passes will be cleared from the database immediately.
          </div>

          <DialogFooter className="gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDeleteAllOpen(false)}
              className="rounded-xl"
              disabled={deleteAllLoading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDeleteAll}
              disabled={deleteAllLoading}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5"
            >
              {deleteAllLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Delete All Events</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
            showToast(msg);
          }}
        />
      )}
    </div>
  );
}
