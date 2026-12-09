'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Users,
  UserPlus,
  Search,
  Settings2,
  Trash2,
  Shield,
  GraduationCap,
  Terminal,
  Loader2,
  KeyRound,
  RefreshCw,
  Crown,
  Award,
  Building2,
  Mail,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Pencil,
} from 'lucide-react'
import { UserAvatar } from '@/components/ui/user-avatar'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { ROLE_METADATA } from '@/lib/permissions'
import { cn, getErrorMessage, isValidUuid } from '@/lib/utils'
import { revealAccountSecretAction, storeAccountSecretAction } from '@/app/actions/auth'
import { AccountTableSkeleton } from '@/components/skeletons/CampusSkeletons'
import { AccountFilterDialog, AccountFilterState, INITIAL_ACCOUNT_FILTERS } from './AccountFilterDialog'
import { BulkAccountsDialog } from './BulkAccountsDialog'
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown'
import { SupabaseFileDropzone } from '@/components/ui/supabase-file-dropzone'
import { AvatarCropDialog } from '@/components/modals/AvatarCropDialog'
import { Checkbox } from '@/components/ui/checkbox'

export type AccountSortOption = 'name-asc' | 'name-desc' | 'niat-asc' | 'roll-asc' | 'newest' | 'oldest'

const ACCOUNT_SORT_OPTIONS: SortOption<AccountSortOption>[] = [
  { value: 'name-asc', label: 'Name: A–Z' },
  { value: 'name-desc', label: 'Name: Z–A' },
  { value: 'niat-asc', label: 'NIAT ID: Ascending' },
  { value: 'roll-asc', label: 'Roll / Reg No: Ascending' },
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
]
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatDateWithTime } from '@/lib/dateUtils'
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog'
import { accountCreateSchema, accountUpdateSchema } from '@/lib/validations'
import { PageHeaderCard } from '@/components/shared/PageHeaderCard'
import { EmptyState } from '@/components/shared/EmptyState'
import { FormErrorAlert } from '@/components/shared/FormErrorAlert'
import { useHashHighlight } from '@/hooks/useHashHighlight'
import { RoleBadge } from '@/components/shared/RoleBadge'
import {
  clearCampusFilterFacetsCache,
  formatClassLabel,
  useCampusFilterFacets,
} from '@/hooks/useCampusFilterFacets'
import { clearActiveSectionsCache } from '@/hooks/useActiveSections'
import { clearStudentSelectDropdownCache } from '@/components/ui/student-select-dropdown'
import { clearClubsMemoryCache } from '@/components/views/ClubsDirectoryView'
import { SectionBadge } from '@/components/shared/SectionBadge'
import { toast } from 'sonner'
import type { SystemRole } from '@/types/database.types'

export interface ManagedAccount {
  id: string
  full_name: string
  email: string | null
  roll_no: string | null
  niat_id: string | null
  section: string | null
  class_id?: string | null
  system_role: SystemRole
  avatar_url: string | null
  created_at: string
  club_id?: string | null
  club_name?: string | null
  club_role?: string | null
}

interface ClubOption {
  id: string
  name: string
  slug: string
}

