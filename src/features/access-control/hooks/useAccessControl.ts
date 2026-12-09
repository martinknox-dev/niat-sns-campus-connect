'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import {
  BUILT_IN_ROLE_KEYS,
  DEFAULT_ROLE_PERMISSIONS,
  MODULE_ACCESS_CATALOG,
  PERMISSION_CATALOG,
  ROLE_METADATA,
  applyModuleAccessLevel,
  buildDefaultCustomRolePermissions,
  canManageTargetRole,
  getCallerCeilingPermissions,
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
import { getErrorMessage, slugify } from '@/lib/utils';
import { toast } from 'sonner';
import {
  CLUB_ROLE_SCOPE_META,
  buildTemplatePermissions,
  cloneMatrix,
  makeClubRoleKey,
  scopeToClubRole,
  type AssignedRoleUser,
  type CategoryFilter,
  type ClubDraftEntry,
  type ClubTargetInfo,
  type GroupFilter,
  type MatrixColumn,
  type RoleTemplateKey,
  type TargetScope,
  type ViewMode,
} from '../types';

export function useAccessControl() {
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
    canManageClub,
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

  // Manage Roles & drag-reorder state
  const [isManageRolesOpen, setIsManageRolesOpen] = useState(false);
  const [draggedRoleKey, setDraggedRoleKey] = useState<string | null>(null);
  const [dragOverRoleKey, setDragOverRoleKey] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState(false);

  // Create custom role dialog
  const [isCreateRoleOpen, setIsCreateRoleOpen] = useState(false);
  const [newRoleLabel, setNewRoleLabel] = useState('');
  const [newRoleDescription, setNewRoleDescription] = useState('');
  const [newRoleTemplate, setNewRoleTemplate] = useState<RoleTemplateKey>('student');
  const [isCreatingRole, setIsCreatingRole] = useState(false);

  // Edit role details dialog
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
  const canManageRoles = isDeveloper || isFaculty;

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

  const refreshClubsRoster = useCallback(async () => {
    try {
      const [clubsRes, membersRes] = await Promise.all([
        supabase
          .from('clubs')
          .select('id, name, slug, president_id, vice_president_id')
          .order('name', { ascending: true }),
        supabase.from('club_memberships').select('club_id, role, user_id'),
      ]);

      if (!clubsRes.error && clubsRes.data) {
        const userIds = Array.from(
          new Set(
            [
              ...clubsRes.data.map((c) => c.president_id),
              ...clubsRes.data.map((c) => c.vice_president_id),
              ...(membersRes.data || []).map((m) => m.user_id),
            ].filter((id): id is string => Boolean(id))
          )
        );
        const dirNameMap = new Map<string, string>();
        if (userIds.length > 0) {
          const { data: dirProfiles } = await supabase
            .from('public_profile_directory')
            .select('id, full_name')
            .in('id', userIds);
          (dirProfiles || []).forEach((p) => {
            if (p.id && p.full_name) {
              dirNameMap.set(p.id, p.full_name);
            }
          });
        }

        const presByClub = new Map<string, Set<string>>();
        const vpsByClub = new Map<string, Set<string>>();
        const membersCountByClub = new Map<string, number>();

        for (const m of (membersRes.data || []) as Array<{
          club_id: string;
          role: string;
          user_id: string;
        }>) {
          if (!m.club_id) continue;
          const userName = m.user_id ? dirNameMap.get(m.user_id) : undefined;
          if (m.role === 'president' && userName) {
            const set = presByClub.get(m.club_id) || new Set<string>();
            set.add(userName);
            presByClub.set(m.club_id, set);
          } else if (m.role === 'vice_president' && userName) {
            const set = vpsByClub.get(m.club_id) || new Set<string>();
            set.add(userName);
            vpsByClub.set(m.club_id, set);
          } else {
            membersCountByClub.set(m.club_id, (membersCountByClub.get(m.club_id) || 0) + 1);
          }
        }

        const targets: ClubTargetInfo[] = clubsRes.data.map((c) => {
          const presSet = new Set<string>();
          const directPres = c.president_id ? dirNameMap.get(c.president_id) : undefined;
          if (directPres) presSet.add(directPres);
          presByClub.get(c.id)?.forEach((n) => presSet.add(n));

          const vpSet = new Set<string>();
          const directVp = c.vice_president_id ? dirNameMap.get(c.vice_president_id) : undefined;
          if (directVp) vpSet.add(directVp);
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
    void refreshClubsRoster();

    let rosterTimer: ReturnType<typeof setTimeout> | null = null;
    let permsTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRosterRefresh = () => {
      if (rosterTimer) clearTimeout(rosterTimer);
      rosterTimer = setTimeout(() => {
        void refreshClubsRoster();
      }, 350);
    };

    const schedulePermsRefresh = () => {
      if (permsTimer) clearTimeout(permsTimer);
      permsTimer = setTimeout(() => {
        void refreshRolePermissions();
      }, 350);
    };

    const channel = supabase
      .channel('realtime:access_control_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clubs' }, scheduleRosterRefresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_memberships' },
        scheduleRosterRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        scheduleRosterRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'custom_roles' },
        schedulePermsRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'role_permissions' },
        schedulePermsRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_role_permissions' },
        schedulePermsRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_custom_roles' },
        schedulePermsRefresh
      )
      .subscribe();

    return () => {
      if (rosterTimer) clearTimeout(rosterTimer);
      if (permsTimer) clearTimeout(permsTimer);
      supabase.removeChannel(channel);
    };
  }, [refreshClubsRoster, refreshRolePermissions, supabase]);

  const roleCatalogMap = useMemo(() => {
    const map = new Map<string, RoleCatalogEntry>();
    for (const entry of roleCatalog) {
      map.set(entry.key, entry);
    }
    return map;
  }, [roleCatalog]);

  const getRoleMeta = useCallback(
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

  const canEditClubRoleType = useCallback(
    (clubRole: ClubRoleTargetType): boolean => {
      const roleKey = CLUB_ROLE_SCOPE_META[clubRole].roleKeyForPriority;
      const priority = getRoleMeta(roleKey).priority;
      return canManageTargetRole(callerMinPriority, priority, roleKey);
    },
    [callerMinPriority, getRoleMeta]
  );

  const canEditClubTarget = useCallback(
    (clubId: string, clubRole: ClubRoleTargetType): boolean =>
      (isDeveloper || isFaculty || canManageClub(clubId)) && canEditClubRoleType(clubRole),
    [isDeveloper, isFaculty, canManageClub, canEditClubRoleType]
  );

  const buildSavedClubMatrix = useCallback((): Record<string, ClubDraftEntry> => {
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
    if (!canManageRoles) return [];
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
  }, [canManageRoles, callerMinPriority, draftMatrix, roleCatalog, rolePermissionsMatrix]);

  const modifiedClubKeys = useMemo(() => {
    const changed: Array<{ key: string; clubId: string; clubRole: ClubRoleTargetType }> = [];
    const roles: ClubRoleTargetType[] = ['president', 'vice_president', 'member'];

    for (const club of clubsList) {
      for (const clubRole of roles) {
        if (!canEditClubTarget(club.id, clubRole)) continue;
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
    canEditClubTarget,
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
      if (categoryFilter !== 'all' && perm.category !== categoryFilter) return false;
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
      if (canEditClubTarget(targetId, activeClubRole)) return true;
      toast.error(
        !(isDeveloper || isFaculty || canManageClub(targetId))
          ? 'You can only configure club roles for a club you manage.'
          : `Only roles strictly above ${CLUB_ROLE_SCOPE_META[activeClubRole].baseRoleLabel} tier can configure specific Club ${CLUB_ROLE_SCOPE_META[activeClubRole].singularLabel}s.`
      );
      return false;
    }
    if (!canManageRoles) {
      toast.error('Only faculty or developers can edit global role permissions.');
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

    if (!canAssignModuleLevelHelper(callerCeilingPerms, mod, level)) {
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
        if (canAssignModuleLevelHelper(callerCeilingPerms, mod, level)) {
          nextPerms = applyModuleAccessLevel(nextPerms, mod, level);
        } else if (level === 'write' && canAssignModuleLevelHelper(callerCeilingPerms, mod, 'read')) {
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
      `Staged ${level === 'read' ? 'Read Only' : 'Read & Write'} (within your access ceiling) for ${
        getRoleMeta(targetId).label
      }.`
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
      `Staged defaults (within your access ceiling) for ${
        getRoleMeta(targetId).label
      }. Click Save Changes to apply.`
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
    let attemptedMutation = false;

    try {
      const savedDescriptions: string[] = [];

      const orderedModified = [...modifiedRoles].sort(
        (a, b) => getRoleMeta(a).priority - getRoleMeta(b).priority
      );

      if (orderedModified.length > 0) {
        attemptedMutation = true;
        const roleResults = await Promise.all(
          orderedModified.map(async (roleKey) => {
            const { error } = await supabase.rpc('update_role_permissions', {
              p_role_key: roleKey,
              p_permissions: draftMatrix[roleKey],
            });
            return { roleKey, error };
          })
        );
        const failedRole = roleResults.find((r) => r.error);
        if (failedRole?.error) {
          throw new Error(
            failedRole.error.message || `Failed to update ${getRoleMeta(failedRole.roleKey).label}`
          );
        }
        orderedModified.forEach((roleKey) => savedDescriptions.push(getRoleMeta(roleKey).label));
      }

      const clubEntriesToSave = modifiedClubKeys
        .map((item) => ({
          ...item,
          entry: draftClubMatrix[item.key],
        }))
        .filter((item) => Boolean(item.entry));

      if (clubEntriesToSave.length > 0) {
        attemptedMutation = true;
        const clubResults = await Promise.all(
          clubEntriesToSave.map(async ({ clubId, clubRole, entry }) => {
            const clubName = clubsList.find((c) => c.id === clubId)?.name || clubId;
            const roleLabel = CLUB_ROLE_SCOPE_META[clubRole].singularLabel;
            if (entry!.useCustom) {
              const { error } = await supabase.rpc('update_club_role_permissions', {
                p_club_id: clubId,
                p_club_role: clubRole,
                p_permissions: entry!.perms,
              });
              return {
                error,
                label: `${clubName} ${roleLabel}`,
                failPrefix: `Failed to update ${clubName} ${roleLabel}`,
              };
            }
            const { error } = await supabase.rpc('reset_club_role_permissions', {
              p_club_id: clubId,
              p_club_role: clubRole,
            });
            return {
              error,
              label: `${clubName} ${roleLabel} (Default)`,
              failPrefix: `Failed to reset ${clubName} ${roleLabel}`,
            };
          })
        );
        const failedClub = clubResults.find((r) => r.error);
        if (failedClub?.error) {
          throw new Error(failedClub.error.message || failedClub.failPrefix);
        }
        clubResults.forEach((r) => savedDescriptions.push(r.label));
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

      toast.success(`Saved updated permissions for: ${summaryLabels}`);
    } catch (err: unknown) {
      console.error('Failed to save permissions:', err);
      toast.error(getErrorMessage(err, 'Failed to save permission changes.'));
    } finally {
      if (attemptedMutation) {
        await refreshRolePermissions();
      }
      setIsSaving(false);
    }
  };

  const previewRoleKey = useMemo(() => slugify(newRoleLabel, '_'), [newRoleLabel]);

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
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to create role.'));
    } finally {
      setIsCreatingRole(false);
    }
  };

  const handleOpenEditRole = (roleEntry: RoleCatalogEntry) => {
    if (!canManageRoles || !canManageTargetRole(callerMinPriority, roleEntry.priority, roleEntry.key)) return;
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
        description: `Updated role details for "${
          editRoleTarget.isSystem ? editRoleTarget.label : editRoleLabel.trim()
        }"`,
        metadata: { role_key: editRoleTarget.key },
      });

      await refreshRolePermissions();
      toast.success('Updated role details');
      setEditRoleTarget(null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update role details.'));
    } finally {
      setIsUpdatingRoleDetails(false);
    }
  };

  const handleDropReorder = async (targetRoleKey: string) => {
    if (!canManageRoles || !draggedRoleKey || draggedRoleKey === targetRoleKey) {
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
        description: 'Updated Access Control role priority hierarchy',
        metadata: { ordered_keys: orderedKeys },
      });

      await refreshRolePermissions();
      toast.success('Role priority order updated');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to reorder roles.'));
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
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete role.'));
    } finally {
      setIsDeletingRole(false);
    }
  };

  const loadAssignedUsers = useCallback(async (roleEntry: RoleCatalogEntry) => {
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
        .from('public_profile_directory')
        .select('id, full_name, roll_no, section, avatar_url')
        .in('id', userIds);

      const profileMap = new Map<
        string,
        {
          id: string;
          full_name: string | null;
          roll_no: string | null;
          section: string | null;
          avatar_url: string | null;
        }
      >();
      (profiles || []).forEach((p) => {
        if (p.id) {
          profileMap.set(p.id, {
            id: p.id,
            full_name: p.full_name,
            roll_no: p.roll_no,
            section: p.section,
            avatar_url: p.avatar_url,
          });
        }
      });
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
  }, [supabase]);

  useEffect(() => {
    if (!assignRoleTarget) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void loadAssignedUsers(assignRoleTarget);
      }, 350);
    };

    const channel = supabase
      .channel(`realtime:assigned_role_users:${assignRoleTarget.key}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_custom_roles' },
        scheduleReload
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        scheduleReload
      )
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [assignRoleTarget, loadAssignedUsers, supabase]);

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
      const { error } = await supabase.rpc('assign_user_custom_role', {
        p_user_id: selectedUserIdToAssign,
        p_role_key: assignRoleTarget.key,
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
      await Promise.all([loadAssignedUsers(assignRoleTarget), refreshRolePermissions()]);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to assign user.'));
    } finally {
      setIsAssigningUser(false);
    }
  };

  const handleUnassignUser = async (entry: AssignedRoleUser) => {
    if (!assignRoleTarget || !canManageRoles) return;
    try {
      const { error } = await supabase.rpc('remove_user_custom_role', {
        p_user_id: entry.user_id,
        p_role_key: assignRoleTarget.key,
      });

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'permissions.role_unassign',
        category: 'system',
        description: `Removed custom role "${assignRoleTarget.label}" from ${entry.full_name}`,
        metadata: { role_key: assignRoleTarget.key, user_id: entry.user_id },
      });

      toast.success(`Removed "${assignRoleTarget.label}" from ${entry.full_name}`);
      await Promise.all([loadAssignedUsers(assignRoleTarget), refreshRolePermissions()]);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to unassign role.'));
    }
  };

  const activeColumns: MatrixColumn[] = useMemo(() => {
    if (!activeClubRole) {
      return roleCatalog.map((meta) => {
        const roleKey = meta.key;
        const editable =
          canManageRoles && canManageTargetRole(callerMinPriority, meta.priority, roleKey);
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
      });
    }

    return clubsList.map((club) => {
      const meta = CLUB_ROLE_SCOPE_META[activeClubRole];
      const rolePriority = getRoleMeta(meta.roleKeyForPriority).priority;
      const editable = canEditClubTarget(club.id, activeClubRole);
      const key = makeClubRoleKey(club.id, activeClubRole);
      const baseDefault = getClubRoleDefaultPermissions(activeClubRole, rolePermissionsMatrix);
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
        description: `${club.name} ${meta.singularLabel} (${
          useCustom ? 'Custom Override' : `Inherits Default ${meta.baseRoleLabel}`
        })`,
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
  }, [
    activeClubRole,
    canManageRoles,
    roleCatalog,
    callerMinPriority,
    modifiedRoles,
    draftMatrix,
    rolePermissionsMatrix,
    clubsList,
    getRoleMeta,
    canEditClubTarget,
    clubRolePermissions,
    clubPresidentPermissions,
    draftClubMatrix,
    modifiedClubKeySet,
  ]);

  return {
    user,
    isDeveloper,
    isFaculty,
    callerMinPriority,
    roleCatalog,
    hasAccessControlPage,
    canManageRoles,
    targetScope,
    setTargetScope,
    activeClubRole,
    viewMode,
    setViewMode,
    groupFilter,
    setGroupFilter,
    categoryFilter,
    setCategoryFilter,
    searchTerm,
    setSearchTerm,
    isSaving,
    totalModifiedCount,
    hasUnsavedChanges,
    activeColumns,
    filteredModules,
    filteredPermissions,
    callerCeilingPerms,
    isManageRolesOpen,
    setIsManageRolesOpen,
    draggedRoleKey,
    setDraggedRoleKey,
    dragOverRoleKey,
    setDragOverRoleKey,
    isReordering,
    isCreateRoleOpen,
    setIsCreateRoleOpen,
    newRoleLabel,
    setNewRoleLabel,
    newRoleDescription,
    setNewRoleDescription,
    newRoleTemplate,
    setNewRoleTemplate,
    isCreatingRole,
    previewRoleKey,
    editRoleTarget,
    setEditRoleTarget,
    editRoleLabel,
    setEditRoleLabel,
    editRoleDescription,
    setEditRoleDescription,
    isUpdatingRoleDetails,
    roleToDelete,
    setRoleToDelete,
    isDeletingRole,
    assignRoleTarget,
    setAssignRoleTarget,
    assignedUsers,
    isLoadingAssigned,
    selectedUserIdToAssign,
    setSelectedUserIdToAssign,
    isAssigningUser,
    handleSetModuleLevel,
    handleSetTargetAllLevel,
    handleTogglePermission,
    handleResetTargetDefaults,
    handleDiscard,
    handleSaveAll,
    handleCreateRole,
    handleOpenEditRole,
    handleSaveRoleDetails,
    handleDropReorder,
    handleDeleteRoleConfirm,
    handleOpenAssignUsers,
    handleAssignUserToRole,
    handleUnassignUser,
  };
}

function canAssignModuleLevelHelper(
  callerCeilingPerms: RolePermissionsMap,
  mod: ModuleAccessDefinition,
  level: ModuleAccessLevel
): boolean {
  if (level === 'none') return true;
  if (level === 'read') return mod.pageKey ? Boolean(callerCeilingPerms[mod.pageKey]) : true;
  const pageOk = mod.pageKey ? Boolean(callerCeilingPerms[mod.pageKey]) : true;
  const actionOk = mod.actionKey ? Boolean(callerCeilingPerms[mod.actionKey]) : true;
  return pageOk && actionOk;
}
