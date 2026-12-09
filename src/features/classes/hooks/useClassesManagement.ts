'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { classRepSchema, classSchema, promoteClassSchema } from '@/lib/validations';
import { getErrorMessage } from '@/lib/utils';
import { extractDistinctOptions } from '@/lib/filterUtils';
import { clearCampusFilterFacetsCache } from '@/hooks/useCampusFilterFacets';
import { clearActiveSectionsCache } from '@/hooks/useActiveSections';
import { clearStudentSelectDropdownCache } from '@/components/ui/student-select-dropdown';
import { toast } from 'sonner';
import {
  parseClassReps,
  type ClassOverview,
  type ClassRepOverview,
  type ClassSortOption,
  type EnrolledStudentOption,
  type FacultyOption,
} from '../types';

export function useClassesManagement() {
  const [supabase] = useState(() => createClient());
  const {
    authUser,
    isDeveloper,
    isFaculty,
    isPresident,
    isVicePresident,
    isClassRep,
    repClassIds,
    hasNonRepPermission,
  } = useAuth();

  const hasCampusWideClassManage = isDeveloper || hasNonRepPermission('action.classes.manage');
  const isScopedClassRep =
    isClassRep && !hasCampusWideClassManage && !isFaculty && !isPresident && !isVicePresident;

  const canManageClassEntity = hasCampusWideClassManage;
  const canAssignCR = isDeveloper || isFaculty;

  const [classesList, setClassesList] = useState<ClassOverview[]>([]);
  const [facultyList, setFacultyList] = useState<FacultyOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'graduated'>('active');
  const [selectedBatchFilter, setSelectedBatchFilter] = useState<string>('all');
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>('all');
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState<string>('all');
  const [selectedSectionFilter, setSelectedSectionFilter] = useState<string>('all');
  const [sortOption, setSortOption] = useState<ClassSortOption>('batch-desc');

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPromoteOpen, setIsPromoteOpen] = useState(false);
  const [isManageCRsOpen, setIsManageCRsOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedClass, setSelectedClass] = useState<ClassOverview | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Add / Edit form fields
  const [formDepartment, setFormDepartment] = useState('');
  const [formBatchLabel, setFormBatchLabel] = useState('');
  const [formSection, setFormSection] = useState('');
  const [formYear, setFormYear] = useState<number>(0);
  const [formSemester, setFormSemester] = useState<number>(0);
  const [formStatus, setFormStatus] = useState<'active' | 'graduated'>('active');
  const [formAdvisorId, setFormAdvisorId] = useState<string>('');

  // Promote form fields
  const [promoteYear, setPromoteYear] = useState<number>(1);
  const [promoteSemester, setPromoteSemester] = useState<number>(1);
  const [promoteStatus, setPromoteStatus] = useState<'active' | 'graduated'>('active');

  // CR management state
  const [enrolledStudents, setEnrolledStudents] = useState<EnrolledStudentOption[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('none');
  const [crRoleTitle, setCrRoleTitle] = useState('Class Representative');
  const [crToDelete, setCrToDelete] = useState<ClassRepOverview | null>(null);
  const [isDeleteCROpen, setIsDeleteCROpen] = useState(false);

  // Class Roster & Move state
  const [isRosterOpen, setIsRosterOpen] = useState(false);
  const [selectedRosterClass, setSelectedRosterClass] = useState<ClassOverview | null>(null);
  const [rosterStudents, setRosterStudents] = useState<EnrolledStudentOption[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');
  const [isMoveOpen, setIsMoveOpen] = useState(false);
  const [studentToMove, setStudentToMove] = useState<EnrolledStudentOption | null>(null);
  const [targetClassId, setTargetClassId] = useState<string>('');
  const [moveLoading, setMoveLoading] = useState(false);

  const fetchClasses = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_classes_overview');
      if (error) throw error;
      setClassesList(
        (data || []).map((row) => ({
          ...row,
          class_reps: parseClassReps(row.class_reps),
        }))
      );
    } catch (err: unknown) {
      console.error('Failed to load classes:', err);
      toast.error(getErrorMessage(err, 'Failed to load classes.'));
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  const fetchFaculty = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('public_profile_directory')
        .select('id, full_name, roll_no')
        .eq('system_role', 'faculty')
        .order('full_name', { ascending: true });

      if (!error && data) {
        setFacultyList(
          data
            .filter((row): row is typeof row & { id: string; full_name: string } => Boolean(row.id && row.full_name))
            .map((row) => ({
              id: row.id,
              full_name: row.full_name,
              roll_no: row.roll_no,
            }))
        );
      }
    } catch (err) {
      console.warn('Failed to load faculty options:', err);
    }
  }, [supabase]);

  useEffect(() => {
    fetchClasses();
    fetchFaculty();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let profileTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void fetchClasses();
      }, 350);
    };

    const scheduleProfileSync = () => {
      if (profileTimer) clearTimeout(profileTimer);
      profileTimer = setTimeout(() => {
        void fetchClasses();
        void fetchFaculty();
      }, 350);
    };

    const channel = supabase
      .channel('realtime:classes_overview_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'classes' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, scheduleProfileSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'class_representatives' }, scheduleSync)
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      if (profileTimer) clearTimeout(profileTimer);
      supabase.removeChannel(channel);
    };
  }, [fetchClasses, fetchFaculty, supabase]);

  const uniqueBatches = useMemo(
    () => extractDistinctOptions(classesList.map((c) => c.batch_label)).reverse(),
    [classesList]
  );
  const uniqueYears = useMemo(
    () => extractDistinctOptions(classesList.map((c) => c.current_year), { numericSort: true }),
    [classesList]
  );
  const uniqueDepartments = useMemo(
    () => extractDistinctOptions(classesList.map((c) => c.department)),
    [classesList]
  );
  const uniqueSections = useMemo(
    () => extractDistinctOptions(classesList.map((c) => c.section), { uppercase: true }),
    [classesList]
  );
  const uniqueStatuses = useMemo(
    () => extractDistinctOptions(classesList.map((c) => c.status)),
    [classesList]
  );

  const filteredClasses = useMemo(() => {
    return classesList
      .filter((item) => {
        if (isScopedClassRep && !repClassIds.includes(item.id)) return false;
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (selectedBatchFilter !== 'all' && item.batch_label !== selectedBatchFilter) {
          return false;
        }
        if (selectedYearFilter !== 'all' && String(item.current_year) !== selectedYearFilter) {
          return false;
        }
        if (
          selectedDepartmentFilter !== 'all' &&
          item.department !== selectedDepartmentFilter
        ) {
          return false;
        }
        if (
          selectedSectionFilter !== 'all' &&
          item.section.toUpperCase() !== selectedSectionFilter.toUpperCase()
        ) {
          return false;
        }
        if (searchTerm.trim()) {
          const query = searchTerm.toLowerCase().trim();
          const matchesSection = item.section.toLowerCase().includes(query);
          const matchesBatch = item.batch_label.toLowerCase().includes(query);
          const matchesDept = item.department.toLowerCase().includes(query);
          const matchesAdvisor = (item.advisor_name || '').toLowerCase().includes(query);
          const matchesCR = item.class_reps?.some(
            (cr) =>
              cr.student_name.toLowerCase().includes(query) ||
              (cr.student_roll_no || '').toLowerCase().includes(query)
          );
          return matchesSection || matchesBatch || matchesDept || matchesAdvisor || matchesCR;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortOption) {
          case 'batch-desc':
            return b.batch_label.localeCompare(a.batch_label) || a.section.localeCompare(b.section);
          case 'batch-asc':
            return a.batch_label.localeCompare(b.batch_label) || a.section.localeCompare(b.section);
          case 'section-asc':
            return a.section.localeCompare(b.section);
          case 'students-desc':
            return (b.student_count || 0) - (a.student_count || 0);
          default:
            return 0;
        }
      });
  }, [
    classesList,
    isScopedClassRep,
    repClassIds,
    statusFilter,
    selectedBatchFilter,
    selectedYearFilter,
    selectedDepartmentFilter,
    selectedSectionFilter,
    searchTerm,
    sortOption,
  ]);

  const handleOpenAdd = () => {
    setFormDepartment('');
    setFormBatchLabel('');
    setFormSection('');
    setFormYear(0);
    setFormSemester(0);
    setFormStatus('active');
    setFormAdvisorId('');
    setIsAddOpen(true);
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageClassEntity) {
      toast.error('Developer or Faculty privileges required to create a class.');
      return;
    }

    const validation = classSchema.safeParse({
      department: formDepartment,
      batchLabel: formBatchLabel,
      section: formSection.toUpperCase().trim(),
      currentYear: Number(formYear),
      currentSemester: Number(formSemester),
      status: formStatus,
      facultyAdvisorId: formAdvisorId === 'none' ? null : formAdvisorId,
    });

    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message || 'Invalid class details.');
      return;
    }

    setActionLoading(true);
    try {
      const { data, error } = await supabase
        .from('classes')
        .insert({
          department: validation.data.department,
          batch_label: validation.data.batchLabel,
          section: validation.data.section,
          current_year: validation.data.currentYear,
          current_semester: validation.data.currentSemester,
          status: validation.data.status,
          faculty_advisor_id: validation.data.facultyAdvisorId || null,
        })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new Error(
            `A class for ${validation.data.batchLabel} Section ${validation.data.section} already exists.`
          );
        }
        throw error;
      }

      await logClientAction(supabase, {
        actionType: 'class.create',
        category: 'system',
        description: `Created class ${validation.data.batchLabel} Sec ${validation.data.section} (${validation.data.department})`,
        metadata: {
          class_id: data.id,
          section: validation.data.section,
          batch: validation.data.batchLabel,
        },
      });

      toast.success(`Class ${validation.data.batchLabel} Section ${validation.data.section} created!`);
      clearCampusFilterFacetsCache();
      clearActiveSectionsCache();
      clearStudentSelectDropdownCache();
      setIsAddOpen(false);
      await fetchClasses();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to create class.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenEdit = (item: ClassOverview) => {
    setSelectedClass(item);
    setFormDepartment(item.department);
    setFormBatchLabel(item.batch_label);
    setFormSection(item.section);
    setFormYear(item.current_year);
    setFormSemester(item.current_semester);
    setFormStatus(item.status as 'active' | 'graduated');
    setFormAdvisorId(item.faculty_advisor_id || 'none');
    setIsEditOpen(true);
  };

  const handleUpdateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass || !canManageClassEntity) return;

    const validation = classSchema.safeParse({
      department: formDepartment,
      batchLabel: formBatchLabel,
      section: formSection.toUpperCase().trim(),
      currentYear: Number(formYear),
      currentSemester: Number(formSemester),
      status: formStatus,
      facultyAdvisorId: formAdvisorId === 'none' ? null : formAdvisorId,
    });

    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message || 'Invalid class details.');
      return;
    }

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('classes')
        .update({
          department: validation.data.department,
          batch_label: validation.data.batchLabel,
          section: validation.data.section,
          current_year: validation.data.currentYear,
          current_semester: validation.data.currentSemester,
          status: validation.data.status,
          faculty_advisor_id: validation.data.facultyAdvisorId || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedClass.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'class.update',
        category: 'system',
        description: `Updated class details for ${validation.data.batchLabel} Sec ${validation.data.section}`,
        metadata: { class_id: selectedClass.id },
      });

      toast.success('Class updated successfully!');
      clearCampusFilterFacetsCache();
      clearActiveSectionsCache();
      clearStudentSelectDropdownCache();
      setIsEditOpen(false);
      await fetchClasses();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update class.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenPromote = (item: ClassOverview) => {
    setSelectedClass(item);
    const nextSem = item.current_semester + 1;
    const nextYear = Math.min(4, Math.ceil(nextSem / 2));
    const isGraduating = item.current_year >= 4 && item.current_semester >= 8;

    setPromoteYear(isGraduating ? item.current_year : nextYear);
    setPromoteSemester(isGraduating ? item.current_semester : nextSem);
    setPromoteStatus(isGraduating ? 'graduated' : 'active');
    setIsPromoteOpen(true);
  };

  const handlePromoteClass = async () => {
    if (!selectedClass || !canManageClassEntity) return;

    const validation = promoteClassSchema.safeParse({
      classId: selectedClass.id,
      newYear: Number(promoteYear),
      newSemester: Number(promoteSemester),
      status: promoteStatus,
    });

    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message || 'Invalid promotion values.');
      return;
    }

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('classes')
        .update({
          current_year: validation.data.newYear,
          current_semester: validation.data.newSemester,
          status: validation.data.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedClass.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'class.promote',
        category: 'system',
        description: `Promoted ${selectedClass.batch_label} Sec ${selectedClass.section} to Year ${validation.data.newYear} • Sem ${validation.data.newSemester}`,
        metadata: {
          class_id: selectedClass.id,
          year: validation.data.newYear,
          semester: validation.data.newSemester,
        },
      });

      toast.success(
        `Class promoted to Year ${validation.data.newYear} • Sem ${validation.data.newSemester}!`
      );
      clearCampusFilterFacetsCache();
      clearActiveSectionsCache();
      clearStudentSelectDropdownCache();
      setIsPromoteOpen(false);
      await fetchClasses();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to promote class.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenManageCRs = async (item: ClassOverview) => {
    setSelectedClass(item);
    setSelectedStudentId('none');
    setCrRoleTitle('Class Representative');
    setIsManageCRsOpen(true);
    setStudentsLoading(true);

    try {
      const { data, error } = await supabase
        .from('public_profile_directory')
        .select('id, full_name, roll_no, avatar_url, system_role')
        .eq('class_id', item.id)
        .order('roll_no', { ascending: true });

      if (error) throw error;
      setEnrolledStudents(
        (data || [])
          .filter((row): row is typeof row & { id: string; full_name: string } => Boolean(row.id && row.full_name))
          .map((row) => ({
            id: row.id,
            full_name: row.full_name,
            roll_no: row.roll_no,
            avatar_url: row.avatar_url,
            system_role: row.system_role ?? undefined,
          }))
      );
    } catch (err: unknown) {
      console.warn('Failed to load class roster for CR assignment:', err);
      toast.error('Could not load class students.');
    } finally {
      setStudentsLoading(false);
    }
  };

  const handleAssignCR = async () => {
    if (!selectedClass || !canAssignCR) return;

    if (selectedStudentId === 'none') {
      toast.error('Please select a student from the class roster.');
      return;
    }

    const validation = classRepSchema.safeParse({
      classId: selectedClass.id,
      studentId: selectedStudentId,
      roleTitle: crRoleTitle.trim() || 'Class Representative',
    });

    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message || 'Invalid CR input.');
      return;
    }

    setActionLoading(true);
    try {
      const { error } = await supabase.from('class_representatives').insert({
        class_id: validation.data.classId,
        student_id: validation.data.studentId,
        role_title: validation.data.roleTitle,
        assigned_by: authUser?.id || null,
      });

      if (error) {
        if (error.code === '23505') {
          throw new Error('This student is already a Class Representative for this class.');
        }
        throw error;
      }

      const assignedStudent = enrolledStudents.find((s) => s.id === validation.data.studentId);
      await logClientAction(supabase, {
        actionType: 'class.assign_cr',
        category: 'system',
        description: `Designated ${assignedStudent?.full_name || 'student'} as ${
          validation.data.roleTitle
        } for ${selectedClass.batch_label} Sec ${selectedClass.section}`,
        metadata: {
          class_id: selectedClass.id,
          student_id: validation.data.studentId,
          role: validation.data.roleTitle,
        },
      });

      toast.success(`${assignedStudent?.full_name} assigned as ${validation.data.roleTitle}!`);
      setSelectedStudentId('none');
      clearCampusFilterFacetsCache();
      clearActiveSectionsCache();
      clearStudentSelectDropdownCache();
      await fetchClasses();
      setSelectedClass((prev) => {
        if (!prev) return null;
        const newCR: ClassRepOverview = {
          id: 'temp-' + Date.now(),
          student_id: validation.data.studentId,
          student_name: assignedStudent?.full_name || 'Student',
          student_roll_no: assignedStudent?.roll_no || null,
          role_title: validation.data.roleTitle,
        };
        return { ...prev, class_reps: [...prev.class_reps, newCR] };
      });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to assign Class Representative.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenDeleteCR = (cr: ClassRepOverview) => {
    setCrToDelete(cr);
    setIsDeleteCROpen(true);
  };

  const handleDeleteCRConfirm = async () => {
    if (!selectedClass || !crToDelete || !canAssignCR) return;

    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('class_representatives')
        .delete()
        .eq('class_id', selectedClass.id)
        .eq('student_id', crToDelete.student_id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'class.remove_cr',
        category: 'system',
        description: `Removed ${crToDelete.student_name} from ${crToDelete.role_title} in ${selectedClass.batch_label} Sec ${selectedClass.section}`,
        metadata: { class_id: selectedClass.id, student_id: crToDelete.student_id },
      });

      toast.success(`Removed ${crToDelete.student_name} from Class Representative role.`);
      setIsDeleteCROpen(false);
      setCrToDelete(null);
      clearCampusFilterFacetsCache();
      clearActiveSectionsCache();
      clearStudentSelectDropdownCache();
      await fetchClasses();
      setSelectedClass((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          class_reps: prev.class_reps.filter((r) => r.student_id !== crToDelete.student_id),
        };
      });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to remove Class Representative.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenDeleteClass = (item: ClassOverview) => {
    if (item.student_count > 0) {
      toast.error(
        `Cannot delete this class: ${item.student_count} student${
          item.student_count > 1 ? 's are' : ' is'
        } currently enrolled. Reassign them first.`
      );
      return;
    }
    setSelectedClass(item);
    setIsDeleteOpen(true);
  };

  const handleDeleteClassConfirm = async () => {
    if (!selectedClass || !canManageClassEntity) return;

    setActionLoading(true);
    try {
      const { error } = await supabase.from('classes').delete().eq('id', selectedClass.id);

      if (error) {
        if (error.code === '23503') {
          throw new Error('Cannot delete class while student accounts are still linked to it.');
        }
        throw error;
      }

      await logClientAction(supabase, {
        actionType: 'class.delete',
        category: 'system',
        description: `Deleted class ${selectedClass.batch_label} Sec ${selectedClass.section}`,
        metadata: { class_id: selectedClass.id },
      });

      toast.success(`Class ${selectedClass.batch_label} Section ${selectedClass.section} deleted.`);
      clearCampusFilterFacetsCache();
      clearActiveSectionsCache();
      clearStudentSelectDropdownCache();
      setIsDeleteOpen(false);
      setSelectedClass(null);
      await fetchClasses();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete class.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenRoster = async (item: ClassOverview) => {
    setSelectedRosterClass(item);
    setRosterSearch('');
    setIsRosterOpen(true);
    setRosterLoading(true);

    try {
      const { data, error } = await supabase
        .from('public_profile_directory')
        .select('id, full_name, roll_no, avatar_url, system_role')
        .eq('class_id', item.id)
        .order('roll_no', { ascending: true });

      if (error) throw error;
      setRosterStudents(
        (data || [])
          .filter((row): row is typeof row & { id: string; full_name: string } => Boolean(row.id && row.full_name))
          .map((row) => ({
            id: row.id,
            full_name: row.full_name,
            roll_no: row.roll_no,
            avatar_url: row.avatar_url,
            system_role: row.system_role ?? undefined,
          }))
      );
    } catch (err: unknown) {
      console.warn('Failed to load roster:', err);
      toast.error('Could not load enrolled students.');
    } finally {
      setRosterLoading(false);
    }
  };

  const filteredRoster = useMemo(() => {
    if (!rosterSearch.trim()) return rosterStudents;
    const q = rosterSearch.toLowerCase().trim();
    return rosterStudents.filter(
      (s) => s.full_name.toLowerCase().includes(q) || (s.roll_no || '').toLowerCase().includes(q)
    );
  }, [rosterStudents, rosterSearch]);

  const handleOpenMoveStudent = (student: EnrolledStudentOption) => {
    setStudentToMove(student);
    const otherClass = classesList.find((c) => c.id !== selectedRosterClass?.id);
    setTargetClassId(otherClass ? otherClass.id : '');
    setIsMoveOpen(true);
  };

  const handleMoveStudentConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentToMove || !targetClassId || !canManageClassEntity) return;

    setMoveLoading(true);
    try {
      const targetClass = classesList.find((c) => c.id === targetClassId);
      const { error } = await supabase.rpc('reassign_student_class', {
        p_student_id: studentToMove.id,
        p_target_class_id: targetClassId,
      });

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'class.move_student',
        category: 'system',
        description: `Moved student ${studentToMove.full_name} to ${
          targetClass ? `${targetClass.batch_label} Sec ${targetClass.section}` : targetClassId
        }`,
        metadata: {
          student_id: studentToMove.id,
          from_class_id: selectedRosterClass?.id,
          to_class_id: targetClassId,
        },
      });

      toast.success(
        `${studentToMove.full_name} moved to ${
          targetClass ? `${targetClass.batch_label} Section ${targetClass.section}` : 'target class'
        }.`
      );
      setIsMoveOpen(false);
      setStudentToMove(null);

      clearCampusFilterFacetsCache();
      clearActiveSectionsCache();
      clearStudentSelectDropdownCache();
      await fetchClasses();

      if (selectedRosterClass) {
        const { data: updatedRoster } = await supabase
          .from('public_profile_directory')
          .select('id, full_name, roll_no, avatar_url, system_role')
          .eq('class_id', selectedRosterClass.id)
          .order('roll_no', { ascending: true });

        setRosterStudents(
          (updatedRoster || [])
            .filter((row): row is typeof row & { id: string; full_name: string } => Boolean(row.id && row.full_name))
            .map((row) => ({
              id: row.id,
              full_name: row.full_name,
              roll_no: row.roll_no,
              avatar_url: row.avatar_url,
              system_role: row.system_role ?? undefined,
            }))
        );
      }
    } catch (err: unknown) {
      console.error('Failed to move student:', err);
      toast.error(getErrorMessage(err, 'Failed to move student.'));
    } finally {
      setMoveLoading(false);
    }
  };

  const handleOpenAccountManagement = (student: EnrolledStudentOption) => {
    window.open(`/dev/accounts#account-${student.id}`, '_blank');
  };

  const liveSelectedClass = useMemo(
    () =>
      selectedClass
        ? classesList.find((c) => c.id === selectedClass.id) || selectedClass
        : null,
    [classesList, selectedClass]
  );

  const liveSelectedRosterClass = useMemo(
    () =>
      selectedRosterClass
        ? classesList.find((c) => c.id === selectedRosterClass.id) || selectedRosterClass
        : null,
    [classesList, selectedRosterClass]
  );

  return {
    isDeveloper,
    isScopedClassRep,
    canManageClassEntity,
    canAssignCR,
    classesList,
    facultyList,
    isLoading,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    selectedBatchFilter,
    setSelectedBatchFilter,
    selectedYearFilter,
    setSelectedYearFilter,
    selectedDepartmentFilter,
    setSelectedDepartmentFilter,
    selectedSectionFilter,
    setSelectedSectionFilter,
    sortOption,
    setSortOption,
    uniqueBatches,
    uniqueYears,
    uniqueDepartments,
    uniqueSections,
    uniqueStatuses,
    filteredClasses,
    fetchClasses,
    isAddOpen,
    setIsAddOpen,
    isEditOpen,
    setIsEditOpen,
    isPromoteOpen,
    setIsPromoteOpen,
    isManageCRsOpen,
    setIsManageCRsOpen,
    isDeleteOpen,
    setIsDeleteOpen,
    selectedClass: liveSelectedClass,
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
    enrolledStudents,
    studentsLoading,
    selectedStudentId,
    setSelectedStudentId,
    crRoleTitle,
    setCrRoleTitle,
    crToDelete,
    setCrToDelete,
    isDeleteCROpen,
    setIsDeleteCROpen,
    isRosterOpen,
    setIsRosterOpen,
    selectedRosterClass: liveSelectedRosterClass,
    rosterStudents,
    rosterLoading,
    rosterSearch,
    setRosterSearch,
    filteredRoster,
    isMoveOpen,
    setIsMoveOpen,
    studentToMove,
    targetClassId,
    setTargetClassId,
    moveLoading,
    handleOpenAdd,
    handleCreateClass,
    handleOpenEdit,
    handleUpdateClass,
    handleOpenPromote,
    handlePromoteClass,
    handleOpenManageCRs,
    handleAssignCR,
    handleOpenDeleteCR,
    handleDeleteCRConfirm,
    handleOpenDeleteClass,
    handleDeleteClassConfirm,
    handleOpenRoster,
    handleOpenMoveStudent,
    handleMoveStudentConfirm,
    handleOpenAccountManagement,
  };
}
