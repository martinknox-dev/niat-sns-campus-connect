'use client'

import dynamic from 'next/dynamic'
import { SystemLogsTableSkeleton } from '@/components/skeletons/CampusSkeletons'

const SystemLogsView = dynamic(
  () => import('@/components/dev/SystemLogsView').then((m) => m.SystemLogsView),
  {
    loading: () => <SystemLogsTableSkeleton rows={6} />,
  }
)

export default function DevLogsPage() {
  return (
    <div className="max-w-7xl mx-auto px-6 py-8">
      <SystemLogsView />
    </div>
  )
}
