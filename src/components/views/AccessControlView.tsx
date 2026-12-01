'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  Lock,
  Search,
  RotateCcw,
  Save,
  Check,
  X,
  Loader2,
  LayoutGrid,
  Zap,
  ShieldAlert,
  Info,
  SlidersHorizontal,
  Eye,
  PenSquare,
  Ban,
  Plus,
  Trash2,
  Users,
  UserPlus,
  GripVertical,
  Pencil,
  Settings2,
  Building2,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { StudentSelectDropdown } from '@/components/ui/student-select-dropdown';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  ROLE_METADATA,
  BUILT_IN_ROLE_KEYS,
  PERMISSION_CATALOG,
  MODULE_ACCESS_CATALOG,
  DEFAULT_ROLE_PERMISSIONS,
  buildDefaultCustomRolePermissions,
  canManageTargetRole,
  canCreateOrDeleteRoles,
  canDeleteCustomRole,
  getCallerCeilingPermissions,
  canAssignModuleLevel,
  getModuleAccessLevel,
  applyModuleAccessLevel,
  getClubRoleDefaultPermissions,
  resolveUserEffectivePermissionsMap,
  type BuiltInRoleKey,
  type ClubRoleTargetType,
  type ConfigurableRoleKey,
  type ModuleAccessDefinition,
  type ModuleAccessLevel,
  type PermissionKey,
  type RoleCatalogEntry,
  type RolePermissionsMap,
  type RolePermissionsMatrix,
} from '@/lib/permissions';

type ViewMode = 'modules' | 'granular';
type TargetScope =
  | 'roles'
  | 'club_presidents'
  | 'club_vice_presidents'
  | 'club_members';
type CategoryFilter = 'all' | 'pages' | 'actions';
type GroupFilter = 'all' | 'Core Campus' | 'Academics & Media' | 'Campus Tools' | 'Governance';
type RoleTemplateKey = 'student' | 'class_rep' | 'president' | 'read_all';

interface ClubTargetInfo {
  id: string;
  name: string;
  slug: string;
  presidentNames: string[];
  vpNames: string[];
  memberCount: number;
}

interface ClubDraftEntry {
  useCustom: boolean;
  perms: RolePermissionsMap;
}

const CLUB_ROLE_SCOPE_META: Record<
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

function scopeToClubRole(scope: TargetScope): ClubRoleTargetType | null {
  if (scope === 'club_presidents') return 'president';
  if (scope === 'club_vice_presidents') return 'vice_president';
  if (scope === 'club_members') return 'member';
  return null;
}

function makeClubRoleKey(clubId: string, clubRole: ClubRoleTargetType): string {
  return `${clubId}::${clubRole}`;
}

