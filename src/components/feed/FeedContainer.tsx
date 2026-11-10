'use client';

import React, { useState, useMemo } from 'react';
import { StudentProfile, Notice, ComplianceForm, EventPass } from '@/types';
import { AdvisoryBanner } from './AdvisoryBanner';
import { FeedControlBar, FeedCategoryTab } from './FeedControlBar';
import { CircularItem } from './CircularItem';
import { RightUtilityRail } from '../dashboard/RightUtilityRail';
import { DigitalPassModal } from '../modals/DigitalPassModal';
import { useAuth } from '@/context/AuthContext';

interface FeedContainerProps {
  student: StudentProfile;
  initialNotices: Notice[];
  complianceForms: ComplianceForm[];
  eventPasses: EventPass[];
}

export function FeedContainer({
  student,
  initialNotices,
  complianceForms,
  eventPasses,
}: FeedContainerProps) {
  const { isDeveloper, isFaculty, isGeneralPresident, canManageClub } = useAuth();
  const [activeTab, setActiveTab] = useState<FeedCategoryTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPass, setSelectedPass] = useState<EventPass | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // 1. Strict Internal Section & Review Workflow Status Filtering
  const visibleNotices = useMemo(() => {
    return initialNotices.filter((notice) => {
      // Status visibility guard:
      if (notice.status === 'pending_general_review') {
        const canSee =
          isDeveloper ||
          isGeneralPresident ||
          Boolean(notice.clubId && canManageClub(notice.clubId));
        if (!canSee) return false;
      } else if (notice.status === 'pending_faculty_review') {
        const canSee =
          isDeveloper ||
          isFaculty ||
          Boolean(notice.clubId && canManageClub(notice.clubId));
        if (!canSee) return false;
      } else if (notice.status === 'archived') {
        if (!isDeveloper) return false;
      }

      const audienceMatch =
        isDeveloper ||
        notice.targetSection === 'ALL' ||
        notice.targetSection === student.section;

      if (!audienceMatch) return false;

      // Tab category filter
      if (activeTab === 'priority' && !notice.isPinned && notice.category !== 'priority') {
        return false;
      }
      if (activeTab === 'workshops' && notice.category !== 'workshops') {
        return false;
      }
      if (activeTab === 'hackathons' && notice.category !== 'hackathons') {
        return false;
      }
      if (activeTab === 'inductions' && notice.category !== 'inductions') {
        return false;
      }

      // Search query filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = notice.title.toLowerCase().includes(query);
        const matchesSummary = notice.summary.toLowerCase().includes(query);
        const matchesClub = notice.issuerClub.toLowerCase().includes(query);
        const matchesAuthor = notice.authorName?.toLowerCase().includes(query);
        const matchesAdvisor = notice.advisorName?.toLowerCase().includes(query);
        const matchesCircular = notice.circularNo?.toLowerCase().includes(query);
        const matchesTags = notice.tags?.some((t) => t.toLowerCase().includes(query));

        return Boolean(
          matchesTitle ||
            matchesSummary ||
            matchesClub ||
            matchesAuthor ||
            matchesAdvisor ||
            matchesCircular ||
            matchesTags
        );
      }

      return true;
    });
  }, [
    initialNotices,
    activeTab,
    searchQuery,
    student.section,
    isDeveloper,
    isFaculty,
    isGeneralPresident,
    canManageClub,
  ]);

  const handleOpenPass = (pass: EventPass) => {
    setSelectedPass(pass);
    setIsModalOpen(true);
  };

  const hasEvents = eventPasses && eventPasses.length > 0;
  const hasForms = complianceForms && complianceForms.length > 0;
  const hasRightRail = hasEvents || hasForms;

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-space-lg">
      {/* 1. Global Campus Advisory Alert Banner */}
      <AdvisoryBanner />

      {/* 2. Feed Control Bar (Tabs, Search, Scope Indicators) */}
      <FeedControlBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        studentSection={student.section}
        noticeCount={visibleNotices.length}
      />

      {/* 3. Responsive Collapsible Content Layout:
          - Uses RightUtilityRail (floats right on desktop when items exist).
          - Notice cards / Circular items flow beside it and expand to full width once past the rail!
      */}
      <div className="w-full clearfix">
        {hasRightRail && (
          <RightUtilityRail
            student={student}
            events={eventPasses}
            forms={complianceForms}
            onViewPass={handleOpenPass}
            showFormsWidget={true}
          />
        )}

        {/* Central Content Feed Area: Compact Expandable Circulars */}
        <section aria-label="Notices Feed" className="space-y-3">
          {visibleNotices.length > 0 ? (
            visibleNotices.map((notice, idx) => (
              <CircularItem
                key={notice.id}
                notice={notice}
                defaultExpanded={idx === 0} // First item expanded by default for immediate context
              />
            ))
          ) : (
            <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-12 text-center space-y-2 border border-surface-container">
              <h3 className="font-sans text-headline-sm font-semibold text-primary">
                No matching circulars found
              </h3>
              <p className="font-sans text-body-md text-on-surface-variant">
                Try clearing your search or switching to "All Announcements"
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('all');
                  setSearchQuery('');
                }}
                className="mt-4 px-5 py-2 bg-primary text-on-primary rounded-full font-sans text-label-md font-medium shadow-xs hover:bg-primary-container transition-all active:scale-95"
              >
                Reset Filters
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Micro Interaction Modal: Digital Event Pass Preview */}
      <DigitalPassModal
        pass={selectedPass}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
}
