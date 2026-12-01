'use client';

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { SlidersHorizontal, RotateCcw, Check, Building2, Layers, Calendar, Pin } from 'lucide-react';
import { Section } from '@/types';

export interface FeedFilterState {
  club: string; // 'ALL' or club name
  sections: string[]; // e.g. ['A', 'B']. [] means all
  categories: string[]; // e.g. ['workshops', 'hackathons']. [] means all
  pinnedOnly: boolean;
  recency: 'ALL' | '24h' | '7d' | '30d';
}

interface FeedFilterDialogProps {
  isOpen: boolean;
  onClose: () => void;
  filters: FeedFilterState;
  onFiltersChange: (filters: FeedFilterState) => void;
  availableClubs: string[];
}

export const INITIAL_FEED_FILTERS: FeedFilterState = {
  club: 'ALL',
  sections: [],
  categories: [],
  pinnedOnly: false,
  recency: 'ALL',
};

export function FeedFilterDialog({
  isOpen,
  onClose,
  filters,
  onFiltersChange,
  availableClubs,
}: FeedFilterDialogProps) {
  const [localFilters, setLocalFilters] = React.useState<FeedFilterState>(filters);

  // Sync state whenever opened
  React.useEffect(() => {
    if (isOpen) {
      setLocalFilters(filters);
    }
  }, [isOpen, filters]);

  const handleApply = () => {
    onFiltersChange(localFilters);
    onClose();
  };

  const handleReset = () => {
    setLocalFilters(INITIAL_FEED_FILTERS);
    onFiltersChange(INITIAL_FEED_FILTERS);
    onClose();
  };

  const activeCount =
    Number(localFilters.club !== 'ALL') +
    Number(localFilters.sections.length > 0) +
    Number(localFilters.categories.length > 0) +
    Number(localFilters.pinnedOnly) +
    Number(localFilters.recency !== 'ALL');

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg w-full bg-surface-container-lowest border border-outline-variant/60 rounded-3xl p-6 shadow-2xl space-y-5">
        <DialogHeader className="pb-3 border-b border-surface-container">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold font-sans text-on-surface">
                  Filter Matrix
                </DialogTitle>
                <DialogDescription className="text-xs text-on-surface-variant font-sans">
                  Fine-tune circulars and notices across clubs and sections
                </DialogDescription>
              </div>
            </div>

            {activeCount > 0 && (
              <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-bold">
                {activeCount} Active
              </span>
            )}
          </div>
        </DialogHeader>

        <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
          {/* 1. Filter by Issuing Club */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
              <Building2 className="w-3.5 h-3.5 text-primary" />
              <span>Issuing Club / Entity</span>
            </label>
            <select
              value={localFilters.club}
              onChange={(e) => setLocalFilters((prev) => ({ ...prev, club: e.target.value }))}
              aria-label="Filter by Issuing Club"
              className="w-full bg-surface-container-low text-on-surface font-sans text-xs px-3.5 py-2.5 rounded-xl border border-outline-variant/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="ALL">All Clubs &amp; Councils</option>
              {availableClubs.map((club) => (
                <option key={club} value={club}>
                  {club}
                </option>
              ))}
            </select>
          </div>

          {/* 2. Target Section Scope */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5 text-primary" />
              <span>Class / Target Section</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: 'ALL', label: 'All Sections' },
                { id: 'A', label: 'Sec A' },
                { id: 'B', label: 'Sec B' },
              ].map((sec) => {
                const isAll = sec.id === 'ALL';
                const isSelected = isAll
                  ? localFilters.sections.length === 0
                  : localFilters.sections.includes(sec.id);

                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      if (isAll) {
                        setLocalFilters((prev) => ({ ...prev, sections: [] }));
                      } else {
                        setLocalFilters((prev) => {
                          const current = prev.sections || [];
                          const next = current.includes(sec.id)
                            ? current.filter((x) => x !== sec.id)
                            : [...current, sec.id];
                          return { ...prev, sections: next };
                        });
                      }
                    }}
                    className={`py-2 px-3 rounded-xl font-mono text-xs font-semibold border transition-all text-center ${
                      isSelected
                        ? 'bg-primary text-on-primary border-primary shadow-xs'
                        : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    {sec.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Category */}
          <div className="space-y-2">
            <label className="block font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
              Category
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: 'ALL', label: 'All' },
                { id: 'announcements', label: 'Announcements' },
                { id: 'priority', label: 'Priority' },
                { id: 'workshops', label: 'Workshops' },
                { id: 'hackathons', label: 'Hackathons' },
                { id: 'inductions', label: 'Inductions' },
              ].map((cat) => {
                const isAll = cat.id === 'ALL';
                const isSelected = isAll
                  ? localFilters.categories.length === 0
                  : localFilters.categories.includes(cat.id);

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      if (isAll) {
                        setLocalFilters((prev) => ({ ...prev, categories: [] }));
                      } else {
                        setLocalFilters((prev) => {
                          const current = prev.categories || [];
                          const next = current.includes(cat.id)
                            ? current.filter((x) => x !== cat.id)
                            : [...current, cat.id];
                          return { ...prev, categories: next };
                        });
                      }
                    }}
                    className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition-all truncate text-center ${
                      isSelected
                        ? 'bg-primary text-on-primary border-primary shadow-xs'
                        : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Recency / Timeframe */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
              <Calendar className="w-3.5 h-3.5 text-primary" />
              <span>Timeframe</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'ALL', label: 'Any Time' },
                { id: '24h', label: 'Past 24h' },
                { id: '7d', label: 'Past 7d' },
                { id: '30d', label: 'Past 30d' },
              ].map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() =>
                    setLocalFilters((prev) => ({
                      ...prev,
                      recency: tf.id as FeedFilterState['recency'],
                    }))
                  }
                  className={`py-2 px-2 rounded-xl font-mono text-[11px] font-semibold border transition-all text-center ${
                    localFilters.recency === tf.id
                      ? 'bg-primary text-on-primary border-primary shadow-xs'
                      : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>

          {/* 5. Pinned / Advisory Toggle */}
          <div className="pt-2 border-t border-surface-container flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Pin className="w-4 h-4 text-amber-500" />
              <div>
                <span className="text-xs font-semibold text-on-surface block">Pinned Advisories Only</span>
                <span className="text-[10px] text-on-surface-variant block">Show only pinned directives</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={localFilters.pinnedOnly}
              onChange={(e) => setLocalFilters((prev) => ({ ...prev, pinnedOnly: e.target.checked }))}
              aria-label="Show pinned advisories only"
              className="w-5 h-5 accent-primary rounded cursor-pointer"
            />
          </div>
        </div>

        <DialogFooter className="pt-4 border-t border-surface-container flex items-center justify-between gap-3 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="text-xs text-on-surface-variant hover:bg-surface-container"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            Reset All
          </Button>

          <Button
            type="button"
            onClick={handleApply}
            className="bg-primary hover:bg-primary/90 text-on-primary text-xs font-semibold rounded-xl px-5"
          >
            <Check className="w-3.5 h-3.5 mr-1.5" />
            Apply Filters
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
