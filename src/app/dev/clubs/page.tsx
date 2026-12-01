'use client'

import dynamic from 'next/dynamic'
import { ClubManagementGridSkeleton } from '@/components/skeletons/CampusSkeletons'

const ClubManagementView = dynamic(
  () => import('@/components/dev/ClubManagementView').then((m) => m.ClubManagementView),
  {
    loading: () => <ClubManagementGridSkeleton count={6} />,
  }
)

export default function DevClubsPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
      <ClubManagementView />
    </div>
  )
}
