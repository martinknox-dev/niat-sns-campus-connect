'use client';

import React from 'react';
import {
  Ban,
  Building2,
  Eye,
  Info,
  LayoutGrid,
  Loader2,
  PenSquare,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { MODULE_ACCESS_CATALOG, PERMISSION_CATALOG } from '@/lib/permissions';
import { PermissionMatrixTable } from '@/features/access-control/components/PermissionMatrixTable';
import { RoleManagementDialogs } from '@/features/access-control/components/RoleManagementDialogs';
import { useAccessControl } from '@/features/access-control/hooks/useAccessControl';
import {
  CLUB_ROLE_SCOPE_META,
  type CategoryFilter,
  type GroupFilter,
} from '@/features/access-control/types';
import { cn } from '@/lib/utils';

export function AccessControlView() {
  const {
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
  } = useAccessControl();

  if (!hasAccessControlPage) {
    return (
      <div className="w-full max-w-4xl mx-auto px-margin-md py-16">
        <div className="bg-surface-container-lowest p-10 rounded-2xl border border-rose-200 dark:border-rose-900/50 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold font-sans text-on-surface">Access Restricted</h2>
          <p className="text-xs text-on-surface-variant max-w-md mx-auto">
            Role Access Control is restricted to authorized campus leadership, Faculty, and
            Developers.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-5">
      {/* 1. Header Banner */}
      <PageHeaderCard
        icon={<ShieldCheck className="w-6 h-6" />}
        title={
          <span className="flex items-center gap-2 flex-wrap">
            <span>Role Access Control Matrix</span>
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
          </span>
        }
        description={
          <>
            Configure lower-tier roles and individual Club Presidents within your permission
            ceiling: <strong>Off</strong>, <strong>Read</strong> (view &amp; submit), or{' '}
            <strong>R/W</strong> (publish &amp; manage).
          </>
        }
        actions={
          <>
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
          </>
        }
      />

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
                <strong className="text-on-surface">Inheritance:</strong> Users receive the combined
                highest access from their System Role and Club Executive Role.
              </>
            )}
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-3 shrink-0 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
            <Ban className="w-3.5 h-3.5" />
            <span>
              <strong>Off</strong>: Hidden
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-400">
            <Eye className="w-3.5 h-3.5" />
            <span>
              <strong>Read</strong>: View &amp; submit for review
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
            <PenSquare className="w-3.5 h-3.5" />
            <span>
              <strong>R/W</strong>: Direct publish, edit &amp; delete
            </span>
          </span>
        </div>
      </div>

      {/* 3. Scope Switcher, Mode Switcher, Group Filter & Search */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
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
                [
                  'all',
                  'Core Campus',
                  'Academics & Media',
                  'Campus Tools',
                  'Governance',
                ] as GroupFilter[]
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

      {/* 4. Desktop & Mobile Matrix */}
      <PermissionMatrixTable
        viewMode={viewMode}
        activeClubRole={activeClubRole}
        activeColumns={activeColumns}
        filteredModules={filteredModules}
        filteredPermissions={filteredPermissions}
        callerCeilingPerms={callerCeilingPerms}
        onSetModuleLevel={handleSetModuleLevel}
        onSetTargetAllLevel={handleSetTargetAllLevel}
        onResetTargetDefaults={handleResetTargetDefaults}
        onTogglePermission={handleTogglePermission}
      />

      {/* 5. Role Management Dialogs */}
      <RoleManagementDialogs
        callerSystemRole={user?.system_role}
        isDeveloper={isDeveloper}
        isFaculty={isFaculty}
        callerMinPriority={callerMinPriority}
        roleCatalog={roleCatalog}
        isManageRolesOpen={isManageRolesOpen}
        onManageRolesOpenChange={setIsManageRolesOpen}
        draggedRoleKey={draggedRoleKey}
        setDraggedRoleKey={setDraggedRoleKey}
        dragOverRoleKey={dragOverRoleKey}
        setDragOverRoleKey={setDragOverRoleKey}
        isReordering={isReordering}
        onDropReorder={handleDropReorder}
        onOpenCreateRole={() => setIsCreateRoleOpen(true)}
        onOpenAssignUsers={handleOpenAssignUsers}
        onOpenEditRole={handleOpenEditRole}
        onRequestDeleteRole={setRoleToDelete}
        editRoleTarget={editRoleTarget}
        onCloseEditRole={() => setEditRoleTarget(null)}
        editRoleLabel={editRoleLabel}
        setEditRoleLabel={setEditRoleLabel}
        editRoleDescription={editRoleDescription}
        setEditRoleDescription={setEditRoleDescription}
        isUpdatingRoleDetails={isUpdatingRoleDetails}
        onSaveRoleDetails={handleSaveRoleDetails}
        isCreateRoleOpen={isCreateRoleOpen}
        onCreateRoleOpenChange={setIsCreateRoleOpen}
        newRoleLabel={newRoleLabel}
        setNewRoleLabel={setNewRoleLabel}
        previewRoleKey={previewRoleKey}
        newRoleTemplate={newRoleTemplate}
        setNewRoleTemplate={setNewRoleTemplate}
        newRoleDescription={newRoleDescription}
        setNewRoleDescription={setNewRoleDescription}
        isCreatingRole={isCreatingRole}
        onCreateRole={handleCreateRole}
        assignRoleTarget={assignRoleTarget}
        onCloseAssignRole={() => setAssignRoleTarget(null)}
        selectedUserIdToAssign={selectedUserIdToAssign}
        setSelectedUserIdToAssign={setSelectedUserIdToAssign}
        isAssigningUser={isAssigningUser}
        onAssignUserToRole={handleAssignUserToRole}
        isLoadingAssigned={isLoadingAssigned}
        assignedUsers={assignedUsers}
        onUnassignUser={handleUnassignUser}
        roleToDelete={roleToDelete}
        onCloseDeleteRole={() => setRoleToDelete(null)}
        isDeletingRole={isDeletingRole}
        onDeleteRoleConfirm={handleDeleteRoleConfirm}
      />
    </div>
  );
}
