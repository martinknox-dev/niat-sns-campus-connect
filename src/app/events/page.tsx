'use client'

import dynamic from 'next/dynamic'
import { useCampus } from '@/components/dashboard/CampusDataContext'
import { EventsGridSkeleton } from '@/components/skeletons/CampusSkeletons'

const EventsPageView = dynamic(
  () => import('@/components/views/EventsPageView').then((m) => m.EventsPageView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <EventsGridSkeleton count={6} />
      </div>
    ),
  }
)

export default function EventsPage() {
  const {
    student,
    decoratedEvents,
    addEvent,
    editEvent,
    deleteEvent,
    clearAllEvents,
    registerForEvent,
    cancelRegistration,
    handleToggleSaveEvent,
    handleViewPass,
    refreshCampusData,
    isLoading,
  } = useCampus()

  return (
    <EventsPageView
      student={student}
      events={decoratedEvents}
      onAddEvent={addEvent}
      onEditEvent={editEvent}
      onDeleteEvent={deleteEvent}
      onClearAllEvents={clearAllEvents}
      onToggleSaveEvent={handleToggleSaveEvent}
      onViewPass={handleViewPass}
      onRegisterEvent={registerForEvent}
      onCancelRegistration={cancelRegistration}
      onRefreshEvents={refreshCampusData}
      isLoading={isLoading}
    />
  )
}
