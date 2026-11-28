import type { DashboardView } from '@/types';

export type BuiltInRoleKey =
  | 'student'
  | 'class_rep'
  | 'vice_president'
  | 'president'
  | 'faculty'
  | 'developer';

export type ConfigurableRoleKey = BuiltInRoleKey | (string & {});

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

export type ModuleAccessLevel = 'none' | 'read' | 'write';

export interface ModuleAccessDefinition {
  id: string;
  label: string;
  group: 'Core Campus' | 'Academics & Media' | 'Campus Tools' | 'Governance';
  pageKey: PagePermissionKey;
  actionKey?: ActionPermissionKey;
  readSummary: string;
  writeSummary: string;
}

export const MODULE_ACCESS_CATALOG: ModuleAccessDefinition[] = [
  {
    id: 'feed',
    label: 'Home / Circulars',
    group: 'Core Campus',
    pageKey: 'page.feed',
    actionKey: 'action.notices.publish',
    readSummary: 'Read feed & submit notices for review',
    writeSummary: 'Publish circulars directly & manage',
  },
  {
    id: 'events',
    label: 'Events Hub',
    group: 'Core Campus',
    pageKey: 'page.events',
    actionKey: 'action.events.manage',
    readSummary: 'Browse events & register passes',
    writeSummary: 'Create, edit, delete & attendance',
  },
  {
    id: 'resources',
    label: 'Learning Resources',
    group: 'Academics & Media',
    pageKey: 'page.resources',
    actionKey: 'action.resources.moderate',
    readSummary: 'Browse, share & preview resources',
    writeSummary: 'Moderate & delete any resource',
  },
  {
    id: 'media',
    label: 'Campus Media Hub',
    group: 'Academics & Media',
    pageKey: 'page.media',
    actionKey: 'action.media.season_toggle',
    readSummary: 'Browse, upload & report media',
    writeSummary: 'Delete, move/rename Drive & season',
  },
  {
    id: 'forms',
    label: 'Forms & Compliance',
    group: 'Campus Tools',
    pageKey: 'page.forms',
    actionKey: 'action.forms.manage',
    readSummary: 'View & complete assigned forms',
    writeSummary: 'Create, edit, pin & delete forms',
  },
  {
    id: 'opportunities',
    label: 'Opportunities Hub',
    group: 'Campus Tools',
    pageKey: 'page.opportunities',
    actionKey: 'action.opportunities.manage',
    readSummary: 'Browse & submit for review',
    writeSummary: 'Publish directly, edit & delete',
  },
  {
    id: 'clubs',
    label: 'Clubs Directory',
    group: 'Campus Tools',
    pageKey: 'page.clubs',
    actionKey: 'action.clubs.manage',
    readSummary: 'View clubs & leadership rosters',
    writeSummary: 'Create, edit & manage clubs',
  },
  {
    id: 'vault',
    label: 'Showcase & Vault',
    group: 'Campus Tools',
    pageKey: 'page.vault',
    actionKey: 'action.vault.manage',
    readSummary: 'Browse & submit projects for review',
    writeSummary: 'Publish directly, edit & delete',
  },
  {
    id: 'teams',
    label: 'Team Finder',
    group: 'Campus Tools',
    pageKey: 'page.teams',
    readSummary: 'Browse, post & join squads',
    writeSummary: 'Full squad access',
  },
  {
    id: 'reports',
    label: 'Campus Reports',
    group: 'Governance',
    pageKey: 'page.reports',
    actionKey: 'action.reports.manage',
    readSummary: 'View submitted campus reports',
    writeSummary: 'Investigate, resolve & dismiss',
  },
  {
    id: 'classes',
    label: 'Class Management',
    group: 'Governance',
    pageKey: 'page.classes',
    actionKey: 'action.classes.manage',
    readSummary: 'View class rosters & CRs',
    writeSummary: 'Create classes, import & assign CRs',
  },
  {
    id: 'reviews',
    label: 'Review Submissions',
    group: 'Governance',
    pageKey: 'page.reviews',
    actionKey: 'action.reviews.moderate',
    readSummary: 'View pending submission queue',
    writeSummary: 'Approve, edit & delete submissions',
  },
];

