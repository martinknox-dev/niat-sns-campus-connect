'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  Rocket,
  Coffee,
  CheckCircle2,
  PartyPopper,
  SearchX,
} from 'lucide-react';
import { StudentProfile, Notice, ComplianceForm, EventPass } from '@/types';
import { AdvisoryBanner } from './AdvisoryBanner';
import { FeedControlBar } from './FeedControlBar';
import { FeedFilterDialog, FeedFilterState, INITIAL_FEED_FILTERS } from './FeedFilterDialog';
import { CircularItem } from './CircularItem';
import { RightUtilityRail } from '../dashboard/RightUtilityRail';
import { useCampus } from '../dashboard/CampusDataContext';
import { CreateNoticeDialog } from './CreateNoticeDialog';
import { NoticeFeedSkeleton, RightRailSkeleton } from '@/components/skeletons/CampusSkeletons';
import { EmptyState } from '@/components/shared/EmptyState';
import { useAuth } from '@/context/AuthContext';
import { usePostViews } from '@/hooks/usePostViews';
import { useHashHighlight } from '@/hooks/useHashHighlight';

const CASUAL_EMPTY_MESSAGES = [
  {
    title: "You're all caught up! ✨",
    subtitle: "Everything is quiet on the campus front. Enjoy your break or grab a coffee!",
    icon: Sparkles,
    color: 'text-amber-500 bg-amber-500/10 border-amber-500/20',
  },
  {
    title: "All clear for now! 🚀",
    subtitle: "Zero pending notices in your section. Great time to focus on your personal projects.",
    icon: Rocket,
    color: 'text-blue-500 bg-blue-500/10 border-blue-500/20',
  },
  {
    title: "Inbox Zero! ☕",
    subtitle: "No new circulars right now. Club leaders and faculty will post updates when ready.",
    icon: Coffee,
    color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
  },
  {
    title: "Smooth Sailing! ⛵",
    subtitle: "You've viewed all recent announcements. Check out upcoming workshops in the calendar!",
    icon: CheckCircle2,
    color: 'text-primary bg-primary/10 border-primary/20',
  },
  {
    title: "Nothing to report! 🎉",
    subtitle: "No unread circulars on your radar today. Keep up the great work!",
    icon: PartyPopper,
    color: 'text-purple-500 bg-purple-500/10 border-purple-500/20',
  },
];

interface FeedContainerProps {
  student: StudentProfile;
  initialNotices: Notice[];
  complianceForms: ComplianceForm[];
  eventPasses: EventPass[];
  isLoading?: boolean;
}

