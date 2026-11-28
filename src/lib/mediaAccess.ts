export type MediaFeatureKey = 'gallery' | 'drive' | 'upload' | 'manage';

export type MediaAudienceGroupKey =
  | 'media_club_vp'
  | 'media_club_members'
  | 'all_presidents'
  | 'all_vice_presidents'
  | 'class_reps'
  | 'other_students';

export interface MediaAccessRule {
  gallery: boolean;
  drive: boolean;
  upload: boolean;
  manage: boolean;
}

export type MediaAccessConfig = Record<string, MediaAccessRule>;

export interface MediaAudienceGroupMeta {
  key: MediaAudienceGroupKey;
  label: string;
  description: string;
}

export const MEDIA_FEATURE_COLUMNS: Array<{
  key: MediaFeatureKey;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    key: 'gallery',
    label: 'Gallery',
    shortLabel: 'Gallery',
    description: 'Browse photos, videos, albums & stream media',
  },
  {
    key: 'drive',
    label: 'Drive Folders',
    shortLabel: 'Drive',
    description: 'Explore Campus Connect Google Drive folders',
  },
  {
    key: 'upload',
    label: 'Upload Media',
    shortLabel: 'Upload',
    description: 'Upload photos & videos into event albums',
  },
  {
    key: 'manage',
    label: 'Settings & Manage',
    shortLabel: 'Manage',
    description: 'Open/close uploads, manage folders & delete items',
  },
];

export const MEDIA_AUDIENCE_GROUPS: MediaAudienceGroupMeta[] = [
  {
    key: 'media_club_vp',
    label: 'Media Club Vice President',
    description: 'Appointed Vice President of the Media Club',
  },
  {
    key: 'media_club_members',
    label: 'Media Club Members',
    description: 'Students & contributors inside the Media Club',
  },
  {
    key: 'all_presidents',
    label: 'All Club Presidents',
    description: 'Presidents of other campus clubs',
  },
  {
    key: 'all_vice_presidents',
    label: 'All Vice Presidents',
    description: 'Vice Presidents of other campus clubs',
  },
  {
    key: 'class_reps',
    label: 'Class Representatives',
    description: 'Appointed class & section representatives',
  },
  {
    key: 'other_students',
    label: 'Other Students',
    description: 'General students outside Media Club & CRs',
  },
];

export const DEFAULT_MEDIA_ACCESS_CONFIG: MediaAccessConfig = {
  media_club_vp: { gallery: true, drive: true, upload: true, manage: true },
  media_club_members: { gallery: true, drive: true, upload: true, manage: false },
  all_presidents: { gallery: true, drive: true, upload: true, manage: true },
  all_vice_presidents: { gallery: true, drive: true, upload: true, manage: true },
  class_reps: { gallery: true, drive: true, upload: true, manage: false },
  other_students: { gallery: true, drive: true, upload: true, manage: false },
};

const LOCKED_ADMIN_KEYS = new Set<string>(['developer', 'faculty']);

const EMPTY_MEDIA_RULE: MediaAccessRule = {
  gallery: false,
  drive: false,
  upload: false,
  manage: false,
};

export function normalizeMediaAccessConfig(raw: unknown): MediaAccessConfig {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const normalized: MediaAccessConfig = {};

  for (const [key, defaultRule] of Object.entries(DEFAULT_MEDIA_ACCESS_CONFIG)) {
    const candidate = source[key];
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      const ruleObj = candidate as Partial<Record<MediaFeatureKey, unknown>>;
      normalized[key] = {
        gallery:
          typeof ruleObj.gallery === 'boolean' ? ruleObj.gallery : defaultRule.gallery,
        drive: typeof ruleObj.drive === 'boolean' ? ruleObj.drive : defaultRule.drive,
        upload: typeof ruleObj.upload === 'boolean' ? ruleObj.upload : defaultRule.upload,
        manage: typeof ruleObj.manage === 'boolean' ? ruleObj.manage : defaultRule.manage,
      };
    } else {
      normalized[key] = { ...defaultRule };
    }
  }

  for (const [key, candidate] of Object.entries(source)) {
    if (key in normalized || LOCKED_ADMIN_KEYS.has(key)) continue;
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      const ruleObj = candidate as Partial<Record<MediaFeatureKey, unknown>>;
      normalized[key] = {
        gallery: typeof ruleObj.gallery === 'boolean' ? ruleObj.gallery : false,
        drive: typeof ruleObj.drive === 'boolean' ? ruleObj.drive : false,
        upload: typeof ruleObj.upload === 'boolean' ? ruleObj.upload : false,
        manage: typeof ruleObj.manage === 'boolean' ? ruleObj.manage : false,
      };
    }
  }

  return normalized;
}

