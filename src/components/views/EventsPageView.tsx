'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { CalendarDays, Plus, Search, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { EventsGridSkeleton } from '@/components/skeletons/CampusSkeletons';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { EmptyState } from '@/components/shared/EmptyState';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { SortDropdown } from '@/components/ui/sort-dropdown';
import { EventFormDialog } from '@/components/events/EventFormDialog';
import { EventCard } from '@/features/events/components/EventCard';
import { EventDetailsDialog } from '@/features/events/components/EventDetailsDialog';
import { useEventsPage } from '@/features/events/hooks/useEventsPage';
import {
  EVENT_SORT_OPTIONS,
  PRESET_VENUES,
  SUGGESTED_EVENT_TAGS,
  type EventSortOption,
  type EventsPageViewProps,
} from '@/features/events/types';
import { toast } from 'sonner';

const EventAttendanceModal = dynamic(
  () => import('@/components/modals/EventAttendanceModal').then((m) => m.EventAttendanceModal),
  { ssr: false }
);

export { PRESET_VENUES, SUGGESTED_EVENT_TAGS };
export type { EventSortOption };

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
  const {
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
    clubFilter,
    setClubFilter,
    clubOptions,
    participationFilter,
    setParticipationFilter,
    participationOptions,
    entryTypeFilter,
    setEntryTypeFilter,
    entryTypeOptions,
    availabilityFilter,
    setAvailabilityFilter,
    availabilityOptions,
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
  } = useEventsPage({
    events,
    onDeleteEvent,
    onClearAllEvents,
    onToggleSaveEvent,
    onViewPass,
    onRegisterEvent,
    onCancelRegistration,
  });

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-space-lg">
      {/* 1. Header Banner */}
      <PageHeaderCard
        variant="inline"
        icon={<CalendarDays className="w-7 h-7 text-primary" />}
        title="Campus Events & Passes"
        description="Discover upcoming hackathons, autonomous flight trials, workshops, and guest lectures."
        actions={
          <>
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
          </>
        }
      />

      {/* 2. Status Segmented Tabs & Sort/Search */}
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

          <SortDropdown options={EVENT_SORT_OPTIONS} value={sortOption} onChange={setSortOption} />
        </div>
      </div>

      {/* 3. Filter Bar & Categories */}
      {(dynamicCategories.length > 2 ||
        clubOptions.length > 1 ||
        participationOptions.length > 1 ||
        entryTypeOptions.length > 1 ||
        availabilityOptions.length > 1) && (
        <div className="space-y-2.5 border-b border-surface-container pb-3">
          {dynamicCategories.length > 2 && (
            <div className="flex items-center overflow-x-auto gap-2 no-scrollbar py-1">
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
          )}

          {(clubOptions.length > 1 ||
            participationOptions.length > 1 ||
            entryTypeOptions.length > 1 ||
            availabilityOptions.length > 1) && (
            <div className="flex flex-wrap items-center gap-2">
              <FacetSelect
                label="Club"
                value={clubFilter}
                onChange={setClubFilter}
                options={clubOptions}
                allLabel="All Clubs"
              />
              <FacetSelect
                label="Format"
                value={participationFilter}
                onChange={setParticipationFilter}
                options={participationOptions}
                allLabel="All Formats"
              />
              <FacetSelect
                label="Entry"
                value={entryTypeFilter}
                onChange={setEntryTypeFilter}
                options={entryTypeOptions}
                allLabel="All Entry Types"
              />
              <FacetSelect
                label="Slots"
                value={availabilityFilter}
                onChange={setAvailabilityFilter}
                options={availabilityOptions}
                allLabel="All Availability"
              />
            </div>
          )}
        </div>
      )}

      {/* 4. Events Grid */}
      {isLoading && events.length === 0 ? (
        <EventsGridSkeleton count={6} />
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="w-12 h-12" />}
          title={statusTab === 'upcoming' ? 'No upcoming events found' : 'No ended events found'}
          description={
            statusTab === 'upcoming'
              ? 'Try adjusting your search query or tab filters to view other scheduled campus activities.'
              : 'Past events and concluded campus sessions will appear archived here.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEvents.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              viewStat={eventViewStats[event.id]}
              canManageThisEvent={canManageEvent(event)}
              canManageAttendance={canManageAttendance(event)}
              canReport={canReport}
              isRegistering={registeringEventId === event.id}
              onRecordView={recordEventView}
              onToggleSave={handleToggleSave}
              onManageAttendance={setAttendanceEvent}
              onCancelRegistration={setCancellingEvent}
              onEdit={handleOpenEdit}
              onDelete={handleOpenDelete}
              onReport={setReportingEvent}
              onReadMore={setSelectedEventForDetails}
              onViewPass={onViewPass}
              onRegister={handleRegisterClick}
            />
          ))}
        </div>
      )}

      <EventDetailsDialog
        event={selectedEventForDetails}
        onClose={() => setSelectedEventForDetails(null)}
        canManageAttendance={Boolean(
          selectedEventForDetails && canManageAttendance(selectedEventForDetails)
        )}
        registeringEventId={registeringEventId}
        onManageAttendance={setAttendanceEvent}
        onCancelRegistration={setCancellingEvent}
        onViewPass={onViewPass}
        onRegister={handleRegisterClick}
      />

      <EventFormDialog
        mode={formDialogMode || 'create'}
        open={formDialogMode !== null}
        onOpenChange={(open) => {
          if (!open) {
            setFormDialogMode(null);
            setEditingEvent(null);
          }
        }}
        student={student}
        availableClubs={availableClubs}
        isClubLocked={isClubLocked}
        lockedClubName={lockedClubName}
        initialEvent={editingEvent}
        onAddEvent={onAddEvent}
        onEditEvent={onEditEvent}
      />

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

      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Campus Events"
        confirmLabel="Delete All Events"
        isLoading={deleteAllLoading}
        description="Are you sure you want to permanently delete ALL campus events? All upcoming events and passes will be cleared from the database immediately. This developer action cannot be undone."
      />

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

      {Boolean(attendanceEvent) && (
        <EventAttendanceModal
          isOpen={Boolean(attendanceEvent)}
          event={attendanceEvent}
          onClose={() => setAttendanceEvent(null)}
        />
      )}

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
