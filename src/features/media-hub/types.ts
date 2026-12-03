import type { Database } from '@/types/database.types';

type CampusMediaRow = Database['public']['Tables']['campus_media']['Row'];
type MediaEventRow = Database['public']['Tables']['media_events']['Row'];

export type MediaCategory =
  | 'All'
  | 'Culturals'
  | 'Hackathons'
  | 'Symposiums'
  | 'Sports'
  | 'Campus Life';

export type MediaType = 'all' | 'image' | 'video';

export type MediaHubTab = 'browse' | 'drive' | 'upload';

export interface MediaItem {
  id: CampusMediaRow['id'];
  driveFileId?: string;
  storagePath?: CampusMediaRow['storage_path'];
  storageProvider?: 'supabase' | 'google_drive';
  title: CampusMediaRow['title'];
  eventTitle: CampusMediaRow['event_title'];
  albumCategory: Exclude<MediaCategory, 'All'>;
  mediaType: 'image' | 'video';
  thumbnailUrl: string;
  fullResUrl: CampusMediaRow['file_url'];
  videoDuration?: string;
  aspectRatio: 'landscape' | 'portrait' | 'square';
  uploadedBy: {
    name: string;
    rollNo?: string;
    avatarUrl?: string;
  };
  uploadedById?: CampusMediaRow['uploaded_by'];
  uploadedAt: CampusMediaRow['created_at'];
  tags: NonNullable<CampusMediaRow['tags']>;
  viewsCount: number;
}

export interface MediaUploadEvent {
  id: MediaEventRow['id'];
  title: MediaEventRow['title'];
  description: MediaEventRow['description'];
  bannerUrl: MediaEventRow['banner_url'];
  albumCategory: Exclude<MediaCategory, 'All'>;
  isOpen: MediaEventRow['is_open'];
  closesAt: MediaEventRow['closes_at'];
  createdBy: MediaEventRow['created_by'];
  createdAt: MediaEventRow['created_at'];
  updatedAt: MediaEventRow['updated_at'];
}

export function isMediaUploadEventOpen(
  event: Pick<MediaUploadEvent, 'isOpen' | 'closesAt'>
): boolean {
  if (!event.isOpen) return false;
  if (event.closesAt) {
    const closeMs = new Date(event.closesAt).getTime();
    if (!Number.isNaN(closeMs) && Date.now() >= closeMs) {
      return false;
    }
  }
  return true;
}

export interface MediaClubMeta {
  id: string;
  president_id: string | null;
  vice_president_id: string | null;
}

export interface SelectedUploadFile {
  file: File;
  previewUrl: string;
  mediaType: 'image' | 'video';
}

export function isDirectVideoStreamUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
}
