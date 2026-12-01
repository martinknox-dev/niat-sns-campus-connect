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
  AlertCircle,
  CheckCircle2,
  X,
  Crown,
  Award,
  Building2,
  Mail,
  Eye,
  EyeOff,
  Image as ImageIcon,
  SlidersHorizontal,
  Pencil,
} from 'lucide-react'
import { UserAvatar } from '@/components/ui/user-avatar'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { ROLE_METADATA } from '@/lib/permissions'
import { cn } from '@/lib/utils'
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
  DialogDescription,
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
import { toast } from 'sonner'
import type { SystemRole } from '@/types/database.types'

export interface ManagedAccount {
  id: string
  full_name: string
  email: string | null
  roll_no: string | null
  niat_id: string | null
  section: 'A' | 'B' | null
  system_role: SystemRole
  avatar_url: string | null
  created_at: string
  club_id?: string | null
  club_name?: string | null
}

interface ClubOption {
  id: string
  name: string
  slug: string
}

export function AccountManagementView() {
  const [supabase] = useState(() => createClient())
  const { user: currentProfile, authUser, isDeveloper, hasPermission, callerMinPriority } = useAuth()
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
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // Create Form fields
  const [formRole, setFormRole] = useState<SystemRole>('student')
  const [formName, setFormName] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formPassword, setFormPassword] = useState('')
  const [formRollNo, setFormRollNo] = useState('')
  const [formNiatId, setFormNiatId] = useState('')
  const [formSection, setFormSection] = useState<'A' | 'B' | 'none'>('A')
  const [formClubId, setFormClubId] = useState<string>('')
  const [formAvatarUrl, setFormAvatarUrl] = useState('')

  // Password visibility states
  const [showCreatePassword, setShowCreatePassword] = useState(false)
  const [showEditPassword, setShowEditPassword] = useState(false)

  // Edit Form fields
  const [editRole, setEditRole] = useState<SystemRole>('student')
  const [editName, setEditName] = useState('')
  const [editRollNo, setEditRollNo] = useState('')
  const [editNiatId, setEditNiatId] = useState('')
  const [editSection, setEditSection] = useState<'A' | 'B' | 'none'>('A')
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

      // Fetch clubs list for assignment dropdown
      const { data: clubsData } = await supabase
        .from('clubs')
        .select('id, name, slug')
        .order('name', { ascending: true })

      if (clubsData) {
        setClubsList(clubsData)
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load accounts')
    } finally {
      setIsLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    fetchAccounts()
  }, [fetchAccounts])

  // Highlight referenced account on hash change (e.g. #account-{id}) with scroll + double blink
  useEffect(() => {
    if (typeof window === 'undefined') return

    const triggerHighlight = () => {
      const hash = window.location.hash
      if (hash && hash.startsWith('#account-')) {
        if (searchTerm) {
          setSearchTerm('')
        }
        setTimeout(() => {
          const el = document.getElementById(hash.slice(1))
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' })
            el.classList.add('animate-double-blink')
            setTimeout(() => {
              el.classList.remove('animate-double-blink')
            }, 1800)
          }
        }, 300)
      }
    }

    triggerHighlight()
    window.addEventListener('hashchange', triggerHighlight)
    return () => window.removeEventListener('hashchange', triggerHighlight)
  }, [accounts.length, searchTerm])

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
          return acc.section === sec
        })
        if (!matchSection) return false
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
  }, [accounts, searchTerm, filterMatrix, sortOption])

  const handleOpenCreate = () => {
    setFormRole('student')
    setFormName('')
    setFormEmail('')
    setFormPassword('')
    setFormRollNo('')
    setFormNiatId('')
    setFormSection('A')
    setFormClubId('')
    setFormAvatarUrl('')
    setShowCreatePassword(false)
    setErrorMessage(null)
    setSuccessMessage(null)
    setIsCreateOpen(true)
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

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
      formSection === 'none'
    ) {
      setErrorMessage('Section is mandatory for students and club leaders.')
      toast.error('Section is mandatory for students and club leaders.')
      return
    }

    setActionLoading(true)
    try {
      const { error } = await supabase.rpc('admin_create_account', {
        p_email: formEmail.trim(),
        p_password: formPassword,
        p_full_name: formName.trim(),
        p_roll_no: formRollNo.trim() || null,
        p_niat_id: formNiatId.trim(),
        p_section: formSection === 'none' ? null : formSection,
        p_system_role: formRole,
        p_club_id: formClubId || null,
        p_avatar_url: formAvatarUrl.trim() || null,
      })

      if (error) {
        setErrorMessage(error.message)
        toast.error(error.message)
      } else {
        const successMsg = `Account for ${formName} successfully created!`
        setSuccessMessage(successMsg)
        toast.success(successMsg)
        setIsCreateOpen(false)
        await fetchAccounts()
      }
    } catch (err: any) {
      const msg = err.message || 'Failed to create account.'
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setActionLoading(false)
    }
  }

  const handleOpenEdit = (acc: ManagedAccount) => {
    setSelectedAccount(acc)
    setEditRole(acc.system_role)
    setEditName(acc.full_name)
    setEditRollNo(acc.roll_no || '')
    setEditNiatId(acc.niat_id || '')
    setEditSection((acc.section as 'A' | 'B') || 'none')
    setEditNewEmail(acc.email || '')
    setEditNewPassword('')
    setShowEditPassword(false)
    setEditClubId(acc.club_id || '')
    setEditAvatarUrl(acc.avatar_url || '')
    setErrorMessage(null)
    setSuccessMessage(null)
    setIsEditOpen(true)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAccount) return
    setErrorMessage(null)

    const parseResult = accountUpdateSchema.safeParse({
      fullName: editName,
      systemRole: editRole,
      rollNo: editRollNo,
      niatId: editNiatId,
      section: editSection,
      newEmail: editNewEmail || '',
      newPassword: editNewPassword || '',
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
        p_roll_no: editRollNo.trim() || null,
        p_niat_id: editNiatId.trim(),
        p_section: editSection === 'none' ? null : editSection,
        p_system_role: editRole,
        p_new_password: editNewPassword.trim() || null,
        p_new_email: editNewEmail.trim() || null,
        p_club_id: editClubId || null,
        p_avatar_url: editAvatarUrl.trim() || null,
      })

      if (error) {
        setErrorMessage(error.message)
        toast.error(error.message)
      } else {
        const successMsg = `Account updated successfully!`
        setSuccessMessage(successMsg)
        toast.success(successMsg)
        setIsEditOpen(false)
        await fetchAccounts()
      }
    } catch (err: any) {
      const msg = err.message || 'Failed to update account.'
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
      } else {
        setSuccessMessage(`Account removed successfully.`)
        setIsDeleteOpen(false)
        await fetchAccounts()
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to delete account.')
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-sans text-on-surface">Account Management</h2>
              <p className="text-sm text-on-surface-variant font-sans">
                Manage authorized campus identities, club leadership, and access roles
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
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
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="flex items-center justify-between px-4 py-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-200 text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center justify-between px-4 py-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-800 dark:text-rose-200 text-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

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
          <div className="py-16 text-center text-on-surface-variant">
            <Users className="w-10 h-10 mx-auto text-outline mb-2" />
            <p className="text-sm font-medium">No accounts found matching criteria</p>
          </div>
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
                          {acc.system_role === 'student' && (
                            <span className="inline-flex items-center gap-1 font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                              <GraduationCap className="w-3 h-3" />
                              Student
                            </span>
                          )}
                          {acc.system_role === 'president' && (
                            <span className="inline-flex items-center gap-1 font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <Crown className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                              President
                            </span>
                          )}
                          {acc.system_role === 'vice_president' && (
                            <span className="inline-flex items-center gap-1 font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              <Award className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                              Vice President
                            </span>
                          )}
                          {acc.system_role === 'faculty' && (
                            <span className="inline-flex items-center gap-1 font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              <Shield className="w-3 h-3" />
                              Faculty
                            </span>
                          )}
                          {acc.system_role === 'developer' && (
                            <span className="inline-flex items-center gap-1 font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              <Terminal className="w-3 h-3" />
                              Developer
                            </span>
                          )}

                          {acc.club_name && (
                            <span className="font-sans text-[11px] text-on-surface-variant flex items-center gap-1">
                              <Building2 className="w-3 h-3 text-secondary shrink-0" />
                              <span className="truncate max-w-[150px]">{acc.club_name}</span>
                            </span>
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
                          <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed font-semibold">
                            Sec {acc.section}
                          </span>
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
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface">
              Create Campus Account
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Provision a verified student, club president, faculty, or developer identity
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4 py-2">
            {/* System Role Selector */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Access Role <span className="text-rose-500">*</span>
              </Label>
              <Select
                value={formRole}
                onValueChange={(val: any) => setFormRole(val)}
              >
                <SelectTrigger className="rounded-xl border-outline-variant">
                  <SelectValue placeholder="Select system role" />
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

            {/* Club Assignment if President or Vice President */}
            {(formRole === 'president' || formRole === 'vice_president') && (
              <div className="space-y-1.5 p-3 rounded-xl bg-surface-container-low border border-surface-container">
                <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-primary" />
                  Assigned Club {formRole === 'president' && <span className="text-rose-500">*</span>}
                </Label>
                <select
                  value={formClubId}
                  onChange={(e) => setFormClubId(e.target.value)}
                  required={formRole === 'president'}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Select a Club to Lead...</option>
                  {clubsList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.slug === 'general-council' ? '(General Club)' : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-on-surface-variant">
                  {formRole === 'president'
                    ? 'A President must be assigned to an active club or General Council.'
                    : 'Vice President assignment is optional but recommended.'}
                </p>
              </div>
            )}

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

            {/* Section (Mandatory for Student / President / VP, Optional for Developer / Faculty) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">
                  Section{' '}
                  {(formRole === 'student' ||
                    formRole === 'president' ||
                    formRole === 'vice_president') && <span className="text-rose-500">*</span>}
                </Label>
                {(formRole === 'developer' || formRole === 'faculty') && (
                  <span className="text-[11px] text-on-surface-variant font-mono">Optional</span>
                )}
              </div>
              <Select
                value={formSection}
                onValueChange={(val: any) => setFormSection(val)}
              >
                <SelectTrigger className="rounded-xl border-outline-variant">
                  <SelectValue placeholder="Select section" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {(formRole === 'developer' || formRole === 'faculty') && (
                    <SelectItem value="none">No Specific Section</SelectItem>
                  )}
                  <SelectItem value="A">Section A</SelectItem>
                  <SelectItem value="B">Section B</SelectItem>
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
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface">
              Edit Account Details
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Modify identity attributes, leadership assignment, email, and credentials
            </DialogDescription>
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
                onValueChange={(val: any) => setEditRole(val)}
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

            {/* Club Assignment if President or Vice President */}
            {(editRole === 'president' || editRole === 'vice_president') && (
              <div className="space-y-1.5 p-3 rounded-xl bg-surface-container-low border border-surface-container">
                <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-primary" />
                  Assigned Club {editRole === 'president' && <span className="text-rose-500">*</span>}
                </Label>
                <select
                  value={editClubId}
                  onChange={(e) => setEditClubId(e.target.value)}
                  required={editRole === 'president'}
                  className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">Select a Club to Lead...</option>
                  {clubsList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.slug === 'general-council' ? '(General Club)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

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

            {/* Section */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">
                  Section{' '}
                  {(editRole === 'student' ||
                    editRole === 'president' ||
                    editRole === 'vice_president') && <span className="text-rose-500">*</span>}
                </Label>
                {(editRole === 'developer' || editRole === 'faculty') && (
                  <span className="text-[11px] text-on-surface-variant font-mono">Optional</span>
                )}
              </div>
              <Select
                value={editSection}
                onValueChange={(val: any) => setEditSection(val)}
              >
                <SelectTrigger className="rounded-xl border-outline-variant">
                  <SelectValue placeholder="Select section" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {(editRole === 'developer' || editRole === 'faculty') && (
                    <SelectItem value="none">No Specific Section</SelectItem>
                  )}
                  <SelectItem value="A">Section A</SelectItem>
                  <SelectItem value="B">Section B</SelectItem>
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
                    value={editNewPassword}
                    onChange={(e) => setEditNewPassword(e.target.value)}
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
          await fetchAccounts()
          if (bulkDialogState.mode === 'edit') {
            setSelectedIds([])
          }
        }}
      />
    </div>
  )
}
