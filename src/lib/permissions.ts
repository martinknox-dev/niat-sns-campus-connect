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
  | 'page.reviews'
  | 'page.accounts'
  | 'page.access_control';

export type ActionPermissionKey =
  | 'action.notices.publish'
  | 'action.advisories.manage'
  | 'action.events.manage'
  | 'action.forms.manage'
  | 'action.opportunities.manage'
  | 'action.clubs.manage'
  | 'action.vault.manage'
  | 'action.resources.moderate'
  | 'action.media.season_toggle'
  | 'action.reports.manage'
  | 'action.reviews.moderate'
  | 'action.classes.manage'
  | 'action.accounts.manage';

export type PermissionKey = PagePermissionKey | ActionPermissionKey;

export type ModuleAccessLevel = 'none' | 'read' | 'write';

export interface ModuleAccessDefinition {
  id: string;
  label: string;
  group: 'Core Campus' | 'Academics & Media' | 'Campus Tools' | 'Governance';
  pageKey?: PagePermissionKey;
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
    id: 'advisories',
    label: 'Campus Advisories',
    group: 'Core Campus',
    actionKey: 'action.advisories.manage',
    readSummary: 'View active advisories on Home',
    writeSummary: 'Add, edit, toggle, reorder & delete advisories',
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
  {
    id: 'accounts',
    label: 'Account Management',
    group: 'Governance',
    pageKey: 'page.accounts',
    actionKey: 'action.accounts.manage',
    readSummary: 'Browse accounts & leadership roster directory',
    writeSummary: 'Create, edit, reset credentials & delete accounts',
  },
  {
    id: 'access_control',
    label: 'Access Control',
    group: 'Governance',
    pageKey: 'page.access_control',
    readSummary: 'Manage roles & permissions strictly below own tier',
    writeSummary: 'Manage roles & permissions strictly below own tier',
  },
];

export function getModuleAccessLevel(
  perms: RolePermissionsMap | undefined,
  mod: ModuleAccessDefinition
): ModuleAccessLevel {
  if (!perms) return 'none';
  if (!mod.pageKey && mod.actionKey) {
    return perms[mod.actionKey] ? 'write' : 'none';
  }
  const hasPage = mod.pageKey ? Boolean(perms[mod.pageKey]) : false;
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
  if (!mod.pageKey && mod.actionKey) {
    next[mod.actionKey] = level === 'write';
    return next;
  }
  if (level === 'none') {
    if (mod.pageKey) next[mod.pageKey] = false;
    if (mod.actionKey) next[mod.actionKey] = false;
  } else if (level === 'read') {
    if (mod.pageKey) next[mod.pageKey] = true;
    if (mod.actionKey) next[mod.actionKey] = false;
  } else {
    if (mod.pageKey) next[mod.pageKey] = true;
    if (mod.actionKey) next[mod.actionKey] = true;
  }
  return next;
}

export type RolePermissionsMap = Record<PermissionKey, boolean>;
export type RolePermissionsMatrix = Record<string, RolePermissionsMap>;
export type ClubRoleTargetType = 'president' | 'vice_president' | 'member';
export type ClubPresidentPermissionsMap = Record<string, RolePermissionsMap>;
export type ClubRolePermissionsByClub = Record<
  string,
  Partial<Record<ClubRoleTargetType, RolePermissionsMap>>
>;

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
  priority: number;
}

export interface RoleCatalogEntry extends RoleMetadata {
  isSystem: boolean;
}

export const ROLE_ORDER: BuiltInRoleKey[] = [
  'developer',
  'faculty',
  'president',
  'vice_president',
  'class_rep',
  'student',
];

export const BUILT_IN_ROLE_KEYS = new Set<string>(ROLE_ORDER);

const UNIFORM_ROLE_CHIP_CLASS =
  'bg-surface-container text-on-surface border border-outline-variant/60';