export interface UserMediaIdentity {
  isMediaClubPresident: boolean;
  systemRole: string | null | undefined;
  isMediaClubVP: boolean;
  isMediaClubMember: boolean;
  isAnyPresident: boolean;
  isAnyVicePresident: boolean;
  isClassRep: boolean;
  customRoles?: string[];
}

/**
 * Mirrors public.has_media_hub_feature() on the database:
 * - Developer, Faculty, and Media Club President ALWAYS have full unrestricted access.
 * - Non-Media-Club VPs fall under `all_vice_presidents`; Media Club VP falls under `media_club_vp`.
 * - General students outside Media Club, executive positions, and CRs fall under `other_students`.
 */
export function evaluateUserMediaAccess(
  config: MediaAccessConfig,
  identity: UserMediaIdentity
): MediaAccessRule {
  if (
    identity.isMediaClubPresident ||
    identity.systemRole === 'developer' ||
    identity.systemRole === 'faculty'
  ) {
    return { gallery: true, drive: true, upload: true, manage: true };
  }

  const normalized = normalizeMediaAccessConfig(config);
  const matchedRules: MediaAccessRule[] = [];

  if (identity.isMediaClubVP) {
    matchedRules.push(normalized.media_club_vp ?? DEFAULT_MEDIA_ACCESS_CONFIG.media_club_vp);
  }
  if (identity.isMediaClubMember) {
    matchedRules.push(
      normalized.media_club_members ?? DEFAULT_MEDIA_ACCESS_CONFIG.media_club_members
    );
  }
  if (identity.isAnyPresident) {
    matchedRules.push(normalized.all_presidents ?? DEFAULT_MEDIA_ACCESS_CONFIG.all_presidents);
  }
  if (identity.isAnyVicePresident && !identity.isMediaClubVP) {
    matchedRules.push(
      normalized.all_vice_presidents ?? DEFAULT_MEDIA_ACCESS_CONFIG.all_vice_presidents
    );
  }
  if (identity.isClassRep) {
    matchedRules.push(normalized.class_reps ?? DEFAULT_MEDIA_ACCESS_CONFIG.class_reps);
  }

  for (const roleKey of identity.customRoles || []) {
    if (normalized[roleKey]) {
      matchedRules.push(normalized[roleKey]);
    }
  }

  const isGeneralStudent =
    identity.systemRole === 'student' &&
    !identity.isMediaClubMember &&
    !identity.isMediaClubVP &&
    !identity.isAnyPresident &&
    !identity.isAnyVicePresident &&
    !identity.isClassRep;

  if (isGeneralStudent) {
    matchedRules.push(normalized.other_students ?? DEFAULT_MEDIA_ACCESS_CONFIG.other_students);
  }

  if (matchedRules.length === 0) {
    return { ...EMPTY_MEDIA_RULE };
  }

  return matchedRules.reduce<MediaAccessRule>(
    (acc, rule) => ({
      gallery: acc.gallery || rule.gallery,
      drive: acc.drive || rule.drive,
      upload: acc.upload || rule.upload,
      manage: acc.manage || rule.manage,
    }),
    { ...EMPTY_MEDIA_RULE }
  );
}

export function isMediaClubIdentity(club?: {
  slug?: string | null;
  name?: string | null;
} | null): boolean {
  if (!club) return false;
  const slug = (club.slug || '').trim().toLowerCase();
  const name = (club.name || '').trim().toLowerCase();
  return slug === 'media-club' || name === 'media club';
}
