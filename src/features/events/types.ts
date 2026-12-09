import type { SortOption } from '@/components/ui/sort-dropdown';
import type { EventPass, StudentProfile } from '@/types';

export type EventSortOption = 'soonest' | 'latest' | 'title-asc' | 'capacity-desc';

export const EVENT_SORT_OPTIONS: SortOption<EventSortOption>[] = [
  { value: 'soonest', label: 'Date: Soonest First' },
  { value: 'latest', label: 'Date: Latest First' },
  { value: 'title-asc', label: 'Title: A–Z' },
  { value: 'capacity-desc', label: 'Capacity: Highest' },
];

export const PRESET_VENUES = ['M-202', 'M-207', 'M-208'] as const;

export const SUGGESTED_EVENT_TAGS = [
  'Workshop',
  'Hackathon',
  'Seminar',
  'Webinar',
  'Cultural',
  'Sports',
  'GenAI',
  'Robotics',
  'Coding',
  'Tech',
] as const;

export interface ClubOption {
  id: string;
  name: string;
  tag: string | null;
}

export interface EventRegistrationResult {
  success: boolean;
  passCode?: string;
  status?: 'registered' | 'waitlist' | 'attended';
  registeredCount?: number;
  alreadyRegistered?: boolean;
  message?: string;
}

export interface EventsPageViewProps {
  student: StudentProfile;
  events: EventPass[];
  onAddEvent?: (event: EventPass) => Promise<EventPass | null> | void;
  onEditEvent?: (event: EventPass) => Promise<boolean> | void;
  onDeleteEvent?: (eventId: string) => Promise<boolean> | void;
  onClearAllEvents?: () => void;
  onToggleSaveEvent?: (eventId: string) => void;
  onViewPass?: (pass: EventPass) => void;
  onRegisterEvent?: (eventId: string) => Promise<EventRegistrationResult>;
  onCancelRegistration?: (eventId: string) => Promise<boolean>;
  onRefreshEvents?: () => Promise<void> | void;
  isLoading?: boolean;
}
