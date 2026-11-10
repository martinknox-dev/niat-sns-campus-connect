'use client';

import React, { useState } from 'react';
import {
  StudentProfile,
  Notice,
  ComplianceForm,
  SubmittedFormRecord,
  EventPass,
  DashboardView,
} from '@/types';
import { TopNavbar } from '../layout/TopNavbar';
import { SidebarNav } from '../layout/SidebarNav';
import { FeedContainer } from '../feed/FeedContainer';
import { FormsComplianceView } from '../forms/FormsComplianceView';
import { AccountManagementView } from '../dev/AccountManagementView';
import { ClubManagementView } from '../dev/ClubManagementView';
import { SystemLogsView } from '../dev/SystemLogsView';
import { useCampusData } from '@/hooks/useCampusData';

interface DashboardShellProps {
  student: StudentProfile;
  initialNotices?: Notice[];
  initialForms?: ComplianceForm[];
  initialHistory?: SubmittedFormRecord[];
  initialEventPasses?: EventPass[];
}

export function DashboardShell({
  student,
  initialNotices = [],
  initialForms = [],
  initialHistory = [],
  initialEventPasses = [],
}: DashboardShellProps) {
  const [currentView, setCurrentView] = useState<DashboardView>('feed');
  const {
    notices,
    forms,
    history,
    completeForm,
    undoCompleteForm,
    isLoading,
  } = useCampusData(student);

  // Use live Supabase records as primary source
  const activeNotices = isLoading && notices.length === 0 ? initialNotices : notices;
  const activeForms = isLoading && forms.length === 0 ? initialForms : forms;
  const activeHistory = isLoading && history.length === 0 ? initialHistory : history;

  // Dynamic count of pending forms relevant to student's section
  const pendingFormsCount = activeForms.filter(
    (f) =>
      f.status === 'pending' &&
      (f.targetSection === 'ALL' || f.targetSection === student.section)
  ).length;

  return (
    <div className="min-h-screen bg-surface">
      {/* 1. Global Top Navigation Bar */}
      <TopNavbar student={student} />

      {/* 2. Side Navigation Rail (w-72 width preventing badge overlap) */}
      <SidebarNav
        currentView={currentView}
        onSelectView={setCurrentView}
        pendingFormsCount={pendingFormsCount}
      />

      {/* 3. Main Dynamic Canvas Area (Offset by sidebar w-72 and header h-16) */}
      <div className="pl-72">
        <main className="w-full pt-16 bg-surface min-h-screen">
          {currentView === 'feed' && (
            <FeedContainer
              student={student}
              initialNotices={activeNotices}
              complianceForms={activeForms.filter(
                (f) =>
                  f.status === 'pending' &&
                  (f.targetSection === 'ALL' || f.targetSection === student.section)
              )}
              eventPasses={initialEventPasses}
            />
          )}

          {currentView === 'forms' && (
            <FormsComplianceView
              student={student}
              forms={activeForms}
              completedHistory={activeHistory}
              onCompleteForm={completeForm}
              onUndoComplete={undoCompleteForm}
            />
          )}

          {currentView === 'dev-accounts' && (
            <div className="max-w-7xl mx-auto px-6 py-8">
              <AccountManagementView />
            </div>
          )}

          {currentView === 'dev-clubs' && (
            <div className="max-w-7xl mx-auto px-6 py-8">
              <ClubManagementView />
            </div>
          )}

          {currentView === 'dev-logs' && (
            <div className="max-w-7xl mx-auto px-6 py-8">
              <SystemLogsView />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
