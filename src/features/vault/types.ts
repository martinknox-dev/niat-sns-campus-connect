import type { SortOption } from '@/components/ui/sort-dropdown';

export type ShowcaseSortOption = 'stars-desc' | 'newest' | 'oldest' | 'title-asc';

export const SHOWCASE_SORT_OPTIONS: SortOption<ShowcaseSortOption>[] = [
  { value: 'stars-desc', label: 'Most Stars' },
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
  { value: 'title-asc', label: 'Title: A–Z' },
];

export interface ShowcaseProject {
  id: string;
  title: string;
  team: string;
  category: string;
  description: string;
  tech_stack: string[];
  github_url: string;
  demo_url?: string | null;
  stars: number;
  liked_by: string[];
  status: 'published' | 'pending_review';
  created_by?: string | null;
  creator?: { id: string; full_name: string; avatar_url?: string } | null;
  accepted_by?: string | null;
  approver?: { id: string; full_name: string } | null;
  created_at: string;
}
