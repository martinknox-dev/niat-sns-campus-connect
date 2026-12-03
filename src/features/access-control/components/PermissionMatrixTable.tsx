'use client';

import React from 'react';
import { Check, Lock, RotateCcw, X } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import {
  canAssignModuleLevel,
  getModuleAccessLevel,
  type ClubRoleTargetType,
  type ModuleAccessDefinition,
  type ModuleAccessLevel,
  type PermissionDefinition,
  type PermissionKey,
  type RolePermissionsMap,
} from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { CLUB_ROLE_SCOPE_META, type MatrixColumn, type ViewMode } from '../types';

interface PermissionMatrixTableProps {
  viewMode: ViewMode;
  activeClubRole: ClubRoleTargetType | null;
  activeColumns: MatrixColumn[];
  filteredModules: ModuleAccessDefinition[];
  filteredPermissions: PermissionDefinition[];
  callerCeilingPerms: RolePermissionsMap;
  onSetModuleLevel: (
    targetId: string,
    mod: ModuleAccessDefinition,
    level: ModuleAccessLevel
  ) => void;
  onSetTargetAllLevel: (targetId: string, level: 'read' | 'write') => void;
  onResetTargetDefaults: (targetId: string) => void;
  onTogglePermission: (targetId: string, permKey: PermissionKey) => void;
}

export function PermissionMatrixTable({
  viewMode,
  activeClubRole,
  activeColumns,
  filteredModules,
  filteredPermissions,
  callerCeilingPerms,
  onSetModuleLevel,
  onSetTargetAllLevel,
  onResetTargetDefaults,
  onTogglePermission,
}: PermissionMatrixTableProps) {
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
              onClick={() => onSetModuleLevel(col.id, mod, opt.id)}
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
                isActive ? opt.activeClass : 'text-on-surface-variant hover:text-on-surface',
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
    <>
      {/* Desktop Matrix */}
      <div className="hidden md:block bg-surface-container-lowest rounded-2xl border border-outline-variant/60 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-outline-variant/60 bg-surface-container/40">
                <th className="py-3.5 px-4 text-xs font-bold font-sans text-on-surface min-w-[140px] sm:min-w-[250px] sticky left-0 bg-surface-container-lowest/95 backdrop-blur-xs z-10 border-r border-outline-variant/40">
                  {viewMode === 'modules' ? 'Campus Module' : 'Permission / Capability'}
                </th>
                {activeColumns.map((col) => (
                  <th key={col.id} className="py-3 px-2.5 text-center min-w-[172px] align-top">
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
                              onClick={() => onSetTargetAllLevel(col.id, 'read')}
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
                                onClick={() => onResetTargetDefaults(col.id)}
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
                  <td colSpan={2} className="py-12 text-center text-xs text-on-surface-variant">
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
                    <tr key={mod.id} className="hover:bg-surface-container/25 transition-colors">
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
                  <tr key={perm.key} className="hover:bg-surface-container/30 transition-colors">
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
                          <div
                            className="inline-flex items-center justify-center"
                            title={
                              !col.editable
                                ? 'Locked: same or higher tier than your role'
                                : !allowedByCeiling
                                  ? 'Exceeds your own role access'
                                  : `Toggle ${perm.label} for ${col.label}`
                            }
                          >
                            <Switch
                              checked={enabled}
                              disabled={isDisabled}
                              aria-label={`${col.label}: ${perm.label}`}
                              onCheckedChange={() => onTogglePermission(col.id, perm.key)}
                              className={cn(
                                cellModified &&
                                  'ring-2 ring-amber-400 ring-offset-1 dark:ring-offset-zinc-900'
                              )}
                            />
                          </div>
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

      {/* Mobile Card Layout */}
      <div className="md:hidden space-y-3">
        {viewMode === 'modules'
          ? filteredModules.map((mod) => (
              <div
                key={mod.id}
                className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/60 space-y-3 shadow-2xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-on-surface font-sans">{mod.label}</span>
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
                        onClick={() => onTogglePermission(col.id, perm.key)}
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
    </>
  );
}