export function getModuleAccessLevel(
  perms: RolePermissionsMap | undefined,
  mod: ModuleAccessDefinition
): ModuleAccessLevel {
  if (!perms) return 'none';
  const hasPage = Boolean(perms[mod.pageKey]);
  const hasAction = mod.actionKey ? Boolean(perms[mod.actionKey]) : false;

  if (!hasPage && !hasAction) return 'none';
  if (mod.actionKey && hasAction) return 'write';
  if (!mod.actionKey && hasPage) return 'write';
  return 'read';
}

export function applyModuleAccessLevel(
  perms: RolePermissionsMap,
  mod: ModuleAccessDefinition,
  level: ModuleAccessLevel
): RolePermissionsMap {
  const next: RolePermissionsMap = { ...perms };
  if (level === 'none') {
    next[mod.pageKey] = false;
    if (mod.actionKey) next[mod.actionKey] = false;
  } else if (level === 'read') {
    next[mod.pageKey] = true;
    if (mod.actionKey) next[mod.actionKey] = false;
  } else {
    next[mod.pageKey] = true;
    if (mod.actionKey) next[mod.actionKey] = true;
  }
  return next;
}

export type RolePermissionsMap = Record<PermissionKey, boolean>;
export type RolePermissionsMatrix = Record<string, RolePermissionsMap>;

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

export interface RoleCatalogEntry extends RoleMetadata {
  isSystem: boolean;
}

export const ROLE_ORDER: BuiltInRoleKey[] = [
  'student',
  'class_rep',
  'vice_president',
  'president',
  'faculty',
  'developer',
];

export const BUILT_IN_ROLE_KEYS = new Set<string>(ROLE_ORDER);

