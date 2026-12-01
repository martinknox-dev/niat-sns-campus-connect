'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  GraduationCap,
  Plus,
  Search,
  Settings2,
  Trash2,
  RefreshCw,
  Loader2,
  Users,
  Shield,
  Crown,
  Award,
  Sparkles,
  ArrowUpRight,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Building2,
  ChevronRight,
  X,
  Calendar,
  ArrowRightLeft,
  UserCog,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { logClientAction } from '@/lib/auditLogger'
import { ClubManagementGridSkeleton } from '@/components/skeletons/CampusSkeletons'
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog'
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown'

export type ClassSortOption = 'batch-desc' | 'batch-asc' | 'section-asc' | 'students-desc'

const CLASS_SORT_OPTIONS: SortOption<ClassSortOption>[] = [
  { value: 'batch-desc', label: 'Batch: Latest First' },
  { value: 'batch-asc', label: 'Batch: Earliest First' },
  { value: 'section-asc', label: 'Section: A–Z' },
  { value: 'students-desc', label: 'Most Students' },
]
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { UserAvatar } from '@/components/ui/user-avatar'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { StudentSelectDropdown } from '@/components/ui/student-select-dropdown'
import { formatDateWithTime } from '@/lib/dateUtils'
import { classSchema, classRepSchema, promoteClassSchema } from '@/lib/validations'
import { toast } from 'sonner'
import type { ClassOverview, ClassRepOverview } from '@/types/database.types'

interface FacultyOption {
  id: string
  full_name: string
  roll_no: string | null
  email?: string
}

interface EnrolledStudentOption {
  id: string
  full_name: string
  roll_no: string | null
  avatar_url: string | null
  system_role?: string
}

