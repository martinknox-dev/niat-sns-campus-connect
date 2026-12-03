import type { SortOption } from '@/components/ui/sort-dropdown';
import type { ComplianceForm, StudentProfile, SubmittedFormRecord } from '@/types';

export type FormSortOption = 'deadline-asc' | 'deadline-desc' | 'title-asc' | 'newest';

export const FORM_SORT_OPTIONS: SortOption<FormSortOption>[] = [
  { value: 'deadline-asc', label: 'Deadline: Soonest First' },
  { value: 'deadline-desc', label: 'Deadline: Latest First' },
  { value: 'title-asc', label: 'Title: A–Z' },
  { value: 'newest', label: 'Created: Newest First' },
];

export interface PocketDialogState {
  title: string;
  url: string;
}

export interface FormsComplianceViewProps {
  student: StudentProfile;
  forms: ComplianceForm[];
  completedHistory: SubmittedFormRecord[];
  onCompleteForm: (formId: string) => void | Promise<void | boolean>;
  onUndoComplete: (formId: string) => void | Promise<void>;
  isLoading?: boolean;
}
