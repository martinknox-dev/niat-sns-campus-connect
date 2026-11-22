export type MediaCategory =
  | 'All'
  | 'Culturals'
  | 'Hackathons'
  | 'Symposiums'
  | 'Sports'
  | 'Campus Life';

export type MediaType = 'all' | 'image' | 'video';

export interface MediaItem {
  id: string;
  driveFileId?: string;
  title: string;
  eventTitle: string;
  albumCategory: 'Culturals' | 'Hackathons' | 'Symposiums' | 'Sports' | 'Campus Life';
  mediaType: 'image' | 'video';
  thumbnailUrl: string;
  fullResUrl: string;
  videoDuration?: string;
  aspectRatio: 'landscape' | 'portrait' | 'square';
  uploadedBy: {
    name: string;
    rollNo?: string;
    avatarUrl?: string;
  };
  uploadedAt: string;
  tags: string[];
  viewsCount: number;
}

export interface MediaSeasonConfig {
  isOpen: boolean;
  activeEventName: string;
  seasonTagline: string;
  closingDate?: string;
  maxFilesPerDrop: number;
}

export const DEFAULT_SEASON_CONFIG: MediaSeasonConfig = {
  isOpen: true,
  activeEventName: 'Annual Cultural & Tech Gala 2026',
  seasonTagline: 'Drop your high-res photos and video moments to be featured in the official campus highlight reel!',
  closingDate: '2026-11-30',
  maxFilesPerDrop: 10,
};

export const INITIAL_MOCK_MEDIA: MediaItem[] = [
  {
    id: 'media-01',
    driveFileId: 'gdrive-img-001',
    title: 'Grand Concert Opening Stage',
    eventTitle: 'Symphony Eve Culturals 2026',
    albumCategory: 'Culturals',
    mediaType: 'image',
    thumbnailUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
    fullResUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1600&auto=format&fit=crop&q=90',
    aspectRatio: 'landscape',
    uploadedBy: {
      name: 'Priya Sharma',
      rollNo: '23CS104',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
    },
    uploadedAt: '2026-11-20T19:45:00Z',
    tags: ['Stage', 'Concert', 'Culturals', 'Lights'],
    viewsCount: 342,
  },
  {
    id: 'media-02',
    driveFileId: 'gdrive-vid-002',
    title: 'Autonomous Rover Line Follower Demo',
    eventTitle: 'National Robotics Expo 2026',
    albumCategory: 'Symposiums',
    mediaType: 'video',
    thumbnailUrl: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=600&auto=format&fit=crop&q=80',
    fullResUrl: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=1600&auto=format&fit=crop&q=90',
    videoDuration: '1:45',
    aspectRatio: 'landscape',
    uploadedBy: {
      name: 'Karthik Raja',
      rollNo: '22EC089',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
    },
    uploadedAt: '2026-11-19T14:10:00Z',
    tags: ['Robotics', 'Hardware', 'Demo', 'Symposium'],
    viewsCount: 512,
  },
  {
    id: 'media-03',
    driveFileId: 'gdrive-img-003',
    title: 'Midnight Coding Blitz & Energy Drinks',
    eventTitle: '24-Hour Hackathon Odyssey',
    albumCategory: 'Hackathons',
    mediaType: 'image',
    thumbnailUrl: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=600&auto=format&fit=crop&q=80',
    fullResUrl: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=1600&auto=format&fit=crop&q=90',
    aspectRatio: 'square',
    uploadedBy: {
      name: 'Martin Knox',
      rollNo: '24AI012',
    },
    uploadedAt: '2026-11-18T03:25:00Z',
    tags: ['Hackathon', 'Teamwork', 'Coding', 'LateNight'],
    viewsCount: 680,
  },
  {
    id: 'media-04',
    driveFileId: 'gdrive-img-004',
    title: 'Inter-College Championship Winning Goal',
    eventTitle: 'Annual Campus League Finals',
    albumCategory: 'Sports',
    mediaType: 'image',
    thumbnailUrl: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=600&auto=format&fit=crop&q=80',
    fullResUrl: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=1600&auto=format&fit=crop&q=90',
    aspectRatio: 'landscape',
    uploadedBy: {
      name: 'Vigneshwaran M',
      rollNo: '23ME045',
    },
    uploadedAt: '2026-11-17T17:30:00Z',
    tags: ['Football', 'Championship', 'Sports', 'Victory'],
    viewsCount: 421,
  },
  {
    id: 'media-05',
    driveFileId: 'gdrive-img-005',
    title: 'Classical Fusion Dance Performance',
    eventTitle: 'Symphony Eve Culturals 2026',
    albumCategory: 'Culturals',
    mediaType: 'image',
    thumbnailUrl: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=600&auto=format&fit=crop&q=80',
    fullResUrl: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=1600&auto=format&fit=crop&q=90',
    aspectRatio: 'portrait',
    uploadedBy: {
      name: 'Ananya S',
      rollNo: '24CS034',
    },
    uploadedAt: '2026-11-20T21:15:00Z',
    tags: ['Dance', 'Tradition', 'Culturals'],
    viewsCount: 295,
  },
  {
    id: 'media-06',
    driveFileId: 'gdrive-img-006',
    title: 'Open Air Library Study Circle',
    eventTitle: 'Club Orientation & Book Swap',
    albumCategory: 'Campus Life',
    mediaType: 'image',
    thumbnailUrl: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=600&auto=format&fit=crop&q=80',
    fullResUrl: 'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=1600&auto=format&fit=crop&q=90',
    aspectRatio: 'landscape',
    uploadedBy: {
      name: 'Rohit Balaji',
      rollNo: '23IT071',
    },
    uploadedAt: '2026-11-15T11:00:00Z',
    tags: ['Campus', 'Friends', 'Study', 'Library'],
    viewsCount: 189,
  },
  {
    id: 'media-07',
    driveFileId: 'gdrive-vid-007',
    title: 'AI Pitch Deck Final Award Ceremony',
    eventTitle: '24-Hour Hackathon Odyssey',
    albumCategory: 'Hackathons',
    mediaType: 'video',
    thumbnailUrl: 'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?w=600&auto=format&fit=crop&q=80',
    fullResUrl: 'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?w=1600&auto=format&fit=crop&q=90',
    videoDuration: '3:12',
    aspectRatio: 'landscape',
    uploadedBy: {
      name: 'Siddharth M',
      rollNo: '22CS099',
    },
    uploadedAt: '2026-11-18T09:00:00Z',
    tags: ['Awards', 'Hackathon', 'Pitch', 'Winners'],
    viewsCount: 740,
  },
  {
    id: 'media-08',
    driveFileId: 'gdrive-img-08',
    title: 'Track & Field 100m Sprint Finish',
    eventTitle: 'Annual Campus Athletics 2026',
    albumCategory: 'Sports',
    mediaType: 'image',
    thumbnailUrl: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=600&auto=format&fit=crop&q=80',
    fullResUrl: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=1600&auto=format&fit=crop&q=90',
    aspectRatio: 'portrait',
    uploadedBy: {
      name: 'Divya Bharathi',
      rollNo: '23EC021',
    },
    uploadedAt: '2026-11-16T16:20:00Z',
    tags: ['Sprint', 'Athletics', 'Sports'],
    viewsCount: 310,
  },
];

