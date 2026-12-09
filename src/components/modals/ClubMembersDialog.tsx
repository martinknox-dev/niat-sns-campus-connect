'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Trash2,
  Loader2,
  ArrowRightLeft,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { StudentSelectDropdown, clearStudentSelectDropdownCache, type StudentOption } from '@/components/ui/student-select-dropdown';
import { clearClubsMemoryCache } from '@/components/views/ClubsDirectoryView';
import { UserAvatar } from '@/components/ui/user-avatar';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { fetchClubOccupancyMap } from '@/lib/clubRoster';
import { RoleBadge } from '@/components/shared/RoleBadge';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { logClientAction } from '@/lib/auditLogger';
import { toast } from 'sonner';

export type ClubRole = 'president' | 'vice_president' | 'member';

export interface ClubSummaryForMembers {
  id: string;
  name: string;
  slug: string;
  president_id?: string | null;
  vice_president_id?: string | null;
}

interface ClubMemberEntry {
  id: string;
  club_id: string;
  user_id: string;
  role: ClubRole;
  joined_at: string;
  full_name: string;
  roll_no: string | null;
  section: string | null;
  avatar_url: string | null;
}

interface ClubMembersDialogProps {
  club: ClubSummaryForMembers | null;
  isOpen: boolean;
  onClose: () => void;
  canManage: boolean;
  onMembershipChanged?: () => void;
}

const ROLE_LABELS: Record<ClubRole, string> = {
  president: 'President',
  vice_president: 'Vice President',
  member: 'Member',
};

const ROLE_ORDER: Record<ClubRole, number> = {
  president: 0,
  vice_president: 1,
  member: 2,
};

