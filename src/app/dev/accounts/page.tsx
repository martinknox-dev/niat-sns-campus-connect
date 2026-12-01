'use client'

import dynamic from 'next/dynamic'
import { AccountTableSkeleton } from '@/components/skeletons/CampusSkeletons'

const AccountManagementView = dynamic(
  () => import('@/components/dev/AccountManagementView').then((m) => m.AccountManagementView),
  {
    loading: () => <AccountTableSkeleton rows={6} />,
  }
)

export default function DevAccountsPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
      <AccountManagementView />
    </div>
  )
}