interface MatrixColumn {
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

interface AssignedRoleUser {
  id: string;
  user_id: string;
  role_key: string;
  full_name: string;
  roll_no: string | null;
  section: string | null;
  avatar_url: string | null;
}

function cloneMatrix(matrix: RolePermissionsMatrix): RolePermissionsMatrix {
  const cloned: RolePermissionsMatrix = {};
  for (const [roleKey, perms] of Object.entries(matrix)) {
    cloned[roleKey] = { ...perms };
  }
  return cloned;
}

function buildTemplatePermissions(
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

export function AccessControlView() {
  const {
    user,
    isDeveloper,
    isFaculty,
    isGeneralPresident,
    effectiveRoles,
    presidedClubIds,
    vpClubIds,
    memberClubIds,
    callerMinPriority,
    roleCatalog,
    rolePermissionsMatrix,
    clubPresidentPermissions,
    clubRolePermissions,
    canAccessView,
    refreshRolePermissions,
  } = useAuth();
  const [supabase] = useState(() => createClient());

  const [targetScope, setTargetScope] = useState<TargetScope>('roles');
  const [draftMatrix, setDraftMatrix] = useState<RolePermissionsMatrix>(() =>
    cloneMatrix(rolePermissionsMatrix)
  );
  const [clubsList, setClubsList] = useState<ClubTargetInfo[]>([]);
  const [draftClubMatrix, setDraftClubMatrix] = useState<Record<string, ClubDraftEntry>>({});
  const [viewMode, setViewMode] = useState<ViewMode>('modules');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Manage Roles Dialog & drag-reorder state
  const [isManageRolesOpen, setIsManageRolesOpen] = useState(false);
  const [draggedRoleKey, setDraggedRoleKey] = useState<string | null>(null);
  const [dragOverRoleKey, setDragOverRoleKey] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState(false);

  // Create custom role dialog (opened from Manage Roles)
  const [isCreateRoleOpen, setIsCreateRoleOpen] = useState(false);
  const [newRoleLabel, setNewRoleLabel] = useState('');
  const [newRoleDescription, setNewRoleDescription] = useState('');
  const [newRoleTemplate, setNewRoleTemplate] = useState<RoleTemplateKey>('student');
  const [isCreatingRole, setIsCreatingRole] = useState(false);

  // Edit role details dialog (opened from Manage Roles Edit icon)
  const [editRoleTarget, setEditRoleTarget] = useState<RoleCatalogEntry | null>(null);
  const [editRoleLabel, setEditRoleLabel] = useState('');
  const [editRoleDescription, setEditRoleDescription] = useState('');
  const [isUpdatingRoleDetails, setIsUpdatingRoleDetails] = useState(false);

  // Delete custom role confirmation
  const [roleToDelete, setRoleToDelete] = useState<RoleCatalogEntry | null>(null);
  const [isDeletingRole, setIsDeletingRole] = useState(false);

  // Assign users to custom role dialog
  const [assignRoleTarget, setAssignRoleTarget] = useState<RoleCatalogEntry | null>(null);
  const [assignedUsers, setAssignedUsers] = useState<AssignedRoleUser[]>([]);
  const [isLoadingAssigned, setIsLoadingAssigned] = useState(false);
  const [selectedUserIdToAssign, setSelectedUserIdToAssign] = useState('');
  const [isAssigningUser, setIsAssigningUser] = useState(false);

  const hasAccessControlPage = isDeveloper || isFaculty || canAccessView('access-control');
  const canManageRoles = canCreateOrDeleteRoles(user?.system_role, hasAccessControlPage);

  const callerEffectivePerms = useMemo(
    () =>
      resolveUserEffectivePermissionsMap({
        effectiveRoles,
        rolePermissionsMatrix,
        presidedClubIds,
        vpClubIds,
        memberClubIds,
        clubRolePermissions,
        clubPresidentPermissions,
        isGeneralPresident,
      }),
    [
      effectiveRoles,
      rolePermissionsMatrix,
      presidedClubIds,
      vpClubIds,
      memberClubIds,
      clubRolePermissions,
      clubPresidentPermissions,
      isGeneralPresident,
    ]
  );

  // Load campus clubs + Presidents, Vice Presidents & Member counts
  const refreshClubsRoster = React.useCallback(async () => {
    try {
      const [clubsRes, membersRes] = await Promise.all([
        supabase
          .from('clubs')
          .select(
            'id, name, slug, president:profiles!president_id(full_name), vice_president:profiles!vice_president_id(full_name)'
          )
          .order('name', { ascending: true }),
        supabase
          .from('club_memberships')
          .select('club_id, role, user:profiles!user_id(full_name)'),
      ]);

      if (!clubsRes.error && clubsRes.data) {
        const presByClub = new Map<string, Set<string>>();
        const vpsByClub = new Map<string, Set<string>>();
        const membersCountByClub = new Map<string, number>();

        for (const m of (membersRes.data || []) as Array<{
          club_id: string;
          role: string;
          user: { full_name: string } | null;
        }>) {
          if (!m.club_id) continue;
          if (m.role === 'president' && m.user?.full_name) {
            const set = presByClub.get(m.club_id) || new Set<string>();
            set.add(m.user.full_name);
            presByClub.set(m.club_id, set);
          } else if (m.role === 'vice_president' && m.user?.full_name) {
            const set = vpsByClub.get(m.club_id) || new Set<string>();
            set.add(m.user.full_name);
            vpsByClub.set(m.club_id, set);
          } else {
            membersCountByClub.set(
              m.club_id,
              (membersCountByClub.get(m.club_id) || 0) + 1
            );
          }
        }

        const targets: ClubTargetInfo[] = (clubsRes.data as Array<{
          id: string;
          name: string;
          slug: string;
          president: { full_name: string } | null;
          vice_president: { full_name: string } | null;
        }>).map((c) => {
          const presSet = new Set<string>();
          if (c.president?.full_name) presSet.add(c.president.full_name);
          presByClub.get(c.id)?.forEach((n) => presSet.add(n));

          const vpSet = new Set<string>();
          if (c.vice_president?.full_name) vpSet.add(c.vice_president.full_name);
          vpsByClub.get(c.id)?.forEach((n) => vpSet.add(n));

          return {
            id: c.id,
            name: c.name,
            slug: c.slug,
            presidentNames: Array.from(presSet),
            vpNames: Array.from(vpSet),
            memberCount: membersCountByClub.get(c.id) || 0,
          };
        });
        setClubsList(targets);
      }
    } catch {
      // Non-blocking fallback
    }
  }, [supabase]);

  useEffect(() => {
    refreshClubsRoster();

    const channel = supabase
      .channel('realtime:access_control_clubs')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'clubs' },
        () => refreshClubsRoster()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_memberships' },
        () => refreshClubsRoster()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refreshClubsRoster, supabase]);

  const roleCatalogMap = useMemo(() => {
    const map = new Map<string, RoleCatalogEntry>();
    for (const entry of roleCatalog) {
      map.set(entry.key, entry);
    }
    return map;
  }, [roleCatalog]);

  const getRoleMeta = React.useCallback(
    (roleKey: string): RoleCatalogEntry => {
      const found = roleCatalogMap.get(roleKey);
      if (found) return found;
      if (roleKey in ROLE_METADATA) {
        return { ...ROLE_METADATA[roleKey as BuiltInRoleKey], isSystem: true };
      }
      return {
        key: roleKey,
        label: roleKey,
        shortLabel: roleKey,
        description: 'Custom role',
        badgeColor: 'bg-surface-container text-on-surface border border-outline-variant/60',
        priority: 100,
        isSystem: false,
      };
    },
    [roleCatalogMap]
  );

  const activeClubRole = scopeToClubRole(targetScope);

  const canEditClubRoleType = React.useCallback(
    (clubRole: ClubRoleTargetType): boolean => {
      const roleKey = CLUB_ROLE_SCOPE_META[clubRole].roleKeyForPriority;
      const priority = getRoleMeta(roleKey).priority;
      return canManageTargetRole(callerMinPriority, priority, roleKey);
    },
    [callerMinPriority, getRoleMeta]
  );

  const buildSavedClubMatrix = React.useCallback((): Record<string, ClubDraftEntry> => {
    const map: Record<string, ClubDraftEntry> = {};
    const roles: ClubRoleTargetType[] = ['president', 'vice_president', 'member'];
    for (const club of clubsList) {
      for (const clubRole of roles) {
        const key = makeClubRoleKey(club.id, clubRole);
        const savedCustom =
          clubRolePermissions[club.id]?.[clubRole] ??
          (clubRole === 'president' ? clubPresidentPermissions[club.id] : undefined);
        const baseDefault = getClubRoleDefaultPermissions(clubRole, rolePermissionsMatrix);
        map[key] = {
          useCustom: Boolean(savedCustom),
          perms: savedCustom ? { ...savedCustom } : { ...baseDefault },
        };
      }
    }
    return map;
  }, [clubsList, clubRolePermissions, clubPresidentPermissions, rolePermissionsMatrix]);

  const modifiedRoles = useMemo(() => {
    const changed: ConfigurableRoleKey[] = [];
    for (const entry of roleCatalog) {
      const roleKey = entry.key;
      if (!canManageTargetRole(callerMinPriority, entry.priority, roleKey)) continue;
      const saved = rolePermissionsMatrix[roleKey] || buildDefaultCustomRolePermissions();
      const draft = draftMatrix[roleKey] || saved;
      const hasDiff = PERMISSION_CATALOG.some(
        (def) => Boolean(saved[def.key]) !== Boolean(draft[def.key])
      );
      if (hasDiff) changed.push(roleKey);
    }
    return changed;
  }, [callerMinPriority, draftMatrix, roleCatalog, rolePermissionsMatrix]);

  const modifiedClubKeys = useMemo(() => {
    const changed: Array<{ key: string; clubId: string; clubRole: ClubRoleTargetType }> = [];
    const roles: ClubRoleTargetType[] = ['president', 'vice_president', 'member'];

    for (const club of clubsList) {
      for (const clubRole of roles) {
        if (!canEditClubRoleType(clubRole)) continue;
        const key = makeClubRoleKey(club.id, clubRole);
        const savedCustom =
          clubRolePermissions[club.id]?.[clubRole] ??
          (clubRole === 'president' ? clubPresidentPermissions[club.id] : undefined);
        const savedHasCustom = Boolean(savedCustom);
        const baseDefault = getClubRoleDefaultPermissions(clubRole, rolePermissionsMatrix);
        const savedPerms = savedCustom || baseDefault;
        const draft = draftClubMatrix[key];
        if (!draft) continue;

        if (draft.useCustom !== savedHasCustom) {
          changed.push({ key, clubId: club.id, clubRole });
          continue;
        }

        if (draft.useCustom) {
          const hasDiff = PERMISSION_CATALOG.some(
            (def) => Boolean(savedPerms[def.key]) !== Boolean(draft.perms[def.key])
          );
          if (hasDiff) {
            changed.push({ key, clubId: club.id, clubRole });
          }
        }
      }
    }

    return changed;
  }, [
    canEditClubRoleType,
    clubsList,
    clubRolePermissions,
    clubPresidentPermissions,
    draftClubMatrix,
    rolePermissionsMatrix,
  ]);

  const modifiedClubKeySet = useMemo(
    () => new Set(modifiedClubKeys.map((m) => m.key)),
    [modifiedClubKeys]
  );

  const totalModifiedCount = modifiedRoles.length + modifiedClubKeys.length;
  const hasUnsavedChanges = totalModifiedCount > 0;

  useEffect(() => {
    if (modifiedRoles.length === 0) {
      setDraftMatrix(cloneMatrix(rolePermissionsMatrix));
    }
  }, [rolePermissionsMatrix, modifiedRoles.length]);

  useEffect(() => {
    if (modifiedClubKeys.length === 0) {
      setDraftClubMatrix(buildSavedClubMatrix());
    }
  }, [buildSavedClubMatrix, modifiedClubKeys.length]);

  const filteredModules = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return MODULE_ACCESS_CATALOG.filter((mod) => {
      if (groupFilter !== 'all' && mod.group !== groupFilter) return false;
      if (query) {
        return (
          mod.label.toLowerCase().includes(query) ||
          mod.group.toLowerCase().includes(query) ||
          mod.readSummary.toLowerCase().includes(query) ||
          mod.writeSummary.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [groupFilter, searchTerm]);

  const filteredPermissions = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return PERMISSION_CATALOG.filter((perm) => {
      if (categoryFilter !== 'all' && perm.category !== categoryFilter) {
        return false;
      }
      if (query) {
        return (
          perm.label.toLowerCase().includes(query) ||
          perm.description.toLowerCase().includes(query) ||
          perm.module.toLowerCase().includes(query) ||
          perm.key.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [categoryFilter, searchTerm]);

  const callerCeilingPerms = useMemo(
    () => getCallerCeilingPermissions(callerEffectivePerms, isDeveloper),
    [callerEffectivePerms, isDeveloper]
  );

  const assertEditableTarget = (targetId: string): boolean => {
    if (activeClubRole) {
      if (canEditClubRoleType(activeClubRole)) return true;
      toast.error(
        `Only roles strictly above ${CLUB_ROLE_SCOPE_META[activeClubRole].baseRoleLabel} tier can configure specific Club ${CLUB_ROLE_SCOPE_META[activeClubRole].singularLabel}s.`
      );
      return false;
    }
    const meta = getRoleMeta(targetId);
    if (canManageTargetRole(callerMinPriority, meta.priority, targetId)) return true;
    if (targetId === 'developer') {
      toast.error('Developer permissions are permanently locked.');
    } else {
      toast.error('You can only modify roles strictly below your own priority tier.');
    }
    return false;
  };

  const capPermsForCaller = (perms: RolePermissionsMap): RolePermissionsMap => {
    if (isDeveloper) return { ...perms };
    const capped = { ...perms };
    for (const def of PERMISSION_CATALOG) {
      if (!callerCeilingPerms[def.key]) {
        capped[def.key] = false;
      }
    }
    return capped;
  };

  const getExistingClubPerms = (clubId: string, clubRole: ClubRoleTargetType): RolePermissionsMap => {
    const key = makeClubRoleKey(clubId, clubRole);
    return (
      draftClubMatrix[key]?.perms ||
      clubRolePermissions[clubId]?.[clubRole] ||
      (clubRole === 'president' ? clubPresidentPermissions[clubId] : undefined) ||
      getClubRoleDefaultPermissions(clubRole, rolePermissionsMatrix)
    );
  };

  const handleSetModuleLevel = (
    targetId: string,
    mod: ModuleAccessDefinition,
    level: ModuleAccessLevel
  ) => {
    if (!assertEditableTarget(targetId)) return;

    if (!canAssignModuleLevel(callerCeilingPerms, mod, level)) {
      toast.error('Cannot grant access higher than your own role permissions.');
      return;
    }

    if (activeClubRole) {
      const key = makeClubRoleKey(targetId, activeClubRole);
      setDraftClubMatrix((prev) => {
        const existing = getExistingClubPerms(targetId, activeClubRole);
        return {
          ...prev,
          [key]: {
            useCustom: true,
            perms: applyModuleAccessLevel({ ...existing }, mod, level),
          },
        };
      });
      return;
    }

    setDraftMatrix((prev) => ({
      ...prev,
      [targetId]: applyModuleAccessLevel(
        prev[targetId] || buildDefaultCustomRolePermissions(),
        mod,
        level
      ),
    }));
  };

  const handleSetTargetAllLevel = (targetId: string, level: 'read' | 'write') => {
    if (!assertEditableTarget(targetId)) return;

    const applyAll = (sourcePerms: RolePermissionsMap): RolePermissionsMap => {
      let nextPerms = { ...sourcePerms };
      for (const mod of MODULE_ACCESS_CATALOG) {
        if (canAssignModuleLevel(callerCeilingPerms, mod, level)) {
          nextPerms = applyModuleAccessLevel(nextPerms, mod, level);
        } else if (level === 'write' && canAssignModuleLevel(callerCeilingPerms, mod, 'read')) {
          nextPerms = applyModuleAccessLevel(nextPerms, mod, 'read');
        } else {
          nextPerms = applyModuleAccessLevel(nextPerms, mod, 'none');
        }
      }
      return nextPerms;
    };

    if (activeClubRole) {
      const clubName = clubsList.find((c) => c.id === targetId)?.name || 'Club';
      const roleLabel = CLUB_ROLE_SCOPE_META[activeClubRole].singularLabel;
      const key = makeClubRoleKey(targetId, activeClubRole);
      setDraftClubMatrix((prev) => {
        const current = getExistingClubPerms(targetId, activeClubRole);
        return {
          ...prev,
          [key]: {
            useCustom: true,
            perms: applyAll(current),
          },
        };
      });
      toast.info(
        `Staged ${level === 'read' ? 'Read Only' : 'Read & Write'} (within your access ceiling) for ${clubName} ${roleLabel}.`
      );
      return;
    }

    setDraftMatrix((prev) => ({
      ...prev,
      [targetId]: applyAll(prev[targetId] || buildDefaultCustomRolePermissions()),
    }));
    toast.info(
      `Staged ${level === 'read' ? 'Read Only' : 'Read & Write'} (within your access ceiling) for ${getRoleMeta(targetId).label}.`
    );
  };

  const handleTogglePermission = (targetId: string, permKey: PermissionKey) => {
    if (!assertEditableTarget(targetId)) return;

    if (activeClubRole) {
      const key = makeClubRoleKey(targetId, activeClubRole);
      setDraftClubMatrix((prev) => {
        const base = getExistingClubPerms(targetId, activeClubRole);
        const nextVal = !base[permKey];
        if (nextVal && !callerCeilingPerms[permKey]) {
          toast.error('Cannot grant a capability your own role does not hold.');
          return prev;
        }
        return {
          ...prev,
          [key]: {
            useCustom: true,
            perms: {
              ...base,
              [permKey]: nextVal,
            },
          },
        };
      });
      return;
    }

    setDraftMatrix((prev) => {
      const base = prev[targetId] || buildDefaultCustomRolePermissions();
      const nextVal = !base[permKey];
      if (nextVal && !callerCeilingPerms[permKey]) {
        toast.error('Cannot grant a capability your own role does not hold.');
        return prev;
      }
      return {
        ...prev,
        [targetId]: {
          ...base,
          [permKey]: nextVal,
        },
      };
    });
  };

  const handleResetTargetDefaults = (targetId: string) => {
    if (!assertEditableTarget(targetId)) return;

    if (activeClubRole) {
      const clubName = clubsList.find((c) => c.id === targetId)?.name || 'Club';
      const meta = CLUB_ROLE_SCOPE_META[activeClubRole];
      const baseDefault = getClubRoleDefaultPermissions(activeClubRole, rolePermissionsMatrix);
      const key = makeClubRoleKey(targetId, activeClubRole);
      setDraftClubMatrix((prev) => ({
        ...prev,
        [key]: {
          useCustom: false,
          perms: { ...baseDefault },
        },
      }));
      toast.info(
        `Staged reset to default ${meta.baseRoleLabel} permissions for ${clubName} ${meta.singularLabel}. Click Save Changes to apply.`
      );
      return;
    }

    setDraftMatrix((prev) => {
      const defaults = BUILT_IN_ROLE_KEYS.has(targetId)
        ? DEFAULT_ROLE_PERMISSIONS[targetId]
        : buildDefaultCustomRolePermissions();
      return {
        ...prev,
        [targetId]: capPermsForCaller(defaults),
      };
    });
    toast.info(
      `Staged defaults (within your access ceiling) for ${getRoleMeta(targetId).label}. Click Save Changes to apply.`
    );
  };

  const handleDiscard = () => {
    setDraftMatrix(cloneMatrix(rolePermissionsMatrix));
    setDraftClubMatrix(buildSavedClubMatrix());
    toast.info('Unsaved permission changes discarded.');
  };

  const handleSaveAll = async () => {
    if (totalModifiedCount === 0) return;
    setIsSaving(true);

    try {
      const savedDescriptions: string[] = [];

      // 1. Save modified Role Tiers higher priority first
      const orderedModified = [...modifiedRoles].sort(
        (a, b) => getRoleMeta(a).priority - getRoleMeta(b).priority
      );

      for (const roleKey of orderedModified) {
        const { error } = await supabase.rpc('update_role_permissions', {
          p_role_key: roleKey,
          p_permissions: draftMatrix[roleKey],
        });

        if (error) {
          throw new Error(error.message || `Failed to update ${getRoleMeta(roleKey).label}`);
        }
        savedDescriptions.push(getRoleMeta(roleKey).label);
      }

      // 2. Save modified Club Role overrides / resets (Presidents, VPs, Members)
      for (const { key, clubId, clubRole } of modifiedClubKeys) {
        const clubName = clubsList.find((c) => c.id === clubId)?.name || clubId;
        const roleLabel = CLUB_ROLE_SCOPE_META[clubRole].singularLabel;
        const entry = draftClubMatrix[key];
        if (!entry) continue;

        if (entry.useCustom) {
          const { error } = await supabase.rpc('update_club_role_permissions', {
            p_club_id: clubId,
            p_club_role: clubRole,
            p_permissions: entry.perms,
          });
          if (error) {
            throw new Error(error.message || `Failed to update ${clubName} ${roleLabel}`);
          }
          savedDescriptions.push(`${clubName} ${roleLabel}`);
        } else {
          const { error } = await supabase.rpc('reset_club_role_permissions', {
            p_club_id: clubId,
            p_club_role: clubRole,
          });
          if (error) {
            throw new Error(error.message || `Failed to reset ${clubName} ${roleLabel}`);
          }
          savedDescriptions.push(`${clubName} ${roleLabel} (Default)`);
        }
      }

      const summaryLabels = savedDescriptions.join(', ');
      await logClientAction(supabase, {
        actionType: 'permissions.update',
        category: 'system',
        description: `Updated Access Control permissions for: ${summaryLabels}`,
        metadata: {
          modified_roles: orderedModified,
          modified_club_roles: modifiedClubKeys.map((m) => m.key),
        },
      });

      await refreshRolePermissions();
      toast.success(`Saved updated permissions for: ${summaryLabels}`);
    } catch (err: any) {
      console.error('Failed to save permissions:', err);
      toast.error(err.message || 'Failed to save permission changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const previewRoleKey = useMemo(() => {
    return newRoleLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }, [newRoleLabel]);

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRoles) return;
    const label = newRoleLabel.trim();
    if (label.length < 2) {
      toast.error('Role name must be at least 2 characters.');
      return;
    }

    setIsCreatingRole(true);
    try {
      const initialPerms = buildTemplatePermissions(
        newRoleTemplate,
        callerEffectivePerms,
        isDeveloper
      );
      const { data, error } = await supabase.rpc('create_custom_role', {
        p_label: label,
        p_description: newRoleDescription.trim(),
        p_permissions: initialPerms,
      });

      if (error) throw new Error(error.message);

      await logClientAction(supabase, {
        actionType: 'permissions.role_create',
        category: 'system',
        description: `Created custom role "${label}" (${data?.role_key || previewRoleKey})`,
        metadata: {
          role_key: data?.role_key || previewRoleKey,
          template: newRoleTemplate,
        },
      });

      await refreshRolePermissions();
      toast.success(`Created role "${label}" below your tier`);
      setNewRoleLabel('');
      setNewRoleDescription('');
      setNewRoleTemplate('student');
      setIsCreateRoleOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to create role.');
    } finally {
      setIsCreatingRole(false);
    }
  };

  const handleOpenEditRole = (roleEntry: RoleCatalogEntry) => {
    if (!canManageTargetRole(callerMinPriority, roleEntry.priority, roleEntry.key)) return;
    setEditRoleTarget(roleEntry);
    setEditRoleLabel(roleEntry.label);
    setEditRoleDescription(roleEntry.description || '');
  };

  const handleSaveRoleDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRoleTarget) return;
    setIsUpdatingRoleDetails(true);
    try {
      const { error } = await supabase.rpc('update_custom_role_details', {
        p_role_key: editRoleTarget.key,
        p_label: editRoleTarget.isSystem ? undefined : editRoleLabel.trim(),
        p_description: editRoleDescription.trim(),
      });
      if (error) throw new Error(error.message);

      await logClientAction(supabase, {
        actionType: 'permissions.role_update',
        category: 'system',
        description: `Updated role details for "${editRoleTarget.isSystem ? editRoleTarget.label : editRoleLabel.trim()}"`,
        metadata: { role_key: editRoleTarget.key },
      });

      await refreshRolePermissions();
      toast.success('Updated role details');
      setEditRoleTarget(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update role details.');
    } finally {
      setIsUpdatingRoleDetails(false);
    }
  };

  const handleDropReorder = async (targetRoleKey: string) => {
    if (!draggedRoleKey || draggedRoleKey === targetRoleKey) {
      setDraggedRoleKey(null);
      setDragOverRoleKey(null);
      return;
    }

    const fromIdx = roleCatalog.findIndex((r) => r.key === draggedRoleKey);
    const toIdx = roleCatalog.findIndex((r) => r.key === targetRoleKey);
    if (fromIdx === -1 || toIdx === -1) return;

    const draggedMeta = roleCatalog[fromIdx];
    const targetMeta = roleCatalog[toIdx];

    if (
      !canManageTargetRole(callerMinPriority, draggedMeta.priority, draggedMeta.key) ||
      !canManageTargetRole(callerMinPriority, targetMeta.priority, targetMeta.key)
    ) {
      toast.error('You can only reorder roles strictly below your own priority tier.');
      setDraggedRoleKey(null);
      setDragOverRoleKey(null);
      return;
    }

    const reordered = [...roleCatalog];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);

    setDraggedRoleKey(null);
    setDragOverRoleKey(null);
    setIsReordering(true);

    try {
      const orderedKeys = reordered.map((r) => r.key);
      const { error } = await supabase.rpc('reorder_role_priorities', {
        p_ordered_keys: orderedKeys,
      });
      if (error) throw new Error(error.message);

      await logClientAction(supabase, {
        actionType: 'permissions.role_reorder',
        category: 'system',
        description: `Updated Access Control role priority hierarchy`,
        metadata: { ordered_keys: orderedKeys },
      });

      await refreshRolePermissions();
      toast.success('Role priority order updated');
    } catch (err: any) {
      toast.error(err.message || 'Failed to reorder roles.');
    } finally {
      setIsReordering(false);
    }
  };

  const handleDeleteRoleConfirm = async () => {
    if (!roleToDelete || !canManageRoles) return;
    setIsDeletingRole(true);
    try {
      const { error } = await supabase.rpc('delete_custom_role', {
        p_role_key: roleToDelete.key,
      });
      if (error) throw new Error(error.message);

      await logClientAction(supabase, {
        actionType: 'permissions.role_delete',
        category: 'system',
        description: `Deleted custom role "${roleToDelete.label}" (${roleToDelete.key})`,
        metadata: { role_key: roleToDelete.key },
      });

      await refreshRolePermissions();
      toast.success(`Deleted role "${roleToDelete.label}"`);
      setRoleToDelete(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete role.');
    } finally {
      setIsDeletingRole(false);
    }
  };

  const loadAssignedUsers = async (roleEntry: RoleCatalogEntry) => {
    setIsLoadingAssigned(true);
    try {
      const { data: roleRows, error } = await supabase
        .from('user_custom_roles')
        .select('id, user_id, role_key')
        .eq('role_key', roleEntry.key);

      if (error) throw error;
      const rows = roleRows || [];
      if (rows.length === 0) {
        setAssignedUsers([]);
        return;
      }

      const userIds = rows.map((r) => r.user_id);
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, full_name, roll_no, section, avatar_url')
        .in('id', userIds);

      const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
      const merged: AssignedRoleUser[] = rows
        .map((r) => {
          const p = profileMap.get(r.user_id);
          return {
            id: r.id,
            user_id: r.user_id,
            role_key: r.role_key,
            full_name: p?.full_name || 'Campus User',
            roll_no: p?.roll_no || null,
            section: p?.section || null,
            avatar_url: p?.avatar_url || null,
          };
        })
        .sort((a, b) => a.full_name.localeCompare(b.full_name));
      setAssignedUsers(merged);
    } catch {
      toast.error('Could not load role assignments.');
    } finally {
      setIsLoadingAssigned(false);
    }
  };

  const handleOpenAssignUsers = (roleEntry: RoleCatalogEntry) => {
    setAssignRoleTarget(roleEntry);
    setSelectedUserIdToAssign('');
    loadAssignedUsers(roleEntry);
  };

  const handleAssignUserToRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignRoleTarget || !selectedUserIdToAssign || !canManageRoles) return;
    setIsAssigningUser(true);
    try {
      const { error } = await supabase.from('user_custom_roles').insert({
        user_id: selectedUserIdToAssign,
        role_key: assignRoleTarget.key,
        assigned_by: user?.id || null,
      });

      if (error) {
        if (error.code === '23505') {
          toast.info('User already has this role assigned.');
          return;
        }
        throw error;
      }

      await logClientAction(supabase, {
        actionType: 'permissions.role_assign',
        category: 'system',
        description: `Assigned custom role "${assignRoleTarget.label}" to user ${selectedUserIdToAssign}`,
        metadata: { role_key: assignRoleTarget.key, user_id: selectedUserIdToAssign },
      });

      toast.success(`Assigned "${assignRoleTarget.label}"`);
      setSelectedUserIdToAssign('');
      await loadAssignedUsers(assignRoleTarget);
    } catch (err: any) {
      toast.error(err.message || 'Failed to assign user.');
    } finally {
      setIsAssigningUser(false);
    }
  };

  const handleUnassignUser = async (entry: AssignedRoleUser) => {
    if (!assignRoleTarget || !canManageRoles) return;
    try {
      const { error } = await supabase
        .from('user_custom_roles')
        .delete()
        .eq('id', entry.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'permissions.role_unassign',
        category: 'system',
        description: `Removed custom role "${assignRoleTarget.label}" from ${entry.full_name}`,
        metadata: { role_key: assignRoleTarget.key, user_id: entry.user_id },
      });

      toast.success(`Removed "${assignRoleTarget.label}" from ${entry.full_name}`);
      await loadAssignedUsers(assignRoleTarget);
    } catch (err: any) {
      toast.error(err.message || 'Failed to unassign role.');
    }
  };

  if (!hasAccessControlPage) {
    return (
      <div className="w-full max-w-4xl mx-auto px-margin-md py-16">
        <div className="bg-surface-container-lowest p-10 rounded-2xl border border-rose-200 dark:border-rose-900/50 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold font-sans text-on-surface">Access Restricted</h2>
          <p className="text-xs text-on-surface-variant max-w-md mx-auto">
            Role Access Control is restricted to authorized campus leadership, Faculty, and Developers.
          </p>
        </div>
      </div>
    );
  }

  const activeColumns: MatrixColumn[] = !activeClubRole
    ? roleCatalog.map((meta) => {
        const roleKey = meta.key;
        const editable = canManageTargetRole(callerMinPriority, meta.priority, roleKey);
        const isModified = modifiedRoles.includes(roleKey);
        const fallback = buildDefaultCustomRolePermissions();
        return {
          id: roleKey,
          label: meta.label,
          description: meta.description,
          editable,
          isModified,
          perms: draftMatrix[roleKey] || fallback,
          savedPerms: rolePermissionsMatrix[roleKey] || fallback,
          lockedText:
            roleKey === 'developer' ? 'Tier #1 · Always Full' : `Tier #${meta.priority} · Locked`,
          canResetToDefault: editable,
          resetLabel: isModified ? 'Reset' : 'Defaults',
          resetTitle: `Reset ${meta.label} permissions to defaults`,
        };
      })
    : clubsList.map((club) => {
        const meta = CLUB_ROLE_SCOPE_META[activeClubRole];
        const rolePriority = getRoleMeta(meta.roleKeyForPriority).priority;
        const editable = canEditClubRoleType(activeClubRole);
        const key = makeClubRoleKey(club.id, activeClubRole);
        const baseDefault = getClubRoleDefaultPermissions(
          activeClubRole,
          rolePermissionsMatrix
        );
        const savedCustom =
          clubRolePermissions[club.id]?.[activeClubRole] ??
          (activeClubRole === 'president' ? clubPresidentPermissions[club.id] : undefined);
        const draft = draftClubMatrix[key];
        const isModified = modifiedClubKeySet.has(key);
        const useCustom = draft ? draft.useCustom : Boolean(savedCustom);
        const sublabel =
          activeClubRole === 'president'
            ? club.presidentNames.length > 0
              ? club.presidentNames.join(', ')
              : 'No President Assigned'
            : activeClubRole === 'vice_president'
              ? club.vpNames.length > 0
                ? club.vpNames.join(', ')
                : 'No VP Assigned'
              : `${club.memberCount} ${club.memberCount === 1 ? 'Member' : 'Members'}`;

        return {
          id: club.id,
          label: club.name,
          sublabel,
          description: `${club.name} ${meta.singularLabel} (${useCustom ? 'Custom Override' : `Inherits Default ${meta.baseRoleLabel}`})`,
          editable,
          isModified,
          perms: draft?.perms || savedCustom || baseDefault,
          savedPerms: savedCustom || baseDefault,
          lockedText: `Tier #${rolePriority} · Locked`,
          canResetToDefault: editable && useCustom,
          resetLabel: 'Use Default',
          resetTitle: `Inherit default ${meta.baseRoleLabel} permissions for ${club.name}`,
        };
      });

  const renderModuleSegmentedControl = (
    col: MatrixColumn,
    mod: ModuleAccessDefinition,
    compact = false
  ) => {
    const editable = col.editable;
    const currentLevel = getModuleAccessLevel(col.perms, mod);
    const savedLevel = getModuleAccessLevel(col.savedPerms, mod);
    const cellModified = editable && currentLevel !== savedLevel;
    const hasSplitAction = Boolean(mod.pageKey && mod.actionKey);
    const isActionOnly = Boolean(!mod.pageKey && mod.actionKey);

    const options: Array<{
      id: ModuleAccessLevel;
      label: string;
      title: string;
      activeClass: string;
    }> = hasSplitAction
      ? [
          {
            id: 'none',
            label: 'Off',
            title: `Disable ${mod.label} for ${col.label}`,
            activeClass: 'bg-surface-container-high text-on-surface shadow-2xs',
          },
          {
            id: 'read',
            label: 'Read',
            title: `Read Only: ${mod.readSummary}`,
            activeClass: 'bg-sky-600 text-white shadow-2xs',
          },
          {
            id: 'write',
            label: 'R/W',
            title: `Read & Write: ${mod.writeSummary}`,
            activeClass: 'bg-emerald-600 text-white shadow-2xs',
          },
        ]
      : isActionOnly
        ? [
            {
              id: 'none',
              label: 'Off',
              title: `View Only: ${mod.readSummary}`,
              activeClass: 'bg-surface-container-high text-on-surface shadow-2xs',
            },
            {
              id: 'write',
              label: 'Manage',
              title: `Manage: ${mod.writeSummary}`,
              activeClass: 'bg-emerald-600 text-white shadow-2xs',
            },
          ]
        : [
            {
              id: 'none',
              label: 'Off',
              title: `Disable ${mod.label}`,
              activeClass: 'bg-surface-container-high text-on-surface shadow-2xs',
            },
            {
              id: 'write',
              label: 'Access',
              title: mod.readSummary,
              activeClass: 'bg-emerald-600 text-white shadow-2xs',
            },
          ];

    return (
      <div
        role="group"
        aria-label={`${col.label}: ${mod.label}`}
        className={cn(
          'inline-flex items-center p-0.5 rounded-lg border bg-surface-container/40 border-outline-variant/60',
          compact ? 'w-full justify-between' : '',
          cellModified && 'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-zinc-900',
          !editable && 'opacity-70'
        )}
      >
        {options.map((opt) => {
          const isActive = currentLevel === opt.id;
          const allowedByCeiling = canAssignModuleLevel(callerCeilingPerms, mod, opt.id);
          const isDisabled = !editable || !allowedByCeiling;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={isDisabled}
              onClick={() => handleSetModuleLevel(col.id, mod, opt.id)}
              title={
                !editable
                  ? 'Locked: same or higher tier than your role'
                  : !allowedByCeiling
                    ? 'Exceeds your own role access'
                    : opt.title
              }
              className={cn(
                'px-2 py-1 rounded-md text-[11px] font-medium transition-colors',
                compact && 'flex-1 text-center',
                isActive
                  ? opt.activeClass
                  : 'text-on-surface-variant hover:text-on-surface',
                isDisabled && 'cursor-not-allowed opacity-45'
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-5">
      {/* 1. Header Banner */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-bold font-sans text-on-surface">
                Role Access Control Matrix
              </h2>
              <span
                className={cn(
                  'font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full border',
                  isDeveloper
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : isFaculty
                      ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                      : 'bg-primary/10 text-primary border-primary/30'
                )}
              >
                {isDeveloper
                  ? 'Developer Override (Tier #1)'
                  : isFaculty
                    ? `Faculty Scope (Tier #${callerMinPriority})`
                    : `Scoped Authority (Tier #${callerMinPriority})`}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant font-sans max-w-2xl">
              Configure lower-tier roles and individual Club Presidents within your permission ceiling: <strong>Off</strong>, <strong>Read</strong> (view &amp; submit), or <strong>R/W</strong> (publish &amp; manage).
            </p>
          </div>
        </div>

        {/* Manage Roles / Save / Discard Controls */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {canManageRoles && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsManageRolesOpen(true)}
              className="rounded-xl text-xs border-outline-variant gap-1.5"
            >
              <Settings2 className="w-3.5 h-3.5 text-primary" />
              Manage Roles
            </Button>
          )}
          {hasUnsavedChanges && (
            <Button
              type="button"
              variant="outline"
              onClick={handleDiscard}
              disabled={isSaving}
              className="rounded-xl text-xs border-outline-variant"
            >
              <X className="w-3.5 h-3.5 mr-1.5" />
              Discard ({totalModifiedCount})
            </Button>
          )}
          <Button
            type="button"
            onClick={handleSaveAll}
            disabled={!hasUnsavedChanges || isSaving}
            className="rounded-xl text-xs bg-primary text-on-primary hover:bg-primary-container font-semibold px-4"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5 mr-1.5" />
                {hasUnsavedChanges
                  ? `Save Changes (${totalModifiedCount})`
                  : 'All Changes Saved'}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* 2. Legend & Guardrail Bar */}
      <div className="p-3.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2 text-on-surface-variant">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <span>
            {activeClubRole ? (
              <>
                <strong className="text-on-surface">Per-Club Override:</strong> Customized{' '}
                {CLUB_ROLE_SCOPE_META[activeClubRole].pluralLabel} override the default{' '}
                <em>{CLUB_ROLE_SCOPE_META[activeClubRole].baseRoleLabel}</em> tier for that
                specific club. Uncustomized clubs inherit default{' '}
                <em>{CLUB_ROLE_SCOPE_META[activeClubRole].baseRoleLabel}</em> rules.
              </>
            ) : (
              <>
                <strong className="text-on-surface">Inheritance:</strong> Users receive the combined highest access from their System Role and Club Executive Role.
              </>
            )}
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-3 shrink-0 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
            <Ban className="w-3.5 h-3.5" />
            <span><strong>Off</strong>: Hidden</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-400">
            <Eye className="w-3.5 h-3.5" />
            <span><strong>Read</strong>: View &amp; submit for review</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <PenSquare className="w-3.5 h-3.5" />
            <span><strong>R/W</strong>: Direct publish, edit &amp; delete</span>
          </span>
        </div>
      </div>

      {/* 3. Scope Switcher (Roles vs Club Roles), Mode Switcher, Group Filter & Search */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Primary Scope Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl bg-surface-container-lowest border border-outline-variant/60 flex-wrap">
            <button
              type="button"
              onClick={() => setTargetScope('roles')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5',
                targetScope === 'roles'
                  ? 'bg-on-surface text-surface font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Role Tiers ({roleCatalog.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTargetScope('club_presidents')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5',
                targetScope === 'club_presidents'
                  ? 'bg-on-surface text-surface font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Club Presidents</span>
            </button>
            <button
              type="button"
              onClick={() => setTargetScope('club_vice_presidents')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5',
                targetScope === 'club_vice_presidents'
                  ? 'bg-on-surface text-surface font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Club VPs</span>
            </button>
            <button
              type="button"
              onClick={() => setTargetScope('club_members')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5',
                targetScope === 'club_members'
                  ? 'bg-on-surface text-surface font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Club Members</span>
            </button>
          </div>

          {/* Primary Mode Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl bg-surface-container-lowest border border-outline-variant/60">
            <button
              type="button"
              onClick={() => setViewMode('modules')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5',
                viewMode === 'modules'
                  ? 'bg-primary text-on-primary font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Module Switcher ({MODULE_ACCESS_CATALOG.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('granular')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5',
                viewMode === 'granular'
                  ? 'bg-primary text-on-primary font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              )}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Granular Keys ({PERMISSION_CATALOG.length})</span>
            </button>
          </div>

          {viewMode === 'modules' ? (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-container-lowest border border-outline-variant/60 overflow-x-auto">
              {(
                ['all', 'Core Campus', 'Academics & Media', 'Campus Tools', 'Governance'] as GroupFilter[]
              ).map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setGroupFilter(grp)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-medium transition-colors shrink-0',
                    groupFilter === grp
                      ? 'bg-surface-container text-on-surface font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  {grp === 'all' ? 'All Groups' : grp}
                </button>
              ))}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-container-lowest border border-outline-variant/60">
              {[
                { id: 'all', label: 'All Keys', icon: ShieldCheck },
                { id: 'pages', label: 'Pages', icon: LayoutGrid },
                { id: 'actions', label: 'Actions', icon: Zap },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id as CategoryFilter)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-xs font-medium transition-colors flex items-center gap-1',
                      categoryFilter === tab.id
                        ? 'bg-surface-container text-on-surface font-semibold'
                        : 'text-on-surface-variant hover:text-on-surface'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative w-full xl:w-64">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter modules or capabilities..."
            className="pl-9 bg-surface-container-lowest rounded-xl text-xs border-outline-variant"
          />
        </div>
      </div>

      {/* 4. Desktop Matrix */}
      <div className="hidden md:block bg-surface-container-lowest rounded-2xl border border-outline-variant/60 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-outline-variant/60 bg-surface-container/40">
                <th className="py-3.5 px-4 text-xs font-bold font-sans text-on-surface min-w-[140px] sm:min-w-[250px] sticky left-0 bg-surface-container-lowest/95 backdrop-blur-xs z-10 border-r border-outline-variant/40">
                  {viewMode === 'modules' ? 'Campus Module' : 'Permission / Capability'}
                </th>
                {activeColumns.map((col) => (
                  <th
                    key={col.id}
                    className="py-3 px-2.5 text-center min-w-[172px] align-top"
                  >
                    <div className="flex flex-col items-center gap-1">
                      <span
                        className={cn(
                          'font-sans text-xs font-semibold px-2.5 py-1 rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap',
                          col.isModified
                            ? 'border-amber-400 bg-amber-500/10 text-on-surface'
                            : 'border-outline-variant/60 bg-surface-container text-on-surface'
                        )}
                        title={col.description}
                      >
                        {!col.editable && (
                          <Lock className="w-3 h-3 text-on-surface-variant shrink-0" />
                        )}
                        <span>{col.label}</span>
                      </span>

                      {col.sublabel && (
                        <span
                          className="text-[11px] text-on-surface-variant truncate max-w-[160px]"
                          title={col.sublabel}
                        >
                          {col.sublabel}
                        </span>
                      )}

                      {col.editable ? (
                        <div className="flex items-center gap-1.5 text-[10px] font-mono whitespace-nowrap">
                          {viewMode === 'modules' && (
                            <button
                              type="button"
                              onClick={() => handleSetTargetAllLevel(col.id, 'read')}
                              className="text-sky-600 dark:text-sky-400 hover:underline"
                              title={`Set all modules to Read Only for ${col.label}`}
                            >
                              All Read
                            </button>
                          )}
                          {col.canResetToDefault ? (
                            <>
                              {viewMode === 'modules' && <span className="text-outline">•</span>}
                              <button
                                type="button"
                                onClick={() => handleResetTargetDefaults(col.id)}
                                className="text-on-surface-variant hover:text-primary inline-flex items-center gap-0.5 transition-colors"
                                title={col.resetTitle}
                              >
                                <RotateCcw className="w-2.5 h-2.5" />
                                <span>{col.resetLabel}</span>
                              </button>
                            </>
                          ) : (
                            activeClubRole && (
                              <>
                                {viewMode === 'modules' && <span className="text-outline">•</span>}
                                <span className="text-on-surface-variant/70">
                                  Default {CLUB_ROLE_SCOPE_META[activeClubRole].baseRoleLabel}
                                </span>
                              </>
                            )
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] font-mono text-on-surface-variant/70 whitespace-nowrap">
                          {col.lockedText}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {activeColumns.length === 0 ? (
                <tr>
                  <td
                    colSpan={2}
                    className="py-12 text-center text-xs text-on-surface-variant"
                  >
                    No clubs found. Create a club first to configure Club President permissions.
                  </td>
                </tr>
              ) : viewMode === 'modules' ? (
                filteredModules.length === 0 ? (
                  <tr>
                    <td
                      colSpan={activeColumns.length + 1}
                      className="py-12 text-center text-xs text-on-surface-variant"
                    >
                      No modules match your search.
                    </td>
                  </tr>
                ) : (
                  filteredModules.map((mod) => (
                    <tr
                      key={mod.id}
                      className="hover:bg-surface-container/25 transition-colors"
                    >
                      <td className="py-3 px-4 sticky left-0 bg-surface-container-lowest/95 backdrop-blur-xs z-10 border-r border-outline-variant/40">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold font-sans text-on-surface">
                              {mod.label}
                            </span>
                            <span className="font-mono text-[9px] uppercase px-1.5 py-0.2 rounded bg-surface-container text-on-surface-variant font-medium">
                              {mod.group}
                            </span>
                          </div>
                          <p className="text-[11px] text-on-surface-variant leading-snug">
                            <span className="text-sky-700 dark:text-sky-400 font-medium">Read:</span>{' '}
                            {mod.readSummary}
                            {mod.actionKey && (
                              <>
                                {' • '}
                                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                  R/W:
                                </span>{' '}
                                {mod.writeSummary}
                              </>
                            )}
                          </p>
                        </div>
                      </td>

                      {activeColumns.map((col) => (
                        <td key={col.id} className="py-3 px-2.5 text-center">
                          {renderModuleSegmentedControl(col, mod)}
                        </td>
                      ))}
                    </tr>
                  ))
                )
              ) : filteredPermissions.length === 0 ? (
                <tr>
                  <td
                    colSpan={activeColumns.length + 1}
                    className="py-12 text-center text-xs text-on-surface-variant"
                  >
                    No permissions match your current search filter.
                  </td>
                </tr>
              ) : (
                filteredPermissions.map((perm) => (
                  <tr
                    key={perm.key}
                    className="hover:bg-surface-container/30 transition-colors"
                  >
                    <td className="py-3 px-4 sticky left-0 bg-surface-container-lowest/95 backdrop-blur-xs z-10 border-r border-outline-variant/40">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold font-sans text-on-surface">
                            {perm.label}
                          </span>
                          <span
                            className={cn(
                              'font-mono text-[9px] uppercase px-1.5 py-0.2 rounded font-semibold',
                              perm.category === 'pages'
                                ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
                                : 'bg-purple-500/10 text-purple-700 dark:text-purple-300'
                            )}
                          >
                            {perm.module}
                          </span>
                        </div>
                        <p className="text-[11px] text-on-surface-variant leading-snug">
                          {perm.description}
                        </p>
                      </div>
                    </td>

                    {activeColumns.map((col) => {
                      const allowedByCeiling = Boolean(callerCeilingPerms[perm.key]);
                      const isDisabled = !col.editable || !allowedByCeiling;
                      const enabled = Boolean(col.perms?.[perm.key]);
                      const savedEnabled = Boolean(col.savedPerms?.[perm.key]);
                      const cellModified = col.editable && enabled !== savedEnabled;

                      return (
                        <td key={col.id} className="py-3 px-3 text-center">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`${col.label}: ${perm.label}`}
                            disabled={isDisabled}
                            onClick={() => handleTogglePermission(col.id, perm.key)}
                            title={
                              !col.editable
                                ? 'Locked: same or higher tier than your role'
                                : !allowedByCeiling
                                  ? 'Exceeds your own role access'
                                  : `Toggle ${perm.label} for ${col.label}`
                            }
                            className={cn(
                              'w-9 h-9 rounded-xl inline-flex items-center justify-center border transition-all mx-auto relative',
                              isDisabled
                                ? enabled
                                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600/70 dark:text-emerald-400/70 cursor-not-allowed'
                                  : 'bg-surface-container border-outline-variant/40 text-on-surface-variant/40 cursor-not-allowed'
                                : enabled
                                  ? 'bg-primary text-on-primary border-primary shadow-2xs hover:bg-primary-container active:scale-95'
                                  : 'bg-surface-container-lowest text-on-surface-variant/50 border-outline-variant hover:border-primary/40 hover:text-on-surface active:scale-95',
                              cellModified &&
                                'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-zinc-900'
                            )}
                          >
                            {enabled ? <Check className="w-4 h-4" /> : <X className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Mobile Card Layout */}
      <div className="md:hidden space-y-3">
        {viewMode === 'modules'
          ? filteredModules.map((mod) => (
              <div
                key={mod.id}
                className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/60 space-y-3 shadow-2xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-on-surface font-sans">
                      {mod.label}
                    </span>
                    <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant">
                      {mod.group}
                    </span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    Read: {mod.readSummary}
                    {mod.actionKey ? ` • R/W: ${mod.writeSummary}` : ''}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-outline-variant/40">
                  {activeColumns.map((col) => (
                    <div key={col.id} className="flex items-center justify-between gap-3">
                      <div className="min-w-[108px]">
                        <span className="text-[11px] font-medium text-on-surface flex items-center gap-1 whitespace-nowrap">
                          {!col.editable && (
                            <Lock className="w-3 h-3 text-on-surface-variant shrink-0" />
                          )}
                          <span>{col.label}</span>
                        </span>
                        {col.sublabel && (
                          <span className="block text-[10px] text-on-surface-variant truncate max-w-[125px]">
                            {col.sublabel}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 max-w-[190px]">
                        {renderModuleSegmentedControl(col, mod, true)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          : filteredPermissions.map((perm) => (
              <div
                key={perm.key}
                className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/60 space-y-3 shadow-2xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-on-surface font-sans">
                      {perm.label}
                    </span>
                    <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant">
                      {perm.module}
                    </span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant">{perm.description}</p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-outline-variant/40">
                  {activeColumns.map((col) => {
                    const isDisabled = !col.editable || !callerCeilingPerms[perm.key];
                    const enabled = Boolean(col.perms?.[perm.key]);
                    const savedEnabled = Boolean(col.savedPerms?.[perm.key]);
                    const cellModified = col.editable && enabled !== savedEnabled;

                    return (
                      <button
                        key={col.id}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => handleTogglePermission(col.id, perm.key)}
                        className={cn(
                          'px-2.5 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-1.5 transition-all',
                          isDisabled
                            ? 'bg-surface-container/50 border-outline-variant/40 text-on-surface-variant/60 cursor-not-allowed'
                            : enabled
                              ? 'bg-primary/10 border-primary/40 text-primary font-semibold'
                              : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant',
                          cellModified && 'ring-1 ring-amber-400'
                        )}
                      >
                        <span className="truncate flex items-center gap-1 text-[11px]">
                          {!col.editable && <Lock className="w-3 h-3 shrink-0" />}
                          {col.label}
                        </span>
                        {enabled ? (
                          <Check className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <X className="w-3.5 h-3.5 shrink-0 opacity-40" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
      </div>

      {/* Manage Roles Dialog (Priority Order + Edit/Delete Icon Controls + Top Create Button) */}
      <Dialog open={isManageRolesOpen} onOpenChange={setIsManageRolesOpen}>
        <DialogContent className="max-w-xl rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[88vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-outline-variant/40 shrink-0">
            <div className="flex items-start justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-primary shrink-0" />
                  <span>Manage Roles &amp; Priority</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-on-surface-variant mt-1">
                  Drag lower-tier roles to reorder priority. Higher roles cap the maximum access of roles below them.
                </DialogDescription>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setIsCreateRoleOpen(true)}
                className="h-8 px-3 rounded-lg bg-primary text-on-primary hover:bg-primary/90 text-xs font-medium shrink-0 gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Role</span>
              </Button>
            </div>
          </DialogHeader>

          <div className="p-6 overflow-y-auto space-y-2 flex-1">
            {roleCatalog.map((meta) => {
              const editable = canManageTargetRole(callerMinPriority, meta.priority, meta.key);
              const deletable = canDeleteCustomRole(
                user?.system_role,
                meta.key,
                meta.isSystem,
                callerMinPriority,
                meta.priority
              );
              const isDragging = draggedRoleKey === meta.key;
              const isDragOver = dragOverRoleKey === meta.key && editable;

              return (
                <div
                  key={meta.key}
                  draggable={editable && !isReordering}
                  onDragStart={() => editable && setDraggedRoleKey(meta.key)}
                  onDragOver={(e) => {
                    if (!editable || !draggedRoleKey) return;
                    e.preventDefault();
                    setDragOverRoleKey(meta.key);
                  }}
                  onDragLeave={() => {
                    if (dragOverRoleKey === meta.key) setDragOverRoleKey(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropReorder(meta.key);
                  }}
                  onDragEnd={() => {
                    setDraggedRoleKey(null);
                    setDragOverRoleKey(null);
                  }}
                  className={cn(
                    'px-3.5 py-2.5 rounded-xl border bg-surface-container-lowest flex items-center justify-between gap-3 transition-all',
                    editable
                      ? 'border-outline-variant/60 hover:border-outline-variant'
                      : 'border-outline-variant/30 bg-surface-container/30 opacity-80',
                    isDragging && 'opacity-50 scale-[0.99]',
                    isDragOver && 'border-primary ring-1 ring-primary bg-primary/5'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'p-1 rounded text-on-surface-variant shrink-0',
                        editable ? 'cursor-grab active:cursor-grabbing hover:text-on-surface' : 'cursor-not-allowed opacity-35'
                      )}
                      title={editable ? 'Drag to reorder priority' : 'Priority locked for your tier'}
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>

                    <span className="font-mono text-[11px] font-semibold text-on-surface-variant w-6 shrink-0">
                      #{meta.priority}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-sans text-xs font-semibold px-2.5 py-0.5 rounded-md border border-outline-variant/60 bg-surface-container text-on-surface whitespace-nowrap">
                          {meta.label}
                        </span>
                        {!meta.isSystem && (
                          <span className="font-mono text-[10px] text-primary bg-primary/8 px-1.5 py-0.5 rounded">
                            Custom
                          </span>
                        )}
                      </div>
                      {meta.description && (
                        <p className="text-[11px] text-on-surface-variant truncate max-w-xs mt-0.5">
                          {meta.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Icon-only action buttons (no text) */}
                  <div className="flex items-center gap-1 shrink-0">
                    {!meta.isSystem && editable && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenAssignUsers(meta)}
                        title={`Assign users to ${meta.label}`}
                        aria-label={`Assign users to ${meta.label}`}
                        className="w-8 h-8 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10"
                      >
                        <Users className="w-3.5 h-3.5" />
                      </Button>
                    )}

                    {editable ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenEditRole(meta)}
                        title={`Edit ${meta.label}`}
                        aria-label={`Edit ${meta.label}`}
                        className="w-8 h-8 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                    ) : (
                      <span
                        className="w-8 h-8 inline-flex items-center justify-center text-on-surface-variant/50"
                        title="Locked: same or higher tier than your role"
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    )}

                    {deletable && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setRoleToDelete(meta)}
                        title={`Delete ${meta.label}`}
                        aria-label={`Delete ${meta.label}`}
                        className="w-8 h-8 rounded-lg text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Role Details Dialog */}
      <Dialog open={Boolean(editRoleTarget)} onOpenChange={(open) => !open && setEditRoleTarget(null)}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <Pencil className="w-4 h-4 text-primary" />
              Edit {editRoleTarget?.label}
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              {editRoleTarget?.isSystem
                ? 'Update description for this built-in role. Permissions are configured in the matrix within your tier limits.'
                : 'Update the custom role name and description.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveRoleDetails} className="space-y-4 py-1">
            {!editRoleTarget?.isSystem && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">
                  Role Name <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={editRoleLabel}
                  onChange={(e) => setEditRoleLabel(e.target.value)}
                  required
                  minLength={2}
                  maxLength={40}
                  className="rounded-xl border-outline-variant text-xs"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Description</Label>
              <Textarea
                value={editRoleDescription}
                onChange={(e) => setEditRoleDescription(e.target.value)}
                rows={3}
                maxLength={180}
                placeholder="Describe this role's scope and responsibilities..."
                className="rounded-xl border-outline-variant text-xs resize-none"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditRoleTarget(null)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isUpdatingRoleDetails}
                className="rounded-xl bg-primary text-on-primary hover:bg-primary/90 text-xs font-medium"
              >
                {isUpdatingRoleDetails && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Custom Role Dialog */}
      <Dialog open={isCreateRoleOpen} onOpenChange={setIsCreateRoleOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <Plus className="w-4 h-4 text-primary" />
              Create Custom Role
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Placed directly below your tier. Initial &amp; maximum permissions are automatically capped at your own role&apos;s access.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateRole} className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Role Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={newRoleLabel}
                onChange={(e) => setNewRoleLabel(e.target.value)}
                placeholder="e.g. Placement Lead, Event Coordinator"
                required
                maxLength={40}
                className="rounded-xl border-outline-variant text-xs"
              />
              {previewRoleKey && (
                <p className="text-[11px] font-mono text-on-surface-variant">
                  Key: <span className="text-primary">{previewRoleKey}</span>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Starting Permissions Baseline
              </Label>
              <Select
                value={newRoleTemplate}
                onValueChange={(v) => setNewRoleTemplate(v as RoleTemplateKey)}
              >
                <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="student">Student Baseline (Core Pages)</SelectItem>
                  <SelectItem value="read_all">Read-Only (Capped to Your Access)</SelectItem>
                  <SelectItem value="class_rep">Class Rep Baseline</SelectItem>
                  {(isDeveloper || isFaculty || callerMinPriority <= 3) && (
                    <SelectItem value="president">Mirror Your Maximum Access</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Description (Optional)</Label>
              <Textarea
                value={newRoleDescription}
                onChange={(e) => setNewRoleDescription(e.target.value)}
                placeholder="Short summary of what this role handles..."
                rows={2}
                maxLength={180}
                className="rounded-xl border-outline-variant text-xs resize-none"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateRoleOpen(false)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isCreatingRole || newRoleLabel.trim().length < 2}
                className="rounded-xl bg-primary text-on-primary hover:bg-primary/90 text-xs font-medium"
              >
                {isCreatingRole && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                Create Role
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Users to Custom Role Dialog */}
      <Dialog
        open={Boolean(assignRoleTarget)}
        onOpenChange={(open) => !open && setAssignRoleTarget(null)}
      >
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              {assignRoleTarget?.label} — Assigned Users
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Assign or remove this custom role for specific campus accounts.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <form onSubmit={handleAssignUserToRole} className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <StudentSelectDropdown
                  value={selectedUserIdToAssign}
                  onChange={(id) => setSelectedUserIdToAssign(id)}
                  placeholder="Select user to assign role..."
                  roleFilter={['student', 'president', 'vice_president', 'faculty']}
                  disabled={isAssigningUser}
                />
              </div>
              <Button
                type="submit"
                disabled={!selectedUserIdToAssign || isAssigningUser}
                className="h-10 rounded-xl bg-primary text-on-primary text-xs px-3.5 shrink-0"
              >
                {isAssigningUser ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5 mr-1" />
                )}
                Assign
              </Button>
            </form>

            {isLoadingAssigned ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-on-surface-variant">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading assigned users...</span>
              </div>
            ) : assignedUsers.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-outline-variant/50 rounded-xl text-xs text-on-surface-variant">
                No users assigned to this custom role yet.
              </div>
            ) : (
              <div className="divide-y divide-outline-variant/30 border border-outline-variant/40 rounded-xl max-h-64 overflow-y-auto">
                {assignedUsers.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar name={entry.full_name} avatarUrl={entry.avatar_url} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-on-surface truncate">
                          {entry.full_name}
                        </p>
                        <p className="font-mono text-[11px] text-on-surface-variant truncate">
                          {entry.roll_no || 'Staff / Account'}
                          {entry.section ? ` · Sec ${entry.section}` : ''}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleUnassignUser(entry)}
                      className="h-7 w-7 p-0 rounded-lg text-on-surface-variant hover:text-rose-600"
                      title={`Remove ${entry.full_name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Custom Role Confirmation */}
      <ConfirmDeleteDialog
        isOpen={Boolean(roleToDelete)}
        onClose={() => setRoleToDelete(null)}
        onConfirm={handleDeleteRoleConfirm}
        title="Delete Custom Role"
        confirmLabel="Delete Role"
        isLoading={isDeletingRole}
        description={
          <>
            Delete custom role{' '}
            <strong className="text-on-surface font-semibold">
              {roleToDelete?.label}
            </strong>
            ? Users assigned to this role will immediately lose its granted permissions.
          </>
        }
      />
    </div>
  );
}
