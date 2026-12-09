'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Search,
  ChevronDown,
  Check,
  X,
  Filter,
  GraduationCap,
  Loader2,
  RotateCcw,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { UserAvatar } from '@/components/ui/user-avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn, getErrorMessage } from '@/lib/utils';
import { registerCacheReset } from '@/lib/cacheRegistry';
import type { Database } from '@/types/database.types';

export type SystemRole = Database['public']['Enums']['system_role'];

export interface StudentOption {
  id: string;
  full_name: string;
  roll_no: string | null; // Register / Roll number
  avatar_url?: string | null;
  section?: string | null;
  system_role?: SystemRole | string;
  class_id?: string | null;
  batch_label?: string | null; // e.g. "2026–2030"
  current_year?: number | null; // e.g. 1, 2, 3, 4
  current_semester?: number | null; // e.g. 1 through 8
  department?: string | null; // e.g. "M-207", "AI & ML", etc.
  class_section?: string | null; // e.g. "A", "B"
}

export interface ClassFilterOption {
  id: string;
  department: string;
  batch_label: string;
  section: string;
  current_year: number;
  current_semester: number;
}

export interface StudentSelectDropdownProps {
  value?: string;
  onChange?: (studentId: string, student?: StudentOption) => void;
  multiple?: boolean;
  values?: string[];
  onChangeMultiple?: (studentIds: string[], students: StudentOption[]) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  label?: string;
  error?: string;

  // Custom or pre-fetched student list (if omitted, component auto-fetches from Supabase)
  students?: StudentOption[];

  // Scoping options
  classId?: string; // Limit list to specific class
  roleFilter?: SystemRole[]; // Allowed roles (default: ['student', 'president', 'vice_president'])

  // Display options
  defaultShowRegisterNumber?: boolean; // Defaults to true
  allowToggleRegisterNumber?: boolean; // Defaults to true

  // Single-club exclusivity support (dims students already in another club & triggers switch confirmation)
  occupiedMemberships?: Record<string, { clubId: string; clubName: string; role: string }>;
  currentClubId?: string;
  onSelectOtherClubMember?: (
    student: StudentOption,
    currentMembership: { clubId: string; clubName: string; role: string }
  ) => void;
}

const DEFAULT_ROLES: SystemRole[] = ['student', 'president', 'vice_president'];

const STUDENT_SELECT_INVALIDATED_EVENT = 'campus-student-select-invalidated';

// Role-scoped module cache to eliminate duplicate calls without mixing Faculty/Student lists
const cachedStudentsByRoleKey = new Map<string, StudentOption[]>();
let cachedClasses: ClassFilterOption[] | null = null;
const activeFetchPromises = new Map<
  string,
  Promise<{ students: StudentOption[]; classes: ClassFilterOption[] }>
>();

export function clearStudentSelectDropdownCache() {
  cachedStudentsByRoleKey.clear();
  cachedClasses = null;
  activeFetchPromises.clear();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(STUDENT_SELECT_INVALIDATED_EVENT));
  }
}

registerCacheReset(clearStudentSelectDropdownCache);

