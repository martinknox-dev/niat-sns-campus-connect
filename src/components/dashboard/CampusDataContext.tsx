'use client'

import { createContext, useContext } from 'react'
import type {
  StudentProfile,
  Notice,
  ComplianceForm,
  SubmittedFormRecord,
  EventPass,
  CampusReport,
} from '@/types'

export interface CampusContextType {
  student: StudentProfile
  notices: Notice[]
  forms: ComplianceForm[]
  history: SubmittedFormRecord[]
  events: EventPass[]
  reports: CampusReport[]
  activeNotices: Notice[]
  activeForms: ComplianceForm[]
  activeHistory: SubmittedFormRecord[]
  decoratedEvents: EventPass[]
  pendingFormsCount: number
  completeForm: (formId: string) => Promise<boolean>
  undoCompleteForm: (formId: string) => Promise<void>
  upsertForm: (form: ComplianceForm, mode: 'create' | 'edit') => void
  removeForm: (formId: string) => void
  refreshCampusData: () => Promise<void>
  addEvent: (event: Partial<EventPass>) => Promise<EventPass | null>
  editEvent: (event: EventPass) => Promise<boolean>
  deleteEvent: (eventId: string) => Promise<boolean>
  clearAllEvents: () => void
  registerForEvent: (eventId: string) => Promise<{
    success: boolean
    passCode?: string
    status?: 'registered' | 'waitlist' | 'attended'
    registeredCount?: number
    alreadyRegistered?: boolean
    message?: string
  }>
  cancelRegistration: (eventId: string) => Promise<boolean>
  updateReportStatus: (reportId: string, status: CampusReport['status']) => Promise<boolean>
  deleteReport: (reportId: string) => Promise<boolean>
  clearAllReports: () => void
  savedEventIds: Set<string>
  handleToggleSaveEvent: (eventId: string) => void
  handleViewPass: (pass: EventPass) => void
  isLoading: boolean
}

export const CampusDataContext = createContext<CampusContextType | null>(null)

export function useCampus(): CampusContextType {
  const context = useContext(CampusDataContext)
  if (!context) {
    throw new Error('useCampus must be used within a CampusDataProvider (DashboardShell)')
  }
  return context
}
