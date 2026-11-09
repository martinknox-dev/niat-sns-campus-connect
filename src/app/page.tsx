import React from 'react';
import { DashboardShell } from '@/components/dashboard/DashboardShell';
import {
  MOCK_STUDENT,
  MOCK_NOTICES,
  MOCK_COMPLIANCE_FORMS,
  MOCK_SUBMISSION_HISTORY,
  MOCK_EVENT_PASSES,
} from '@/data/mockCampusData';

export default function HomePage() {
  return (
    <DashboardShell
      student={MOCK_STUDENT}
      initialNotices={MOCK_NOTICES}
      initialForms={MOCK_COMPLIANCE_FORMS}
      initialHistory={MOCK_SUBMISSION_HISTORY}
      initialEventPasses={MOCK_EVENT_PASSES}
    />
  );
}
