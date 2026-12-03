import type { SortOption } from '@/components/ui/sort-dropdown';
import type { CampusReport } from '@/types';

export type ReportSortOption = 'newest' | 'oldest' | 'status' | 'type';

export type ReportStatusFilter =
  | 'all'
  | 'pending'
  | 'investigating'
  | 'resolved'
  | 'dismissed';

export const REPORT_SORT_OPTIONS: SortOption<ReportSortOption>[] = [
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
  { value: 'status', label: 'Status' },
  { value: 'type', label: 'Target Type' },
];

export interface ReportsManagementViewProps {
  reports: CampusReport[];
  onUpdateStatus?: (
    reportId: string,
    status: 'pending' | 'investigating' | 'resolved' | 'dismissed',
    notes?: string
  ) => Promise<boolean>;
  onDeleteReport?: (reportId: string) => Promise<boolean>;
  onClearAllReports?: () => void;
  isLoading?: boolean;
}
