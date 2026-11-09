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

interface DashboardShellProps {
  student: StudentProfile;
  initialNotices: Notice[];
  initialForms: ComplianceForm[];
  initialHistory: SubmittedFormRecord[];
  initialEventPasses: EventPass[];
}

export function DashboardShell({
  student,
  initialNotices,
  initialForms,
  initialHistory,
  initialEventPasses,
}: DashboardShellProps) {
  const [currentView, setCurrentView] = useState<DashboardView>('feed');
  const [forms, setForms] = useState<ComplianceForm[]>(initialForms);
  const [history, setHistory] = useState<SubmittedFormRecord[]>(initialHistory);

  // Dynamic count of pending forms relevant to student's section
  const pendingFormsCount = forms.filter(
    (f) =>
      f.status === 'pending' &&
      (f.targetSection === 'ALL' || f.targetSection === student.section)
  ).length;

  // Handle marking a form as submitted/completed
  const handleCompleteForm = (formId: string) => {
    const targetForm = forms.find((f) => f.id === formId);
    if (!targetForm) return;

    // 1. Update form status in active forms list
    setForms((prevForms) =>
      prevForms.map((f) =>
        f.id === formId
          ? { ...f, status: 'completed' as const, submittedAt: 'Just now' }
          : f
      )
    );

    // 2. Append new record to submission history without "• Verified" (strictly "Just now")
    const newRecord: SubmittedFormRecord = {
      id: `sub-${Date.now()}`,
      formId: targetForm.id,
      title: targetForm.title,
      issuer: targetForm.issuer,
      category: targetForm.category || 'Academic & LMS',
      formType: targetForm.formType,
      description: targetForm.description,
      deadline: targetForm.deadline,
      prefillBaseUrl: targetForm.prefillBaseUrl,
      customTsvPayload: targetForm.customTsvPayload,
      submittedAt: 'Just now', // Strictly "Just now" (No "• Verified")
      status: 'Verified Submitted',
    };

    setHistory((prev) => [newRecord, ...prev]);
  };

  // Handle undoing a completed submission
  const handleUndoComplete = (formId: string) => {
    // 1. Restore form status back to pending
    setForms((prevForms) =>
      prevForms.map((f) =>
        f.id === formId ? { ...f, status: 'pending' as const, submittedAt: undefined } : f
      )
    );

    // 2. Remove from submission history
    setHistory((prevHistory) =>
      prevHistory.filter((item) => item.formId !== formId)
    );
  };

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
          {currentView === 'feed' ? (
            <FeedContainer
              student={student}
              initialNotices={initialNotices}
              complianceForms={forms.filter(
                (f) =>
                  f.status === 'pending' &&
                  (f.targetSection === 'ALL' || f.targetSection === student.section)
              )}
              eventPasses={initialEventPasses}
            />
          ) : (
            <FormsComplianceView
              student={student}
              forms={forms}
              completedHistory={history}
              onCompleteForm={handleCompleteForm}
              onUndoComplete={handleUndoComplete}
            />
          )}
        </main>
      </div>
    </div>
  );
}
