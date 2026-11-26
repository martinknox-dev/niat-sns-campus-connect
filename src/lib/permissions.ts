import type { DashboardView } from '@/types';

export type ConfigurableRoleKey =
  | 'student'
  | 'core_lead'
  | 'vice_president'
  | 'president'
  | 'faculty'
  | 'developer';

export type PagePermissionKey =
  | 'page.feed'
  | 'page.events'
  | 'page.resources'
  | 'page.media'
  | 'page.forms'
  | 'page.opportunities'
  | 'page.clubs'
  | 'page.vault'
  | 'page.teams'
  | 'page.reports'
  | 'page.classes'
  | 'page.reviews';

export type ActionPermissionKey =
  | 'action.notices.publish'
  | 'action.events.manage'
  | 'action.forms.manage'
  | 'action.opportunities.manage'
  | 'action.clubs.manage'
  | 'action.vault.manage'
  | 'action.resources.moderate'
  | 'action.media.season_toggle'
  | 'action.reports.manage'
  | 'action.reviews.moderate'
  | 'action.classes.manage';

export type PermissionKey = PagePermissionKey | ActionPermissionKey;

export type RolePermissionsMap = Record<PermissionKey, boolean>;
export type RolePermissionsMatrix = Record<ConfigurableRoleKey, RolePermissionsMap>;

export interface PermissionDefinition {
  key: PermissionKey;
  label: string;
  description: string;
  category: 'pages' | 'actions';
  module: string;
}

export interface RoleMetadata {
  key: ConfigurableRoleKey;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
}

export const ROLE_ORDER: ConfigurableRoleKey[] = [
  'student',
  'core_lead',
  'vice_president',
  'president',
  'faculty',
  'developer',
];

