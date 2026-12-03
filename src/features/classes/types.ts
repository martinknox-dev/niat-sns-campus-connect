import type { SortOption } from '@/components/ui/sort-dropdown';
import type { ClassOverview, ClassRepOverview, Json } from '@/types/database.types';

export type ClassSortOption = 'batch-desc' | 'batch-asc' | 'section-asc' | 'students-desc';

export const CLASS_SORT_OPTIONS: SortOption<ClassSortOption>[] = [
  { value: 'batch-desc', label: 'Batch: Latest First' },
  { value: 'batch-asc', label: 'Batch: Earliest First' },
  { value: 'section-asc', label: 'Section: A–Z' },
  { value: 'students-desc', label: 'Most Students' },
];

export interface FacultyOption {
  id: string;
  full_name: string;
  roll_no: string | null;
  email?: string;
}

export interface EnrolledStudentOption {
  id: string;
  full_name: string;
  roll_no: string | null;
  avatar_url: string | null;
  system_role?: string;
}

export function parseClassReps(raw: Json | null): ClassRepOverview[] {
  if (!Array.isArray(raw)) return [];
  const reps: ClassRepOverview[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, Json | undefined>;
    if (typeof obj.id !== 'string' || typeof obj.student_id !== 'string') continue;
    reps.push({
      id: obj.id,
      student_id: obj.student_id,
      student_name: typeof obj.student_name === 'string' ? obj.student_name : 'Student',
      student_roll_no: typeof obj.student_roll_no === 'string' ? obj.student_roll_no : null,
      role_title: typeof obj.role_title === 'string' ? obj.role_title : 'Class Representative',
    });
  }
  return reps;
}

export type { ClassOverview, ClassRepOverview };
