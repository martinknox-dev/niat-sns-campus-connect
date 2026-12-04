'use client';

import React from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Crown,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/user-avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { StudentSelectDropdown } from '@/components/ui/student-select-dropdown';
import type { ClassOverview, ClassRepOverview, EnrolledStudentOption } from '../types';

interface ClassRosterDialogsProps {
  isManageCRsOpen: boolean;
  onManageCRsOpenChange: (open: boolean) => void;
  selectedClass: ClassOverview | null;
  canAssignCR: boolean;
  studentsLoading: boolean;
  enrolledStudents: EnrolledStudentOption[];
  selectedStudentId: string;
  setSelectedStudentId: (v: string) => void;
  crRoleTitle: string;
  setCrRoleTitle: (v: string) => void;
  actionLoading: boolean;
  onAssignCR: () => void;
  onOpenDeleteCR: (cr: ClassRepOverview) => void;
  isRosterOpen: boolean;
  onRosterOpenChange: (open: boolean) => void;
  selectedRosterClass: ClassOverview | null;
  rosterSearch: string;
  setRosterSearch: (v: string) => void;
  rosterLoading: boolean;
  rosterStudents: EnrolledStudentOption[];
  filteredRoster: EnrolledStudentOption[];
  canManageClassEntity: boolean;
  isDeveloper: boolean;
  onOpenMoveStudent: (student: EnrolledStudentOption) => void;
  onOpenAccountManagement: (student: EnrolledStudentOption) => void;
  isMoveOpen: boolean;
  onMoveOpenChange: (open: boolean) => void;
  studentToMove: EnrolledStudentOption | null;
  targetClassId: string;
  setTargetClassId: (v: string) => void;
  classesList: ClassOverview[];
  moveLoading: boolean;
  onMoveStudentConfirm: (e: React.FormEvent) => void;
}

