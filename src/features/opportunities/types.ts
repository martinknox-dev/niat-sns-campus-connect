import type { SortOption } from '@/components/ui/sort-dropdown';

export type OpportunitySortOption =
  | 'newest'
  | 'oldest'
  | 'deadline-asc'
  | 'title-asc'
  | 'likes-desc';

export const OPPORTUNITY_SORT_OPTIONS: SortOption<OpportunitySortOption>[] = [
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
  { value: 'deadline-asc', label: 'Deadline: Soonest First' },
  { value: 'title-asc', label: 'Role Title: A–Z' },
  { value: 'likes-desc', label: 'Most Liked' },
];

export interface OpportunityItem {
  id: string;
  title: string;
  issuer: string;
  type: 'internship' | 'hackathon' | 'research' | 'fellowship';
  participation_type?: 'Individual' | 'Team' | null;
  reward: string;
  deadline: string;
  description: string;
  tags: string[];
  apply_url: string;
  status: 'published' | 'pending_review';
  likes_count: number;
  liked_by: string[];
  created_by?: string | null;
  creator?: { id: string; full_name: string; avatar_url?: string } | null;
  accepted_by?: string | null;
  approver?: { id: string; full_name: string } | null;
  created_at: string;
}