export function ClubMembersDialog({
  club,
  isOpen,
  onClose,
  canManage,
  onMembershipChanged,
}: ClubMembersDialogProps) {
  const [supabase] = useState(() => createClient());
  const { refreshProfile, isDeveloper, isFaculty } = useAuth();
  const canAssignLeadershipRoles = isDeveloper || isFaculty;
  const [members, setMembers] = useState<ClubMemberEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Add student(s) state
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<StudentOption[]>([]);
  const [selectedRole, setSelectedRole] = useState<ClubRole>('member');
  const [isAdding, setIsAdding] = useState(false);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);

  // Remove confirmation state
  const [memberToRemove, setMemberToRemove] = useState<ClubMemberEntry | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  // Global club occupancy map (1 student -> at most 1 club) + switch confirmation state
  const [occupiedMemberships, setOccupiedMemberships] = useState<
    Record<string, { clubId: string; clubName: string; role: string }>
  >({});
  const [switchTarget, setSwitchTarget] = useState<{
    student: StudentOption;
    fromClubId: string;
    fromClubName: string;
    fromRole: string;
    nextRole: ClubRole;
  } | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);

  const fetchMembers = useCallback(async () => {
    if (!club?.id) return;
    setIsLoading(true);
    try {
      const [{ data: membershipsData, error }, occupancy] = await Promise.all([
        supabase
          .from('club_memberships')
          .select('id, club_id, user_id, role, joined_at')
          .eq('club_id', club.id),
        fetchClubOccupancyMap(supabase),
      ]);

      setOccupiedMemberships(occupancy.occupiedMap);

      if (error) {
        toast.error(error.message || 'Failed to load club members.');
        setMembers([]);
        return;
      }

      const rows = membershipsData || [];
      if (rows.length === 0) {
        setMembers([]);
        return;
      }

      const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
      const { data: profilesData } = await supabase
        .from('public_profile_directory')
        .select('id, full_name, roll_no, section, avatar_url')
        .in('id', userIds);

      const profileMap = new Map<
        string,
        { id: string; full_name: string | null; roll_no: string | null; section: string | null; avatar_url: string | null }
      >();
      (profilesData || []).forEach((p) => {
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

      const merged: ClubMemberEntry[] = rows
        .map((row) => {
          const profile = profileMap.get(row.user_id);
          return {
            id: row.id,
            club_id: row.club_id,
            user_id: row.user_id,
            role: (row.role === 'president' || row.role === 'vice_president' ? row.role : 'member') as ClubRole,
            joined_at: row.joined_at,
            full_name: profile?.full_name || 'Campus User',
            roll_no: profile?.roll_no || null,
            section: profile?.section || null,
            avatar_url: profile?.avatar_url || null,
          };
        })
        .sort((a, b) => {
          const roleDiff = ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
          if (roleDiff !== 0) return roleDiff;
          return a.full_name.localeCompare(b.full_name);
        });

      setMembers(merged);
    } catch {
      toast.error('Unexpected error while loading club members.');
    } finally {
      setIsLoading(false);
    }
  }, [club?.id, supabase]);

  useEffect(() => {
    if (!isOpen || !club?.id) return;
    setSearchTerm('');
    setSelectedStudentIds([]);
    setSelectedStudents([]);
    setSelectedRole('member');
    fetchMembers();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void fetchMembers();
      }, 300);
    };

    const channel = supabase
      .channel(`realtime:club_members_dialog:${club.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'club_memberships',
          filter: `club_id=eq.${club.id}`,
        },
        scheduleRefresh
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        scheduleRefresh
      )
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [isOpen, club?.id, fetchMembers, supabase]);

  const existingMemberIds = useMemo(
    () => new Set(members.map((m) => m.user_id)),
    [members]
  );

  const filteredMembers = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) ||
        (m.roll_no || '').toLowerCase().includes(q) ||
        ROLE_LABELS[m.role].toLowerCase().includes(q)
    );
  }, [members, searchTerm]);

  const syncClubLeadershipColumn = async (
    clubId: string,
    userId: string,
    role: ClubRole
  ) => {
    if (role === 'president') {
      const { data, error } = await supabase
        .from('clubs')
        .update({ president_id: userId })
        .eq('id', clubId)
        .select('id');
      if (error || !data || data.length === 0) {
        toast.error(error?.message || 'Could not update club president leadership column.');
      }
    } else if (role === 'vice_president') {
      const { data, error } = await supabase
        .from('clubs')
        .update({ vice_president_id: userId })
        .eq('id', clubId)
        .select('id');
      if (error || !data || data.length === 0) {
        toast.error(error?.message || 'Could not update club vice president leadership column.');
      }
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!club || selectedStudentIds.length === 0 || !canManage) return;

    const effectiveRole: ClubRole = selectedStudentIds.length > 1 ? 'member' : selectedRole;
    const isSingle = selectedStudentIds.length === 1;
    const singleExisting = isSingle && existingMemberIds.has(selectedStudentIds[0]);
    setIsAdding(true);

    try {
      const payload = selectedStudentIds.map((userId) => ({
        club_id: club.id,
        user_id: userId,
        role: effectiveRole,
      }));

      const { data: savedRows, error } = await supabase
        .from('club_memberships')
        .upsert(payload, { onConflict: 'club_id,user_id' })
        .select('id');

      if (error) {
        toast.error(error.message || 'Could not add selected student(s) to club.');
        return;
      }
      if (!savedRows || savedRows.length === 0) {
        toast.error('Permission denied or membership could not be saved.');
        return;
      }

      if (isSingle && (effectiveRole === 'president' || effectiveRole === 'vice_president')) {
        await syncClubLeadershipColumn(club.id, selectedStudentIds[0], effectiveRole);
      }

      const nameList = selectedStudents.map((s) => s.full_name).filter(Boolean);
      const summaryNames =
        nameList.length <= 2
          ? nameList.join(' and ') || `${selectedStudentIds.length} students`
          : `${nameList[0]}, ${nameList[1]} +${nameList.length - 2} more`;

      await logClientAction(supabase, {
        actionType: singleExisting ? 'club.member_role_update' : 'club.member_add',
        category: 'club',
        description: singleExisting
          ? `Updated ${summaryNames} role to ${ROLE_LABELS[effectiveRole]} in ${club.name}`
          : `Added ${summaryNames} (${selectedStudentIds.length}) to ${club.name} as ${ROLE_LABELS[effectiveRole]}`,
        metadata: {
          club_id: club.id,
          user_ids: selectedStudentIds,
          role: effectiveRole,
          count: selectedStudentIds.length,
        },
      });

      toast.success(
        singleExisting
          ? `Updated ${summaryNames}'s role to ${ROLE_LABELS[effectiveRole]}`
          : isSingle
            ? `Added ${summaryNames} to ${club.name}`
            : `Added ${selectedStudentIds.length} members to ${club.name}`
      );

      setSelectedStudentIds([]);
      setSelectedStudents([]);
      setSelectedRole('member');
      clearClubsMemoryCache();
      clearStudentSelectDropdownCache();
      await fetchMembers();
      await refreshProfile();
      onMembershipChanged?.();
    } catch {
      toast.error('Unexpected error while saving membership.');
    } finally {
      setIsAdding(false);
    }
  };

  const handleConfirmSwitch = async () => {
    if (!club || !switchTarget || !canManage) return;
    setIsSwitching(true);

    try {
      const { data: switchedRows, error } = await supabase
        .from('club_memberships')
        .upsert(
          {
            club_id: club.id,
            user_id: switchTarget.student.id,
            role: switchTarget.nextRole,
          },
          { onConflict: 'club_id,user_id' }
        )
        .select('id');

      if (error) {
        toast.error(error.message || 'Could not switch student to this club.');
        return;
      }
      if (!switchedRows || switchedRows.length === 0) {
        toast.error('Permission denied or membership switch could not be saved.');
        return;
      }

      if (switchTarget.nextRole === 'president' || switchTarget.nextRole === 'vice_president') {
        await syncClubLeadershipColumn(club.id, switchTarget.student.id, switchTarget.nextRole);
      }

      await logClientAction(supabase, {
        actionType: 'club.member_switch',
        category: 'club',
        description: `Switched ${switchTarget.student.full_name} from ${switchTarget.fromClubName} to ${club.name} as ${ROLE_LABELS[switchTarget.nextRole]}`,
        metadata: {
          from_club_id: switchTarget.fromClubId,
          to_club_id: club.id,
          user_id: switchTarget.student.id,
          role: switchTarget.nextRole,
        },
      });

      toast.success(
        `Switched ${switchTarget.student.full_name} from ${switchTarget.fromClubName} to ${club.name}`
      );
      setSwitchTarget(null);
      setSelectedStudentIds((prev) => prev.filter((id) => id !== switchTarget.student.id));
      setSelectedStudents((prev) => prev.filter((s) => s.id !== switchTarget.student.id));
      clearClubsMemoryCache();
      clearStudentSelectDropdownCache();
      await fetchMembers();
      await refreshProfile();
      onMembershipChanged?.();
    } catch {
      toast.error('Unexpected error while switching club membership.');
    } finally {
      setIsSwitching(false);
    }
  };

  const handleRoleChange = async (member: ClubMemberEntry, nextRole: ClubRole) => {
    if (!club || !canManage || member.role === nextRole) return;
    setUpdatingMemberId(member.id);

    try {
      const { data: updatedRows, error } = await supabase
        .from('club_memberships')
        .update({ role: nextRole })
        .eq('id', member.id)
        .select('id');

      if (error) {
        toast.error(error.message || 'Failed to update member role.');
        return;
      }
      if (!updatedRows || updatedRows.length === 0) {
        toast.error('Member role could not be updated or permission was denied.');
        return;
      }

      if (nextRole === 'president' || nextRole === 'vice_president') {
        await syncClubLeadershipColumn(club.id, member.user_id, nextRole);
      }

      await logClientAction(supabase, {
        actionType: 'club.member_role_update',
        category: 'club',
        description: `Changed ${member.full_name} role from ${ROLE_LABELS[member.role]} to ${ROLE_LABELS[nextRole]} in ${club.name}`,
        metadata: {
          club_id: club.id,
          user_id: member.user_id,
          previous_role: member.role,
          new_role: nextRole,
        },
      });

      toast.success(`${member.full_name} is now ${ROLE_LABELS[nextRole]}`);
      clearClubsMemoryCache();
      clearStudentSelectDropdownCache();
      await fetchMembers();
      await refreshProfile();
      onMembershipChanged?.();
    } catch {
      toast.error('Failed to update role.');
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!club || !memberToRemove || !canManage) return;
    setIsRemoving(true);

    try {
      const { data: deletedRows, error } = await supabase
        .from('club_memberships')
        .delete()
        .eq('id', memberToRemove.id)
        .select('id');

      if (error) {
        toast.error(error.message || 'Failed to remove member.');
        return;
      }
      if (!deletedRows || deletedRows.length === 0) {
        toast.error('Member could not be removed or permission was denied.');
        return;
      }

      if (club.president_id === memberToRemove.user_id) {
        const { data: presCleared, error: presErr } = await supabase
          .from('clubs')
          .update({ president_id: null })
          .eq('id', club.id)
          .select('id');
        if (presErr || !presCleared || presCleared.length === 0) {
          toast.error(presErr?.message || 'Member removed, but president slot could not be cleared.');
        }
      }
      if (club.vice_president_id === memberToRemove.user_id) {
        const { data: vpCleared, error: vpErr } = await supabase
          .from('clubs')
          .update({ vice_president_id: null })
          .eq('id', club.id)
          .select('id');
        if (vpErr || !vpCleared || vpCleared.length === 0) {
          toast.error(vpErr?.message || 'Member removed, but vice president slot could not be cleared.');
        }
      }

      await logClientAction(supabase, {
        actionType: 'club.member_remove',
        category: 'club',
        description: `Removed ${memberToRemove.full_name} from ${club.name}`,
        metadata: {
          club_id: club.id,
          user_id: memberToRemove.user_id,
        },
      });

      toast.success(`Removed ${memberToRemove.full_name} from ${club.name}`);
      setMemberToRemove(null);
      clearClubsMemoryCache();
      clearStudentSelectDropdownCache();
      await fetchMembers();
      await refreshProfile();
      onMembershipChanged?.();
    } catch {
      toast.error('Failed to remove member.');
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-3xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-outline-variant/30 shrink-0">
            <div className="flex items-start justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
                  <Users className="w-4 h-4 text-primary shrink-0" />
                  <span>{club?.name || 'Club'} Members</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-on-surface-variant mt-1">
                  {canManage
                    ? 'Add students, assign club roles, or manage existing members.'
                    : 'Current student members and leadership roster.'}
                </DialogDescription>
              </div>
              <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-surface-container text-on-surface font-medium shrink-0">
                {members.length} {members.length === 1 ? 'member' : 'members'}
              </span>
            </div>
          </DialogHeader>

          <div className="p-6 space-y-5 overflow-y-auto flex-1">
            {canManage && (
              <form
                onSubmit={handleAddMember}
                className="p-4 rounded-xl bg-surface-container-low/70 border border-outline-variant/40 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-primary" />
                    Add Students to Club
                  </span>
                  {selectedStudentIds.length === 1 && existingMemberIds.has(selectedStudentIds[0]) ? (
                    <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                      Already a member · will update role
                    </span>
                  ) : selectedStudentIds.length > 1 ? (
                    <span className="text-[11px] font-mono text-primary">
                      {selectedStudentIds.length} students queued as Member
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="flex-1 min-w-0">
                    <StudentSelectDropdown
                      multiple
                      values={selectedStudentIds}
                      onChangeMultiple={(ids, students) => {
                        setSelectedStudentIds(ids);
                        setSelectedStudents(students);
                        if (ids.length > 1 && selectedRole !== 'member') {
                          setSelectedRole('member');
                        }
                      }}
                      placeholder="Select one or multiple students..."
                      disabled={isAdding}
                      occupiedMemberships={occupiedMemberships}
                      currentClubId={club?.id}
                      onSelectOtherClubMember={(student, info) => {
                        setSwitchTarget({
                          student,
                          fromClubId: info.clubId,
                          fromClubName: info.clubName,
                          fromRole: info.role,
                          nextRole: selectedStudentIds.length > 1 ? 'member' : selectedRole,
                        });
                      }}
                    />
                  </div>

                  <Select
                    value={selectedStudentIds.length > 1 ? 'member' : selectedRole}
                    onValueChange={(val) => setSelectedRole(val as ClubRole)}
                    disabled={isAdding || selectedStudentIds.length > 1}
                  >
                    <SelectTrigger className="w-full sm:w-40 h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs">
                      <SelectValue placeholder="Role" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="member">Member</SelectItem>
                      {canAssignLeadershipRoles && (
                        <>
                          <SelectItem value="vice_president">Vice President</SelectItem>
                          <SelectItem value="president">President</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>

                  <Button
                    type="submit"
                    disabled={selectedStudentIds.length === 0 || isAdding}
                    className="h-10 rounded-xl bg-primary text-on-primary hover:bg-primary/90 text-xs font-medium px-4 shrink-0"
                  >
                    {isAdding ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    {selectedStudentIds.length === 1 && existingMemberIds.has(selectedStudentIds[0])
                      ? 'Update Role'
                      : selectedStudentIds.length > 1
                        ? `Add (${selectedStudentIds.length})`
                        : 'Add'}
                  </Button>
                </div>

                {selectedStudents.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {selectedStudents.map((student) => (
                      <span
                        key={student.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-[11px] text-on-surface"
                      >
                        <span className="truncate max-w-[140px] font-medium">
                          {student.full_name}
                        </span>
                        {student.roll_no && (
                          <span className="font-mono text-[10px] text-primary">
                            {student.roll_no}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStudentIds((prev) => prev.filter((id) => id !== student.id));
                            setSelectedStudents((prev) => prev.filter((s) => s.id !== student.id));
                          }}
                          className="text-on-surface-variant hover:text-rose-500 ml-0.5"
                          title={`Remove ${student.full_name}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </form>
            )}

            <div className="space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter roster by name, roll number, or role..."
                  className="pl-9 h-9 rounded-xl border-outline-variant/60 bg-surface-container-lowest text-xs"
                />
              </div>

              {isLoading ? (
                <div className="py-10 flex items-center justify-center text-on-surface-variant text-xs gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading roster...</span>
                </div>
              ) : filteredMembers.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-outline-variant/50 rounded-xl text-on-surface-variant">
                  <Users className="w-7 h-7 mx-auto mb-2 text-outline" />
                  <p className="text-xs font-medium">
                    {members.length === 0
                      ? 'No students added to this club yet.'
                      : 'No members match your filter.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-outline-variant/30 border border-outline-variant/40 rounded-xl overflow-hidden bg-surface-container-lowest">
                  {filteredMembers.map((member) => (
                    <div
                      key={member.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-surface-container-low/50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          name={member.full_name}
                          avatarUrl={member.avatar_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-on-surface truncate">
                            {member.full_name}
                          </p>
                          <p className="font-mono text-[11px] text-on-surface-variant truncate">
                            {member.roll_no || 'No Roll No.'}
                            {member.section ? ` · Sec ${member.section}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {canManage && (canAssignLeadershipRoles || member.role === 'member') ? (
                          <Select
                            value={member.role}
                            onValueChange={(val) =>
                              handleRoleChange(member, val as ClubRole)
                            }
                            disabled={updatingMemberId === member.id}
                          >
                            <SelectTrigger className="h-8 w-36 rounded-lg border-outline-variant/60 bg-surface-container-lowest text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="member">Member</SelectItem>
                              {canAssignLeadershipRoles && (
                                <>
                                  <SelectItem value="vice_president">Vice President</SelectItem>
                                  <SelectItem value="president">President</SelectItem>
                                </>
                              )}
                            </SelectContent>
                          </Select>
                        ) : (
                          <RoleBadge
                            role={member.role}
                            label={ROLE_LABELS[member.role]}
                            variant="club"
                            className="font-sans text-[11px] font-medium"
                          />
                        )}

                        {canManage && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setMemberToRemove(member)}
                            title={`Remove ${member.full_name}`}
                            className="h-8 w-8 p-0 rounded-lg text-on-surface-variant hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        isOpen={Boolean(memberToRemove)}
        onClose={() => setMemberToRemove(null)}
        onConfirm={handleConfirmRemove}
        title="Remove Club Member"
        confirmLabel="Remove Member"
        isLoading={isRemoving}
        description={
          <>
            Remove{' '}
            <strong className="text-on-surface font-semibold">
              {memberToRemove?.full_name}
            </strong>{' '}
            from <strong className="text-on-surface font-semibold">{club?.name}</strong>?
          </>
        }
      />

      {/* SWITCH CLUB CONFIRMATION DIALOG */}
      <Dialog
        open={Boolean(switchTarget)}
        onOpenChange={(open) => {
          if (!open && !isSwitching) setSwitchTarget(null);
        }}
      >
        <DialogContent className="max-w-xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Switch Club Membership?</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant leading-relaxed pt-1">
              <strong className="text-on-surface">{switchTarget?.student.full_name}</strong> is
              currently in <strong className="text-on-surface">{switchTarget?.fromClubName}</strong>
              {switchTarget?.fromRole && switchTarget.fromRole !== 'member'
                ? ` (${ROLE_LABELS[switchTarget.fromRole as ClubRole] || switchTarget.fromRole})`
                : ''}
              . A member of a club cannot belong to another club — confirming this action will
              remove them from{' '}
              <strong className="text-on-surface">{switchTarget?.fromClubName}</strong> and switch
              them to <strong className="text-on-surface">{club?.name}</strong>.
            </DialogDescription>
          </DialogHeader>

          {switchTarget && (
            <div className="space-y-2 py-2">
              <label className="block text-xs font-semibold text-on-surface">
                Role in {club?.name}
              </label>
              <Select
                value={switchTarget.nextRole}
                onValueChange={(val) =>
                  setSwitchTarget((prev) => (prev ? { ...prev, nextRole: val as ClubRole } : null))
                }
                disabled={isSwitching}
              >
                <SelectTrigger className="h-9 rounded-xl border-outline-variant text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="member">Member</SelectItem>
                  {canAssignLeadershipRoles && (
                    <>
                      <SelectItem value="vice_president">Vice President</SelectItem>
                      <SelectItem value="president">President</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSwitchTarget(null)}
              disabled={isSwitching}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmSwitch}
              disabled={isSwitching}
              className="rounded-xl text-xs bg-primary text-on-primary hover:bg-primary/90 gap-1.5"
            >
              {isSwitching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowRightLeft className="w-3.5 h-3.5" />
              )}
              <span>Switch to {club?.name}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