export function ClassRosterDialogs({
  isManageCRsOpen,
  onManageCRsOpenChange,
  selectedClass,
  canAssignCR,
  studentsLoading,
  enrolledStudents,
  selectedStudentId,
  setSelectedStudentId,
  crRoleTitle,
  setCrRoleTitle,
  actionLoading,
  onAssignCR,
  onOpenDeleteCR,
  isRosterOpen,
  onRosterOpenChange,
  selectedRosterClass,
  rosterSearch,
  setRosterSearch,
  rosterLoading,
  rosterStudents,
  filteredRoster,
  canManageClassEntity,
  isDeveloper,
  onOpenMoveStudent,
  onOpenAccountManagement,
  isMoveOpen,
  onMoveOpenChange,
  studentToMove,
  targetClassId,
  setTargetClassId,
  classesList,
  moveLoading,
  onMoveStudentConfirm,
}: ClassRosterDialogsProps) {
  return (
    <>
      {/* DIALOG 4: MANAGE CLASS REPRESENTATIVES */}
      <Dialog open={isManageCRsOpen} onOpenChange={onManageCRsOpenChange}>
        <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-500" />
              Class Representatives — {selectedClass?.batch_label} Sec {selectedClass?.section}
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Designate multiple Class Reps (e.g. Boy CR &amp; Girl CR). CRs gain access to their
              scoped &quot;My Class&quot; workspace.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Label className="text-xs font-semibold text-on-surface uppercase tracking-wider block">
                  Active Representatives
                </Label>
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-surface-container-high text-on-surface-variant font-medium">
                  {selectedClass?.class_reps?.length || 0}
                </span>
              </div>

              {selectedClass?.class_reps && selectedClass.class_reps.length > 0 ? (
                <div className="space-y-2">
                  {selectedClass.class_reps.map((cr) => (
                    <div
                      key={cr.id}
                      className="flex items-center justify-between p-3 rounded-xl bg-surface-container border border-outline-variant/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar name={cr.student_name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-on-surface truncate">
                            {cr.student_name}
                          </p>
                          <p className="text-xs text-on-surface-variant font-mono">
                            {cr.student_roll_no || 'No Roll No'} •{' '}
                            <span className="text-primary font-medium">{cr.role_title}</span>
                          </p>
                        </div>
                      </div>

                      {canAssignCR && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onOpenDeleteCR(cr)}
                          className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 rounded-xl"
                          title="Remove Class Representative"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant/80 italic p-3 rounded-xl bg-surface-container/60">
                  No representatives assigned to this section yet.
                </p>
              )}
            </div>

            {canAssignCR && (
              <div className="pt-3 border-t border-outline-variant/40 space-y-3">
                <Label className="text-xs font-semibold text-on-surface uppercase tracking-wider block">
                  Assign New Representative
                </Label>

                {studentsLoading ? (
                  <div className="flex items-center justify-center p-4">
                    <Loader2 className="w-5 h-5 animate-spin text-primary" />
                  </div>
                ) : enrolledStudents.length === 0 ? (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
                    No verified students are enrolled in this class yet. Assign students to this
                    class in Account Management first.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <Label className="text-xs font-medium text-on-surface mb-1 block">
                        Select Student
                      </Label>
                      <StudentSelectDropdown
                        value={selectedStudentId === 'none' ? '' : selectedStudentId}
                        onChange={(id) => setSelectedStudentId(id || 'none')}
                        classId={selectedClass?.id}
                        students={enrolledStudents.map((s) => ({
                          ...s,
                          current_year: selectedClass?.current_year,
                          current_semester: selectedClass?.current_semester,
                          class_section: selectedClass?.section,
                          batch_label: selectedClass?.batch_label,
                          department: selectedClass?.department,
                        }))}
                        placeholder="Choose a student from roster..."
                      />
                    </div>

                    <div>
                      <Label className="text-xs font-medium text-on-surface">Role Title</Label>
                      <Input
                        value={crRoleTitle}
                        onChange={(e) => setCrRoleTitle(e.target.value)}
                        placeholder="e.g. Class Representative, Boy CR, Girl CR"
                        className="mt-1 rounded-xl text-sm"
                      />
                    </div>

                    <Button
                      type="button"
                      onClick={onAssignCR}
                      disabled={actionLoading || selectedStudentId === 'none'}
                      className="w-full rounded-xl bg-primary text-on-primary text-xs h-9 mt-1"
                    >
                      {actionLoading ? (
                        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4 mr-1.5" />
                      )}
                      Confirm CR Assignment
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="pt-2 border-t border-outline-variant/40">
            <Button
              type="button"
              variant="outline"
              onClick={() => onManageCRsOpenChange(false)}
              className="rounded-xl"
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 5: CLASS ROSTER INSPECTION */}
      <Dialog open={isRosterOpen} onOpenChange={onRosterOpenChange}>
        <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between gap-3 pr-6">
              <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                Class Roster
              </DialogTitle>
              {selectedRosterClass && (
                <Badge variant="outline" className="font-mono text-xs font-semibold px-2 py-0.5">
                  Section {selectedRosterClass.section}
                </Badge>
              )}
            </div>
            <DialogDescription className="text-xs text-on-surface-variant">
              {selectedRosterClass
                ? `${selectedRosterClass.department} • Batch ${selectedRosterClass.batch_label} • Year ${selectedRosterClass.current_year}, Semester ${selectedRosterClass.current_semester}`
                : 'Enrolled students in this class section'}
            </DialogDescription>
          </DialogHeader>

          <div className="relative my-2">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/60" />
            <Input
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              placeholder="Search by student name or roll number..."
              className="pl-9 pr-9 rounded-xl text-sm h-9 bg-surface-container/40"
            />
            {rosterSearch && (
              <button
                type="button"
                onClick={() => setRosterSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant/60 hover:text-on-surface rounded-full transition-colors"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="min-h-[220px] max-h-[360px] overflow-y-auto space-y-2 pr-1 -mr-1">
            {rosterLoading ? (
              <div className="py-12 flex flex-col items-center justify-center text-on-surface-variant gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <p className="text-xs font-medium">Loading enrolled students...</p>
              </div>
            ) : rosterStudents.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-on-surface-variant gap-2 text-center">
                <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center">
                  <Users className="w-5 h-5 text-on-surface-variant/60" />
                </div>
                <p className="text-sm font-semibold text-on-surface">No Students Enrolled</p>
                <p className="text-xs text-on-surface-variant max-w-xs">
                  There are no student accounts currently assigned to this class section.
                </p>
              </div>
            ) : filteredRoster.length === 0 ? (
              <div className="py-10 flex flex-col items-center justify-center text-on-surface-variant gap-2 text-center">
                <Search className="w-5 h-5 text-on-surface-variant/40" />
                <p className="text-xs font-medium">
                  No students found matching &quot;{rosterSearch}&quot;
                </p>
              </div>
            ) : (
              <div className="divide-y divide-outline-variant/30">
                {filteredRoster.map((student) => {
                  const crInfo = selectedRosterClass?.class_reps?.find(
                    (cr) => cr.student_id === student.id
                  );
                  const isPresidentUser = student.system_role === 'president';
                  const isVicePresidentUser = student.system_role === 'vice_president';

                  return (
                    <div
                      key={student.id}
                      className="py-2.5 px-3 rounded-xl hover:bg-surface-container/60 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          name={student.full_name}
                          avatarUrl={student.avatar_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-on-surface truncate">
                            {student.full_name}
                          </p>
                          <p className="text-xs font-mono text-on-surface-variant">
                            {student.roll_no || 'No roll number'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {crInfo && (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-semibold border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400 gap-1 py-0.5"
                          >
                            <Crown className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            {crInfo.role_title}
                          </Badge>
                        )}
                        {isPresidentUser && (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-semibold border-primary/40 bg-primary/10 text-primary gap-1 py-0.5"
                          >
                            <Sparkles className="w-3 h-3" />
                            President
                          </Badge>
                        )}
                        {isVicePresidentUser && (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-semibold border-primary/40 bg-primary/10 text-primary gap-1 py-0.5"
                          >
                            <Sparkles className="w-3 h-3" />
                            Vice President
                          </Badge>
                        )}

                        <div className="flex items-center gap-1 ml-1 pl-1.5 border-l border-outline-variant/40">
                          {canManageClassEntity && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => onOpenMoveStudent(student)}
                              className="w-7 h-7 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors"
                              title="Move student to another class"
                              aria-label="Move student to another class"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                            </Button>
                          )}

                          {isDeveloper && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => onOpenAccountManagement(student)}
                              className="w-7 h-7 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors"
                              title="View &amp; highlight in Account Management"
                              aria-label="View in Account Management"
                            >
                              <UserCog className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter className="pt-3 border-t border-outline-variant/40 flex items-center justify-between sm:justify-between">
            <span className="text-xs text-on-surface-variant font-medium">
              {rosterLoading
                ? ''
                : `Showing ${filteredRoster.length} of ${rosterStudents.length} student${
                    rosterStudents.length === 1 ? '' : 's'
                  }`}
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={() => onRosterOpenChange(false)}
              className="rounded-xl text-xs h-8 px-4"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 6: MOVE STUDENT TO ANOTHER CLASS */}
      <Dialog open={isMoveOpen} onOpenChange={onMoveOpenChange}>
        <DialogContent className="max-w-xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-primary" />
              Move Student
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Reassign student to another class section. Their class enrollment and section will
              update immediately.
            </DialogDescription>
          </DialogHeader>

          {studentToMove && (
            <form onSubmit={onMoveStudentConfirm} className="space-y-4 py-2">
              <div className="p-3 rounded-xl bg-surface-container/60 border border-outline-variant/40 flex items-center gap-3">
                <UserAvatar
                  name={studentToMove.full_name}
                  avatarUrl={studentToMove.avatar_url}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-on-surface truncate">
                    {studentToMove.full_name}
                  </p>
                  <p className="text-xs font-mono text-on-surface-variant">
                    {studentToMove.roll_no || 'No roll number'}
                  </p>
                </div>
                <Badge variant="outline" className="font-mono text-xs shrink-0">
                  Current: Sec {selectedRosterClass?.section}
                </Badge>
              </div>

              <div>
                <Label className="text-xs font-semibold text-on-surface">
                  Target Class &amp; Section
                </Label>
                <Select value={targetClassId} onValueChange={setTargetClassId}>
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue placeholder="Select target class section..." />
                  </SelectTrigger>
                  <SelectContent>
                    {classesList
                      .filter((c) => c.id !== selectedRosterClass?.id)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.department} • Batch {c.batch_label} — Year {c.current_year} Sec{' '}
                          {c.section} ({c.student_count} student{c.student_count === 1 ? '' : 's'})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {classesList.filter((c) => c.id !== selectedRosterClass?.id).length === 0 && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-1.5">
                    No other classes exist yet to move this student to.
                  </p>
                )}
              </div>

              {selectedRosterClass?.class_reps?.some(
                (cr) => cr.student_id === studentToMove.id
              ) && (
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    This student is currently a Class Representative in Section{' '}
                    {selectedRosterClass.section}. Moving them will automatically relieve them of
                    this section-specific role.
                  </span>
                </div>
              )}

              <DialogFooter className="pt-3 border-t border-outline-variant/40">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onMoveOpenChange(false)}
                  className="rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={moveLoading || !targetClassId}
                  className="rounded-xl bg-primary text-on-primary"
                >
                  {moveLoading ? (
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                  ) : (
                    <ArrowRightLeft className="w-4 h-4 mr-1.5" />
                  )}
                  Confirm Move
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