const LOCAL_STORAGE_MEDIA_KEY = 'campus_mock_uploaded_media';
const LOCAL_STORAGE_SEASON_KEY = 'campus_media_season_config';

export function getMockMediaItems(category?: MediaCategory, type?: MediaType): MediaItem[] {
  let items = [...INITIAL_MOCK_MEDIA];

  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_MEDIA_KEY);
      if (stored) {
        const parsed: MediaItem[] = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          items = [...parsed, ...items];
        }
      }
    } catch {
      // fallback to initial
    }
  }

  if (category && category !== 'All') {
    items = items.filter((item) => item.albumCategory === category);
  }

  if (type && type !== 'all') {
    items = items.filter((item) => item.mediaType === type);
  }

  return items;
}

export function saveMockUploadedMedia(
  newUploads: Array<Omit<MediaItem, 'id' | 'viewsCount' | 'uploadedAt'>>
): MediaItem[] {
  const createdItems: MediaItem[] = newUploads.map((upload, idx) => ({
    ...upload,
    id: `custom-media-${Date.now()}-${idx}`,
    driveFileId: `gdrive-upload-${Date.now()}-${idx}`,
    uploadedAt: new Date().toISOString(),
    viewsCount: 1,
  }));

  if (typeof window !== 'undefined') {
    try {
      const existing = localStorage.getItem(LOCAL_STORAGE_MEDIA_KEY);
      const parsed: MediaItem[] = existing ? JSON.parse(existing) : [];
      const updated = [...createdItems, ...parsed];
      localStorage.setItem(LOCAL_STORAGE_MEDIA_KEY, JSON.stringify(updated));
    } catch (err) {
      console.error('Failed to cache mock upload:', err);
    }
  }

  return createdItems;
}

export function getSeasonConfig(): MediaSeasonConfig {
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_SEASON_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {
      // ignore
    }
  }
  return DEFAULT_SEASON_CONFIG;
}

export function updateSeasonConfig(updated: Partial<MediaSeasonConfig>): MediaSeasonConfig {
  const current = getSeasonConfig();
  const merged: MediaSeasonConfig = { ...current, ...updated };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LOCAL_STORAGE_SEASON_KEY, JSON.stringify(merged));
    } catch {
      // ignore
    }
  }
  return merged;
}
