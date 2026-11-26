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
  AlertTriangle,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  ROLE_ORDER,
  ROLE_METADATA,
  PERMISSION_CATALOG,
  DEFAULT_ROLE_PERMISSIONS,
  canEditRolePermissions,
  type ConfigurableRoleKey,
  type PermissionKey,
  type RolePermissionsMatrix,
} from '@/lib/permissions';

type CategoryFilter = 'all' | 'pages' | 'actions';

function cloneMatrix(matrix: RolePermissionsMatrix): RolePermissionsMatrix {
  return {
    student: { ...matrix.student },
    core_lead: { ...matrix.core_lead },
    vice_president: { ...matrix.vice_president },
    president: { ...matrix.president },
    faculty: { ...matrix.faculty },
    developer: { ...matrix.developer },
  };
}

export function AccessControlView() {
  const { user, isDeveloper, isFaculty, rolePermissionsMatrix, refreshRolePermissions } = useAuth();
  const [supabase] = useState(() => createClient());

  const [draftMatrix, setDraftMatrix] = useState<RolePermissionsMatrix>(() =>
    cloneMatrix(rolePermissionsMatrix)
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [isSaving, setIsSaving] = useState(false);

  // Sync draft when server matrix updates (unless user has unsaved edits)
  const modifiedRoles = useMemo(() => {
    const changed: ConfigurableRoleKey[] = [];
    for (const roleKey of ROLE_ORDER) {
      if (!canEditRolePermissions(user?.system_role, roleKey)) continue;
      const saved = rolePermissionsMatrix[roleKey];
      const draft = draftMatrix[roleKey];
      const hasDiff = PERMISSION_CATALOG.some((def) => Boolean(saved[def.key]) !== Boolean(draft[def.key]));
      if (hasDiff) changed.push(roleKey);
    }
    return changed;
  }, [draftMatrix, rolePermissionsMatrix, user?.system_role]);

  const hasUnsavedChanges = modifiedRoles.length > 0;

  useEffect(() => {
    if (!hasUnsavedChanges) {
      setDraftMatrix(cloneMatrix(rolePermissionsMatrix));
    }
  }, [rolePermissionsMatrix, hasUnsavedChanges]);

  // Filtered Permission Definitions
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

  const handleTogglePermission = (roleKey: ConfigurableRoleKey, permKey: PermissionKey) => {
    if (!canEditRolePermissions(user?.system_role, roleKey)) {
      if (roleKey === 'developer') {
        toast.error('Developer permissions are permanently locked.');
      } else if (roleKey === 'faculty' && isFaculty && !isDeveloper) {
        toast.error('Only Developer accounts can modify Faculty permissions.');
      }
      return;
    }

    setDraftMatrix((prev) => ({
      ...prev,
      [roleKey]: {
        ...prev[roleKey],
        [permKey]: !prev[roleKey][permKey],
      },
    }));
  };

  const handleResetRoleDefaults = (roleKey: ConfigurableRoleKey) => {
    if (!canEditRolePermissions(user?.system_role, roleKey)) return;
    setDraftMatrix((prev) => ({
      ...prev,
      [roleKey]: { ...DEFAULT_ROLE_PERMISSIONS[roleKey] },
    }));
    toast.info(`Staged factory defaults for ${ROLE_METADATA[roleKey].label}. Click Save Changes to apply.`);
  };

  const handleDiscard = () => {
    setDraftMatrix(cloneMatrix(rolePermissionsMatrix));
    toast.info('Unsaved permission changes discarded.');
  };

  const handleSaveAll = async () => {
    if (modifiedRoles.length === 0) return;
    setIsSaving(true);

    try {
      for (const roleKey of modifiedRoles) {
        const { error } = await supabase.rpc('update_role_permissions', {
          p_role_key: roleKey,
          p_permissions: draftMatrix[roleKey],
        });

        if (error) {
          throw new Error(error.message || `Failed to update ${ROLE_METADATA[roleKey].label}`);
        }
      }

      const modifiedLabels = modifiedRoles.map((r) => ROLE_METADATA[r].label).join(', ');
      await logClientAction(supabase, {
        actionType: 'permissions.update',
        category: 'system',
        description: `Updated dynamic role access matrix for: ${modifiedLabels}`,
        metadata: {
          modified_roles: modifiedRoles,
        },
      });

      await refreshRolePermissions();
      toast.success(`Saved updated permissions for: ${modifiedLabels}`);
    } catch (err: any) {
      console.error('Failed to save role permissions:', err);
      toast.error(err.message || 'Failed to save permission changes. Ensure the role_permissions migration is applied.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isDeveloper && !isFaculty) {
    return (
      <div className="w-full max-w-4xl mx-auto px-margin-md py-16">
        <div className="bg-surface-container-lowest p-10 rounded-2xl border border-rose-200 dark:border-rose-900/50 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold font-sans text-on-surface">Access Restricted</h2>
          <p className="text-xs text-on-surface-variant max-w-md mx-auto">
            Role Access Control is restricted strictly to Faculty and Developer authorities.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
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
                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                )}
              >
                {isDeveloper ? 'Developer Full Override' : 'Faculty Authority Scope'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant font-sans max-w-2xl">
              {isDeveloper
                ? 'Configure page visibility and action capabilities across Student, Club Leadership, and Faculty roles. Developer permissions remain permanently locked.'
                : 'Configure page visibility and action capabilities for Student and Club Leadership roles. Faculty and Developer roles are locked.'}
            </p>
          </div>
        </div>

        {/* Save / Discard Controls */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {hasUnsavedChanges && (
            <Button
              type="button"
              variant="outline"
              onClick={handleDiscard}
              disabled={isSaving}
              className="rounded-xl text-xs border-outline-variant"
            >
              <X className="w-3.5 h-3.5 mr-1.5" />
              Discard ({modifiedRoles.length})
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
                {hasUnsavedChanges ? `Save Changes (${modifiedRoles.length} Role${modifiedRoles.length > 1 ? 's' : ''})` : 'All Changes Saved'}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* 2. Role Hierarchy Notice Card */}
      <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/15 flex items-start gap-2.5 text-xs text-on-surface-variant">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <span className="font-semibold text-on-surface">Role Resolution &amp; Security Guardrails: </span>
          <span>
            Users inherit the union of permissions from their System Role and any Club Executive Roles (such as Core Lead, VP, or President). Changes sync live across active sessions and Next.js route middleware.
            {' '}The <strong className="text-on-surface">/dev/*</strong> portal stays strictly Developer-only.
          </span>
        </div>
      </div>

      {/* 3. Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-surface-container-lowest border border-outline-variant/60 overflow-x-auto">
          {[
            { id: 'all', label: 'All Permissions', count: PERMISSION_CATALOG.length, icon: ShieldCheck },
            {
              id: 'pages',
              label: 'Pages & Navigation',
              count: PERMISSION_CATALOG.filter((p) => p.category === 'pages').length,
              icon: LayoutGrid,
            },
            {
              id: 'actions',
              label: 'Action Capabilities',
              count: PERMISSION_CATALOG.filter((p) => p.category === 'actions').length,
              icon: Zap,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isSelected = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id as CategoryFilter)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 shrink-0',
                  isSelected
                    ? 'bg-primary text-on-primary font-semibold shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'font-mono text-[10px] px-1.5 py-0.2 rounded-full',
                    isSelected ? 'bg-white/20 text-white' : 'bg-surface-container text-on-surface-variant'
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by page, action, or module..."
            className="pl-9 bg-surface-container-lowest rounded-xl text-xs border-outline-variant"
          />
        </div>
      </div>

      {/* 4. Responsive Desktop / Tablet Matrix Table */}
      <div className="hidden md:block bg-surface-container-lowest rounded-2xl border border-outline-variant/60 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-outline-variant/60 bg-surface-container/40">
                <th className="py-3.5 px-4 text-xs font-bold font-sans text-on-surface min-w-[260px] sticky left-0 bg-surface-container-lowest/95 backdrop-blur-xs z-10 border-r border-outline-variant/40">
                  Permission / Capability
                </th>
                {ROLE_ORDER.map((roleKey) => {
                  const meta = ROLE_METADATA[roleKey];
                  const editable = canEditRolePermissions(user?.system_role, roleKey);
                  const isModified = modifiedRoles.includes(roleKey);

                  return (
                    <th
                      key={roleKey}
                      className="py-3 px-3 text-center min-w-[115px] align-top"
                    >
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className={cn(
                            'font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1',
                            meta.badgeColor
                          )}
                        >
                          {!editable && <Lock className="w-2.5 h-2.5" />}
                          <span>{meta.shortLabel}</span>
                        </span>

                        {editable ? (
                          <button
                            type="button"
                            onClick={() => handleResetRoleDefaults(roleKey)}
                            className="text-[10px] font-mono text-on-surface-variant hover:text-primary inline-flex items-center gap-1 transition-colors"
                            title={`Reset ${meta.label} permissions to defaults`}
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>{isModified ? 'Modified • Reset' : 'Defaults'}</span>
                          </button>
                        ) : (
                          <span className="text-[10px] font-mono text-on-surface-variant/70">
                            {roleKey === 'developer' ? 'Always Full' : 'Dev Editable'}
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {filteredPermissions.length === 0 ? (
                <tr>
                  <td colSpan={ROLE_ORDER.length + 1} className="py-12 text-center text-xs text-on-surface-variant">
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
                      <div className="flex items-start justify-between gap-2">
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
                      </div>
                    </td>

                    {ROLE_ORDER.map((roleKey) => {
                      const editable = canEditRolePermissions(user?.system_role, roleKey);
                      const enabled = Boolean(draftMatrix[roleKey]?.[perm.key]);
                      const savedEnabled = Boolean(rolePermissionsMatrix[roleKey]?.[perm.key]);
                      const cellModified = editable && enabled !== savedEnabled;

                      return (
                        <td key={roleKey} className="py-3 px-3 text-center">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`${ROLE_METADATA[roleKey].label}: ${perm.label}`}
                            disabled={!editable}
                            onClick={() => handleTogglePermission(roleKey, perm.key)}
                            title={
                              !editable
                                ? roleKey === 'developer'
                                  ? 'Developer role is permanently locked to full access'
                                  : 'Only Developer accounts can configure Faculty permissions'
                                : enabled
                                  ? `Revoke "${perm.label}" from ${ROLE_METADATA[roleKey].label}`
                                  : `Grant "${perm.label}" to ${ROLE_METADATA[roleKey].label}`
                            }
                            className={cn(
                              'w-9 h-9 rounded-xl inline-flex items-center justify-center border transition-all mx-auto relative',
                              !editable
                                ? enabled
                                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600/70 dark:text-emerald-400/70 cursor-not-allowed'
                                  : 'bg-surface-container border-outline-variant/40 text-on-surface-variant/40 cursor-not-allowed'
                                : enabled
                                  ? 'bg-primary text-on-primary border-primary shadow-2xs hover:bg-primary-container active:scale-95'
                                  : 'bg-surface-container-lowest text-on-surface-variant/50 border-outline-variant hover:border-primary/40 hover:text-on-surface active:scale-95',
                              cellModified && 'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-zinc-900'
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

      {/* 5. Mobile Card Layout (Clean small-screen experience) */}
      <div className="md:hidden space-y-3">
        {filteredPermissions.map((perm) => (
          <div
            key={perm.key}
            className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/60 space-y-3 shadow-2xs"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-on-surface font-sans">{perm.label}</span>
                <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant">
                  {perm.module}
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant">{perm.description}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-outline-variant/40">
              {ROLE_ORDER.map((roleKey) => {
                const meta = ROLE_METADATA[roleKey];
                const editable = canEditRolePermissions(user?.system_role, roleKey);
                const enabled = Boolean(draftMatrix[roleKey]?.[perm.key]);
                const savedEnabled = Boolean(rolePermissionsMatrix[roleKey]?.[perm.key]);
                const cellModified = editable && enabled !== savedEnabled;

                return (
                  <button
                    key={roleKey}
                    type="button"
                    disabled={!editable}
                    onClick={() => handleTogglePermission(roleKey, perm.key)}
                    className={cn(
                      'px-2.5 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-1.5 transition-all',
                      !editable
                        ? 'bg-surface-container/50 border-outline-variant/40 text-on-surface-variant/60 cursor-not-allowed'
                        : enabled
                          ? 'bg-primary/10 border-primary/40 text-primary font-semibold'
                          : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant',
                      cellModified && 'ring-1 ring-amber-400'
                    )}
                  >
                    <span className="truncate flex items-center gap-1 text-[11px]">
                      {!editable && <Lock className="w-2.5 h-2.5 shrink-0" />}
                      <span>{meta.shortLabel}</span>
                    </span>
                    {enabled ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <X className="w-3.5 h-3.5 text-on-surface-variant/50 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Unsaved Floating Prompt Footer on Mobile / Bottom Scroll */}
      {hasUnsavedChanges && (
        <div className="sticky bottom-4 z-20 p-3.5 rounded-2xl bg-surface-container-lowest/95 backdrop-blur-md border border-amber-300 dark:border-amber-800 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Pending permission updates for:{' '}
              <strong>{modifiedRoles.map((r) => ROLE_METADATA[r].label).join(', ')}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <Button
              type="button"
              variant="outline"
              onClick={handleDiscard}
              disabled={isSaving}
              className="rounded-xl text-xs"
            >
              Discard
            </Button>
            <Button
              type="button"
              onClick={handleSaveAll}
              disabled={isSaving}
              className="rounded-xl text-xs bg-primary text-on-primary font-semibold"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
