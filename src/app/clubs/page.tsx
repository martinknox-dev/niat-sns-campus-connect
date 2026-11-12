'use client'

import dynamic from 'next/dynamic'
import { ClubsGridSkeleton } from '@/components/skeletons/CampusSkeletons'

const ClubsDirectoryView = dynamic(
  () => import('@/components/views/ClubsDirectoryView').then((m) => m.ClubsDirectoryView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <ClubsGridSkeleton count={6} />
      </div>
    ),
  }
)

export default function ClubsPage() {
  return <ClubsDirectoryView />
}
