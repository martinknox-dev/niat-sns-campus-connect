'use client';

import React from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  ChevronRight,
  GraduationCap,
  Loader2,
  Settings2,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ClassOverview, FacultyOption } from '../types';

interface ClassFormDialogsProps {
  isAddOpen: boolean;
  onAddOpenChange: (open: boolean) => void;
  isEditOpen: boolean;
  onEditOpenChange: (open: boolean) => void;
  isPromoteOpen: boolean;
  onPromoteOpenChange: (open: boolean) => void;
  selectedClass: ClassOverview | null;
  facultyList: FacultyOption[];
  actionLoading: boolean;
  formDepartment: string;
  setFormDepartment: (v: string) => void;
  formBatchLabel: string;
  setFormBatchLabel: (v: string) => void;
  formSection: string;
  setFormSection: (v: string) => void;
  formYear: number;
  setFormYear: (v: number) => void;
  formSemester: number;
  setFormSemester: (v: number) => void;
  formStatus: 'active' | 'graduated';
  setFormStatus: (v: 'active' | 'graduated') => void;
  formAdvisorId: string;
  setFormAdvisorId: (v: string) => void;
  promoteYear: number;
  setPromoteYear: (v: number) => void;
  promoteSemester: number;
  setPromoteSemester: (v: number) => void;
  promoteStatus: 'active' | 'graduated';
  setPromoteStatus: (v: 'active' | 'graduated') => void;
  onCreateClass: (e: React.FormEvent) => void;
  onUpdateClass: (e: React.FormEvent) => void;
  onPromoteClass: () => void;
}