export const ROLE_METADATA: Record<ConfigurableRoleKey, RoleMetadata> = {
  student: {
    key: 'student',
    label: 'Student',
    shortLabel: 'Student',
    description: 'Standard student accounts without club executive positions.',
    badgeColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  core_lead: {
    key: 'core_lead',
    label: 'Core Lead',
    shortLabel: 'Core Lead',
    description: 'Club committee core leads overseeing club activities.',
    badgeColor: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300',
  },
  vice_president: {
    key: 'vice_president',
    label: 'Vice President',
    shortLabel: 'VP',
    description: 'Club Vice Presidents and Deputy Student Council leads.',
    badgeColor: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
  },
  president: {
    key: 'president',
    label: 'President',
    shortLabel: 'President',
    description: 'Club Presidents and General Council leadership.',
    badgeColor: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
  },
  faculty: {
    key: 'faculty',
    label: 'Faculty',
    shortLabel: 'Faculty',
    description: 'Faculty advisors and campus staff (editable by Developer only).',
    badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  developer: {
    key: 'developer',
    label: 'Developer',
    shortLabel: 'Dev',
    description: 'Platform administrators with permanent full system access.',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  },
};

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // Pages & Navigation Access
  {
    key: 'page.feed',
    label: 'Home / Circulars',
    description: 'View campus announcements, circulars feed, and upcoming calendar.',
    category: 'pages',
    module: 'Core Campus',
  },
  {
    key: 'page.events',
    label: 'Events Hub',
    description: 'Browse campus events, claim digital passes, and register.',
    category: 'pages',
    module: 'Core Campus',
  },
  {
    key: 'page.resources',
    label: 'Learning Resources',
    description: 'Access shared PDF study materials, YouTube explainers, and links.',
    category: 'pages',
    module: 'Academics & Media',
  },
  {
    key: 'page.media',
    label: 'Campus Media Hub',
    description: 'Browse campus event galleries and drop seasonal event media.',
    category: 'pages',
    module: 'Academics & Media',
  },
  {
    key: 'page.forms',
    label: 'Forms & Compliance',
    description: 'Access compliance forms tracker, submissions, and TSV tools.',
    category: 'pages',
    module: 'Campus Tools',
  },
  {
    key: 'page.opportunities',
    label: 'Opportunities Hub',
    description: 'Browse and submit internships, hackathons, and fellowships.',
    category: 'pages',
    module: 'Campus Tools',
  },
  {
    key: 'page.clubs',
    label: 'Clubs Directory',
    description: 'View campus clubs, leadership rosters, and club profiles.',
    category: 'pages',
    module: 'Campus Tools',
  },
  {
    key: 'page.vault',
    label: 'Showcase & Vault',
    description: 'Browse and submit student project showcases and archives.',
    category: 'pages',
    module: 'Campus Tools',
  },
  {
    key: 'page.teams',
    label: 'Team Finder',
    description: 'Browse, post, and join hackathon and project teams.',
    category: 'pages',
    module: 'Campus Tools',
  },
  {
    key: 'page.reports',
    label: 'Campus Reports',
    description: 'Open the Campus Reports triage & moderation console.',
    category: 'pages',
    module: 'Governance',
  },
  {
    key: 'page.classes',
    label: 'Class Management',
    description: 'Open class rosters, student enrollment, and CR assignment.',
    category: 'pages',
    module: 'Governance',
  },
  {
    key: 'page.reviews',
    label: 'Review Submissions',
    description: 'Open the pending submission moderation & approval queue.',
    category: 'pages',
    module: 'Governance',
  },

  // Action Capabilities
  {
    key: 'action.notices.publish',
    label: 'Publish Circulars Directly',
    description: 'Create and immediately publish campus notices bypassing pending review.',
    category: 'actions',
    module: 'Circulars',
  },
  {
    key: 'action.events.manage',
    label: 'Manage Events & Attendance',
    description: 'Create, edit, delete events and check in registered participants.',
    category: 'actions',
    module: 'Events',
  },
  {
    key: 'action.forms.manage',
    label: 'Manage Compliance Forms',
    description: 'Create, edit, and delete compliance forms across campus sections.',
    category: 'actions',
    module: 'Forms',
  },
  {
    key: 'action.opportunities.manage',
    label: 'Manage Opportunities',
    description: 'Publish opportunities directly, edit listings, and approve pending ones.',
    category: 'actions',
    module: 'Opportunities',
  },
  {
    key: 'action.clubs.manage',
    label: 'Manage Club Operations',
    description: 'Create or edit club profiles and update leadership rosters.',
    category: 'actions',
    module: 'Clubs',
  },
  {
    key: 'action.vault.manage',
    label: 'Manage Showcase & Vault',
    description: 'Publish directly, edit, or delete student showcase projects.',
    category: 'actions',
    module: 'Vault',
  },
  {
    key: 'action.resources.moderate',
    label: 'Moderate Learning Resources',
    description: 'Remove any inappropriate or outdated student learning resources.',
    category: 'actions',
    module: 'Resources',
  },
  {
    key: 'action.media.season_toggle',
    label: 'Toggle Seasonal Media Drop',
    description: 'Open or close the seasonal Media Uploader submission window.',
    category: 'actions',
    module: 'Media Hub',
  },
  {
    key: 'action.reports.manage',
    label: 'Resolve Campus Reports',
    description: 'Investigate, resolve, or dismiss submitted campus reports.',
    category: 'actions',
    module: 'Reports',
  },
  {
    key: 'action.reviews.moderate',
    label: 'Approve & Moderate Submissions',
    description: 'Approve, edit, or delete pending showcase, opportunity, and notice submissions.',
    category: 'actions',
    module: 'Reviews',
  },
  {
    key: 'action.classes.manage',
    label: 'Manage Classes & Rosters',
    description: 'Create classes, bulk import students, transfer rosters, and assign CRs.',
    category: 'actions',
    module: 'Classes',
  },
];

const FULL_PERMISSIONS: RolePermissionsMap = {
  'page.feed': true,
  'page.events': true,
  'page.resources': true,
  'page.media': true,
  'page.forms': true,
  'page.opportunities': true,
  'page.clubs': true,
  'page.vault': true,
  'page.teams': true,
  'page.reports': true,
  'page.classes': true,
  'page.reviews': true,
  'action.notices.publish': true,
  'action.events.manage': true,
  'action.forms.manage': true,
  'action.opportunities.manage': true,
  'action.clubs.manage': true,
  'action.vault.manage': true,
  'action.resources.moderate': true,
  'action.media.season_toggle': true,
  'action.reports.manage': true,
  'action.reviews.moderate': true,
  'action.classes.manage': true,
};

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionsMatrix = {
  student: {
    'page.feed': true,
    'page.events': true,
    'page.resources': true,
    'page.media': true,
    'page.forms': false,
    'page.opportunities': false,
    'page.clubs': false,
    'page.vault': false,
    'page.teams': false,
    'page.reports': false,
    'page.classes': false,
    'page.reviews': false,
    'action.notices.publish': false,
    'action.events.manage': false,
    'action.forms.manage': false,
    'action.opportunities.manage': false,
    'action.clubs.manage': false,
    'action.vault.manage': false,
    'action.resources.moderate': false,
    'action.media.season_toggle': false,
    'action.reports.manage': false,
    'action.reviews.moderate': false,
    'action.classes.manage': false,
  },
  core_lead: {
    'page.feed': true,
    'page.events': true,
    'page.resources': true,
    'page.media': true,
    'page.forms': true,
    'page.opportunities': true,
    'page.clubs': true,
    'page.vault': true,
    'page.teams': true,
    'page.reports': true,
    'page.classes': false,
    'page.reviews': true,
    'action.notices.publish': false,
    'action.events.manage': true,
    'action.forms.manage': true,
    'action.opportunities.manage': false,
    'action.clubs.manage': false,
    'action.vault.manage': false,
    'action.resources.moderate': false,
    'action.media.season_toggle': false,
    'action.reports.manage': true,
    'action.reviews.moderate': true,
    'action.classes.manage': false,
  },
  vice_president: {
    'page.feed': true,
    'page.events': true,
    'page.resources': true,
    'page.media': true,
    'page.forms': true,
    'page.opportunities': true,
    'page.clubs': true,
    'page.vault': true,
    'page.teams': true,
    'page.reports': true,
    'page.classes': true,
    'page.reviews': true,
    'action.notices.publish': false,
    'action.events.manage': true,
    'action.forms.manage': true,
    'action.opportunities.manage': false,
    'action.clubs.manage': false,
    'action.vault.manage': false,
    'action.resources.moderate': false,
    'action.media.season_toggle': false,
    'action.reports.manage': true,
    'action.reviews.moderate': true,
    'action.classes.manage': false,
  },
  president: {
    'page.feed': true,
    'page.events': true,
    'page.resources': true,
    'page.media': true,
    'page.forms': true,
    'page.opportunities': true,
    'page.clubs': true,
    'page.vault': true,
    'page.teams': true,
    'page.reports': true,
    'page.classes': true,
    'page.reviews': true,
    'action.notices.publish': false,
    'action.events.manage': true,
    'action.forms.manage': true,
    'action.opportunities.manage': false,
    'action.clubs.manage': false,
    'action.vault.manage': false,
    'action.resources.moderate': false,
    'action.media.season_toggle': false,
    'action.reports.manage': true,
    'action.reviews.moderate': true,
    'action.classes.manage': false,
  },
  faculty: { ...FULL_PERMISSIONS },
  developer: { ...FULL_PERMISSIONS },
};

export const VIEW_PERMISSION_MAP: Partial<Record<DashboardView, PagePermissionKey>> = {
  feed: 'page.feed',
  events: 'page.events',
  resources: 'page.resources',
  media: 'page.media',
  forms: 'page.forms',
  opportunities: 'page.opportunities',
  clubs: 'page.clubs',
  vault: 'page.vault',
  teams: 'page.teams',
  reports: 'page.reports',
  classes: 'page.classes',
  reviews: 'page.reviews',
};

export const ROUTE_PERMISSION_MAP: Record<string, PagePermissionKey> = {
  '/forms': 'page.forms',
  '/opportunities': 'page.opportunities',
  '/clubs': 'page.clubs',
  '/vault': 'page.vault',
  '/teams': 'page.teams',
  '/resources': 'page.resources',
  '/media': 'page.media',
  '/reports': 'page.reports',
  '/classes': 'page.classes',
  '/reviews': 'page.reviews',
};

/**
 * Resolves all active permission roles for a user combining their `system_role`
 * and elevated `club_memberships` roles (`core_lead`, `vice_president`, `president`).
 */
export function resolveEffectiveRoles(
  systemRole?: string | null,
  clubRoles: string[] = []
): ConfigurableRoleKey[] {
  const roles = new Set<ConfigurableRoleKey>();

  if (
    systemRole === 'student' ||
    systemRole === 'vice_president' ||
    systemRole === 'president' ||
    systemRole === 'faculty' ||
    systemRole === 'developer'
  ) {
    roles.add(systemRole);
  } else {
    roles.add('student');
  }

  for (const clubRole of clubRoles) {
    if (
      clubRole === 'core_lead' ||
      clubRole === 'vice_president' ||
      clubRole === 'president'
    ) {
      roles.add(clubRole);
    }
  }

  return Array.from(roles);
}

/**
 * Merges database `role_permissions` rows over `DEFAULT_ROLE_PERMISSIONS` safely.
 */
export function normalizePermissionsMatrix(
  rows?: Array<{ role_key: string; permissions: unknown }> | null
): RolePermissionsMatrix {
  const matrix: RolePermissionsMatrix = {
    student: { ...DEFAULT_ROLE_PERMISSIONS.student },
    core_lead: { ...DEFAULT_ROLE_PERMISSIONS.core_lead },
    vice_president: { ...DEFAULT_ROLE_PERMISSIONS.vice_president },
    president: { ...DEFAULT_ROLE_PERMISSIONS.president },
    faculty: { ...DEFAULT_ROLE_PERMISSIONS.faculty },
    developer: { ...DEFAULT_ROLE_PERMISSIONS.developer },
  };

  if (!rows) return matrix;

  for (const row of rows) {
    const key = row.role_key as ConfigurableRoleKey;
    // Developer always maintains permanent full permissions
    if (key === 'developer') continue;
    if (key in matrix && row.permissions && typeof row.permissions === 'object') {
      const rawPerms = row.permissions as Record<string, unknown>;
      for (const def of PERMISSION_CATALOG) {
        if (typeof rawPerms[def.key] === 'boolean') {
          matrix[key][def.key] = rawPerms[def.key] as boolean;
        }
      }
    }
  }

  return matrix;
}

/**
 * Evaluates whether a set of effective roles has a given permission enabled.
 */
export function hasEffectivePermission(
  effectiveRoles: ConfigurableRoleKey[],
  matrix: RolePermissionsMatrix,
  permission: PermissionKey
): boolean {
  if (effectiveRoles.includes('developer')) {
    return true;
  }

  return effectiveRoles.some((role) => Boolean(matrix[role]?.[permission]));
}

/**
 * Determines whether a caller with `callerSystemRole` is authorized to modify `targetRole`.
 * Enforces the hierarchy:
 * - Developer cannot be edited by anyone.
 * - Faculty can be edited by Developer only (not by Faculty).
 * - Student, Core Lead, Vice President, President can be edited by Developer or Faculty.
 */
export function canEditRolePermissions(
  callerSystemRole: string | null | undefined,
  targetRole: ConfigurableRoleKey
): boolean {
  if (targetRole === 'developer') return false;
  if (callerSystemRole === 'developer') return true;
  if (callerSystemRole === 'faculty') {
    return targetRole !== 'faculty';
  }
  return false;
}
