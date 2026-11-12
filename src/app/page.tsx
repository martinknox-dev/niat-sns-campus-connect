'use client'

import { useCampus } from '@/components/dashboard/CampusDataContext'
import { FeedContainer } from '@/components/feed/FeedContainer'

export default function HomePage() {
  const { student, activeNotices, activeForms, decoratedEvents, isLoading } = useCampus()

  return (
    <FeedContainer
      student={student}
      initialNotices={activeNotices}
      complianceForms={activeForms.filter(
        (f) =>
          f.status === 'pending' &&
          (f.targetSection === 'ALL' || f.targetSection === student.section)
      )}
      eventPasses={decoratedEvents}
      isLoading={isLoading}
    />
  )
}
