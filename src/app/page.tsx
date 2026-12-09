'use client'

import { useCampus } from '@/components/dashboard/CampusDataContext'
import { FeedContainer } from '@/components/feed/FeedContainer'
import { useAuth } from '@/context/AuthContext'
import { matchesTargetAudience } from '@/lib/utils'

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
            matchesTargetAudience({
              targetSection: f.targetSection,
              targetClassIds: f.targetClassIds,
              userSection: student.section,
              userClassId: student.classId,
            }))
      )}
      eventPasses={decoratedEvents}
      isLoading={isLoading}
    />
  )
}
