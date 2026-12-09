import type { SortOption } from '@/components/ui/sort-dropdown';
import type { Json } from '@/types/database.types';

export type ReviewSortOption = 'newest' | 'oldest' | 'title-asc';

export const REVIEW_SORT_OPTIONS: SortOption<ReviewSortOption>[] = [
  { value: 'newest', label: 'Submitted: Newest First' },
  { value: 'oldest', label: 'Submitted: Oldest First' },
  { value: 'title-asc', label: 'Title: A–Z' },
];

export type ReviewStatusFilter = 'pending' | 'published' | 'all';
export type ReviewTypeFilter = 'all' | 'showcase' | 'opportunity' | 'notice';

export interface UnifiedReviewItem {
  id: string;
  type: 'showcase' | 'opportunity' | 'notice';
  title: string;
  description: string;
  status: string;
  createdAt: string;
  authorId?: string | null;
  authorName?: string | null;
  authorRoll?: string | null;
  authorRole?: string | null;
  authorAvatarUrl?: string | null;
  acceptedBy?: string | null;
  acceptedByName?: string | null;
  team?: string | null;
  category?: string | null;
  techStack?: string[] | null;
  githubUrl?: string | null;
  demoUrl?: string | null;
  issuer?: string | null;
  oppType?: string | null;
  participationType?: 'Individual' | 'Team' | null;
  reward?: string | null;
  deadline?: string | null;
  tags?: string[] | null;
  applyUrl?: string | null;
  circularNo?: string | null;
  targetSection?: string | null;
  targetClassIds?: string[] | null;
  sessionVenue?: string | null;
  sessionSpecs?: Record<string, Json | undefined> | null;
}