export function AccountManagementView() {
  const [supabase] = useState(() => createClient())
  const { classes: activeClasses, classById, sections: activeSections, refreshClasses } =
    useCampusFilterFacets()
  const {
    user: currentProfile,
    authUser,
    isDeveloper,
    hasPermission,
    callerMinPriority,
    refreshProfile,
  } = useAuth()
  const canManageAccounts = isDeveloper || hasPermission('action.accounts.manage')

  const canModifyTargetRole = useCallback(
    (targetRole: SystemRole): boolean => {
      if (isDeveloper) return true
      if (!canManageAccounts) return false
      if (targetRole === 'developer') return false
      const targetPriority = ROLE_METADATA[targetRole]?.priority ?? 999
      return targetPriority > callerMinPriority
    },
    [isDeveloper, canManageAccounts, callerMinPriority]
  )

  const assignableRoles = useMemo(
    () =>
      (
        [
          { value: 'student', label: 'Student' },
          { value: 'vice_president', label: 'Vice President' },
          { value: 'president', label: 'President' },
          { value: 'faculty', label: 'Faculty' },
          { value: 'developer', label: 'Developer' },
        ] as { value: SystemRole; label: string }[]
      ).filter((item) => canModifyTargetRole(item.value)),
    [canModifyTargetRole]
  )

  const [accounts, setAccounts] = useState<ManagedAccount[]>([])
  const [clubsList, setClubsList] = useState<ClubOption[]>([])
  const [customRolesByUser, setCustomRolesByUser] = useState<Record<string, string[]>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortOption, setSortOption] = useState<AccountSortOption>('name-asc')

  const [isFilterDialogOpen, setIsFilterDialogOpen] = useState(false)
  const [filterMatrix, setFilterMatrix] = useState<AccountFilterState>(INITIAL_ACCOUNT_FILTERS)

  const activeFilterCount = useMemo(() => {
    return (
      Number(filterMatrix.roles.length > 0) +
      Number(filterMatrix.club !== 'all') +
      Number(filterMatrix.sections.length > 0) +
      Number(filterMatrix.years.length > 0) +
      Number(filterMatrix.batches.length > 0) +
      Number(filterMatrix.departments.length > 0) +
      Number(filterMatrix.avatarStatus !== 'all')
    )
  }, [filterMatrix])

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState<ManagedAccount | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkDialogState, setBulkDialogState] = useState<{ open: boolean; mode: 'create' | 'edit' }>({
    open: false,
    mode: 'create',
  })

  // Form states
  const [actionLoading, setActionLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Create Form fields (no prefilled defaults)
  const [formRole, setFormRole] = useState<SystemRole | ''>('')
  const [formName, setFormName] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formPassword, setFormPassword] = useState('')
  const [formRollNo, setFormRollNo] = useState('')
  const [formNiatId, setFormNiatId] = useState('')
  const [formClassId, setFormClassId] = useState<string>('')
  const [formSection, setFormSection] = useState<string>('')
  const [formClubId, setFormClubId] = useState<string>('')
  const [formAvatarUrl, setFormAvatarUrl] = useState('')

  // Password visibility states
  const [showCreatePassword, setShowCreatePassword] = useState(false)
  const [showEditPassword, setShowEditPassword] = useState(false)
  const [editPasswordDirty, setEditPasswordDirty] = useState(false)
  const [editStoredSecret, setEditStoredSecret] = useState<string | null>(null)

  // Edit Form fields
  const [editRole, setEditRole] = useState<SystemRole>('student')
  const [editName, setEditName] = useState('')
  const [editRollNo, setEditRollNo] = useState('')
  const [editNiatId, setEditNiatId] = useState('')
  const [editClassId, setEditClassId] = useState<string>('')
  const [editSection, setEditSection] = useState<string>('A')
  const [editNewEmail, setEditNewEmail] = useState('')
  const [editNewPassword, setEditNewPassword] = useState('')
  const [editClubId, setEditClubId] = useState<string>('')
  const [editAvatarUrl, setEditAvatarUrl] = useState('')
  const [cropState, setCropState] = useState<{
    file: File
    onDone: (cropped: File) => Promise<void>
  } | null>(null)

  const fetchAccounts = useCallback(async () => {
    try {
      setIsLoading(true)
      setErrorMessage(null)
      const { data, error } = await supabase.rpc('admin_get_accounts')
      if (error) {
        console.error('Error fetching accounts:', error)
        setErrorMessage(error.message)
      } else if (data) {
        setAccounts(data as ManagedAccount[])
      }

      // Fetch clubs list and user custom role labels in parallel
      const [{ data: clubsData }, { data: customRoleAssignments }] = await Promise.all([
        supabase.from('clubs').select('id, name, slug').order('name', { ascending: true }),
        supabase.from('user_custom_roles').select('user_id, custom_roles(name)'),
      ])

      if (clubsData) {
        setClubsList(clubsData)
      }

      if (customRoleAssignments) {
        const nextCustomMap: Record<string, string[]> = {}
        customRoleAssignments.forEach((row) => {
          const userId = (row as { user_id?: string | null }).user_id
          const rel = (row as { custom_roles?: { name?: string | null } | Array<{ name?: string | null }> | null }).custom_roles
          const roleName = Array.isArray(rel) ? rel[0]?.name : rel?.name
          if (userId && roleName) {
            if (!nextCustomMap[userId]) nextCustomMap[userId] = []
            if (!nextCustomMap[userId].includes(roleName)) {
              nextCustomMap[userId].push(roleName)
            }
          }
        })
        setCustomRolesByUser(nextCustomMap)
      }
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Failed to load accounts'))
    } finally {
      setIsLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    fetchAccounts()

    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        void fetchAccounts()
      }, 350)
    }

    const scheduleClassSync = () => {
      clearCampusFilterFacetsCache()
      clearActiveSectionsCache()
      void refreshClasses()
      scheduleSync()
    }

    const channel = supabase
      .channel('realtime:accounts_club_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, scheduleSync)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clubs' }, scheduleSync)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_memberships' },
        scheduleSync
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_custom_roles' },
        scheduleSync
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'custom_roles' },
        scheduleSync
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'classes' }, scheduleClassSync)
      .subscribe()

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      supabase.removeChannel(channel)
    }
  }, [fetchAccounts, refreshClasses, supabase])

  useHashHighlight({
    prefix: '#account-',
    enabled: accounts.length > 0,
    delayMs: 300,
    onBeforeHighlight: () => {
      if (searchTerm) setSearchTerm('')
    },
    deps: [accounts.length, searchTerm],
  })

  // Filter accounts
  const filteredAccounts = useMemo(() => {
    return accounts.filter((acc) => {
      // Role filter from filterMatrix
      if (filterMatrix.roles.length > 0 && !filterMatrix.roles.includes(acc.system_role)) {
        return false
      }

      // Club filter
      if (filterMatrix.club !== 'all') {
        if (filterMatrix.club === 'none') {
          if (acc.club_name) return false
        } else if (acc.club_name !== filterMatrix.club) {
          return false
        }
      }

      // Section filter
      if (filterMatrix.sections.length > 0) {
        const matchSection = filterMatrix.sections.some((sec) => {
          if (sec === 'none') return !acc.section
          return (acc.section || '').toUpperCase() === sec.toUpperCase()
        })
        if (!matchSection) return false
      }

      // Academic Year / Batch / Department filters
      const classFacet = acc.class_id ? classById.get(acc.class_id) : undefined
      if (filterMatrix.years.length > 0) {
        if (!classFacet || !filterMatrix.years.includes(String(classFacet.current_year))) {
          return false
        }
      }
      if (filterMatrix.batches.length > 0) {
        if (!classFacet || !filterMatrix.batches.includes(classFacet.batch_label)) {
          return false
        }
      }
      if (filterMatrix.departments.length > 0) {
        if (!classFacet || !filterMatrix.departments.includes(classFacet.department)) {
          return false
        }
      }

      // Avatar filter
      if (filterMatrix.avatarStatus !== 'all') {
        if (filterMatrix.avatarStatus === 'has_avatar' && !acc.avatar_url) return false
        if (filterMatrix.avatarStatus === 'no_avatar' && acc.avatar_url) return false
      }

      const query = searchTerm.toLowerCase().trim()
      const matchesSearch =
        !query ||
        acc.full_name?.toLowerCase().includes(query) ||
        acc.email?.toLowerCase().includes(query) ||
        acc.niat_id?.toLowerCase().includes(query) ||
        acc.roll_no?.toLowerCase().includes(query) ||
        acc.club_name?.toLowerCase().includes(query)

      return matchesSearch
    })
    .sort((a, b) => {
      switch (sortOption) {
        case 'name-asc':
          return (a.full_name || '').localeCompare(b.full_name || '')
        case 'name-desc':
          return (b.full_name || '').localeCompare(a.full_name || '')
        case 'niat-asc':
          return (a.niat_id || '').localeCompare(b.niat_id || '')
        case 'roll-asc':
          return (a.roll_no || '').localeCompare(b.roll_no || '')
        case 'newest': {
          const timeA = new Date(a.created_at).getTime()
          const timeB = new Date(b.created_at).getTime()
          return timeB - timeA
        }
        case 'oldest': {
          const timeA = new Date(a.created_at).getTime()
          const timeB = new Date(b.created_at).getTime()
          return timeA - timeB
        }
        default:
          return 0
      }
    })
  }, [accounts, searchTerm, filterMatrix, sortOption, classById])

  const handleOpenCreate = () => {
    void refreshClasses()
    setFormRole('')
    setFormName('')
    setFormEmail('')
    setFormPassword('')
    setFormRollNo('')
    setFormNiatId('')
    setFormClassId('')
    setFormSection('')
    setFormClubId('')
    setFormAvatarUrl('')
    setShowCreatePassword(false)
    setErrorMessage(null)
    setIsCreateOpen(true)
  }

  const resolveClassSelection = (
    selectedValue: string
  ): { classId: string; section: string } => {
    if (!selectedValue || selectedValue === 'none') {
      return { classId: '', section: 'none' }
    }
    if (selectedValue.startsWith('sec:')) {
      return { classId: '', section: selectedValue.slice(4) }
    }
    const matched = classById.get(selectedValue)
    if (matched) {
      return { classId: matched.id, section: matched.section }
    }
    return { classId: '', section: selectedValue }
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!formRole) {
      const msg = 'Please select an access role.'
      setErrorMessage(msg)
      toast.error(msg)
      return
    }

    const parseResult = accountCreateSchema.safeParse({
      fullName: formName,
      email: formEmail,
      password: formPassword,
      systemRole: formRole,
      rollNo: formRollNo,
      niatId: formNiatId,
      section: formSection,
      clubId: formClubId,
      avatarUrl: formAvatarUrl,
    })

    if (!parseResult.success) {
      const msg = parseResult.error.issues[0].message
      setErrorMessage(msg)
      toast.error(msg)
      return
    }

    if (
      (formRole === 'student' || formRole === 'president' || formRole === 'vice_president') &&
      (!formSection || formSection === 'none')
    ) {
      setErrorMessage('Class / Section is mandatory for students and club leaders.')
      toast.error('Class / Section is mandatory for students and club leaders.')
      return
    }

    setActionLoading(true)
    try {
      const { data: createdUserId, error } = await supabase.rpc('admin_create_account', {
        p_email: formEmail.trim(),
        p_password: formPassword,
        p_full_name: formName.trim(),
        p_roll_no: formRollNo.trim(),
        p_niat_id: formNiatId.trim(),
        p_section: formSection === 'none' ? '' : formSection,
        p_system_role: formRole,
        p_club_id: formClubId || undefined,
        p_avatar_url: formAvatarUrl.trim() || undefined,
        p_class_id: isValidUuid(formClassId) ? formClassId : undefined,
      })

      if (error) {
        setErrorMessage(error.message)
        toast.error(error.message)
      } else {
        if (typeof createdUserId === 'string' && formPassword) {
          void storeAccountSecretAction([
            { userId: createdUserId, password: formPassword },
          ])
        }
        clearStudentSelectDropdownCache()
        clearClubsMemoryCache()
        toast.success(`Account for ${formName} successfully created!`)
        setIsCreateOpen(false)
        await fetchAccounts()
      }
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Failed to create account.')
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setActionLoading(false)
    }
  }

  const handleOpenEdit = (acc: ManagedAccount) => {
    void refreshClasses()
    setSelectedAccount(acc)
    setEditRole(acc.system_role)
    setEditName(acc.full_name)
    setEditRollNo(acc.roll_no || '')
    setEditNiatId(acc.niat_id || '')
    const matchedClass =
      (acc.class_id && classById.get(acc.class_id)) ||
      (acc.section
        ? activeClasses.find((c) => c.section.toUpperCase() === acc.section!.toUpperCase())
        : undefined)
    setEditClassId(matchedClass?.id || '')
    setEditSection(matchedClass?.section || acc.section || 'none')
    setEditNewEmail(acc.email || '')
    setEditNewPassword('')
    setEditPasswordDirty(false)
    setEditStoredSecret(null)
    setShowEditPassword(false)
    setEditClubId(acc.club_id || '')
    setEditAvatarUrl(acc.avatar_url || '')
    setErrorMessage(null)
    setIsEditOpen(true)

    if (isDeveloper) {
      void revealAccountSecretAction(acc.id).then((res) => {
        if (res.value) {
          setEditStoredSecret(res.value)
        }
      })
    }
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAccount) return
    setErrorMessage(null)

    const effectiveNewPassword =
      editPasswordDirty && editNewPassword.trim() ? editNewPassword.trim() : ''

    const parseResult = accountUpdateSchema.safeParse({
      fullName: editName,
      systemRole: editRole,
      rollNo: editRollNo,
      niatId: editNiatId,
      section: editSection,
      newEmail: editNewEmail || '',
      newPassword: effectiveNewPassword,
      clubId: editClubId,
      avatarUrl: editAvatarUrl,
    })

    if (!parseResult.success) {
      const msg = parseResult.error.issues[0].message
      setErrorMessage(msg)
      toast.error(msg)
      return
    }

    setActionLoading(true)
    try {
      const { error } = await supabase.rpc('admin_update_account', {
        p_user_id: selectedAccount.id,
        p_full_name: editName.trim(),
        p_roll_no: editRollNo.trim(),
        p_niat_id: editNiatId.trim(),
        p_section: editSection === 'none' ? '' : editSection,
        p_system_role: editRole,
        p_new_password: effectiveNewPassword || undefined,
        p_new_email: editNewEmail.trim() || undefined,
        p_club_id: editClubId || undefined,
        p_avatar_url: editAvatarUrl.trim(),
        p_class_id: isValidUuid(editClassId) ? editClassId : undefined,
      })

      if (error) {
        setErrorMessage(error.message)
        toast.error(error.message)
      } else {
        if (effectiveNewPassword) {
          void storeAccountSecretAction([
            { userId: selectedAccount.id, password: effectiveNewPassword },
          ])
        }
        clearStudentSelectDropdownCache()
        clearClubsMemoryCache()
        if (selectedAccount.id === authUser?.id || selectedAccount.id === currentProfile?.id) {
          void refreshProfile()
        }
        toast.success('Account updated successfully!')
        setIsEditOpen(false)
        await fetchAccounts()
      }
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Failed to update account.')
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setActionLoading(false)
    }
  }

  const handleOpenDelete = (acc: ManagedAccount) => {
    setSelectedAccount(acc)
    setErrorMessage(null)
    setIsDeleteOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!selectedAccount) return
    if (selectedAccount.id === authUser?.id || selectedAccount.id === currentProfile?.id) {
      setErrorMessage('You cannot delete your own active developer account.')
      return
    }

    setActionLoading(true)
    try {
      const { error } = await supabase.rpc('admin_delete_account', {
        p_user_id: selectedAccount.id,
      })

      if (error) {
        setErrorMessage(error.message)
        toast.error(error.message)
      } else {
        clearStudentSelectDropdownCache()
        clearClubsMemoryCache()
        toast.success('Account removed successfully.')
        setIsDeleteOpen(false)
        await fetchAccounts()
      }
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Failed to delete account.'))
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <PageHeaderCard
        icon={<Users className="w-5 h-5" />}
        title="Account Management"
        description="Create and edit student, club, and staff accounts."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAccounts}
              disabled={isLoading}
              className="rounded-xl border-outline-variant"
            >
              <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>

            {canManageAccounts && assignableRoles.length > 0 ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setBulkDialogState({ open: true, mode: 'create' })}
                  className="rounded-xl border-outline-variant gap-1.5"
                >
                  <Users className="w-4 h-4 text-primary" />
                  Bulk Add
                </Button>
                <Button
                  onClick={handleOpenCreate}
                  size="sm"
                  className="bg-primary text-on-primary hover:bg-primary/90 rounded-xl shadow-xs"
                >
                  <UserPlus className="w-4 h-4 mr-1.5" />
                  Create Account
                </Button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs px-3 py-1.5 rounded-xl bg-surface-container text-on-surface-variant border border-outline-variant/60">
                <Shield className="w-3.5 h-3.5 text-secondary" />
                Read-Only Access
              </span>
            )}
          </>
        }
      />

      <FormErrorAlert
        message={errorMessage}
        onDismiss={() => setErrorMessage(null)}
        className="text-sm px-4 py-3"
      />

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-on-surface-variant font-sans">
            Showing <strong className="text-on-surface font-mono">{filteredAccounts.length}</strong> of{' '}
            <span className="font-mono">{accounts.length}</span> accounts
          </span>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterMatrix(INITIAL_ACCOUNT_FILTERS)}
              className="text-[11px] text-primary hover:underline font-medium ml-1"
            >
              Reset filters
            </button>
          )}
        </div>

        {/* Search input & Filter Button */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, email, roll no, club..."
              className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-sm"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsFilterDialogOpen(true)}
            className={`rounded-xl border-outline-variant/60 flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold shrink-0 transition-colors ${
              activeFilterCount > 0
                ? 'bg-primary/10 text-primary border-primary/20'
                : 'hover:bg-surface-container text-on-surface'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 text-primary" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-primary text-on-primary font-bold">
                {activeFilterCount}
              </span>
            )}
          </Button>
          <SortDropdown
            options={ACCOUNT_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {canManageAccounts && assignableRoles.length > 0 && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-primary/[0.06] border border-primary/25 text-xs">
          <div className="flex items-center gap-2 font-medium text-on-surface">
            <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-primary text-on-primary">
              {selectedIds.length}
            </span>
            <span>
              account{selectedIds.length === 1 ? '' : 's'} selected for batch actions
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds([])}
              className="h-7 text-xs rounded-lg text-on-surface-variant"
            >
              Clear
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setBulkDialogState({ open: true, mode: 'edit' })}
              className="h-7 text-xs rounded-lg bg-primary text-on-primary hover:bg-primary/90 gap-1.5"
            >
              <Pencil className="w-3 h-3" />
              Bulk Edit Selected ({selectedIds.length})
            </Button>
          </div>
        </div>
      )}

      {/* Accounts List / Table */}
      <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/60 shadow-xs overflow-hidden">
        {isLoading ? (
          <AccountTableSkeleton rows={6} />
        ) : filteredAccounts.length === 0 ? (
          <EmptyState
            icon={<Users className="w-10 h-10" />}
            title="No accounts found matching criteria"
            className="border-0 rounded-none py-16"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-surface-container bg-surface-container-low text-on-surface-variant font-medium text-xs">
                  {canManageAccounts && assignableRoles.length > 0 && (
                    <th className="py-3 pl-4 pr-2 w-10">
                      <Checkbox
                        aria-label="Select all editable accounts"
                        checked={(() => {
                          const editable = filteredAccounts.filter((a) =>
                            canModifyTargetRole(a.system_role)
                          )
                          return (
                            editable.length > 0 &&
                            editable.every((a) => selectedIds.includes(a.id))
                          )
                        })()}
                        onCheckedChange={(checked) => {
                          const editableIds = filteredAccounts
                            .filter((a) => canModifyTargetRole(a.system_role))
                            .map((a) => a.id)
                          if (checked) {
                            setSelectedIds((prev) =>
                              Array.from(new Set([...prev, ...editableIds]))
                            )
                          } else {
                            const dropSet = new Set(editableIds)
                            setSelectedIds((prev) => prev.filter((id) => !dropSet.has(id)))
                          }
                        }}
                        className="border-outline-variant"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role &amp; Assignment</th>
                  <th className="py-3 px-4">NIAT ID / Roll No</th>
                  <th className="py-3 px-4">Section</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {filteredAccounts.map((acc) => {
                  const isCurrent = acc.id === authUser?.id || acc.id === currentProfile?.id
                  const isEditable = canModifyTargetRole(acc.system_role)
                  const isRowChecked = selectedIds.includes(acc.id)
                  return (
                    <tr
                      key={acc.id}
                      id={`account-${acc.id}`}
                      className={cn(
                        'transition-colors',
                        isRowChecked
                          ? 'bg-primary/[0.04] hover:bg-primary/[0.07]'
                          : 'hover:bg-surface-container-low/60'
                      )}
                    >
                      {canManageAccounts && assignableRoles.length > 0 && (
                        <td className="py-3 pl-4 pr-2">
                          <Checkbox
                            aria-label={`Select ${acc.full_name}`}
                            checked={isRowChecked}
                            disabled={!isEditable}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedIds((prev) =>
                                  prev.includes(acc.id) ? prev : [...prev, acc.id]
                                )
                              } else {
                                setSelectedIds((prev) => prev.filter((id) => id !== acc.id))
                              }
                            }}
                            className="border-outline-variant"
                          />
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={acc.full_name}
                            avatarUrl={acc.avatar_url}
                            size="lg"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-on-surface truncate">
                                {acc.full_name}
                              </span>
                              {isCurrent && (
                                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-primary/10 text-primary font-bold">
                                  YOU
                                </span>
                              )}
                            </div>
                            <span className="block font-mono text-xs text-on-surface-variant truncate">
                              {acc.email || 'No institutional email'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          <RoleBadge
                            role={acc.system_role}
                            variant="compact"
                            icon={
                              acc.system_role === 'student' ? (
                                <GraduationCap className="w-3 h-3" />
                              ) : acc.system_role === 'president' ? (
                                <Crown className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                              ) : acc.system_role === 'vice_president' ? (
                                <Award className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                              ) : acc.system_role === 'faculty' ? (
                                <Shield className="w-3 h-3" />
                              ) : acc.system_role === 'developer' ? (
                                <Terminal className="w-3 h-3" />
                              ) : undefined
                            }
                            className="rounded-full text-xs px-2.5 py-0.5"
                          />

                          {acc.club_name && (
                            <span className="font-sans text-[11px] text-on-surface-variant flex items-center gap-1">
                              <Building2 className="w-3 h-3 text-secondary shrink-0" />
                              <span className="truncate max-w-[160px]">{acc.club_name}</span>
                            </span>
                          )}
                          {(customRolesByUser[acc.id] || []).length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {customRolesByUser[acc.id].map((roleName) => (
                                <span
                                  key={roleName}
                                  className="inline-flex items-center px-1.5 py-0.2 rounded-md text-[10px] font-medium bg-surface-container text-on-surface-variant border border-outline-variant/50"
                                >
                                  {roleName}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono text-xs text-on-surface">
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-[10px] uppercase tracking-wider text-on-surface-variant">
                              NIAT
                            </span>
                            {acc.niat_id ? (
                              <span className="font-semibold text-primary">{acc.niat_id}</span>
                            ) : (
                              <span className="text-outline">Unset</span>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-[10px] uppercase tracking-wider text-on-surface-variant">
                              Roll
                            </span>
                            {acc.roll_no ? acc.roll_no : <span className="text-outline">None</span>}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {acc.section ? (
                          <div className="flex flex-col items-start gap-0.5">
                            <SectionBadge
                              section={acc.section}
                              variant="pill"
                              showAllLabel={false}
                              className="text-xs px-2 py-0.5 bg-secondary-fixed text-on-secondary-fixed border-transparent"
                            />
                            {acc.class_id && classById.get(acc.class_id) && (
                              <span className="font-mono text-[10px] text-on-surface-variant">
                                {classById.get(acc.class_id)!.department} · Y{classById.get(acc.class_id)!.current_year}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="font-mono text-xs text-outline">N/A</span>
                        )}
                      </td>

                      <td className="py-3 px-4 font-mono text-xs text-on-surface-variant">
                        {formatDateWithTime(acc.created_at)}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {canModifyTargetRole(acc.system_role) ? (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEdit(acc)}
                                className="h-8 w-8 p-0 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                                title="Edit Account Details"
                              >
                                <Settings2 className="w-4 h-4" />
                              </Button>

                              {!isCurrent && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleOpenDelete(acc)}
                                  className="h-8 w-8 p-0 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  title="Delete Account"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              )}
                            </>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-md text-on-surface-variant/80"
                              title={
                                canManageAccounts
                                  ? 'Protected: equal or higher tier account'
                                  : 'Read-only access'
                              }
                            >
                              <Shield className="w-3 h-3" />
                              Protected
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE ACCOUNT DIALOG */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface">
              Create Campus Account
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4 py-2">
            {/* System Role Selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Access Role <span className="text-rose-500">*</span>
              </Label>
              <Select
                value={formRole || undefined}
                onValueChange={(val) => setFormRole(val as SystemRole)}
              >
                <SelectTrigger className="rounded-xl border-outline-variant">
                  <SelectValue placeholder="Select system role..." />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {assignableRoles.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Club Assignment (Synced for Students, Leaders & Staff) */}
            <div className="space-y-1.5 p-3 rounded-xl bg-surface-container-low border border-surface-container">
              <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                Assigned Club{' '}
                {(formRole === 'president' || formRole === 'vice_president') && (
                  <span className="text-rose-500">*</span>
                )}
              </Label>
              <Select
                value={formClubId || undefined}
                onValueChange={(value) => setFormClubId(value === '__none__' ? '' : value)}
              >
                <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                  <SelectValue
                    placeholder={
                      formRole === 'president' || formRole === 'vice_president'
                        ? 'Select a Club to Lead...'
                        : 'Select a Club (Optional)...'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No Club Assigned (Independent)</SelectItem>
                  {clubsList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} {c.slug === 'general-council' ? '(General Club)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-on-surface-variant">
                {formRole === 'president' || formRole === 'vice_president'
                  ? 'Assigning an active club or General Council is mandatory for this leadership role.'
                  : 'Optionally enroll this account directly as a member of a campus club.'}
              </p>
            </div>

            {/* Full Name */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Full Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Arun Kumar"
                required
                className="rounded-xl border-outline-variant"
              />
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Institutional Email <span className="text-rose-500">*</span>
              </Label>
              <Input
                type="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="student@snsct.org"
                required
                className="rounded-xl border-outline-variant"
              />
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Account Password <span className="text-rose-500">*</span>
              </Label>
              <div className="relative">
                <Input
                  type={showCreatePassword ? 'text' : 'password'}
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  className="rounded-xl border-outline-variant pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword(!showCreatePassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors p-1"
                  aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                >
                  {showCreatePassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* NIAT ID (Mandatory) & Roll / Register Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-on-surface">
                    NIAT ID <span className="text-rose-500">*</span>
                  </Label>
                </div>
                <Input
                  value={formNiatId}
                  onChange={(e) => setFormNiatId(e.target.value)}
                  placeholder="N00A00A0123"
                  required
                  className="rounded-xl border-outline-variant font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-on-surface">
                    Roll / Register No
                  </Label>
                </div>
                <Input
                  value={formRollNo}
                  onChange={(e) => setFormRollNo(e.target.value)}
                  placeholder="713526TS058"
                  className="rounded-xl border-outline-variant font-mono"
                />
              </div>
            </div>

            {/* Class & Section (Mandatory for Student / President / VP, Optional for Developer / Faculty) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">
                  Class &amp; Section{' '}
                  {(formRole === 'student' ||
                    formRole === 'president' ||
                    formRole === 'vice_president') && <span className="text-rose-500">*</span>}
                </Label>
                {(formRole === 'developer' || formRole === 'faculty') && (
                  <span className="text-[11px] text-on-surface-variant font-mono">Optional</span>
                )}
              </div>
              <Select
                value={
                  formClassId ||
                  (formSection === 'none'
                    ? 'none'
                    : formSection
                      ? `sec:${formSection}`
                      : undefined)
                }
                onValueChange={(val) => {
                  const resolved = resolveClassSelection(val)
                  setFormClassId(resolved.classId)
                  setFormSection(resolved.section)
                }}
              >
                <SelectTrigger className="rounded-xl border-outline-variant">
                  <SelectValue placeholder="Select class & section..." />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {(formRole === 'developer' || formRole === 'faculty') && (
                    <SelectItem value="none">No Specific Class</SelectItem>
                  )}
                  {activeClasses.length > 0
                    ? activeClasses.map((cls) => (
                        <SelectItem key={cls.id} value={cls.id}>
                          {formatClassLabel(cls)}
                        </SelectItem>
                      ))
                    : activeSections.map((sec) => (
                        <SelectItem key={sec} value={`sec:${sec}`}>
                          Section {sec}
                        </SelectItem>
                      ))}
                </SelectContent>
              </Select>
            </div>

            {/* Profile Image Dropbox */}
            <div className="space-y-1.5">
              <SupabaseFileDropzone
                bucket="avatars"
                folder="admin-assigned"
                value={formAvatarUrl}
                onChange={setFormAvatarUrl}
                acceptMode="image"
                previewShape="circle"
                label="Profile Picture (Optional)"
                hint="JPG, PNG, WebP, or GIF • Opens crop framing studio"
                onFilePickedOverride={(file, completeUpload) =>
                  setCropState({ file, onDone: completeUpload })
                }
              />
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionLoading}
                className="bg-primary text-on-primary hover:bg-primary/90 rounded-xl"
              >
                {actionLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Create Account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT ACCOUNT DIALOG */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface">
              Edit Account Details
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="space-y-4 py-2">
            {/* Full Name */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Full Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                className="rounded-xl border-outline-variant"
              />
            </div>

            {/* Access Role */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Access Role <span className="text-rose-500">*</span>
              </Label>
              <Select
                value={editRole}
                onValueChange={(val) => setEditRole(val as SystemRole)}
              >
                <SelectTrigger className="rounded-xl border-outline-variant">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {assignableRoles.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Club Assignment (Synced for Students, Leaders & Staff) */}
            <div className="space-y-1.5 p-3 rounded-xl bg-surface-container-low border border-surface-container">
              <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                Assigned Club{' '}
                {(editRole === 'president' || editRole === 'vice_president') && (
                  <span className="text-rose-500">*</span>
                )}
              </Label>
              <Select
                value={editClubId || '__none__'}
                onValueChange={(value) => setEditClubId(value === '__none__' ? '' : value)}
              >
                <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                  <SelectValue
                    placeholder={
                      editRole === 'president' || editRole === 'vice_president'
                        ? 'Select a Club to Lead...'
                        : 'Select a Club (Optional)...'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No Club Assigned (Independent)</SelectItem>
                  {clubsList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} {c.slug === 'general-council' ? '(General Club)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* NIAT ID (Mandatory) & Roll / Register Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-on-surface">
                    NIAT ID <span className="text-rose-500">*</span>
                  </Label>
                </div>
                <Input
                  value={editNiatId}
                  onChange={(e) => setEditNiatId(e.target.value)}
                  placeholder="N00A00A0123"
                  required
                  className="rounded-xl border-outline-variant font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-on-surface">
                    Roll / Register No
                  </Label>
                </div>
                <Input
                  value={editRollNo}
                  onChange={(e) => setEditRollNo(e.target.value)}
                  placeholder="713526TS058"
                  className="rounded-xl border-outline-variant font-mono"
                />
              </div>
            </div>

            {/* Class & Section */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">
                  Class &amp; Section{' '}
                  {(editRole === 'student' ||
                    editRole === 'president' ||
                    editRole === 'vice_president') && <span className="text-rose-500">*</span>}
                </Label>
                {(editRole === 'developer' || editRole === 'faculty') && (
                  <span className="text-[11px] text-on-surface-variant font-mono">Optional</span>
                )}
              </div>
              <Select
                value={
                  editClassId ||
                  (editSection === 'none'
                    ? 'none'
                    : editSection
                      ? `sec:${editSection}`
                      : undefined)
                }
                onValueChange={(val) => {
                  const resolved = resolveClassSelection(val)
                  setEditClassId(resolved.classId)
                  setEditSection(resolved.section)
                }}
              >
                <SelectTrigger className="rounded-xl border-outline-variant">
                  <SelectValue placeholder="Select class & section" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {(editRole === 'developer' || editRole === 'faculty') && (
                    <SelectItem value="none">No Specific Class</SelectItem>
                  )}
                  {activeClasses.length > 0
                    ? activeClasses.map((cls) => (
                        <SelectItem key={cls.id} value={cls.id}>
                          {formatClassLabel(cls)}
                        </SelectItem>
                      ))
                    : activeSections.map((sec) => (
                        <SelectItem key={sec} value={`sec:${sec}`}>
                          Section {sec}
                        </SelectItem>
                      ))}
                  {editClassId === '' &&
                    editSection &&
                    editSection !== 'none' &&
                    activeClasses.length > 0 && (
                      <SelectItem value={`sec:${editSection}`}>
                        Section {editSection}
                      </SelectItem>
                    )}
                </SelectContent>
              </Select>
            </div>

            {/* Profile Image Dropbox */}
            <div className="space-y-1.5">
              <SupabaseFileDropzone
                bucket="avatars"
                folder={selectedAccount?.id || 'admin-assigned'}
                value={editAvatarUrl}
                onChange={setEditAvatarUrl}
                acceptMode="image"
                previewShape="circle"
                label="Profile Picture (Optional)"
                hint="JPG, PNG, WebP, or GIF • Opens crop framing studio"
                onFilePickedOverride={(file, completeUpload) =>
                  setCropState({ file, onDone: completeUpload })
                }
              />
            </div>

            {/* Optional Email Change & Password Reset below separator line */}
            <div className="pt-3 border-t border-surface-container space-y-3">
              {/* Optional Email Change (Placed between separator and Password Reset) */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                  <Mail className="w-3.5 h-3.5 text-primary" />
                  <span>Update Institutional Email (Optional)</span>
                </div>
                <Input
                  type="email"
                  value={editNewEmail}
                  onChange={(e) => setEditNewEmail(e.target.value)}
                  placeholder="Enter new email (e.g. student@snsct.org)"
                  className="rounded-xl border-outline-variant text-sm"
                />
              </div>

              {/* Optional Password Reset */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                  <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                  <span>Reset Account Password (Optional)</span>
                </div>
                <div className="relative">
                  <Input
                    type={showEditPassword ? 'text' : 'password'}
                    value={
                      editPasswordDirty
                        ? editNewPassword
                        : isDeveloper && showEditPassword && editStoredSecret
                          ? editStoredSecret
                          : editNewPassword
                    }
                    onChange={(e) => {
                      setEditPasswordDirty(true)
                      setEditNewPassword(e.target.value)
                    }}
                    placeholder="Leave blank to keep existing password"
                    className="rounded-xl border-outline-variant text-sm pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword(!showEditPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors p-1"
                    aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                  >
                    {showEditPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionLoading}
                className="bg-primary text-on-primary hover:bg-primary/90 rounded-xl"
              >
                {actionLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DELETE CONFIRMATION DIALOG */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Delete Account"
        confirmLabel="Delete Permanently"
        isLoading={actionLoading}
        description={
          <>
            Are you sure you want to permanently delete the account for{' '}
            <strong className="text-on-surface">{selectedAccount?.full_name}</strong> (
            <span className="font-mono">{selectedAccount?.email}</span>)?
            <br />
            <br />
            This action cascades to delete their profile, leadership assignments, and credentials immediately.
          </>
        }
      />

      {/* FILTER MATRIX DIALOG */}
      <AccountFilterDialog
        isOpen={isFilterDialogOpen}
        onClose={() => setIsFilterDialogOpen(false)}
        filters={filterMatrix}
        onFiltersChange={setFilterMatrix}
        clubsList={clubsList}
      />

      {/* AVATAR CROP STUDIO */}
      <AvatarCropDialog
        isOpen={Boolean(cropState)}
        imageFile={cropState?.file || null}
        onClose={() => setCropState(null)}
        onCropComplete={async (croppedFile) => {
          const handler = cropState?.onDone
          setCropState(null)
          if (handler) await handler(croppedFile)
        }}
      />

      {/* BULK CREATE / EDIT MULTIPLE ACCOUNTS DIALOG */}
      <BulkAccountsDialog
        open={bulkDialogState.open}
        mode={bulkDialogState.mode}
        onOpenChange={(open) => setBulkDialogState((prev) => ({ ...prev, open }))}
        assignableRoles={assignableRoles}
        clubsList={clubsList}
        existingAccounts={accounts}
        initialEditAccounts={accounts.filter(
          (a) => selectedIds.includes(a.id) && canModifyTargetRole(a.system_role)
        )}
        onCompleted={async () => {
          clearStudentSelectDropdownCache()
          clearClubsMemoryCache()
          void refreshProfile()
          await fetchAccounts()
          if (bulkDialogState.mode === 'edit') {
            setSelectedIds([])
          }
        }}
      />
    </div>
  )
}