export function StudentSelectDropdown({
  value,
  onChange,
  multiple = false,
  values = [],
  onChangeMultiple,
  placeholder = 'Select a student...',
  disabled = false,
  required = false,
  className = '',
  label,
  error,
  students: externalStudents,
  classId,
  roleFilter = DEFAULT_ROLES,
  defaultShowRegisterNumber = true,
  allowToggleRegisterNumber = true,
  occupiedMemberships,
  currentClubId,
  onSelectOtherClubMember,
}: StudentSelectDropdownProps) {
  // Stable string key for roleFilter to avoid re-render loops from array references
  const roleFilterKey = useMemo(() => (roleFilter || DEFAULT_ROLES).slice().sort().join(','), [roleFilter]);
  const initialCachedStudents = !classId ? cachedStudentsByRoleKey.get(roleFilterKey) : undefined;

  const [isOpen, setIsOpen] = useState(false);
  const [internalStudents, setInternalStudents] = useState<StudentOption[]>(() => initialCachedStudents || []);
  const [availableClasses, setAvailableClasses] = useState<ClassFilterOption[]>(() => cachedClasses || []);
  const [isLoading, setIsLoading] = useState<boolean>(!externalStudents && !initialCachedStudents);

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedSemester, setSelectedSemester] = useState<string>('all');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [showRegisterNumber, setShowRegisterNumber] = useState<boolean>(defaultShowRegisterNumber);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Robust parallel fetch avoiding PostgREST ambiguous foreign key embedding errors
  const loadData = useCallback(async () => {
    if (externalStudents && externalStudents.length > 0) {
      setIsLoading(false);
      return;
    }

    const cachedForRole = !classId ? cachedStudentsByRoleKey.get(roleFilterKey) : undefined;
    if (cachedForRole && cachedClasses && !classId) {
      setInternalStudents(cachedForRole);
      setAvailableClasses(cachedClasses);
      setIsLoading(false);
      return;
    }

    const requestKey = `${roleFilterKey}::${classId || '__all__'}`;
    setIsLoading(true);

    try {
      const supabase = createClient();
      const rolesToQuery = roleFilterKey ? (roleFilterKey.split(',') as SystemRole[]) : DEFAULT_ROLES;

      let pendingPromise = activeFetchPromises.get(requestKey);
      if (!pendingPromise) {
        pendingPromise = (async () => {
          const profilesPromise = (() => {
            let q = supabase
              .from('public_profile_directory')
              .select('id, full_name, roll_no, section, system_role, avatar_url, class_id')
              .order('full_name', { ascending: true });
            if (classId) {
              q = q.eq('class_id', classId);
            }
            if (rolesToQuery.length > 0) {
              q = q.in('system_role', rolesToQuery);
            }
            return q;
          })();

          const [classesRes, profilesRes] = await Promise.all([
            supabase
              .from('classes')
              .select('id, department, batch_label, section, current_year, current_semester')
              .order('current_year', { ascending: true }),
            profilesPromise,
          ]);

          const classesList: ClassFilterOption[] = (classesRes.data as ClassFilterOption[]) || [];
          const classMap = new Map<string, ClassFilterOption>();
          classesList.forEach((c) => classMap.set(c.id, c));

          type ProfileRow = {
            id: string | null;
            full_name: string | null;
            roll_no: string | null;
            section: string | null;
            system_role: SystemRole | null;
            avatar_url: string | null;
            class_id?: string | null;
          };
          const rawProfiles = (profilesRes.data || []) as ProfileRow[];
          const formatted: StudentOption[] = rawProfiles
            .filter((p): p is ProfileRow & { id: string; full_name: string } =>
              Boolean(p.id && p.full_name)
            )
            .map((p) => {
              const cls = p.class_id ? classMap.get(p.class_id) : null;
              return {
                id: p.id,
                full_name: p.full_name,
                roll_no: p.roll_no,
                avatar_url: p.avatar_url,
                section: p.section,
                system_role: p.system_role ?? undefined,
                class_id: p.class_id ?? undefined,
                batch_label: cls?.batch_label || null,
                current_year: cls?.current_year || null,
                current_semester: cls?.current_semester || null,
                department: cls?.department || null,
                class_section: cls?.section || p.section || null,
              };
            });

          return { students: formatted, classes: classesList };
        })();
        activeFetchPromises.set(requestKey, pendingPromise);
      }

      const { students: fetchedStudents, classes: fetchedClasses } = await pendingPromise;

      if (!classId) {
        cachedStudentsByRoleKey.set(roleFilterKey, fetchedStudents);
        cachedClasses = fetchedClasses;
      }

      setInternalStudents(fetchedStudents);
      setAvailableClasses(fetchedClasses);
    } catch (err: unknown) {
      console.error('Failed to load students in StudentSelectDropdown:', getErrorMessage(err));
    } finally {
      activeFetchPromises.delete(requestKey);
      setIsLoading(false);
    }
  }, [externalStudents, classId, roleFilterKey]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (typeof window === 'undefined' || (externalStudents && externalStudents.length > 0)) {
      return;
    }
    const handleExternalChange = () => {
      cachedStudentsByRoleKey.clear();
      cachedClasses = null;
      activeFetchPromises.clear();
      void loadData();
    };
    window.addEventListener(STUDENT_SELECT_INVALIDATED_EVENT, handleExternalChange);
    window.addEventListener('campus-classes-changed', handleExternalChange);
    window.addEventListener('campus-clubs-changed', handleExternalChange);
    return () => {
      window.removeEventListener(STUDENT_SELECT_INVALIDATED_EVENT, handleExternalChange);
      window.removeEventListener('campus-classes-changed', handleExternalChange);
      window.removeEventListener('campus-clubs-changed', handleExternalChange);
    };
  }, [externalStudents, loadData]);

  // Combine external or internal students
  const allStudents = useMemo(() => {
    return externalStudents && externalStudents.length > 0 ? externalStudents : internalStudents;
  }, [externalStudents, internalStudents]);

  // Selected student object(s)
  const selectedIdSet = useMemo(() => {
    if (multiple) return new Set(values);
    return value ? new Set([value]) : new Set<string>();
  }, [multiple, values, value]);

  const selectedStudent = useMemo(() => {
    if (multiple || !value) return null;
    return allStudents.find((s) => s.id === value) || null;
  }, [allStudents, multiple, value]);

  const selectedStudents = useMemo(() => {
    if (!multiple || values.length === 0) return [];
    const lookup = new Map(allStudents.map((s) => [s.id, s]));
    return values.map((id) => lookup.get(id)).filter(Boolean) as StudentOption[];
  }, [allStudents, multiple, values]);

  // DYNAMIC FILTER DERIVATION: Show only years that actually exist in available data
  const dynamicYears = useMemo(() => {
    const years = new Set<number>();
    allStudents.forEach((s) => {
      if (typeof s.current_year === 'number' && s.current_year > 0) {
        years.add(s.current_year);
      }
    });
    return Array.from(years).sort((a, b) => a - b);
  }, [allStudents]);

  // DYNAMIC FILTER DERIVATION: Show only semesters that exist in available data
  const dynamicSemesters = useMemo(() => {
    const sems = new Set<number>();
    allStudents.forEach((s) => {
      if (selectedYear !== 'all' && s.current_year !== Number(selectedYear)) {
        return;
      }
      if (typeof s.current_semester === 'number' && s.current_semester > 0) {
        sems.add(s.current_semester);
      }
    });
    return Array.from(sems).sort((a, b) => a - b);
  }, [allStudents, selectedYear]);

  // DYNAMIC FILTER DERIVATION: Show only sections that exist in available data
  const dynamicSections = useMemo(() => {
    const sections = new Set<string>();
    allStudents.forEach((s) => {
      const sec = s.class_section || s.section;
      if (sec && sec.trim()) {
        sections.add(sec.trim().toUpperCase());
      }
    });
    return Array.from(sections).sort();
  }, [allStudents]);

  // DYNAMIC FILTER DERIVATION: Show only classes with enrolled students
  const dynamicClasses = useMemo(() => {
    const classIdSet = new Set(allStudents.map((s) => s.class_id).filter(Boolean));
    return availableClasses.filter((c) => classIdSet.has(c.id));
  }, [availableClasses, allStudents]);

  // Whether any filters can be shown (hide filter button if data is monolithic)
  const canShowFilters =
    dynamicYears.length > 1 ||
    dynamicSemesters.length > 1 ||
    dynamicSections.length > 1 ||
    dynamicClasses.length > 1;

  // Filtered Students List
  const filteredStudents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return allStudents.filter((student) => {
      // 1. Text Search (Full Name or Register / Roll Number)
      if (query) {
        const matchesName = student.full_name?.toLowerCase().includes(query);
        const matchesRoll = student.roll_no?.toLowerCase().includes(query);
        if (!matchesName && !matchesRoll) return false;
      }

      // 2. Year Filter
      if (selectedYear !== 'all') {
        const yearNum = Number(selectedYear);
        if (student.current_year !== yearNum) return false;
      }

      // 3. Semester Filter
      if (selectedSemester !== 'all') {
        const semNum = Number(selectedSemester);
        if (student.current_semester !== semNum) return false;
      }

      // 4. Class Filter
      if (selectedClassFilter !== 'all') {
        if (student.class_id !== selectedClassFilter) return false;
      }

      // 5. Section Filter
      if (selectedSection !== 'all') {
        const studentSec = student.class_section || student.section;
        if (studentSec?.toUpperCase() !== selectedSection.toUpperCase()) return false;
      }

      return true;
    });
  }, [allStudents, searchQuery, selectedYear, selectedSemester, selectedClassFilter, selectedSection]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('touchstart', handleOutsideClick);
    }

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [isOpen]);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedYear('all');
    setSelectedSemester('all');
    setSelectedClassFilter('all');
    setSelectedSection('all');
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedYear !== 'all' ||
    selectedSemester !== 'all' ||
    selectedClassFilter !== 'all' ||
    selectedSection !== 'all';

  const handleSelectStudent = (student: StudentOption) => {
    const existingMembership = occupiedMemberships?.[student.id];
    if (
      existingMembership &&
      existingMembership.clubId !== currentClubId &&
      onSelectOtherClubMember
    ) {
      setIsOpen(false);
      onSelectOtherClubMember(student, existingMembership);
      return;
    }

    if (multiple) {
      const exists = selectedIdSet.has(student.id);
      const nextIds = exists
        ? values.filter((id) => id !== student.id)
        : [...values, student.id];
      const nextSet = new Set(nextIds);
      const nextStudents = allStudents.filter((s) => nextSet.has(s.id));
      onChangeMultiple?.(nextIds, nextStudents);
      return;
    }

    onChange?.(student.id, student);
    setIsOpen(false);
  };

  const selectableFilteredStudents = useMemo(() => {
    return filteredStudents.filter((student) => {
      const existingMembership = occupiedMemberships?.[student.id];
      return !(
        existingMembership &&
        existingMembership.clubId !== currentClubId &&
        onSelectOtherClubMember
      );
    });
  }, [filteredStudents, occupiedMemberships, currentClubId, onSelectOtherClubMember]);

  const handleSelectAllFiltered = () => {
    if (!multiple) return;
    const nextIds = Array.from(
      new Set([...values, ...selectableFilteredStudents.map((s) => s.id)])
    );
    const nextSet = new Set(nextIds);
    const nextStudents = allStudents.filter((s) => nextSet.has(s.id));
    onChangeMultiple?.(nextIds, nextStudents);
  };

  const handleClearSelection = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (multiple) {
      onChangeMultiple?.([], []);
    } else {
      onChange?.('');
    }
  };

  return (
    <div className={cn('relative w-full', className)} ref={containerRef}>
      {label && (
        <label className="block text-xs font-semibold text-on-surface mb-1.5">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'w-full h-10 px-3 rounded-xl border bg-surface-container-lowest text-xs text-left transition-all flex items-center justify-between gap-2',
          'border-outline-variant/80 hover:bg-surface-container-low hover:border-outline focus:outline-none focus:ring-2 focus:ring-primary/20',
          isOpen && 'ring-2 ring-primary border-primary shadow-xs',
          disabled && 'opacity-60 cursor-not-allowed bg-surface-container-low',
          error && 'border-rose-500 ring-rose-500/20'
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {multiple && selectedStudents.length > 0 ? (
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-primary text-on-primary shrink-0">
                {selectedStudents.length}
              </span>
              <span className="font-semibold text-xs text-on-surface truncate">
                {selectedStudents
                  .slice(0, 2)
                  .map((s) => s.full_name)
                  .join(', ')}
                {selectedStudents.length > 2 ? ` +${selectedStudents.length - 2} more` : ''}
              </span>
            </div>
          ) : selectedStudent ? (
            <>
              <UserAvatar
                name={selectedStudent.full_name}
                avatarUrl={selectedStudent.avatar_url}
                size="xs"
                className="shrink-0"
              />
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <span className="font-semibold text-xs text-on-surface truncate">
                  {selectedStudent.full_name}
                </span>

                {showRegisterNumber && selectedStudent.roll_no && (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                    {selectedStudent.roll_no}
                  </span>
                )}

                {selectedStudent.current_year && (
                  <span className="text-[10px] text-on-surface-variant font-mono px-1.5 py-0.2 rounded bg-surface-container shrink-0">
                    Yr {selectedStudent.current_year}
                    {selectedStudent.class_section ? ` • Sec ${selectedStudent.class_section}` : ''}
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-on-surface-variant/70">
              <GraduationCap className="w-4 h-4 shrink-0 text-primary/70" />
              <span className="truncate">{placeholder}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 text-on-surface-variant">
          {(selectedStudent || (multiple && selectedStudents.length > 0)) && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClearSelection}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  handleClearSelection();
                }
              }}
              title="Clear selection"
              className="p-1 rounded-full hover:bg-surface-container text-on-surface-variant hover:text-rose-600 transition-colors"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown
            className={cn('w-3.5 h-3.5 transition-transform duration-200', isOpen && 'rotate-180 text-primary')}
          />
        </div>
      </button>

      {/* Floating Responsive Dropdown Panel */}
      {isOpen && (
        <div
          className={cn(
            'absolute top-full left-0 right-0 mt-1.5 z-[90] w-full sm:min-w-[340px] max-w-full',
            'rounded-2xl bg-surface-container-lowest border border-outline-variant/80 shadow-2xl p-3 space-y-2.5',
            'animate-in fade-in-0 zoom-in-95 duration-100'
          )}
        >
          {/* Top Controls: Search Input + Register Number Toggle */}
          <div className="space-y-1.5">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 absolute left-2.5 text-on-surface-variant/80 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or register no..."
                className="w-full h-8 pl-8 pr-7 rounded-xl bg-surface-container-low border border-outline-variant/60 text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 p-0.5 rounded-full text-on-surface-variant hover:text-on-surface"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Checkbox: Show Register Number & Filter Button */}
            <div className="flex items-center justify-between pt-0.5 px-0.5">
              {allowToggleRegisterNumber ? (
                <label className="flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-medium text-on-surface hover:text-primary transition-colors">
                  <Checkbox
                    checked={showRegisterNumber}
                    onCheckedChange={(checked) => setShowRegisterNumber(Boolean(checked))}
                    className="h-3.5 w-3.5 rounded border-outline-variant data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                  />
                  <span>Show register number</span>
                </label>
              ) : (
                <span />
              )}

              {canShowFilters && (
                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((prev) => !prev)}
                  className={cn(
                    'text-[10px] font-medium flex items-center gap-1 px-2 py-0.5 rounded-lg border transition-all',
                    showAdvancedFilters || hasActiveFilters
                      ? 'bg-primary/10 border-primary/30 text-primary font-semibold'
                      : 'bg-surface-container-low border-surface-container text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  <Filter className="w-2.5 h-2.5" />
                  <span>Filters</span>
                  {hasActiveFilters && (
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* DYNAMIC Collapsible Filters: Renders ONLY Available Years, Semesters, Sections & Classes */}
          {showAdvancedFilters && canShowFilters && (
            <div className="p-2 rounded-xl bg-surface-container-low border border-surface-container space-y-2 text-xs animate-in slide-in-from-top-1 duration-100">
              {/* Dynamic Years Filter */}
              {dynamicYears.length > 1 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider block">
                    Year
                  </span>
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSelectedYear('all')}
                      className={cn(
                        'px-2 py-0.5 rounded-md text-[10px] font-medium transition-all',
                        selectedYear === 'all'
                          ? 'bg-primary text-on-primary font-bold'
                          : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                      )}
                    >
                      All Years
                    </button>
                    {dynamicYears.map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setSelectedYear(String(yr))}
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[10px] font-medium transition-all',
                          selectedYear === String(yr)
                            ? 'bg-primary text-on-primary font-bold'
                            : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                        )}
                      >
                        Year {yr}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Dynamic Semesters Filter */}
              {dynamicSemesters.length > 1 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold text-on-surface-variant uppercase tracking-wider block">
                    Semester
                  </span>
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSelectedSemester('all')}
                      className={cn(
                        'px-2 py-0.5 rounded-md text-[10px] font-medium transition-all',
                        selectedSemester === 'all'
                          ? 'bg-primary text-on-primary font-bold'
                          : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                      )}
                    >
                      All Sems
                    </button>
                    {dynamicSemesters.map((sem) => (
                      <button
                        key={sem}
                        type="button"
                        onClick={() => setSelectedSemester(String(sem))}
                        className={cn(
                          'px-2 py-0.5 rounded-md text-[10px] font-medium transition-all',
                          selectedSemester === String(sem)
                            ? 'bg-primary text-on-primary font-bold'
                            : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                        )}
                      >
                        Sem {sem}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Dynamic Sections & Class Rosters */}
              <div className="flex items-center gap-2 flex-wrap pt-0.5 border-t border-surface-container">
                {dynamicSections.length > 1 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] font-semibold text-on-surface-variant uppercase">
                      Sec:
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedSection('all')}
                        className={cn(
                          'px-1.5 py-0.5 rounded text-[10px] font-medium',
                          selectedSection === 'all'
                            ? 'bg-primary text-on-primary font-bold'
                            : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                        )}
                      >
                        All
                      </button>
                      {dynamicSections.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setSelectedSection(sec)}
                          className={cn(
                            'px-1.5 py-0.5 rounded text-[10px] font-medium',
                            selectedSection === sec
                              ? 'bg-primary text-on-primary font-bold'
                              : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                          )}
                        >
                          {sec}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {dynamicClasses.length > 1 && (
                  <div className="flex-1 min-w-[130px]">
                    <Select
                      value={selectedClassFilter || 'all'}
                      onValueChange={setSelectedClassFilter}
                    >
                      <SelectTrigger className="w-full h-6 px-1.5 text-[10px] rounded bg-surface-container-lowest border-outline-variant text-on-surface">
                        <SelectValue placeholder="All Rosters" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Rosters</SelectItem>
                        {dynamicClasses.map((cls) => (
                          <SelectItem key={cls.id} value={cls.id}>
                            {cls.department} ({cls.section})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {hasActiveFilters && (
                <div className="flex justify-end pt-0.5">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[10px] text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 font-medium"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    Reset filters
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Student Candidate List */}
          <div className="max-h-48 sm:max-h-56 overflow-y-auto space-y-1 divide-y divide-surface-container/60 pr-0.5">
            {isLoading ? (
              <div className="py-6 text-center text-xs text-on-surface-variant">
                <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1.5 text-primary" />
                Loading students...
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="py-6 text-center text-xs text-on-surface-variant space-y-1.5">
                <Users className="w-6 h-6 mx-auto text-outline" />
                <p className="font-medium text-on-surface text-xs">No matching students found</p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[11px] text-primary font-semibold hover:underline inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              filteredStudents.map((student) => {
                const isSelected = selectedIdSet.has(student.id);
                const existingMembership = occupiedMemberships?.[student.id];
                const isInOtherClub = Boolean(
                  existingMembership && existingMembership.clubId !== currentClubId
                );
                const isInThisClub = Boolean(
                  existingMembership && currentClubId && existingMembership.clubId === currentClubId
                );

                return (
                  <div
                    key={student.id}
                    onClick={() => handleSelectStudent(student)}
                    aria-disabled={isInOtherClub}
                    title={
                      isInOtherClub && existingMembership
                        ? `Currently in ${existingMembership.clubName} — click to switch clubs`
                        : undefined
                    }
                    className={cn(
                      'p-2 rounded-xl transition-all cursor-pointer flex items-center justify-between gap-2.5',
                      isSelected
                        ? 'bg-primary/10 border border-primary/30 shadow-xs'
                        : isInOtherClub
                          ? 'opacity-60 bg-surface-container-low/60 hover:opacity-85 hover:bg-amber-500/[0.06] text-on-surface-variant'
                          : 'hover:bg-surface-container-low text-on-surface'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        name={student.full_name}
                        avatarUrl={student.avatar_url}
                        size="sm"
                        className="shrink-0"
                      />
                      <div className="min-w-0">
                        {/* Student Name & Register Number */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={cn(
                              'text-xs font-semibold truncate',
                              isSelected ? 'text-primary' : 'text-on-surface'
                            )}
                          >
                            {student.full_name}
                          </span>

                          {/* Register Number Badge (Toggled by Checkbox) */}
                          {showRegisterNumber && student.roll_no && (
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                              {student.roll_no}
                            </span>
                          )}

                          {/* Current Club Badge if member of another club (or this club) */}
                          {isInOtherClub && existingMembership && (
                            <Badge
                              variant="outline"
                              className="text-[9px] h-4 px-1.5 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 font-mono"
                            >
                              In {existingMembership.clubName}
                              {existingMembership.role !== 'member'
                                ? ` (${existingMembership.role === 'president' ? 'President' : 'VP'})`
                                : ''}
                            </Badge>
                          )}
                          {isInThisClub && existingMembership && (
                            <Badge
                              variant="outline"
                              className="text-[9px] h-4 px-1.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-mono"
                            >
                              In this club
                            </Badge>
                          )}

                          {/* Role Indicator */}
                          {!isInOtherClub && student.system_role === 'president' && (
                            <Badge variant="secondary" className="text-[9px] h-3.5 px-1 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20">
                              President
                            </Badge>
                          )}
                          {!isInOtherClub && student.system_role === 'vice_president' && (
                            <Badge variant="secondary" className="text-[9px] h-3.5 px-1 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20">
                              VP
                            </Badge>
                          )}
                        </div>

                        {/* Meta: Year, Semester, Section */}
                        <div className="flex items-center gap-1 text-[10px] text-on-surface-variant font-mono mt-0.5">
                          {student.current_year ? (
                            <span>Yr {student.current_year}</span>
                          ) : (
                            <span>Student</span>
                          )}

                          {student.current_semester && (
                            <>
                              <span>•</span>
                              <span>Sem {student.current_semester}</span>
                            </>
                          )}

                          {(student.class_section || student.section) && (
                            <>
                              <span>•</span>
                              <span className="font-semibold text-on-surface">
                                Sec {student.class_section || student.section}
                              </span>
                            </>
                          )}

                          {student.department && (
                            <span className="hidden sm:inline text-on-surface-variant/70">
                              • {student.department}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Selection Indicator */}
                    <div className="shrink-0 flex items-center">
                      {isSelected ? (
                        <div className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-xs">
                          <Check className="w-3 h-3" />
                        </div>
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-outline-variant/60 hover:border-primary transition-colors" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Bar: Student Count, Multi-Select Quick Actions & Clear */}
          <div className="pt-1.5 border-t border-surface-container flex items-center justify-between gap-2 text-[10px] text-on-surface-variant font-mono">
            <span>
              {filteredStudents.length} of {allStudents.length} students
            </span>

            <div className="flex items-center gap-2.5">
              {multiple && selectableFilteredStudents.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  className="text-primary hover:underline font-sans font-semibold"
                >
                  Select all ({selectableFilteredStudents.length})
                </button>
              )}

              {(value || (multiple && values.length > 0)) && (
                <button
                  type="button"
                  onClick={() => handleClearSelection()}
                  className="text-rose-600 dark:text-rose-400 hover:underline font-sans font-medium"
                >
                  Clear
                </button>
              )}

              {multiple && (
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-2 py-0.5 rounded-md bg-primary text-on-primary font-sans font-semibold"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {error && <p className="text-[11px] text-rose-500 mt-1 font-medium">{error}</p>}
    </div>
  );
}
