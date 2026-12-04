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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SlidersHorizontal, RotateCcw, Check, Building2, Users, Layers, Image as ImageIcon, GraduationCap } from 'lucide-react';
import { useCampusFilterFacets } from '@/hooks/useCampusFilterFacets';
import { shouldShowFilter } from '@/lib/filterUtils';

export interface AccountFilterState {
  roles: string[]; // 'student', 'president', 'vice_president', 'faculty', 'developer'. [] means all
  club: string; // 'all', 'none', or club_id / club_name
  sections: string[]; // 'A', 'B', 'none'. [] means all
  years: string[]; // '1', '2', ... [] means all
  batches: string[]; // '2026-2030', ... [] means all
  departments: string[]; // 'NIAT AI & ML', ... [] means all
  avatarStatus: 'all' | 'has_avatar' | 'no_avatar';
}

export const INITIAL_ACCOUNT_FILTERS: AccountFilterState = {
  roles: [],
  club: 'all',
  sections: [],
  years: [],
  batches: [],
  departments: [],
  avatarStatus: 'all',
};

interface ClubOption {
  id: string;
  name: string;
  slug: string;
}

interface AccountFilterDialogProps {
  isOpen: boolean;
  onClose: () => void;
  filters: AccountFilterState;
  onFiltersChange: (filters: AccountFilterState) => void;
  clubsList: ClubOption[];
}