export function FeedContainer({
  student,
  initialNotices,
  complianceForms,
  eventPasses,
  isLoading = false,
}: FeedContainerProps) {
  const { isDeveloper, isFaculty, isGeneralPresident, canManageClub, memberships, hasPermission } = useAuth();
  const { handleViewPass } = useCampus();
  const [notices, setNotices] = useState<Notice[]>(initialNotices);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateNoticeOpen, setIsCreateNoticeOpen] = useState(false);
  const [emptyIndex, setEmptyIndex] = useState(0);
  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false);
  const [filterMatrix, setFilterMatrix] = useState<FeedFilterState>(INITIAL_FEED_FILTERS);

  const activeFilterCount = useMemo(() => {
    return (
      Number(filterMatrix.club !== 'ALL') +
      Number(filterMatrix.sections.length > 0) +
      Number(filterMatrix.categories.length > 0) +
      Number(filterMatrix.pinnedOnly) +
      Number(filterMatrix.recency !== 'ALL')
    );
  }, [filterMatrix]);

  const availableClubs = useMemo(() => {
    const clubs = new Set<string>();
    notices.forEach((n) => {
      if (n.issuerClub) clubs.add(n.issuerClub);
    });
    return Array.from(clubs).sort();
  }, [notices]);

  useEffect(() => {
    setNotices(initialNotices);
  }, [initialNotices]);

  const canPostNotice =
    isDeveloper ||
    hasPermission('action.notices.publish') ||
    (memberships &&
      memberships.some((m) =>
        ['president', 'vice_president'].includes(m.role)
      ));

  const handleNoticeCreated = (newNotice: Notice) => {
    setNotices((prev) => [newNotice, ...prev]);
  };

  const handleNoticeUpdated = (updated: Notice) => {
    setNotices((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
  };

  const handleNoticeDeleted = (id: string) => {
    setNotices((prev) => prev.filter((n) => n.id !== id));
  };

  const handleToggleCategory = (catId: string) => {
    if (catId === 'all') {
      setSelectedCategories([]);
      setFilterMatrix((prev) => ({ ...prev, categories: [] }));
      return;
    }
    setSelectedCategories((prev) => {
      const next = prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId];
      setFilterMatrix((fPrev) => ({ ...fPrev, categories: next }));
      return next;
    });
  };

  const isFiltering = selectedCategories.length > 0 || searchQuery.trim().length > 0 || activeFilterCount > 0;

  // 1. Strict Internal Section & Review Workflow Status Filtering
  const visibleNotices = useMemo(() => {
    return notices.filter((notice) => {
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
        isFaculty ||
        notice.targetSection.toUpperCase() === 'ALL' ||
        notice.targetSection.toUpperCase() === (student.section || '').toUpperCase();

      if (!audienceMatch) return false;

      // Filter Matrix filters:
      if (filterMatrix.club !== 'ALL' && notice.issuerClub !== filterMatrix.club) {
        return false;
      }

      if (filterMatrix.sections.length > 0) {
        if (notice.targetSection !== 'ALL' && !filterMatrix.sections.includes(notice.targetSection)) {
          return false;
        }
      }

      const activeCats = filterMatrix.categories.length > 0 ? filterMatrix.categories : selectedCategories;
      if (activeCats.length > 0) {
        const matchesCategory = activeCats.some((cat) => {
          if (cat === 'priority') {
            return notice.isPinned || notice.category === 'priority';
          }
          return notice.category === cat;
        });
        if (!matchesCategory) return false;
      }

      if (filterMatrix.pinnedOnly && !notice.isPinned) {
        return false;
      }

      if (filterMatrix.recency !== 'ALL') {
        const noticeTime = new Date(notice.createdAtIso || notice.createdAt).getTime();
        const now = Date.now();
        if (!Number.isNaN(noticeTime)) {
          if (filterMatrix.recency === '24h' && now - noticeTime > 24 * 60 * 60 * 1000) return false;
          if (filterMatrix.recency === '7d' && now - noticeTime > 7 * 24 * 60 * 60 * 1000) return false;
          if (filterMatrix.recency === '30d' && now - noticeTime > 30 * 24 * 60 * 60 * 1000) return false;
        }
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
    notices,
    selectedCategories,
    searchQuery,
    student.section,
    isDeveloper,
    isFaculty,
    isGeneralPresident,
    canManageClub,
    filterMatrix,
  ]);

  useEffect(() => {
    setEmptyIndex(Math.floor(Math.random() * CASUAL_EMPTY_MESSAGES.length));
  }, [visibleNotices.length, selectedCategories]);

  // Highlight referenced notice on hash change (e.g. #notice-{id}) with scroll + double blink
  useHashHighlight({
    prefix: '#notice-',
    onBeforeHighlight: () => {
      if (selectedCategories.length > 0) setSelectedCategories([]);
      if (searchQuery) setSearchQuery('');
    },
    deps: [visibleNotices.length, selectedCategories, searchQuery],
  });

  const handleOpenPass = (pass: EventPass) => {
    handleViewPass(pass);
  };

  const availableNoticeCategories = useMemo(() => {
    const cats = new Set<string>();
    notices.forEach((n) => {
      if (n.category) cats.add(n.category);
      if (n.isPinned) cats.add('priority');
    });
    return Array.from(cats);
  }, [notices]);

  const visibleNoticeIds = useMemo(() => visibleNotices.map((n) => n.id), [visibleNotices]);
  const { statsById: noticeViewStats, recordView: recordNoticeView } = usePostViews(
    'notice',
    visibleNoticeIds
  );

  const hasEvents = eventPasses && eventPasses.length > 0;
  const hasForms = complianceForms && complianceForms.length > 0;
  const hasRightRail = hasEvents || hasForms || isLoading;

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-space-lg">
      {/* 1. Global Campus Advisory Alert Banner */}
      <AdvisoryBanner />

      {/* 2. Feed Control Bar (Tabs, Search, Scope Indicators, Post CTA) */}
      <FeedControlBar
        selectedCategories={selectedCategories}
        onToggleCategory={handleToggleCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        canPostNotice={canPostNotice}
        onOpenCreateNotice={() => setIsCreateNoticeOpen(true)}
        availableCategories={availableNoticeCategories}
        onOpenFilterDialog={() => setIsFilterDialogOpen(true)}
        activeFilterCount={activeFilterCount}
      />

      {/* 3. Responsive Non-Overlapping Feed & Auxiliary Rail Layout */}
      <div
        className={`w-full flex flex-col ${
          hasRightRail ? 'lg:flex-row gap-6 lg:gap-8 items-start' : ''
        }`}
      >
        {/* Central Content Feed Area: Compact Expandable Circulars */}
        <section aria-label="Notices Feed" className="flex-1 min-w-0 w-full space-y-3">
          {isLoading && visibleNotices.length === 0 ? (
            <NoticeFeedSkeleton count={3} />
          ) : visibleNotices.length > 0 ? (
            visibleNotices.map((notice, idx) => (
              <CircularItem
                key={notice.id}
                notice={notice}
                defaultExpanded={idx === 0}
                viewStat={noticeViewStats[notice.id]}
                onNoticeViewed={recordNoticeView}
                onNoticeUpdated={handleNoticeUpdated}
                onNoticeDeleted={handleNoticeDeleted}
              />
            ))
          ) : isFiltering ? (
            /* Filtering empty state */
            <EmptyState
              icon={
                <div className="w-12 h-12 rounded-2xl bg-surface-container flex items-center justify-center text-on-surface-variant">
                  <SearchX className="w-6 h-6" />
                </div>
              }
              title="No matching circulars found"
              description="No announcements match your current filters. Try resetting or selecting another category."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategories([]);
                    setSearchQuery('');
                    setFilterMatrix(INITIAL_FEED_FILTERS);
                  }}
                  className="px-5 py-2 bg-primary text-on-primary rounded-full font-sans text-label-md font-medium shadow-xs hover:bg-primary-container transition-all active:scale-95"
                >
                  Reset Filters
                </button>
              }
              className="shadow-sm border-surface-container animate-in fade-in duration-200"
            />
          ) : (
            /* Casual "You're all caught up" friendly random state */
            (() => {
              const emptyState =
                CASUAL_EMPTY_MESSAGES[emptyIndex % CASUAL_EMPTY_MESSAGES.length] ||
                CASUAL_EMPTY_MESSAGES[0];
              const EmptyIcon = emptyState.icon;
              return (
                <EmptyState
                  icon={
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${emptyState.color}`}
                    >
                      <EmptyIcon className="w-7 h-7" />
                    </div>
                  }
                  title={emptyState.title}
                  description={emptyState.subtitle}
                  className="shadow-sm border-surface-container animate-in fade-in duration-300"
                />
              );
            })()
          )}
        </section>

        {/* Auxiliary Right Utility Rail (only occupies right column if items exist or loading) */}
        {hasRightRail && (
          <aside className="w-full lg:w-[350px] xl:w-[380px] shrink-0 space-y-space-lg">
            {isLoading && !hasEvents && !hasForms ? (
              <RightRailSkeleton />
            ) : (
              <RightUtilityRail
                events={eventPasses}
                forms={complianceForms}
                onViewPass={handleOpenPass}
              />
            )}
          </aside>
        )}
      </div>

      {/* Create Circular / Notice Modal */}
      <CreateNoticeDialog
        student={student}
        isOpen={isCreateNoticeOpen}
        onClose={() => setIsCreateNoticeOpen(false)}
        onNoticeCreated={handleNoticeCreated}
      />

      {/* Filter Matrix Modal */}
      <FeedFilterDialog
        isOpen={isFilterDialogOpen}
        onClose={() => setIsFilterDialogOpen(false)}
        filters={filterMatrix}
        onFiltersChange={(newFilters) => {
          setFilterMatrix(newFilters);
          setSelectedCategories(newFilters.categories);
        }}
        availableClubs={availableClubs}
      />
    </div>
  );
}
