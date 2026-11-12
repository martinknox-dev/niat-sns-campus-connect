'use client'

import dynamic from 'next/dynamic'
import { useCampus } from '@/components/dashboard/CampusDataContext'
import { ReportsManagementSkeleton } from '@/components/skeletons/CampusSkeletons'

const ReportsManagementView = dynamic(
  () => import('@/components/views/ReportsManagementView').then((m) => m.ReportsManagementView),
  {
    loading: () => <ReportsManagementSkeleton />,
  }
)

export default function ReportsPage() {
  const { student, reports, updateReportStatus, deleteReport, clearAllReports, isLoading } = useCampus()

  return (
    <ReportsManagementView
      student={student}
      reports={reports}
      onUpdateStatus={updateReportStatus}
      onDeleteReport={deleteReport}
      onClearAllReports={clearAllReports}
      isLoading={isLoading}
    />
  )
}
