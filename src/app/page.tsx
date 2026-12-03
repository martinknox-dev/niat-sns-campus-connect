'use client'

import { useCampus } from '@/components/dashboard/CampusDataContext'
import { FeedContainer } from '@/components/feed/FeedContainer'
import { useAuth } from '@/context/AuthContext'

export default function HomePage() {
  const { isDeveloper, isFaculty } = useAuth()
  const { student, activeNotices, activeForms, decoratedEvents, isLoading } = useCampus()

  return (
    <FeedContainer
      student={student}
      initialNotices={activeNotices}
      complianceForms={activeForms.filter(
        (f) =>
          f.status === 'pending' &&
          (isDeveloper ||
            isFaculty ||
            f.targetSection === 'ALL' ||
            f.targetSection === student.section)
      )}
      eventPasses={decoratedEvents}
      isLoading={isLoading}
    />
  )
}
