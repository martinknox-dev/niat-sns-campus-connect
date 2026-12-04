'use client';

import React from 'react';
import {
  GripVertical,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { canDeleteCustomRole, canManageTargetRole, type RoleCatalogEntry } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import type { AssignedRoleUser, RoleTemplateKey } from '../types';

interface RoleManagementDialogsProps {
  callerSystemRole?: string;
  isDeveloper: boolean;
  isFaculty: boolean;
  callerMinPriority: number;
  roleCatalog: RoleCatalogEntry[];
  isManageRolesOpen: boolean;
  onManageRolesOpenChange: (open: boolean) => void;
  draggedRoleKey: string | null;
  setDraggedRoleKey: (key: string | null) => void;
  dragOverRoleKey: string | null;
  setDragOverRoleKey: (key: string | null) => void;
  isReordering: boolean;
  onDropReorder: (targetRoleKey: string) => void;
  onOpenCreateRole: () => void;
  onOpenAssignUsers: (meta: RoleCatalogEntry) => void;
  onOpenEditRole: (meta: RoleCatalogEntry) => void;
  onRequestDeleteRole: (meta: RoleCatalogEntry) => void;
  editRoleTarget: RoleCatalogEntry | null;
  onCloseEditRole: () => void;
  editRoleLabel: string;
  setEditRoleLabel: (v: string) => void;
  editRoleDescription: string;
  setEditRoleDescription: (v: string) => void;
  isUpdatingRoleDetails: boolean;
  onSaveRoleDetails: (e: React.FormEvent) => void;
  isCreateRoleOpen: boolean;
  onCreateRoleOpenChange: (open: boolean) => void;
  newRoleLabel: string;
  setNewRoleLabel: (v: string) => void;
  previewRoleKey: string;
  newRoleTemplate: RoleTemplateKey;
  setNewRoleTemplate: (v: RoleTemplateKey) => void;
  newRoleDescription: string;
  setNewRoleDescription: (v: string) => void;
  isCreatingRole: boolean;
  onCreateRole: (e: React.FormEvent) => void;
  assignRoleTarget: RoleCatalogEntry | null;
  onCloseAssignRole: () => void;
  selectedUserIdToAssign: string;
  setSelectedUserIdToAssign: (id: string) => void;
  isAssigningUser: boolean;
  onAssignUserToRole: (e: React.FormEvent) => void;
  isLoadingAssigned: boolean;
  assignedUsers: AssignedRoleUser[];
  onUnassignUser: (entry: AssignedRoleUser) => void;
  roleToDelete: RoleCatalogEntry | null;
  onCloseDeleteRole: () => void;
  isDeletingRole: boolean;
  onDeleteRoleConfirm: () => void;
}

export function RoleManagementDialogs({
  callerSystemRole,
  isDeveloper,
  isFaculty,
  callerMinPriority,
  roleCatalog,
  isManageRolesOpen,
  onManageRolesOpenChange,
  draggedRoleKey,
  setDraggedRoleKey,
  dragOverRoleKey,
  setDragOverRoleKey,
  isReordering,
  onDropReorder,
  onOpenCreateRole,
  onOpenAssignUsers,
  onOpenEditRole,
  onRequestDeleteRole,
  editRoleTarget,
  onCloseEditRole,
  editRoleLabel,
  setEditRoleLabel,
  editRoleDescription,
  setEditRoleDescription,
  isUpdatingRoleDetails,
  onSaveRoleDetails,
  isCreateRoleOpen,
  onCreateRoleOpenChange,
  newRoleLabel,
  setNewRoleLabel,
  previewRoleKey,
  newRoleTemplate,
  setNewRoleTemplate,
  newRoleDescription,
  setNewRoleDescription,
  isCreatingRole,
  onCreateRole,
  assignRoleTarget,
  onCloseAssignRole,
  selectedUserIdToAssign,
  setSelectedUserIdToAssign,
  isAssigningUser,
  onAssignUserToRole,
  isLoadingAssigned,
  assignedUsers,
  onUnassignUser,
  roleToDelete,
  onCloseDeleteRole,
  isDeletingRole,
  onDeleteRoleConfirm,
}: RoleManagementDialogsProps) {
  return (
    <>
      {/* Manage Roles Dialog */}
      <Dialog open={isManageRolesOpen} onOpenChange={onManageRolesOpenChange}>
        <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-outline-variant/40 shrink-0">
            <div className="flex items-start justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-primary shrink-0" />
                  <span>Manage Roles &amp; Priority</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-on-surface-variant mt-1">
                  Drag lower-tier roles to reorder priority. Higher roles cap the maximum access of
                  roles below them.
                </DialogDescription>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={onOpenCreateRole}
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
                callerSystemRole,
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
                    onDropReorder(meta.key);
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
                        editable
                          ? 'cursor-grab active:cursor-grabbing hover:text-on-surface'
                          : 'cursor-not-allowed opacity-35'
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

                  <div className="flex items-center gap-1 shrink-0">
                    {!meta.isSystem && editable && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onOpenAssignUsers(meta)}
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
                        onClick={() => onOpenEditRole(meta)}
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
                        onClick={() => onRequestDeleteRole(meta)}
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
      <Dialog open={Boolean(editRoleTarget)} onOpenChange={(open) => !open && onCloseEditRole()}>
        <DialogContent className="max-w-xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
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

          <form onSubmit={onSaveRoleDetails} className="space-y-4 py-1">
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
                onClick={onCloseEditRole}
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
      <Dialog open={isCreateRoleOpen} onOpenChange={onCreateRoleOpenChange}>
        <DialogContent className="max-w-xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <Plus className="w-4 h-4 text-primary" />
              Create Custom Role
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Placed directly below your tier. Initial &amp; maximum permissions are automatically
              capped at your own role&apos;s access.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={onCreateRole} className="space-y-4 py-1">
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
                onClick={() => onCreateRoleOpenChange(false)}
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
        onOpenChange={(open) => !open && onCloseAssignRole()}
      >
        <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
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
            <form onSubmit={onAssignUserToRole} className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <StudentSelectDropdown
                  value={selectedUserIdToAssign}
                  onChange={setSelectedUserIdToAssign}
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
                      onClick={() => onUnassignUser(entry)}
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
        onClose={onCloseDeleteRole}
        onConfirm={onDeleteRoleConfirm}
        title="Delete Custom Role"
        confirmLabel="Delete Role"
        isLoading={isDeletingRole}
        description={
          <>
            Delete custom role{' '}
            <strong className="text-on-surface font-semibold">{roleToDelete?.label}</strong>? Users
            assigned to this role will immediately lose its granted permissions.
          </>
        }
      />
    </>
  );
}