export const ROLE_METADATA: Record<BuiltInRoleKey, RoleMetadata> = {
  student: {
    key: 'student',
    label: 'Student',
    shortLabel: 'Student',
    description: 'Standard student accounts without club executive positions.',
    badgeColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  class_rep: {
    key: 'class_rep',
    label: 'Class Rep',
    shortLabel: 'Class Rep',
    description: 'Class Representatives with tools scoped strictly to their assigned class(es).',
    badgeColor: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300',
  },
  vice_president: {
    key: 'vice_president',
    label: 'Vice President',
    shortLabel: 'Vice President',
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

export const DEFAULT_ROLE_CATALOG: RoleCatalogEntry[] = ROLE_ORDER.map((key) => ({
  ...ROLE_METADATA[key],
  isSystem: true,
}));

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
  class_rep: {
    'page.feed': true,
    'page.events': true,
    'page.resources': true,
    'page.media': true,
    'page.forms': true,
    'page.opportunities': false,
    'page.clubs': false,
    'page.vault': false,
    'page.teams': false,
    'page.reports': false,
    'page.classes': true,
    'page.reviews': false,
    'action.notices.publish': false,
    'action.events.manage': false,
    'action.forms.manage': true,
    'action.opportunities.manage': false,
    'action.clubs.manage': false,
    'action.vault.manage': false,
    'action.resources.moderate': false,
    'action.media.season_toggle': false,
    'action.reports.manage': false,
    'action.reviews.moderate': false,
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
 * Builds an empty/student-level permission map for newly created custom roles.
 */
export function buildDefaultCustomRolePermissions(): RolePermissionsMap {
  return { ...DEFAULT_ROLE_PERMISSIONS.student };
}

/**
 * Resolves all active permission roles for a user combining their `system_role`,
 * elevated `club_memberships` roles (`vice_president`, `president`),
 * Class Representative status (`class_rep`), and assigned custom roles.
 */
export function resolveEffectiveRoles(
  systemRole?: string | null,
  clubRoles: string[] = [],
  isClassRep = false,
  customRoles: string[] = []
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
    if (clubRole === 'vice_president' || clubRole === 'president') {
      roles.add(clubRole);
    }
  }

  if (isClassRep) {
    roles.add('class_rep');
  }

  for (const customRole of customRoles) {
    if (customRole && customRole !== 'developer' && customRole !== 'core_lead') {
      roles.add(customRole);
    }
  }

  return Array.from(roles);
}

/**
 * Normalizes built-in and custom role rows from `role_permissions` into an ordered catalog.
 */
export function normalizeRoleCatalog(
  rows?: Array<{
    role_key: string;
    label?: string | null;
    description?: string | null;
    is_system?: boolean | null;
  }> | null
): RoleCatalogEntry[] {
  const rowMap = new Map<string, { role_key: string; label?: string | null; description?: string | null; is_system?: boolean | null }>();
  for (const row of rows || []) {
    if (row.role_key === 'core_lead') continue;
    rowMap.set(row.role_key, row);
  }

  const catalog: RoleCatalogEntry[] = ROLE_ORDER.map((key) => {
    const meta = ROLE_METADATA[key];
    const row = rowMap.get(key);
    return {
      ...meta,
      label: row?.label || meta.label,
      description: row?.description || meta.description,
      isSystem: true,
    };
  });

  const customEntries: RoleCatalogEntry[] = [];
  for (const row of rows || []) {
    if (BUILT_IN_ROLE_KEYS.has(row.role_key) || row.role_key === 'core_lead') continue;
    const label = (row.label || row.role_key).trim();
    customEntries.push({
      key: row.role_key,
      label,
      shortLabel: label.length > 14 ? `${label.slice(0, 12)}…` : label,
      description: row.description || 'Custom role defined in Role Access Control.',
      badgeColor: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300',
      isSystem: Boolean(row.is_system),
    });
  }

  customEntries.sort((a, b) => a.label.localeCompare(b.label));
  return [...catalog, ...customEntries];
}

/**
 * Merges database `role_permissions` rows over `DEFAULT_ROLE_PERMISSIONS` safely (including custom roles).
 */
export function normalizePermissionsMatrix(
  rows?: Array<{ role_key: string; permissions: unknown }> | null
): RolePermissionsMatrix {
  const matrix: RolePermissionsMatrix = {
    student: { ...DEFAULT_ROLE_PERMISSIONS.student },
    class_rep: { ...DEFAULT_ROLE_PERMISSIONS.class_rep },
    vice_president: { ...DEFAULT_ROLE_PERMISSIONS.vice_president },
    president: { ...DEFAULT_ROLE_PERMISSIONS.president },
    faculty: { ...DEFAULT_ROLE_PERMISSIONS.faculty },
    developer: { ...DEFAULT_ROLE_PERMISSIONS.developer },
  };

  if (!rows) return matrix;

  for (const row of rows) {
    const key = row.role_key;
    // Developer always maintains permanent full permissions; legacy core_lead is ignored
    if (!key || key === 'developer' || key === 'core_lead') continue;
    if (!(key in matrix)) {
      matrix[key] = buildDefaultCustomRolePermissions();
    }
    if (row.permissions && typeof row.permissions === 'object') {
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
 * Evaluates whether a permission is granted independently of the `class_rep` role
 * (used to restrict `class_rep`-only authorities strictly to their own class(es)).
 */
export function hasNonRepEffectivePermission(
  effectiveRoles: ConfigurableRoleKey[],
  matrix: RolePermissionsMatrix,
  permission: PermissionKey
): boolean {
  if (effectiveRoles.includes('developer')) {
    return true;
  }

  return effectiveRoles
    .filter((role) => role !== 'class_rep')
    .some((role) => Boolean(matrix[role]?.[permission]));
}

/**
 * Determines whether a caller with `callerSystemRole` is authorized to modify `targetRole`.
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

/**
 * Whether the caller can create custom roles in Access Control.
 */
export function canCreateOrDeleteRoles(
  callerSystemRole: string | null | undefined
): boolean {
  return callerSystemRole === 'developer' || callerSystemRole === 'faculty';
}

/**
 * Whether a role row can be deleted by the caller.
 */
export function canDeleteCustomRole(
  callerSystemRole: string | null | undefined,
  roleKey: string,
  isSystem = false
): boolean {
  if (isSystem || BUILT_IN_ROLE_KEYS.has(roleKey)) return false;
  return canCreateOrDeleteRoles(callerSystemRole);
}
