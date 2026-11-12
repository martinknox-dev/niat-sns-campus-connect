'use client'

import dynamic from 'next/dynamic'
import { useCampus } from '@/components/dashboard/CampusDataContext'
import { FormsGridSkeleton } from '@/components/skeletons/CampusSkeletons'

const FormsComplianceView = dynamic(
  () => import('@/components/forms/FormsComplianceView').then((m) => m.FormsComplianceView),
  {
    loading: () => (
      <div className="max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg">
        <FormsGridSkeleton count={4} />
      </div>
    ),
  }
)

export default function FormsPage() {
  const { student, activeForms, activeHistory, completeForm, undoCompleteForm, isLoading } = useCampus()

  return (
    <FormsComplianceView
      student={student}
      forms={activeForms}
      completedHistory={activeHistory}
      onCompleteForm={completeForm}
      onUndoComplete={undoCompleteForm}
      isLoading={isLoading}
    />
  )
}
