export type ResourceTypeFilter = 'all' | 'youtube' | 'pdf' | 'article' | 'drive';
export type ResourceSortOption = 'newest' | 'upvotes' | 'title';

export interface ResourceItem {
  id: string;
  title: string;
  description: string | null;
  resource_type: 'youtube' | 'pdf' | 'article' | 'drive';
  url: string;
  subject_tag: string;
  semester_target: string | null;
  upvotes_count: number;
  upvoted_by: string[] | null;
  created_by: string | null;
  creator?: { id: string; full_name: string; avatar_url?: string } | null;
  created_at: string;
  updated_at: string;
}

export const POPULAR_SUBJECTS = [
  'All',
  'AI / ML',
  'Web Development',
  'Data Structures & Algorithms',
  'Core Engineering',
  'Cloud & DevOps',
  'Mathematics & Stats',
  'Competitive Coding',
  'Cybersecurity',
];

export function extractYouTubeVideoId(url: string): string | null {
  if (!url) return null;
  const regExp =
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/;
  const match = url.match(regExp);
  return match && match[1] ? match[1] : null;
}
