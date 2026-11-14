'use client';

import React from 'react';
import { Search, SlidersHorizontal, PlusCircle } from 'lucide-react';
import { Section } from '@/types';
import { Button } from '@/components/ui/button';

export type FeedCategoryTab =
  | 'all'
  | 'priority'
  | 'workshops'
  | 'hackathons'
  | 'inductions';

interface FeedControlBarProps {
  selectedCategories?: string[];
  activeTab?: FeedCategoryTab;
  onTabChange?: (tab: FeedCategoryTab) => void;
  onToggleCategory?: (tab: string) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  studentSection?: Section;
  noticeCount: number;
  onOpenCreateNotice?: () => void;
  canPostNotice?: boolean;
  availableCategories?: string[];
  onOpenFilterDialog?: () => void;
  activeFilterCount?: number;
}

const TABS: { id: FeedCategoryTab; label: string }[] = [
  { id: 'all', label: 'All Announcements' },
  { id: 'priority', label: 'Priority & Pinned' },
  { id: 'workshops', label: 'Workshops' },
  { id: 'hackathons', label: 'Hackathons & Contests' },
  { id: 'inductions', label: 'Club Inductions' },
];

export function FeedControlBar({
  selectedCategories,
  activeTab = 'all',
  onTabChange,
  onToggleCategory,
  searchQuery,
  onSearchChange,
  studentSection = 'A',
  noticeCount,
  onOpenCreateNotice,
  canPostNotice = false,
  availableCategories,
  onOpenFilterDialog,
  activeFilterCount = 0,
}: FeedControlBarProps) {
  const visibleTabs = React.useMemo(() => {
    if (!availableCategories) return TABS;
    return TABS.filter((tab) => {
      if (tab.id === 'all') return true;
      return availableCategories.includes(tab.id);
    });
  }, [availableCategories]);

  return (
    <div className="w-full space-y-space-sm">
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-space-md">
        {/* Category Tabs - Curvy Rounded-Full */}
        <div className="flex items-center overflow-x-auto gap-1.5 bg-surface-container-low p-1.5 rounded-full shrink-0 no-scrollbar">
          {visibleTabs.map((tab) => {
            const isAll = tab.id === 'all';
            const isActive = selectedCategories
              ? isAll
                ? selectedCategories.length === 0
                : selectedCategories.includes(tab.id)
              : activeTab === tab.id;

            const handleClick = () => {
              if (onToggleCategory) {
                onToggleCategory(tab.id);
              } else if (onTabChange) {
                onTabChange(tab.id);
              }
            };

            return (
              <button
                key={tab.id}
                type="button"
                onClick={handleClick}
                className={`px-4 py-1.5 rounded-full font-sans text-label-md whitespace-nowrap transition-all duration-150 ${
                  isActive
                    ? 'bg-primary text-on-primary font-medium shadow-xs scale-100'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search Input & Post Circular CTA */}
        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant w-4 h-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search notices, tags, club advisors..."
              className="w-full bg-surface-container-lowest text-on-surface font-sans text-body-sm pl-10 pr-4 py-2 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/30 focus:bg-surface-container-low shadow-sm transition-all border border-outline-variant/40"
            />
          </div>

          {canPostNotice && (
            <Button
              type="button"
              onClick={onOpenCreateNotice}
              className="rounded-full bg-primary hover:bg-primary/90 text-on-primary font-medium px-4 py-2 shrink-0 flex items-center gap-1.5 shadow-xs transition-transform active:scale-95"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">Post Circular</span>
            </Button>
          )}
        </div>
      </div>

      {/* Scope / Status Sub-bar */}
      <div className="flex items-center justify-end px-space-xs">
        <div className="flex items-center gap-space-md font-mono text-label-code-sm text-on-surface-variant">
          <button
            type="button"
            onClick={onOpenFilterDialog}
            className={`transition-colors flex items-center gap-1.5 font-medium px-2.5 py-1 rounded-full ${
              activeFilterCount > 0
                ? 'bg-primary/10 text-primary border border-primary/20'
                : 'hover:text-primary hover:bg-surface-container'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filter Matrix</span>
            {activeFilterCount > 0 && (
              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-primary text-on-primary font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