export function ClassFormDialogs({
  isAddOpen,
  onAddOpenChange,
  isEditOpen,
  onEditOpenChange,
  isPromoteOpen,
  onPromoteOpenChange,
  selectedClass,
  facultyList,
  actionLoading,
  formDepartment,
  setFormDepartment,
  formBatchLabel,
  setFormBatchLabel,
  formSection,
  setFormSection,
  formYear,
  setFormYear,
  formSemester,
  setFormSemester,
  formStatus,
  setFormStatus,
  formAdvisorId,
  setFormAdvisorId,
  promoteYear,
  setPromoteYear,
  promoteSemester,
  setPromoteSemester,
  promoteStatus,
  setPromoteStatus,
  onCreateClass,
  onUpdateClass,
  onPromoteClass,
}: ClassFormDialogsProps) {
  return (
    <>
      {/* DIALOG 1: ADD CLASS */}
      <Dialog open={isAddOpen} onOpenChange={onAddOpenChange}>
        <DialogContent className="max-w-xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-primary" />
              Create Academic Class
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Establish a new cohort section. Students will be linked to this class entity.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={onCreateClass} className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-semibold text-on-surface">Class</Label>
              <Input
                value={formDepartment}
                onChange={(e) => setFormDepartment(e.target.value)}
                placeholder="e.g. NIAT AI & ML"
                required
                className="mt-1 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-on-surface">Batch Label</Label>
                <Input
                  value={formBatchLabel}
                  onChange={(e) => setFormBatchLabel(e.target.value)}
                  placeholder="e.g. 2026–2030"
                  required
                  className="mt-1 rounded-xl font-mono text-sm"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-on-surface">Section</Label>
                <Input
                  value={formSection}
                  onChange={(e) => setFormSection(e.target.value)}
                  placeholder="e.g. A, B, C"
                  required
                  maxLength={5}
                  className="mt-1 rounded-xl font-mono text-sm uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-on-surface">Academic Year</Label>
                <Select
                  value={formYear > 0 ? String(formYear) : undefined}
                  onValueChange={(val) => setFormYear(Number(val))}
                >
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue placeholder="Select year..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1st Year</SelectItem>
                    <SelectItem value="2">2nd Year</SelectItem>
                    <SelectItem value="3">3rd Year</SelectItem>
                    <SelectItem value="4">4th Year</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-on-surface">Semester</Label>
                <Select
                  value={formSemester > 0 ? String(formSemester) : undefined}
                  onValueChange={(val) => setFormSemester(Number(val))}
                >
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue placeholder="Select semester..." />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <SelectItem key={s} value={String(s)}>
                        Semester {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold text-on-surface">Faculty Class Advisor</Label>
              <Select value={formAdvisorId || undefined} onValueChange={setFormAdvisorId}>
                <SelectTrigger className="mt-1 rounded-xl text-sm">
                  <SelectValue placeholder="Select faculty advisor (optional)..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None / Unassigned</SelectItem>
                  {facultyList.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.full_name} {f.roll_no ? `(${f.roll_no})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-3 border-t border-outline-variant/40">
              <Button
                type="button"
                variant="outline"
                onClick={() => onAddOpenChange(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionLoading}
                className="rounded-xl bg-primary text-on-primary"
              >
                {actionLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
                Create Class
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: EDIT CLASS */}
      <Dialog open={isEditOpen} onOpenChange={onEditOpenChange}>
        <DialogContent className="max-w-xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-primary" />
              Edit Class Details
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Update cohort identity, faculty advisor, or lifecycle status.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={onUpdateClass} className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-semibold text-on-surface">Class</Label>
              <Input
                value={formDepartment}
                onChange={(e) => setFormDepartment(e.target.value)}
                required
                className="mt-1 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-on-surface">Batch Label</Label>
                <Input
                  value={formBatchLabel}
                  onChange={(e) => setFormBatchLabel(e.target.value)}
                  required
                  className="mt-1 rounded-xl font-mono text-sm"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold text-on-surface">Section</Label>
                <Input
                  value={formSection}
                  onChange={(e) => setFormSection(e.target.value)}
                  required
                  maxLength={5}
                  className="mt-1 rounded-xl font-mono text-sm uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-semibold text-on-surface">Year</Label>
                <Select value={String(formYear)} onValueChange={(val) => setFormYear(Number(val))}>
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Year 1</SelectItem>
                    <SelectItem value="2">Year 2</SelectItem>
                    <SelectItem value="3">Year 3</SelectItem>
                    <SelectItem value="4">Year 4</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-on-surface">Sem</Label>
                <Select
                  value={String(formSemester)}
                  onValueChange={(val) => setFormSemester(Number(val))}
                >
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <SelectItem key={s} value={String(s)}>
                        Sem {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-on-surface">Status</Label>
                <Select
                  value={formStatus}
                  onValueChange={(val) => setFormStatus(val as 'active' | 'graduated')}
                >
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="graduated">Graduated</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold text-on-surface">Faculty Class Advisor</Label>
              <Select value={formAdvisorId} onValueChange={setFormAdvisorId}>
                <SelectTrigger className="mt-1 rounded-xl text-sm">
                  <SelectValue placeholder="Select faculty advisor..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None / Unassigned</SelectItem>
                  {facultyList.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.full_name} {f.roll_no ? `(${f.roll_no})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-3 border-t border-outline-variant/40">
              <Button
                type="button"
                variant="outline"
                onClick={() => onEditOpenChange(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionLoading}
                className="rounded-xl bg-primary text-on-primary"
              >
                {actionLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 3: PROMOTE CLASS */}
      <Dialog open={isPromoteOpen} onOpenChange={onPromoteOpenChange}>
        <DialogContent className="max-w-xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <ArrowUpRight className="w-5 h-5 text-primary" />
              Promote Academic Progression
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Advancing this cohort automatically updates academic tags and Google Form prefillers for
              all{' '}
              <strong className="text-on-surface font-semibold">
                {selectedClass?.student_count || 0}
              </strong>{' '}
              linked students.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/40 flex items-center justify-between">
              <div>
                <p className="text-xs text-on-surface-variant">Current Academic State</p>
                <p className="text-sm font-bold text-on-surface mt-0.5">
                  Year {selectedClass?.current_year} • Semester {selectedClass?.current_semester}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-on-surface-variant/60" />
              <div>
                <p className="text-xs text-primary font-medium">New Target State</p>
                <p className="text-sm font-bold text-primary mt-0.5">
                  Year {promoteYear} • Semester {promoteSemester}
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!selectedClass) return;
                  const nextSem = Math.min(8, selectedClass.current_semester + 1);
                  const nextYr = Math.min(4, Math.ceil(nextSem / 2));
                  setPromoteSemester(nextSem);
                  setPromoteYear(nextYr);
                  setPromoteStatus('active');
                }}
                className="flex-1 rounded-xl text-xs h-9 border-outline-variant"
              >
                +1 Semester
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!selectedClass) return;
                  const nextYr = Math.min(4, selectedClass.current_year + 1);
                  const nextSem = Math.min(8, nextYr * 2 - 1);
                  setPromoteYear(nextYr);
                  setPromoteSemester(nextSem);
                  setPromoteStatus('active');
                }}
                className="flex-1 rounded-xl text-xs h-9 border-outline-variant"
              >
                +1 Academic Year
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-semibold text-on-surface">Year</Label>
                <Select
                  value={String(promoteYear)}
                  onValueChange={(val) => setPromoteYear(Number(val))}
                >
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Year 1</SelectItem>
                    <SelectItem value="2">Year 2</SelectItem>
                    <SelectItem value="3">Year 3</SelectItem>
                    <SelectItem value="4">Year 4</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-on-surface">Semester</Label>
                <Select
                  value={String(promoteSemester)}
                  onValueChange={(val) => setPromoteSemester(Number(val))}
                >
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <SelectItem key={s} value={String(s)}>
                        Sem {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-on-surface">Lifecycle</Label>
                <Select
                  value={promoteStatus}
                  onValueChange={(val) => setPromoteStatus(val as 'active' | 'graduated')}
                >
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="graduated">Graduated</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {promoteYear >= 4 && promoteSemester >= 8 && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>
                  Final Semester reached. Consider switching status to <strong>Graduated</strong> to
                  mark students as Alumni.
                </span>
              </div>
            )}
          </div>

          <DialogFooter className="pt-3 border-t border-outline-variant/40">
            <Button
              type="button"
              variant="outline"
              onClick={() => onPromoteOpenChange(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={onPromoteClass}
              disabled={actionLoading}
              className="rounded-xl bg-primary text-on-primary font-medium"
            >
              {actionLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
              Confirm Promotion
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
