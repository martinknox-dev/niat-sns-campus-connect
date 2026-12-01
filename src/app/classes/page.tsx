'use client'

import dynamic from 'next/dynamic'
import { ClubManagementGridSkeleton } from '@/components/skeletons/CampusSkeletons'

const ClassesManagementView = dynamic(
  () => import('@/components/views/ClassesManagementView').then((m) => m.ClassesManagementView),
  {
    loading: () => <ClubManagementGridSkeleton count={4} />,
  }
)

export default function ClassesPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
      <ClassesManagementView />
    </div>
  )
}