export function ClassesManagementView() {
  const [supabase] = useState(() => createClient())
  const {
    user: currentProfile,
    authUser,
    isDeveloper,
    isFaculty,
    isPresident,
    isVicePresident,
    isClassRep,
    repClassIds,
    hasPermission,
    hasNonRepPermission,
  } = useAuth()

  // Strict Class Rep scoping: a Class Rep without campus-wide permissions operates ONLY on their own class(es)
  const hasCampusWideClassManage = isDeveloper || hasNonRepPermission('action.classes.manage')
  const isScopedClassRep = isClassRep && !hasCampusWideClassManage && !isFaculty && !isPresident && !isVicePresident

  // Permissions matrix
  const canManageClassEntity = hasCampusWideClassManage
  const canAssignCR = isDeveloper || isFaculty || isPresident || isVicePresident || hasCampusWideClassManage

  // State
  const [classesList, setClassesList] = useState<ClassOverview[]>([])
  const [facultyList, setFacultyList] = useState<FacultyOption[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'graduated'>('active')
  const [selectedBatchFilter, setSelectedBatchFilter] = useState<string>('all')
  const [sortOption, setSortOption] = useState<ClassSortOption>('batch-desc')

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isPromoteOpen, setIsPromoteOpen] = useState(false)
  const [isManageCRsOpen, setIsManageCRsOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [selectedClass, setSelectedClass] = useState<ClassOverview | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  // Add / Edit form fields
  const [formDepartment, setFormDepartment] = useState('NIAT AI & ML')
  const [formBatchLabel, setFormBatchLabel] = useState('2026–2030')
  const [formSection, setFormSection] = useState('A')
  const [formYear, setFormYear] = useState<number>(1)
  const [formSemester, setFormSemester] = useState<number>(1)
  const [formStatus, setFormStatus] = useState<'active' | 'graduated'>('active')
  const [formAdvisorId, setFormAdvisorId] = useState<string>('none')

  // Promote form fields
  const [promoteYear, setPromoteYear] = useState<number>(1)
  const [promoteSemester, setPromoteSemester] = useState<number>(1)
  const [promoteStatus, setPromoteStatus] = useState<'active' | 'graduated'>('active')

  // CR management state
  const [enrolledStudents, setEnrolledStudents] = useState<EnrolledStudentOption[]>([])
  const [studentsLoading, setStudentsLoading] = useState(false)
  const [selectedStudentId, setSelectedStudentId] = useState<string>('none')
  const [crRoleTitle, setCrRoleTitle] = useState('Class Representative')
  const [crToDelete, setCrToDelete] = useState<ClassRepOverview | null>(null)
  const [isDeleteCROpen, setIsDeleteCROpen] = useState(false)

  // Class Roster inspection dialog state
  const [isRosterOpen, setIsRosterOpen] = useState(false)
  const [selectedRosterClass, setSelectedRosterClass] = useState<ClassOverview | null>(null)
  const [rosterStudents, setRosterStudents] = useState<EnrolledStudentOption[]>([])
  const [rosterLoading, setRosterLoading] = useState(false)
  const [rosterSearch, setRosterSearch] = useState('')

  // Move Student to another class state
  const [isMoveOpen, setIsMoveOpen] = useState(false)
  const [studentToMove, setStudentToMove] = useState<EnrolledStudentOption | null>(null)
  const [targetClassId, setTargetClassId] = useState<string>('')
  const [moveLoading, setMoveLoading] = useState(false)

  // 1. Fetch Classes via aggregated RPC
  const fetchClasses = useCallback(async () => {
    setIsLoading(true)
    try {
      const { data, error } = await supabase.rpc('get_classes_overview')
      if (error) {
        throw error
      }
      setClassesList((data as any) || [])
    } catch (err: any) {
      console.error('Failed to load classes:', err)
      toast.error(err.message || 'Failed to load classes.')
    } finally {
      setIsLoading(false)
    }
  }, [supabase])

  // 2. Fetch Faculty members for Advisor assignment
  const fetchFaculty = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, roll_no')
        .eq('system_role', 'faculty')
        .order('full_name', { ascending: true })

      if (!error && data) {
        setFacultyList(data)
      }
    } catch (err) {
      console.warn('Failed to load faculty options:', err)
    }
  }, [supabase])

  useEffect(() => {
    fetchClasses()
    fetchFaculty()
  }, [fetchClasses, fetchFaculty])

  // 3. Unique Batches for Filter Dropdown
  const uniqueBatches = useMemo(() => {
    const batches = Array.from(new Set(classesList.map((c) => c.batch_label)))
    return batches.sort().reverse()
  }, [classesList])

  // 4. Filtered and Sorted Classes (strictly scoped to assigned class(es) for Class Reps)
  const filteredClasses = useMemo(() => {
    return classesList
      .filter((item) => {
        if (isScopedClassRep && !repClassIds.includes(item.id)) {
          return false
        }
        // Status filter
        if (statusFilter !== 'all' && item.status !== statusFilter) {
          return false
        }

        // Batch filter
        if (selectedBatchFilter !== 'all' && item.batch_label !== selectedBatchFilter) {
          return false
        }

        // Search query
        if (searchTerm.trim()) {
          const query = searchTerm.toLowerCase().trim()
          const matchesSection = item.section.toLowerCase().includes(query)
          const matchesBatch = item.batch_label.toLowerCase().includes(query)
          const matchesDept = item.department.toLowerCase().includes(query)
          const matchesAdvisor = (item.advisor_name || '').toLowerCase().includes(query)
          const matchesCR = item.class_reps?.some((cr) =>
            cr.student_name.toLowerCase().includes(query) || (cr.student_roll_no || '').toLowerCase().includes(query)
          )
          return matchesSection || matchesBatch || matchesDept || matchesAdvisor || matchesCR
        }

        return true
      })
      .sort((a, b) => {
        switch (sortOption) {
          case 'batch-desc':
            return b.batch_label.localeCompare(a.batch_label) || a.section.localeCompare(b.section)
          case 'batch-asc':
            return a.batch_label.localeCompare(b.batch_label) || a.section.localeCompare(b.section)
          case 'section-asc':
            return a.section.localeCompare(b.section)
          case 'students-desc':
            return (b.student_count || 0) - (a.student_count || 0)
          default:
            return 0
        }
      })
  }, [classesList, isScopedClassRep, repClassIds, statusFilter, selectedBatchFilter, searchTerm, sortOption])

  // 5. Open Add Modal
  const handleOpenAdd = () => {
    setFormDepartment('NIAT AI & ML')
    setFormBatchLabel('2026–2030')
    setFormSection('')
    setFormYear(1)
    setFormSemester(1)
    setFormStatus('active')
    setFormAdvisorId('none')
    setIsAddOpen(true)
  }

  // 6. Submit Add Class
  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canManageClassEntity) {
      toast.error('Developer or Faculty privileges required to create a class.')
      return
    }

    const validation = classSchema.safeParse({
      department: formDepartment,
      batchLabel: formBatchLabel,
      section: formSection.toUpperCase().trim(),
      currentYear: Number(formYear),
      currentSemester: Number(formSemester),
      status: formStatus,
      facultyAdvisorId: formAdvisorId === 'none' ? null : formAdvisorId,
    })

    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message || 'Invalid class details.')
      return
    }

    setActionLoading(true)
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
        .single()

      if (error) {
        if (error.code === '23505') {
          throw new Error(`A class for ${validation.data.batchLabel} Section ${validation.data.section} already exists.`)
        }
        throw error
      }

      await logClientAction(supabase, {
        actionType: 'class.create',
        category: 'system',
        description: `Created class ${validation.data.batchLabel} Sec ${validation.data.section} (${validation.data.department})`,
        metadata: { class_id: data.id, section: validation.data.section, batch: validation.data.batchLabel },
      })

      toast.success(`Class ${validation.data.batchLabel} Section ${validation.data.section} created!`)
      setIsAddOpen(false)
      await fetchClasses()
    } catch (err: any) {
      toast.error(err.message || 'Failed to create class.')
    } finally {
      setActionLoading(false)
    }
  }

  // 7. Open Edit Modal
  const handleOpenEdit = (item: ClassOverview) => {
    setSelectedClass(item)
    setFormDepartment(item.department)
    setFormBatchLabel(item.batch_label)
    setFormSection(item.section)
    setFormYear(item.current_year)
    setFormSemester(item.current_semester)
    setFormStatus(item.status as 'active' | 'graduated')
    setFormAdvisorId(item.faculty_advisor_id || 'none')
    setIsEditOpen(true)
  }

  // 8. Submit Edit Class
  const handleUpdateClass = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedClass || !canManageClassEntity) return

    const validation = classSchema.safeParse({
      department: formDepartment,
      batchLabel: formBatchLabel,
      section: formSection.toUpperCase().trim(),
      currentYear: Number(formYear),
      currentSemester: Number(formSemester),
      status: formStatus,
      facultyAdvisorId: formAdvisorId === 'none' ? null : formAdvisorId,
    })

    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message || 'Invalid class details.')
      return
    }

    setActionLoading(true)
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
        .eq('id', selectedClass.id)

      if (error) throw error

      await logClientAction(supabase, {
        actionType: 'class.update',
        category: 'system',
        description: `Updated class details for ${validation.data.batchLabel} Sec ${validation.data.section}`,
        metadata: { class_id: selectedClass.id },
      })

      toast.success(`Class updated successfully!`)
      setIsEditOpen(false)
      await fetchClasses()
    } catch (err: any) {
      toast.error(err.message || 'Failed to update class.')
    } finally {
      setActionLoading(false)
    }
  }

  // 9. Open Promote Modal
  const handleOpenPromote = (item: ClassOverview) => {
    setSelectedClass(item)
    // Preset next academic step
    const nextSem = item.current_semester + 1
    const nextYear = Math.min(4, Math.ceil(nextSem / 2))
    const isGraduating = item.current_year >= 4 && item.current_semester >= 8

    setPromoteYear(isGraduating ? item.current_year : nextYear)
    setPromoteSemester(isGraduating ? item.current_semester : nextSem)
    setPromoteStatus(isGraduating ? 'graduated' : 'active')
    setIsPromoteOpen(true)
  }

  // 10. Submit Promote Class
  const handlePromoteClass = async () => {
    if (!selectedClass || !canManageClassEntity) return

    const validation = promoteClassSchema.safeParse({
      classId: selectedClass.id,
      newYear: Number(promoteYear),
      newSemester: Number(promoteSemester),
      status: promoteStatus,
    })

    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message || 'Invalid promotion values.')
      return
    }

    setActionLoading(true)
    try {
      const { error } = await supabase.rpc('promote_class_academic_year', {
        p_class_id: selectedClass.id,
        p_new_year: validation.data.newYear,
        p_new_semester: validation.data.newSemester,
        p_status: validation.data.status,
      })

      if (error) throw error

      await logClientAction(supabase, {
        actionType: 'class.promote',
        category: 'system',
        description: `Promoted ${selectedClass.batch_label} Sec ${selectedClass.section} to Year ${validation.data.newYear} Sem ${validation.data.newSemester} (${validation.data.status})`,
        metadata: {
          class_id: selectedClass.id,
          from_year: selectedClass.current_year,
          to_year: validation.data.newYear,
          from_sem: selectedClass.current_semester,
          to_sem: validation.data.newSemester,
        },
      })

      toast.success(
        `Class promoted to Year ${validation.data.newYear} • Sem ${validation.data.newSemester}!`
      )
      setIsPromoteOpen(false)
      await fetchClasses()
    } catch (err: any) {
      toast.error(err.message || 'Failed to promote class.')
    } finally {
      setActionLoading(false)
    }
  }

  // 11. Open Manage CRs Modal
  const handleOpenManageCRs = async (item: ClassOverview) => {
    setSelectedClass(item)
    setSelectedStudentId('none')
    setCrRoleTitle('Class Representative')
    setIsManageCRsOpen(true)
    setStudentsLoading(true)

    try {
      // Fetch verified students linked to this class (including presidents / vice presidents)
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, roll_no, avatar_url, system_role')
        .eq('class_id', item.id)
        .order('roll_no', { ascending: true })

      if (error) throw error
      setEnrolledStudents(data || [])
    } catch (err: any) {
      console.warn('Failed to load class roster for CR assignment:', err)
      toast.error('Could not load class students.')
    } finally {
      setStudentsLoading(false)
    }
  }

  // 12. Assign CR
  const handleAssignCR = async () => {
    if (!selectedClass || !canAssignCR) return

    if (selectedStudentId === 'none') {
      toast.error('Please select a student from the class roster.')
      return
    }

    const validation = classRepSchema.safeParse({
      classId: selectedClass.id,
      studentId: selectedStudentId,
      roleTitle: crRoleTitle.trim() || 'Class Representative',
    })

    if (!validation.success) {
      toast.error(validation.error.issues[0]?.message || 'Invalid CR input.')
      return
    }

    setActionLoading(true)
    try {
      const { error } = await supabase.from('class_representatives').insert({
        class_id: validation.data.classId,
        student_id: validation.data.studentId,
        role_title: validation.data.roleTitle,
        assigned_by: authUser?.id || null,
      })

      if (error) {
        if (error.code === '23505') {
          throw new Error('This student is already a Class Representative for this class.')
        }
        throw error
      }

      const assignedStudent = enrolledStudents.find((s) => s.id === validation.data.studentId)
      await logClientAction(supabase, {
        actionType: 'class.assign_cr',
        category: 'system',
        description: `Designated ${assignedStudent?.full_name || 'student'} as ${validation.data.roleTitle} for ${selectedClass.batch_label} Sec ${selectedClass.section}`,
        metadata: { class_id: selectedClass.id, student_id: validation.data.studentId, role: validation.data.roleTitle },
      })

      toast.success(`${assignedStudent?.full_name} assigned as ${validation.data.roleTitle}!`)
      setSelectedStudentId('none')
      await fetchClasses()
      // Refresh current selected class reps list locally
      setSelectedClass((prev) => {
        if (!prev) return null
        const newCR: ClassRepOverview = {
          id: 'temp-' + Date.now(),
          student_id: validation.data.studentId,
          student_name: assignedStudent?.full_name || 'Student',
          student_roll_no: assignedStudent?.roll_no || null,
          role_title: validation.data.roleTitle,
        }
        return { ...prev, class_reps: [...prev.class_reps, newCR] }
      })
    } catch (err: any) {
      toast.error(err.message || 'Failed to assign Class Representative.')
    } finally {
      setActionLoading(false)
    }
  }

  // 13. Confirm Delete CR
  const handleOpenDeleteCR = (cr: ClassRepOverview) => {
    setCrToDelete(cr)
    setIsDeleteCROpen(true)
  }

  const handleDeleteCRConfirm = async () => {
    if (!selectedClass || !crToDelete || !canAssignCR) return

    setActionLoading(true)
    try {
      const { error } = await supabase
        .from('class_representatives')
        .delete()
        .eq('class_id', selectedClass.id)
        .eq('student_id', crToDelete.student_id)

      if (error) throw error

      await logClientAction(supabase, {
        actionType: 'class.remove_cr',
        category: 'system',
        description: `Removed ${crToDelete.student_name} from Class Rep role in ${selectedClass.batch_label} Sec ${selectedClass.section}`,
        metadata: { class_id: selectedClass.id, student_id: crToDelete.student_id },
      })

      toast.success(`${crToDelete.student_name} removed from CR role.`)
      setIsDeleteCROpen(false)
      setCrToDelete(null)
      await fetchClasses()
      // Refresh locally
      setSelectedClass((prev) => {
        if (!prev) return null
        return {
          ...prev,
          class_reps: prev.class_reps.filter((r) => r.student_id !== crToDelete.student_id),
        }
      })
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove Class Representative.')
    } finally {
      setActionLoading(false)
    }
  }

  // 14. Open Delete Class
  const handleOpenDeleteClass = (item: ClassOverview) => {
    if (item.student_count > 0) {
      toast.error(
        `Cannot delete this class: ${item.student_count} student${item.student_count > 1 ? 's are' : ' is'} currently enrolled. Reassign them first.`
      )
      return
    }
    setSelectedClass(item)
    setIsDeleteOpen(true)
  }

  // 15. Confirm Delete Class
  const handleDeleteClassConfirm = async () => {
    if (!selectedClass || !canManageClassEntity) return

    setActionLoading(true)
    try {
      const { error } = await supabase.from('classes').delete().eq('id', selectedClass.id)

      if (error) {
        if (error.code === '23503') {
          throw new Error('Cannot delete class while student accounts are still linked to it.')
        }
        throw error
      }

      await logClientAction(supabase, {
        actionType: 'class.delete',
        category: 'system',
        description: `Deleted class ${selectedClass.batch_label} Sec ${selectedClass.section}`,
        metadata: { class_id: selectedClass.id },
      })

      toast.success(`Class ${selectedClass.batch_label} Section ${selectedClass.section} deleted.`)
      setIsDeleteOpen(false)
      setSelectedClass(null)
      await fetchClasses()
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete class.')
    } finally {
      setActionLoading(false)
    }
  }

  // 16. Open Class Roster Inspection Dialog
  const handleOpenRoster = async (item: ClassOverview) => {
    setSelectedRosterClass(item)
    setRosterSearch('')
    setIsRosterOpen(true)
    setRosterLoading(true)

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, roll_no, avatar_url, system_role')
        .eq('class_id', item.id)
        .order('roll_no', { ascending: true })

      if (error) throw error
      setRosterStudents(data || [])
    } catch (err: any) {
      console.warn('Failed to load roster:', err)
      toast.error('Could not load enrolled students.')
    } finally {
      setRosterLoading(false)
    }
  }

  const filteredRoster = useMemo(() => {
    if (!rosterSearch.trim()) return rosterStudents
    const q = rosterSearch.toLowerCase().trim()
    return rosterStudents.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        (s.roll_no || '').toLowerCase().includes(q)
    )
  }, [rosterStudents, rosterSearch])

  // 17. Open Move Student Dialog
  const handleOpenMoveStudent = (student: EnrolledStudentOption) => {
    setStudentToMove(student)
    const otherClass = classesList.find((c) => c.id !== selectedRosterClass?.id)
    setTargetClassId(otherClass ? otherClass.id : '')
    setIsMoveOpen(true)
  }

  // 18. Submit Move Student
  const handleMoveStudentConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!studentToMove || !targetClassId || !canManageClassEntity) return

    setMoveLoading(true)
    try {
      const targetClass = classesList.find((c) => c.id === targetClassId)
      const { error } = await supabase.rpc('reassign_student_class', {
        p_student_id: studentToMove.id,
        p_target_class_id: targetClassId,
      })

      if (error) throw error

      await logClientAction(supabase, {
        actionType: 'class.reassign_student',
        category: 'system',
        description: `Reassigned student ${studentToMove.full_name} (${studentToMove.roll_no || 'no roll'}) to ${targetClass?.batch_label} Sec ${targetClass?.section}`,
        metadata: {
          student_id: studentToMove.id,
          target_class_id: targetClassId,
          previous_class_id: selectedRosterClass?.id,
        },
      })

      toast.success(
        `Moved ${studentToMove.full_name} to ${targetClass?.batch_label} Section ${targetClass?.section}!`
      )
      setIsMoveOpen(false)
      setStudentToMove(null)

      // Refresh classes overview so student counts update
      await fetchClasses()

      // Refresh current roster so the student disappears from this class
      if (selectedRosterClass) {
        const { data: updatedRoster } = await supabase
          .from('profiles')
          .select('id, full_name, roll_no, avatar_url, system_role')
          .eq('class_id', selectedRosterClass.id)
          .order('roll_no', { ascending: true })

        setRosterStudents(updatedRoster || [])
      }
    } catch (err: any) {
      console.error('Failed to move student:', err)
      toast.error(err.message || 'Failed to move student.')
    } finally {
      setMoveLoading(false)
    }
  }

  // 19. Navigate and Highlight in Account Management
  const handleOpenAccountManagement = (student: EnrolledStudentOption) => {
    window.open(`/dev/accounts#account-${student.id}`, '_blank')
  }

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold font-sans text-on-surface">
                {isScopedClassRep ? 'My Class Workspace' : 'Class Management'}
              </h2>
              <Badge variant="outline" className="font-mono text-xs border-primary/30 text-primary font-semibold">
                {isScopedClassRep ? 'Class Rep Scope' : 'Cohort Engine'}
              </Badge>
            </div>
            <p className="text-sm text-on-surface-variant font-sans mt-0.5">
              {isScopedClassRep
                ? 'View classmates, cohort status, and academic details strictly for your assigned class'
                : 'Govern multi-year student cohorts, academic year progression, faculty advisors, and class representatives'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchClasses}
            disabled={isLoading}
            className="rounded-xl border-outline-variant"
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          {canManageClassEntity && (
            <Button
              onClick={handleOpenAdd}
              size="sm"
              className="bg-primary text-on-primary hover:bg-primary/90 rounded-xl shadow-xs"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Add Class
            </Button>
          )}
        </div>
      </div>

      {/* 2. Filter & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-surface-container-lowest p-3 rounded-2xl border border-outline-variant/60">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant/60" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Class, Section, Batch, Advisor, or Class Rep..."
            className="pl-9 bg-transparent border-0 focus-visible:ring-0 text-sm"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 border-t md:border-t-0 md:border-l border-outline-variant/60 pt-2 md:pt-0 md:pl-3">
          {/* Status Segmented Pill */}
          <div className="flex items-center bg-surface-container rounded-xl p-1 text-xs font-medium">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 rounded-lg transition-colors ${
                statusFilter === 'all'
                  ? 'bg-surface-container-lowest text-on-surface font-semibold shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1 rounded-lg transition-colors ${
                statusFilter === 'active'
                  ? 'bg-surface-container-lowest text-on-surface font-semibold shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Active
            </button>
            <button
              onClick={() => setStatusFilter('graduated')}
              className={`px-3 py-1 rounded-lg transition-colors ${
                statusFilter === 'graduated'
                  ? 'bg-surface-container-lowest text-on-surface font-semibold shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Graduated
            </button>
          </div>

          {/* Batch Selector */}
          {uniqueBatches.length > 0 && (
            <Select value={selectedBatchFilter} onValueChange={setSelectedBatchFilter}>
              <SelectTrigger className="w-[140px] h-8 rounded-xl text-xs bg-surface-container border-0">
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches</SelectItem>
                {uniqueBatches.map((batch) => (
                  <SelectItem key={batch} value={batch}>
                    {batch}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {/* Sort Dropdown */}
          <SortDropdown
            options={CLASS_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
      </div>

      {/* 3. Class Cards Grid */}
      {isLoading ? (
        <ClubManagementGridSkeleton count={4} />
      ) : filteredClasses.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/60 p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-surface-container text-on-surface-variant flex items-center justify-center mx-auto mb-3">
            <GraduationCap className="w-6 h-6" />
          </div>
          <h3 className="font-semibold text-on-surface text-base">No classes found</h3>
          <p className="text-sm text-on-surface-variant mt-1 max-w-sm mx-auto">
            {searchTerm
              ? `No classes matching "${searchTerm}". Try adjusting your filters.`
              : 'No academic classes have been created yet. Click "Add Class" to establish your first cohort.'}
          </p>
          {canManageClassEntity && !searchTerm && (
            <Button onClick={handleOpenAdd} size="sm" className="mt-4 rounded-xl">
              <Plus className="w-4 h-4 mr-1.5" />
              Add First Class
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredClasses.map((item) => (
            <div
              key={item.id}
              className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between"
            >
              <div className="space-y-4">
                {/* Card Top: Class & Status */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-primary tracking-wider uppercase truncate">
                    Class: {item.department}
                  </span>
                  <Badge
                    variant="outline"
                    className={`font-mono text-[11px] font-semibold shrink-0 ${
                      item.status === 'active'
                        ? 'border-emerald-500/30 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10'
                        : 'border-slate-500/30 text-slate-600 dark:text-slate-400 bg-slate-500/10'
                    }`}
                  >
                    {item.status === 'active' ? '● Active' : 'Graduated'}
                  </Badge>
                </div>

                {/* Section & Batch Title */}
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-2xl font-bold font-sans text-on-surface tracking-tight">
                      Year {item.current_year} • Section {item.section}
                    </h3>
                    <span className="font-mono text-xs font-semibold text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-md">
                      Batch {item.batch_label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                      <Calendar className="w-3.5 h-3.5" />
                      Semester {item.current_semester}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenRoster(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface transition-all cursor-pointer border border-outline-variant/50 hover:border-primary/40 group shadow-2xs"
                      title="Click to view enrolled students in this section"
                    >
                      <Users className="w-3.5 h-3.5 text-primary group-hover:scale-110 transition-transform" />
                      <span>{item.student_count} Student{item.student_count === 1 ? '' : 's'}</span>
                    </button>
                  </div>
                </div>

                {/* Faculty Class Advisor */}
                <div className="p-3 rounded-xl bg-surface-container/60 border border-outline-variant/40">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/80 block mb-1">
                    Faculty Class Advisor
                  </span>
                  {item.advisor_name ? (
                    <div className="flex items-center gap-2.5">
                      <UserAvatar name={item.advisor_name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-on-surface truncate">{item.advisor_name}</p>
                        <p className="text-[11px] text-on-surface-variant">Academic Incharge</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-xs text-on-surface-variant">
                      <span className="italic">Not assigned yet</span>
                      {canManageClassEntity && (
                        <button
                          onClick={() => handleOpenEdit(item)}
                          className="text-primary hover:underline font-medium text-xs"
                        >
                          Assign
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Class Representatives (CRs) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/80">
                    <div className="flex items-center gap-1.5">
                      <span>Class Representatives</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-surface-container-high text-on-surface-variant font-medium">
                        {item.class_reps?.length || 0}
                      </span>
                    </div>
                    {canAssignCR && (
                      <button
                        onClick={() => handleOpenManageCRs(item)}
                        className="text-primary hover:underline lowercase font-medium text-xs normal-case"
                      >
                        + Add CR
                      </button>
                    )}
                  </div>

                  {item.class_reps && item.class_reps.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {item.class_reps.map((cr) => (
                        <div
                          key={cr.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container text-xs text-on-surface border border-outline-variant/40"
                        >
                          <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="font-medium truncate max-w-[120px]">{cr.student_name}</span>
                          <span className="text-[10px] text-on-surface-variant font-mono bg-surface-container-high px-1 rounded">
                            {cr.role_title}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-on-surface-variant/70 italic">No Class Representatives assigned.</p>
                  )}
                </div>
              </div>

              {/* Card Footer Actions */}
              <div className="mt-5 pt-3.5 border-t border-outline-variant/40 flex items-center justify-between gap-2">
                {canAssignCR ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenManageCRs(item)}
                    className="rounded-xl text-xs h-8 px-3 border-outline-variant"
                  >
                    <Crown className="w-3.5 h-3.5 mr-1 text-amber-500" />
                    CRs
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenRoster(item)}
                    className="rounded-xl text-xs h-8 px-3 border-outline-variant"
                  >
                    <Users className="w-3.5 h-3.5 mr-1 text-primary" />
                    Class Roster
                  </Button>
                )}

                <div className="flex items-center gap-1.5">
                  {canManageClassEntity && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenPromote(item)}
                        className="h-8 px-2.5 text-xs text-primary hover:bg-primary/10 rounded-xl"
                        title="Promote Semester / Year"
                      >
                        <ArrowUpRight className="w-4 h-4 mr-1" />
                        Promote
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(item)}
                        className="h-8 w-8 p-0 text-on-surface-variant hover:text-on-surface rounded-xl"
                        title="Edit Class"
                      >
                        <Settings2 className="w-4 h-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenDeleteClass(item)}
                        className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 rounded-xl"
                        title="Delete Class"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* =========================================================================
          DIALOG 1: ADD CLASS
      ========================================================================= */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-primary" />
              Create Academic Class
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Establish a new cohort section. Students will be linked to this class entity.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateClass} className="space-y-4 py-2">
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
                <Select value={String(formYear)} onValueChange={(val) => setFormYear(Number(val))}>
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue />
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
                <Select value={String(formSemester)} onValueChange={(val) => setFormSemester(Number(val))}>
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue />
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
              <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button type="submit" disabled={actionLoading} className="rounded-xl bg-primary text-on-primary">
                {actionLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
                Create Class
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* =========================================================================
          DIALOG 2: EDIT CLASS
      ========================================================================= */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-primary" />
              Edit Class Details
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Update cohort identity, faculty advisor, or lifecycle status.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpdateClass} className="space-y-4 py-2">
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
                <Label className="text-xs font-semibold text-on-surface">Semester</Label>
                <Select value={String(formSemester)} onValueChange={(val) => setFormSemester(Number(val))}>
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
                <Select value={formStatus} onValueChange={(val: any) => setFormStatus(val)}>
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
              <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button type="submit" disabled={actionLoading} className="rounded-xl bg-primary text-on-primary">
                {actionLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* =========================================================================
          DIALOG 3: PROMOTE CLASS (1-CLICK SEMESTER / YEAR)
      ========================================================================= */}
      <Dialog open={isPromoteOpen} onOpenChange={setIsPromoteOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <ArrowUpRight className="w-5 h-5 text-primary" />
              Promote Academic Progression
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Advancing this cohort automatically updates academic tags and Google Form prefillers for all{' '}
              <strong className="text-on-surface font-semibold">{selectedClass?.student_count || 0}</strong> linked students.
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

            {/* Quick 1-Click Presets */}
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!selectedClass) return
                  const nextSem = Math.min(8, selectedClass.current_semester + 1)
                  const nextYr = Math.min(4, Math.ceil(nextSem / 2))
                  setPromoteSemester(nextSem)
                  setPromoteYear(nextYr)
                  setPromoteStatus('active')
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
                  if (!selectedClass) return
                  const nextYr = Math.min(4, selectedClass.current_year + 1)
                  const nextSem = Math.min(8, nextYr * 2 - 1)
                  setPromoteYear(nextYr)
                  setPromoteSemester(nextSem)
                  setPromoteStatus('active')
                }}
                className="flex-1 rounded-xl text-xs h-9 border-outline-variant"
              >
                +1 Academic Year
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
              <div>
                <Label className="text-xs font-semibold text-on-surface">Target Year</Label>
                <Select value={String(promoteYear)} onValueChange={(val) => setPromoteYear(Number(val))}>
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
                <Select value={String(promoteSemester)} onValueChange={(val) => setPromoteSemester(Number(val))}>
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
                <Select value={promoteStatus} onValueChange={(val: any) => setPromoteStatus(val)}>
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
                  Final Semester reached. Consider switching status to <strong>Graduated</strong> to mark students as Alumni.
                </span>
              </div>
            )}
          </div>

          <DialogFooter className="pt-3 border-t border-outline-variant/40">
            <Button type="button" variant="outline" onClick={() => setIsPromoteOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handlePromoteClass}
              disabled={actionLoading}
              className="rounded-xl bg-primary text-on-primary font-medium"
            >
              {actionLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : null}
              Confirm Promotion
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =========================================================================
          DIALOG 4: MANAGE CLASS REPRESENTATIVES (MULTI-CR)
      ========================================================================= */}
      <Dialog open={isManageCRsOpen} onOpenChange={setIsManageCRsOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-500" />
              Class Representatives — {selectedClass?.batch_label} Sec {selectedClass?.section}
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Designate multiple Class Reps (e.g. Boy CR &amp; Girl CR). CRs gain access to their scoped &quot;My Class&quot; workspace.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Existing CRs List */}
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
                          <p className="text-sm font-semibold text-on-surface truncate">{cr.student_name}</p>
                          <p className="text-xs text-on-surface-variant font-mono">
                            {cr.student_roll_no || 'No Roll No'} • <span className="text-primary font-medium">{cr.role_title}</span>
                          </p>
                        </div>
                      </div>

                      {canAssignCR && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenDeleteCR(cr)}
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

            {/* Assign New CR Form */}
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
                    No verified students are enrolled in this class yet. Assign students to this class in Account Management first.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <Label className="text-xs font-medium text-on-surface mb-1 block">Select Student</Label>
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
                      onClick={handleAssignCR}
                      disabled={actionLoading || selectedStudentId === 'none'}
                      className="w-full rounded-xl bg-primary text-on-primary text-xs h-9 mt-1"
                    >
                      {actionLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
                      Confirm CR Assignment
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="pt-2 border-t border-outline-variant/40">
            <Button type="button" variant="outline" onClick={() => setIsManageCRsOpen(false)} className="rounded-xl">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =========================================================================
          CONFIRM DELETE CLASS DIALOG (REUSING ConfirmDeleteDialog)
      ========================================================================= */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleDeleteClassConfirm}
        title="Delete Academic Class"
        description={
          <span>
            Are you sure you want to permanently delete{' '}
            <strong className="text-on-surface">
              {selectedClass?.batch_label} Section {selectedClass?.section}
            </strong>
            ? This action cannot be undone. Classes with active students enrolled cannot be deleted.
          </span>
        }
        confirmLabel="Delete Class"
        isLoading={actionLoading}
      />

      {/* =========================================================================
          CONFIRM DELETE CR DIALOG (REUSING ConfirmDeleteDialog)
      ========================================================================= */}
      <ConfirmDeleteDialog
        isOpen={isDeleteCROpen}
        onClose={() => {
          setIsDeleteCROpen(false)
          setCrToDelete(null)
        }}
        onConfirm={handleDeleteCRConfirm}
        title="Remove Class Representative"
        description={
          <span>
            Are you sure you want to remove{' '}
            <strong className="text-on-surface">{crToDelete?.student_name}</strong> from their{' '}
            <strong className="text-primary">{crToDelete?.role_title}</strong> role in{' '}
            {selectedClass?.batch_label} Sec {selectedClass?.section}?
          </span>
        }
        confirmLabel="Remove CR"
        isLoading={actionLoading}
      />

      {/* =========================================================================
          DIALOG 5: CLASS ROSTER INSPECTION DIALOG
      ========================================================================= */}
      <Dialog open={isRosterOpen} onOpenChange={setIsRosterOpen}>
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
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

          {/* Search bar */}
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

          {/* Roster List */}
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
                  )
                  const isPresidentUser = student.system_role === 'president'
                  const isVicePresidentUser = student.system_role === 'vice_president'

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

                        {/* Student Actions (Icon Only) */}
                        <div className="flex items-center gap-1 ml-1 pl-1.5 border-l border-outline-variant/40">
                          {canManageClassEntity && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleOpenMoveStudent(student)}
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
                              onClick={() => handleOpenAccountManagement(student)}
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
                  )
                })}
              </div>
            )}
          </div>

          <DialogFooter className="pt-3 border-t border-outline-variant/40 flex items-center justify-between sm:justify-between">
            <span className="text-xs text-on-surface-variant font-medium">
              {rosterLoading ? '' : `Showing ${filteredRoster.length} of ${rosterStudents.length} student${rosterStudents.length === 1 ? '' : 's'}`}
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsRosterOpen(false)}
              className="rounded-xl text-xs h-8 px-4"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =========================================================================
          DIALOG 6: MOVE STUDENT TO ANOTHER CLASS
      ========================================================================= */}
      <Dialog open={isMoveOpen} onOpenChange={setIsMoveOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-primary" />
              Move Student
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Reassign student to another class section. Their class enrollment and section will update immediately.
            </DialogDescription>
          </DialogHeader>

          {studentToMove && (
            <form onSubmit={handleMoveStudentConfirm} className="space-y-4 py-2">
              {/* Selected Student Card */}
              <div className="p-3 rounded-xl bg-surface-container/60 border border-outline-variant/40 flex items-center gap-3">
                <UserAvatar name={studentToMove.full_name} avatarUrl={studentToMove.avatar_url} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-on-surface truncate">{studentToMove.full_name}</p>
                  <p className="text-xs font-mono text-on-surface-variant">{studentToMove.roll_no || 'No roll number'}</p>
                </div>
                <Badge variant="outline" className="font-mono text-xs shrink-0">
                  Current: Sec {selectedRosterClass?.section}
                </Badge>
              </div>

              {/* Target Class Selection */}
              <div>
                <Label className="text-xs font-semibold text-on-surface">Target Class &amp; Section</Label>
                <Select value={targetClassId} onValueChange={setTargetClassId}>
                  <SelectTrigger className="mt-1 rounded-xl text-sm">
                    <SelectValue placeholder="Select target class section..." />
                  </SelectTrigger>
                  <SelectContent>
                    {classesList
                      .filter((c) => c.id !== selectedRosterClass?.id)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.department} • Batch {c.batch_label} — Year {c.current_year} Sec {c.section} ({c.student_count} student{c.student_count === 1 ? '' : 's'})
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

              {selectedRosterClass?.class_reps?.some((cr) => cr.student_id === studentToMove.id) && (
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    This student is currently a Class Representative in Section {selectedRosterClass.section}. Moving them will automatically relieve them of this section-specific role.
                  </span>
                </div>
              )}

              <DialogFooter className="pt-3 border-t border-outline-variant/40">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsMoveOpen(false)}
                  className="rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={moveLoading || !targetClassId}
                  className="rounded-xl bg-primary text-on-primary"
                >
                  {moveLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <ArrowRightLeft className="w-4 h-4 mr-1.5" />}
                  Confirm Move
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