export const ROLE_METADATA: Record<BuiltInRoleKey, RoleMetadata> = {
  developer: {
    key: 'developer',
    label: 'Developer',
    shortLabel: 'Developer',
    description: 'Platform administrators with permanent full system access.',
    badgeColor: UNIFORM_ROLE_CHIP_CLASS,
    priority: 1,
  },
  faculty: {
    key: 'faculty',
    label: 'Faculty',
    shortLabel: 'Faculty',
    description: 'Faculty advisors and campus staff.',
    badgeColor: UNIFORM_ROLE_CHIP_CLASS,
    priority: 2,
  },
  president: {
    key: 'president',
    label: 'President',
    shortLabel: 'President',
    description: 'Club Presidents and General Council leadership.',
    badgeColor: UNIFORM_ROLE_CHIP_CLASS,
    priority: 3,
  },
  vice_president: {
    key: 'vice_president',
    label: 'Vice President',
    shortLabel: 'Vice President',
    description: 'Club Vice Presidents and Deputy Student Council leads.',
    badgeColor: UNIFORM_ROLE_CHIP_CLASS,
    priority: 4,
  },
  class_rep: {
    key: 'class_rep',
    label: 'Class Rep',
    shortLabel: 'Class Rep',
    description: 'Class Representatives with tools scoped strictly to their assigned class(es).',
    badgeColor: UNIFORM_ROLE_CHIP_CLASS,
    priority: 5,
  },
  student: {
    key: 'student',
    label: 'Student',
    shortLabel: 'Student',
    description: 'Standard student accounts without club executive positions.',
    badgeColor: UNIFORM_ROLE_CHIP_CLASS,
    priority: 6,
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
  {
    key: 'page.accounts',
    label: 'Account Management',
    description: 'Open the campus Account Management directory and leadership assignments.',
    category: 'pages',
    module: 'Governance',
  },
  {
    key: 'page.access_control',
    label: 'Role Access Control',
    description: 'Open Role Access Control to configure lower-tier roles within your own permission limits.',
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
    key: 'action.advisories.manage',
    label: 'Manage Campus Advisories',
    description: 'Create, edit, reorder, toggle, and delete Campus Advisory banners on Home / Circulars.',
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
  {
    key: 'action.accounts.manage',
    label: 'Create, Edit & Delete Accounts',
    description: 'Provision accounts, edit roles/club links, reset credentials, and remove lower-tier accounts.',
    category: 'actions',
    module: 'Accounts',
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
  'page.accounts': true,
  'page.access_control': true,
  'action.notices.publish': true,
  'action.advisories.manage': true,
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
  'action.accounts.manage': true,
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
    'page.accounts': false,
    'page.access_control': false,
    'action.notices.publish': false,
    'action.advisories.manage': false,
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
    'action.accounts.manage': false,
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
    'page.accounts': false,
    'page.access_control': false,
    'action.notices.publish': false,
    'action.advisories.manage': false,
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
    'action.accounts.manage': false,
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
    'page.accounts': false,
    'page.access_control': false,
    'action.notices.publish': false,
    'action.advisories.manage': false,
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
    'action.accounts.manage': false,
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
    'page.accounts': false,
    'page.access_control': true,
    'action.notices.publish': false,
    'action.advisories.manage': false,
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
    'action.accounts.manage': false,
  },
  faculty: {
    ...FULL_PERMISSIONS,
    'page.accounts': false,
    'action.accounts.manage': false,
  },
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
  'dev-accounts': 'page.accounts',
  'access-control': 'page.access_control',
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
  '/dev/accounts': 'page.accounts',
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
    priority?: number | null;
  }> | null
): RoleCatalogEntry[] {
  const rowMap = new Map<
    string,
    { role_key: string; label?: string | null; description?: string | null; is_system?: boolean | null; priority?: number | null }
  >();
  for (const row of rows || []) {
    if (row.role_key === 'core_lead') continue;
    rowMap.set(row.role_key, row);
  }

  const builtInEntries: RoleCatalogEntry[] = ROLE_ORDER.map((key) => {
    const meta = ROLE_METADATA[key];
    const row = rowMap.get(key);
    return {
      ...meta,
      label: row?.label || meta.label,
      shortLabel: row?.label || meta.shortLabel,
      description: row?.description || meta.description,
      badgeColor: UNIFORM_ROLE_CHIP_CLASS,
      priority: typeof row?.priority === 'number' ? row.priority : meta.priority,
      isSystem: true,
    };
  });

  const customEntries: RoleCatalogEntry[] = [];
  let nextFallbackPriority = 7;
  for (const row of rows || []) {
    if (BUILT_IN_ROLE_KEYS.has(row.role_key) || row.role_key === 'core_lead') continue;
    const label = (row.label || row.role_key).trim();
    customEntries.push({
      key: row.role_key,
      label,
      shortLabel: label,
      description: row.description || 'Custom role defined in Role Access Control.',
      badgeColor: UNIFORM_ROLE_CHIP_CLASS,
      priority: typeof row.priority === 'number' ? row.priority : nextFallbackPriority++,
      isSystem: Boolean(row.is_system),
    });
  }

  return [...builtInEntries, ...customEntries].sort(
    (a, b) => a.priority - b.priority || a.label.localeCompare(b.label)
  );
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

export function getClubRoleDefaultPermissions(
  clubRole: ClubRoleTargetType,
  rolePermissionsMatrix: RolePermissionsMatrix
): RolePermissionsMap {
  if (clubRole === 'president') {
    return rolePermissionsMatrix.president || DEFAULT_ROLE_PERMISSIONS.president;
  }
  if (clubRole === 'vice_president') {
    return rolePermissionsMatrix.vice_president || DEFAULT_ROLE_PERMISSIONS.vice_president;
  }
  return rolePermissionsMatrix.student || DEFAULT_ROLE_PERMISSIONS.student;
}

export function normalizeClubRolePermissions(
  rows?: Array<{ club_id: string; club_role: string; permissions: unknown }> | null
): ClubRolePermissionsByClub {
  const result: ClubRolePermissionsByClub = {};
  if (!rows) return result;

  for (const row of rows) {
    if (
      !row.club_id ||
      (row.club_role !== 'president' &&
        row.club_role !== 'vice_president' &&
        row.club_role !== 'member')
    ) {
      continue;
    }

    const clubRole = row.club_role as ClubRoleTargetType;
    const base =
      clubRole === 'president'
        ? { ...DEFAULT_ROLE_PERMISSIONS.president }
        : clubRole === 'vice_president'
          ? { ...DEFAULT_ROLE_PERMISSIONS.vice_president }
          : { ...DEFAULT_ROLE_PERMISSIONS.student };

    if (row.permissions && typeof row.permissions === 'object') {
      const rawPerms = row.permissions as Record<string, unknown>;
      for (const def of PERMISSION_CATALOG) {
        if (typeof rawPerms[def.key] === 'boolean') {
          base[def.key] = rawPerms[def.key] as boolean;
        }
      }
    }

    if (!result[row.club_id]) {
      result[row.club_id] = {};
    }
    result[row.club_id][clubRole] = base;
  }

  return result;
}

export function normalizeClubPresidentPermissions(
  rows?: Array<{ club_id: string; permissions: unknown }> | null
): ClubPresidentPermissionsMap {
  const result: ClubPresidentPermissionsMap = {};
  if (!rows) return result;

  for (const row of rows) {
    if (!row.club_id) continue;
    const base = { ...DEFAULT_ROLE_PERMISSIONS.president };
    if (row.permissions && typeof row.permissions === 'object') {
      const rawPerms = row.permissions as Record<string, unknown>;
      for (const def of PERMISSION_CATALOG) {
        if (typeof rawPerms[def.key] === 'boolean') {
          base[def.key] = rawPerms[def.key] as boolean;
        }
      }
    }
    result[row.club_id] = base;
  }

  return result;
}

export function resolveUserEffectivePermissionsMap(params: {
  effectiveRoles: ConfigurableRoleKey[];
  rolePermissionsMatrix: RolePermissionsMatrix;
  presidedClubIds?: string[];
  vpClubIds?: string[];
  memberClubIds?: string[];
  clubRolePermissions?: ClubRolePermissionsByClub;
  clubPresidentPermissions?: ClubPresidentPermissionsMap;
  isGeneralPresident?: boolean;
  excludeClassRep?: boolean;
}): RolePermissionsMap {
  const {
    effectiveRoles,
    rolePermissionsMatrix,
    presidedClubIds = [],
    vpClubIds = [],
    memberClubIds = [],
    clubRolePermissions = {},
    clubPresidentPermissions = {},
    isGeneralPresident = false,
    excludeClassRep = false,
  } = params;

  if (effectiveRoles.includes('developer')) {
    return { ...FULL_PERMISSIONS };
  }

  const combined: RolePermissionsMap = { ...DEFAULT_ROLE_PERMISSIONS.student };
  for (const def of PERMISSION_CATALOG) {
    combined[def.key] = false;
  }

  const mergeMap = (map?: RolePermissionsMap) => {
    if (!map) return;
    for (const def of PERMISSION_CATALOG) {
      if (map[def.key]) combined[def.key] = true;
    }
  };

  for (const roleKey of effectiveRoles) {
    if (
      roleKey === 'president' ||
      roleKey === 'vice_president' ||
      roleKey === 'student'
    ) {
      continue;
    }
    if (excludeClassRep && roleKey === 'class_rep') continue;
    mergeMap(rolePermissionsMatrix[roleKey]);
  }

  const presDefault = getClubRoleDefaultPermissions('president', rolePermissionsMatrix);
  if (presidedClubIds.length > 0) {
    for (const clubId of presidedClubIds) {
      mergeMap(
        clubRolePermissions[clubId]?.president ??
          clubPresidentPermissions[clubId] ??
          presDefault
      );
    }
  } else if (effectiveRoles.includes('president')) {
    mergeMap(presDefault);
  }

  const vpDefault = getClubRoleDefaultPermissions('vice_president', rolePermissionsMatrix);
  if (vpClubIds.length > 0) {
    for (const clubId of vpClubIds) {
      mergeMap(clubRolePermissions[clubId]?.vice_president ?? vpDefault);
    }
  } else if (effectiveRoles.includes('vice_president')) {
    mergeMap(vpDefault);
  }

  const studentDefault = getClubRoleDefaultPermissions('member', rolePermissionsMatrix);
  if (memberClubIds.length > 0) {
    for (const clubId of memberClubIds) {
      mergeMap(clubRolePermissions[clubId]?.member ?? studentDefault);
    }
  } else if (
    presidedClubIds.length === 0 &&
    vpClubIds.length === 0 &&
    effectiveRoles.includes('student')
  ) {
    mergeMap(studentDefault);
  }

  if (isGeneralPresident) {
    combined['action.advisories.manage'] = true;
  }

  return combined;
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
 * Computes the caller's highest tier (minimum priority number; #1 = Developer).
 */
export function getUserMinPriority(
  effectiveRoles: ConfigurableRoleKey[],
  catalog: RoleCatalogEntry[]
): number {
  if (effectiveRoles.includes('developer')) return 1;
  const priorityMap = new Map(catalog.map((r) => [r.key, r.priority]));
  let min = 999;
  for (const roleKey of effectiveRoles) {
    const p =
      priorityMap.get(roleKey) ??
      (roleKey in ROLE_METADATA ? ROLE_METADATA[roleKey as BuiltInRoleKey].priority : 999);
    if (p < min) min = p;
  }
  return min;
}

/**
 * Computes the caller's effective combined permissions across all their assigned roles.
 */
export function getCallerEffectivePermissions(
  effectiveRoles: ConfigurableRoleKey[],
  matrix: RolePermissionsMatrix
): RolePermissionsMap {
  if (effectiveRoles.includes('developer')) {
    return { ...FULL_PERMISSIONS };
  }
  const combined = { ...DEFAULT_ROLE_PERMISSIONS.student };
  for (const def of PERMISSION_CATALOG) {
    combined[def.key] = effectiveRoles.some((role) => Boolean(matrix[role]?.[def.key]));
  }
  return combined;
}

/**
 * Determines whether a caller at `callerMinPriority` can manage/edit a role at `targetPriority`.
 * Callers can ONLY modify roles strictly below their own tier (`targetPriority > callerMinPriority`).
 */
export function canManageTargetRole(
  callerMinPriority: number,
  targetPriority: number,
  targetRoleKey: string
): boolean {
  if (targetRoleKey === 'developer') return false;
  if (callerMinPriority === 1) return true;
  return targetPriority > callerMinPriority;
}

/**
 * Computes the maximum permission ceiling for a caller modifying or creating a lower-tier role.
 * The caller's own permissions are the maximum access they can grant (Developers have full unrestricted access).
 */
export function getCallerCeilingPermissions(
  callerEffectivePerms: RolePermissionsMap,
  isCallerDeveloper: boolean
): RolePermissionsMap {
  if (isCallerDeveloper) {
    return { ...FULL_PERMISSIONS };
  }
  return { ...callerEffectivePerms };
}

/**
 * Checks whether a module access level ('none' | 'read' | 'write') is allowed under a ceiling map.
 */
export function canAssignModuleLevel(
  ceilingPerms: RolePermissionsMap,
  mod: ModuleAccessDefinition,
  level: ModuleAccessLevel
): boolean {
  if (level === 'none') return true;
  if (!mod.pageKey && mod.actionKey) {
    return level === 'write' ? Boolean(ceilingPerms[mod.actionKey]) : true;
  }
  if (level === 'read') return mod.pageKey ? Boolean(ceilingPerms[mod.pageKey]) : true;
  return (
    (mod.pageKey ? Boolean(ceilingPerms[mod.pageKey]) : true) &&
    (!mod.actionKey || Boolean(ceilingPerms[mod.actionKey]))
  );
}

/**
 * Legacy-compatible helper checking editability by system role or priority.
 */
export function canEditRolePermissions(
  callerSystemRole: string | null | undefined,
  targetRole: ConfigurableRoleKey,
  callerMinPriority?: number,
  targetPriority?: number
): boolean {
  if (targetRole === 'developer') return false;
  if (typeof callerMinPriority === 'number' && typeof targetPriority === 'number') {
    return canManageTargetRole(callerMinPriority, targetPriority, targetRole);
  }
  if (callerSystemRole === 'developer') return true;
  if (callerSystemRole === 'faculty') {
    return targetRole !== 'faculty';
  }
  return false;
}

/**
 * Whether the caller can open Manage Roles to organize/create/delete lower roles.
 */
export function canCreateOrDeleteRoles(
  callerSystemRole: string | null | undefined,
  canAccessControl = false
): boolean {
  return (
    callerSystemRole === 'developer' ||
    callerSystemRole === 'faculty' ||
    callerSystemRole === 'president' ||
    canAccessControl
  );
}

/**
 * Whether a role row can be deleted by the caller.
 */
export function canDeleteCustomRole(
  callerSystemRole: string | null | undefined,
  roleKey: string,
  isSystem = false,
  callerMinPriority?: number,
  targetPriority?: number
): boolean {
  if (isSystem || BUILT_IN_ROLE_KEYS.has(roleKey)) return false;
  if (typeof callerMinPriority === 'number' && typeof targetPriority === 'number') {
    return canManageTargetRole(callerMinPriority, targetPriority, roleKey);
  }
  return canCreateOrDeleteRoles(callerSystemRole);
}
