import type { SortOption } from '@/components/ui/sort-dropdown';
import type { Json, Tables } from '@/types/database.types';

export type TeamSortOption = 'newest' | 'oldest' | 'name-asc' | 'slots-desc';

export const TEAM_SORT_OPTIONS: SortOption<TeamSortOption>[] = [
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
  { value: 'name-asc', label: 'Squad Name: A–Z' },
  { value: 'slots-desc', label: 'Most Capacity' },
];

export const POPULAR_SKILLS = [
  'Next.js',
  'React',
  'TypeScript',
  'Tailwind CSS',
  'Node.js',
  'Python',
  'AI/ML',
  'UI/UX',
  'Figma',
  'Supabase',
  'PostgreSQL',
  'Flutter',
  'Docker',
];

export type TeamMember = {
  id?: string;
  name: string;
  roll_no?: string;
  section?: string;
  role?: string;
  status?: 'accepted' | 'invited' | 'rejected';
};

export interface TeamPost {
  id: string;
  project_name: string;
  event: string;
  description: string;
  looking_for: string[];
  current_members: number;
  slots_capacity: number | null;
  author_id: string | null;
  author_name: string;
  author_section: string | null;
  author_role: string;
  members: TeamMember[];
  source_type?: 'event' | 'opportunity' | null;
  source_id?: string | null;
  created_at: string;
}

export interface JoinRequest {
  id: string;
  post_id: string;
  applicant_id: string | null;
  applicant_name: string;
  applicant_roll_no: string | null;
  applicant_section: string | null;
  message: string | null;
  status: 'pending' | 'accepted' | 'rejected' | 'invited' | 'withdrawn';
  created_at: string;
}

export interface PostMessage {
  id: string;
  post_id: string;
  sender_id: string | null;
  sender_name: string;
  sender_role: string;
  message: string;
  is_edited: boolean;
  is_deleted: boolean;
  deleted_by_name: string | null;
  deleted_by_role: string | null;
  created_at: string;
}

export interface ProfileSummary {
  id: string;
  full_name: string;
  roll_no: string | null;
  section: string | null;
  system_role: string;
}

export interface TeamReportingTarget {
  type: 'team_post' | 'team_message';
  id: string;
  title: string;
  issuer?: string;
}

export function parseTeamMembers(raw: Json | null): TeamMember[] {
  if (!Array.isArray(raw)) return [];
  const members: TeamMember[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, Json | undefined>;
    const statusRaw = obj.status;
    const status: TeamMember['status'] =
      statusRaw === 'accepted' || statusRaw === 'invited' || statusRaw === 'rejected'
        ? statusRaw
        : undefined;
    members.push({
      id: typeof obj.id === 'string' ? obj.id : undefined,
      name: typeof obj.name === 'string' ? obj.name : 'Campus Student',
      roll_no: typeof obj.roll_no === 'string' ? obj.roll_no : undefined,
      section: typeof obj.section === 'string' ? obj.section : undefined,
      role: typeof obj.role === 'string' ? obj.role : undefined,
      status,
    });
  }
  return members;
}

export function toTeamPost(row: Tables<'team_finder_posts'>): TeamPost {
  return {
    id: row.id,
    project_name: row.project_name,
    event: row.event,
    description: row.description,
    looking_for: row.looking_for ?? [],
    current_members: row.current_members,
    slots_capacity: row.slots_capacity,
    author_id: row.author_id,
    author_name: row.author_name,
    author_section: row.author_section,
    author_role: row.author_role,
    members: parseTeamMembers(row.members),
    source_type:
      row.source_type === 'event' || row.source_type === 'opportunity'
        ? row.source_type
        : null,
    source_id: row.source_id ?? null,
    created_at: row.created_at,
  };
}

export function toJoinRequest(row: Tables<'team_join_requests'>): JoinRequest {
  const status: JoinRequest['status'] =
    row.status === 'accepted' ||
    row.status === 'rejected' ||
    row.status === 'invited' ||
    row.status === 'withdrawn'
      ? row.status
      : 'pending';
  return {
    id: row.id,
    post_id: row.post_id ?? '',
    applicant_id: row.applicant_id,
    applicant_name: row.applicant_name,
    applicant_roll_no: row.applicant_roll_no,
    applicant_section: row.applicant_section,
    message: row.message,
    status,
    created_at: row.created_at,
  };
}

export function toPostMessage(row: Tables<'team_post_messages'>): PostMessage {
  return {
    id: row.id,
    post_id: row.post_id ?? '',
    sender_id: row.sender_id,
    sender_name: row.sender_name,
    sender_role: row.sender_role,
    message: row.message,
    is_edited: Boolean(row.is_edited),
    is_deleted: Boolean(row.is_deleted),
    deleted_by_name: row.deleted_by_name,
    deleted_by_role: row.deleted_by_role,
    created_at: row.created_at,
  };
}

export function getRealMemberCount(post: TeamPost): number {
  const accepted = (post.members || []).filter(
    (m) => m.status !== 'invited' && m.status !== 'rejected'
  );
  if (accepted.length > 0) return accepted.length;
  return Math.max(1, post.current_members || 1);
}
