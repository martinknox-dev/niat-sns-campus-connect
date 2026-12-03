import {
  DEFAULT_ROLE_PERMISSIONS,
  MODULE_ACCESS_CATALOG,
  PERMISSION_CATALOG,
  applyModuleAccessLevel,
  buildDefaultCustomRolePermissions,
  type ClubRoleTargetType,
  type RolePermissionsMap,
  type RolePermissionsMatrix,
} from '@/lib/permissions';

export type ViewMode = 'modules' | 'granular';
export type TargetScope =
  | 'roles'
  | 'club_presidents'
  | 'club_vice_presidents'
  | 'club_members';
export type CategoryFilter = 'all' | 'pages' | 'actions';
export type GroupFilter =
  | 'all'
  | 'Core Campus'
  | 'Academics & Media'
  | 'Campus Tools'
  | 'Governance';
export type RoleTemplateKey = 'student' | 'class_rep' | 'president' | 'read_all';

export interface ClubTargetInfo {
  id: string;
  name: string;
  slug: string;
  presidentNames: string[];
  vpNames: string[];
  memberCount: number;
}

export interface ClubDraftEntry {
  useCustom: boolean;
  perms: RolePermissionsMap;
}

export interface MatrixColumn {
  id: string;
  label: string;
  description?: string;
  sublabel?: string;
  editable: boolean;
  isModified: boolean;
  perms: RolePermissionsMap;
  savedPerms: RolePermissionsMap;
  lockedText: string;
  canResetToDefault: boolean;
  resetLabel: string;
  resetTitle: string;
}

export interface AssignedRoleUser {
  id: string;
  user_id: string;
  role_key: string;
  full_name: string;
  roll_no: string | null;
  section: string | null;
  avatar_url: string | null;
}

export const CLUB_ROLE_SCOPE_META: Record<
  ClubRoleTargetType,
  {
    scope: Exclude<TargetScope, 'roles'>;
    pluralLabel: string;
    singularLabel: string;
    roleKeyForPriority: 'president' | 'vice_president' | 'student';
    baseRoleLabel: string;
  }
> = {
  president: {
    scope: 'club_presidents',
    pluralLabel: 'Club Presidents',
    singularLabel: 'President',
    roleKeyForPriority: 'president',
    baseRoleLabel: 'President',
  },
  vice_president: {
    scope: 'club_vice_presidents',
    pluralLabel: 'Club Vice Presidents',
    singularLabel: 'Vice President',
    roleKeyForPriority: 'vice_president',
    baseRoleLabel: 'Vice President',
  },
  member: {
    scope: 'club_members',
    pluralLabel: 'Club Members',
    singularLabel: 'Member',
    roleKeyForPriority: 'student',
    baseRoleLabel: 'Student',
  },
};

export function scopeToClubRole(scope: TargetScope): ClubRoleTargetType | null {
  if (scope === 'club_presidents') return 'president';
  if (scope === 'club_vice_presidents') return 'vice_president';
  if (scope === 'club_members') return 'member';
  return null;
}

export function makeClubRoleKey(clubId: string, clubRole: ClubRoleTargetType): string {
  return `${clubId}::${clubRole}`;
}

export function cloneMatrix(matrix: RolePermissionsMatrix): RolePermissionsMatrix {
  const cloned: RolePermissionsMatrix = {};
  for (const [roleKey, perms] of Object.entries(matrix)) {
    cloned[roleKey] = { ...perms };
  }
  return cloned;
}

export function buildTemplatePermissions(
  template: RoleTemplateKey,
  callerPerms: RolePermissionsMap,
  isCallerDeveloper: boolean
): RolePermissionsMap {
  let raw: RolePermissionsMap;
  if (template === 'read_all') {
    let base = buildDefaultCustomRolePermissions();
    for (const mod of MODULE_ACCESS_CATALOG) {
      base = applyModuleAccessLevel(base, mod, 'read');
    }
    raw = base;
  } else {
    raw = { ...(DEFAULT_ROLE_PERMISSIONS[template] || DEFAULT_ROLE_PERMISSIONS.student) };
  }

  if (isCallerDeveloper) return raw;

  const capped = { ...raw };
  for (const def of PERMISSION_CATALOG) {
    if (!callerPerms[def.key]) {
      capped[def.key] = false;
    }
  }
  return capped;
}