export function AccountFilterDialog({
  isOpen,
  onClose,
  filters,
  onFiltersChange,
  clubsList,
}: AccountFilterDialogProps) {
  const {
    sections: activeSections,
    years,
    batches,
    departments,
    showSectionFilter,
    showYearFilter,
    showBatchFilter,
    showDepartmentFilter,
  } = useCampusFilterFacets();
  const [localFilters, setLocalFilters] = React.useState<AccountFilterState>(filters);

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
    setLocalFilters(INITIAL_ACCOUNT_FILTERS);
    onFiltersChange(INITIAL_ACCOUNT_FILTERS);
    onClose();
  };

  const activeCount =
    Number(localFilters.roles.length > 0) +
    Number(localFilters.club !== 'all') +
    Number(localFilters.sections.length > 0) +
    Number(localFilters.years.length > 0) +
    Number(localFilters.batches.length > 0) +
    Number(localFilters.departments.length > 0) +
    Number(localFilters.avatarStatus !== 'all');

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl w-[95vw] bg-surface-container-lowest border border-outline-variant/60 rounded-3xl p-6 shadow-2xl space-y-5">
        <DialogHeader className="pb-3 border-b border-surface-container">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold font-sans text-on-surface">
                  Filter Accounts
                </DialogTitle>
                <DialogDescription className="text-xs text-on-surface-variant font-sans">
                  Granular multi-attribute filter for campus users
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
          {/* 1. System Role */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
              <Users className="w-3.5 h-3.5 text-primary" />
              <span>System Role</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: 'all', label: 'All Roles' },
                { id: 'student', label: 'Student' },
                { id: 'president', label: 'President' },
                { id: 'vice_president', label: 'Vice Pres' },
                { id: 'faculty', label: 'Faculty' },
                { id: 'developer', label: 'Developer' },
              ].map((r) => {
                const isAll = r.id === 'all';
                const isSelected = isAll
                  ? localFilters.roles.length === 0
                  : localFilters.roles.includes(r.id);

                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      if (isAll) {
                        setLocalFilters((prev) => ({ ...prev, roles: [] }));
                      } else {
                        setLocalFilters((prev) => {
                          const current = prev.roles || [];
                          const next = current.includes(r.id)
                            ? current.filter((x) => x !== r.id)
                            : [...current, r.id];
                          return { ...prev, roles: next };
                        });
                      }
                    }}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all truncate text-center ${
                      isSelected
                        ? 'bg-primary text-on-primary border-primary shadow-xs'
                        : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Club Affiliation (only if clubs exist) */}
          {shouldShowFilter(clubsList) && (
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
              <Building2 className="w-3.5 h-3.5 text-primary" />
              <span>Club Affiliation</span>
            </label>
            <Select
              value={localFilters.club || 'all'}
              onValueChange={(value) => setLocalFilters((prev) => ({ ...prev, club: value }))}
            >
              <SelectTrigger
                aria-label="Filter by Club Affiliation"
                className="w-full h-9 bg-surface-container-low text-on-surface font-sans text-xs rounded-xl border-outline-variant/60"
              >
                <SelectValue placeholder="All Accounts (Any Club)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Accounts (Any Club)</SelectItem>
                <SelectItem value="none">No Club Assigned (Independent)</SelectItem>
                {clubsList.filter((club) => Boolean(club.name)).map((club) => (
                  <SelectItem key={club.id} value={club.name}>
                    {club.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          )}

          {/* 3. Academic Year (only when > 1 year exists) */}
          {showYearFilter && (
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
                <GraduationCap className="w-3.5 h-3.5 text-primary" />
                <span>Academic Year</span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'all', label: 'All Years' },
                  ...years.map((y) => ({ id: y, label: `Year ${y}` })),
                ].map((yr) => {
                  const isAll = yr.id === 'all';
                  const isSelected = isAll
                    ? localFilters.years.length === 0
                    : localFilters.years.includes(yr.id);
                  return (
                    <button
                      key={yr.id}
                      type="button"
                      onClick={() =>
                        setLocalFilters((prev) => ({
                          ...prev,
                          years: isAll
                            ? []
                            : prev.years.includes(yr.id)
                              ? prev.years.filter((x) => x !== yr.id)
                              : [...prev.years, yr.id],
                        }))
                      }
                      className={`py-2 px-2.5 rounded-xl font-mono text-xs font-semibold border transition-all text-center ${
                        isSelected
                          ? 'bg-primary text-on-primary border-primary shadow-xs'
                          : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                      }`}
                    >
                      {yr.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Cohort Batch (only when > 1 batch exists) */}
          {showBatchFilter && (
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
                <GraduationCap className="w-3.5 h-3.5 text-primary" />
                <span>Batch</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setLocalFilters((prev) => ({ ...prev, batches: [] }))}
                  className={`py-1.5 px-3 rounded-xl font-mono text-xs font-semibold border transition-all ${
                    localFilters.batches.length === 0
                      ? 'bg-primary text-on-primary border-primary shadow-xs'
                      : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  All Batches
                </button>
                {batches.map((b) => {
                  const isSelected = localFilters.batches.includes(b);
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() =>
                        setLocalFilters((prev) => ({
                          ...prev,
                          batches: isSelected
                            ? prev.batches.filter((x) => x !== b)
                            : [...prev.batches, b],
                        }))
                      }
                      className={`py-1.5 px-3 rounded-xl font-mono text-xs font-semibold border transition-all ${
                        isSelected
                          ? 'bg-primary text-on-primary border-primary shadow-xs'
                          : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                      }`}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. Department (only when > 1 department exists) */}
          {showDepartmentFilter && (
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                <span>Department</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setLocalFilters((prev) => ({ ...prev, departments: [] }))}
                  className={`py-1.5 px-3 rounded-xl text-xs font-semibold border transition-all ${
                    localFilters.departments.length === 0
                      ? 'bg-primary text-on-primary border-primary shadow-xs'
                      : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  All Departments
                </button>
                {departments.map((dept) => {
                  const isSelected = localFilters.departments.includes(dept);
                  return (
                    <button
                      key={dept}
                      type="button"
                      onClick={() =>
                        setLocalFilters((prev) => ({
                          ...prev,
                          departments: isSelected
                            ? prev.departments.filter((x) => x !== dept)
                            : [...prev.departments, dept],
                        }))
                      }
                      className={`py-1.5 px-3 rounded-xl text-xs font-semibold border transition-all ${
                        isSelected
                          ? 'bg-primary text-on-primary border-primary shadow-xs'
                          : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                      }`}
                    >
                      {dept}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. Class / Section (only when > 1 active sections exist) */}
          {showSectionFilter && (
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5 text-primary" />
              <span>Class / Section Scope</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'all', label: 'All' },
                ...activeSections.map((sec) => ({ id: sec, label: `Sec ${sec}` })),
                { id: 'none', label: 'None' },
              ].map((s) => {
                const isAll = s.id === 'all';
                const isSelected = isAll
                  ? localFilters.sections.length === 0
                  : localFilters.sections.includes(s.id);

                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (isAll) {
                        setLocalFilters((prev) => ({ ...prev, sections: [] }));
                      } else {
                        setLocalFilters((prev) => {
                          const current = prev.sections || [];
                          const next = current.includes(s.id)
                            ? current.filter((x) => x !== s.id)
                            : [...current, s.id];
                          return { ...prev, sections: next };
                        });
                      }
                    }}
                    className={`py-2 px-2.5 rounded-xl font-mono text-xs font-semibold border transition-all text-center ${
                      isSelected
                        ? 'bg-primary text-on-primary border-primary shadow-xs'
                        : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* 4. Avatar & Setup Status */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 font-sans text-xs font-bold text-on-surface uppercase tracking-wider">
              <ImageIcon className="w-3.5 h-3.5 text-primary" />
              <span>Avatar / Profile Setup</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: 'all', label: 'All Accounts' },
                { id: 'has_avatar', label: 'Has Avatar' },
                { id: 'no_avatar', label: 'Default Initials' },
              ].map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() =>
                    setLocalFilters((prev) => ({
                      ...prev,
                      avatarStatus: a.id as AccountFilterState['avatarStatus'],
                    }))
                  }
                  className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition-all truncate text-center ${
                    localFilters.avatarStatus === a.id
                      ? 'bg-primary text-on-primary border-primary shadow-xs'
                      : 'bg-surface-container-low border-outline-variant/60 text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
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
