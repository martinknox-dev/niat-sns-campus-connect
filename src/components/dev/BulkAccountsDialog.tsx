'use client'

import React, { useState, useEffect, useMemo } from 'react'
import {
  UserPlus,
  Users,
  Plus,
  Trash2,
  ClipboardPaste,
  Loader2,
  AlertCircle,
  Check,
  CheckCircle2,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { createClient } from '@/lib/supabase/client'
import { formatClassLabel, useCampusFilterFacets } from '@/hooks/useCampusFilterFacets'
import { accountCreateSchema, accountUpdateSchema } from '@/lib/validations'
import { toast } from 'sonner'
import { getErrorMessage, isValidUuid } from '@/lib/utils'
import { storeAccountSecretAction } from '@/app/actions/auth'
import type { SystemRole } from '@/types/database.types'
import type { ManagedAccount } from './AccountManagementView'

interface ClubOption {
  id: string
  name: string
  slug: string
}

interface BulkCreateRow {
  rowKey: string
  fullName: string
  email: string
  niatId: string
  rollNo: string
  password: string
  systemRole: SystemRole
  classId: string
  section: string
  clubId: string
  serverError?: string | null
}

interface BulkEditRow {
  rowKey: string
  userId: string
  fullName: string
  email: string
  niatId: string
  rollNo: string
  newPassword: string
  systemRole: SystemRole
  classId: string
  section: string
  clubId: string
  serverError?: string | null
}

interface BatchRpcResultItem {
  index: number
  email?: string
  user_id?: string | null
  full_name?: string
  success: boolean
  error?: string | null
}

function parseBatchRpcResults(data: unknown): BatchRpcResultItem[] {
  if (!Array.isArray(data)) return []
  return data.filter((item): item is BatchRpcResultItem => {
    if (!item || typeof item !== 'object') return false
    const record = item as Record<string, unknown>
    return typeof record.index === 'number' && typeof record.success === 'boolean'
  })
}

export interface BulkAccountsDialogProps {
  open: boolean
  mode: 'create' | 'edit'
  onOpenChange: (open: boolean) => void
  assignableRoles: { value: SystemRole; label: string }[]
  clubsList: ClubOption[]
  existingAccounts: ManagedAccount[]
  initialEditAccounts?: ManagedAccount[]
  onCompleted: () => Promise<void>
}

function makeEmptyCreateRow(
  role: SystemRole = 'student',
  classId: string = '',
  section: string = 'A',
  password = ''
): BulkCreateRow {
  return {
    rowKey: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fullName: '',
    email: '',
    niatId: '',
    rollNo: '',
    password,
    systemRole: role,
    classId,
    section,
    clubId: '',
    serverError: null,
  }
}

function normalizeSectionToken(raw: string, validSections: string[] = ['A', 'B']): string {
  const cleaned = raw.trim().toUpperCase().replace(/^SEC(TION)?\s*/i, '')
  if (!cleaned || cleaned === 'NONE' || cleaned === 'NULL' || cleaned === '-') return 'none'
  if (validSections.includes(cleaned) || /^[A-Z0-9]{1,8}$/.test(cleaned)) {
    return cleaned
  }
  return 'none'
}

function normalizeRoleToken(
  raw: string,
  allowedRoles: SystemRole[],
  fallback: SystemRole
): SystemRole {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_')
  const aliasMap: Record<string, SystemRole> = {
    student: 'student',
    president: 'president',
    pres: 'president',
    vice_president: 'vice_president',
    vp: 'vice_president',
    faculty: 'faculty',
    staff: 'faculty',
    developer: 'developer',
    dev: 'developer',
  }
  const resolved = aliasMap[cleaned]
  if (resolved && allowedRoles.includes(resolved)) return resolved
  return fallback
}

export function BulkAccountsDialog({
  open,
  mode,
  onOpenChange,
  assignableRoles,
  clubsList,
  existingAccounts,
  initialEditAccounts = [],
  onCompleted,
}: BulkAccountsDialogProps) {
  const [supabase] = useState(() => createClient())
  const { classes: activeClasses, classById, sections: activeSections, refreshClasses } =
    useCampusFilterFacets()
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Shared Create defaults
  const defaultRole: SystemRole = useMemo(
    () =>
      assignableRoles.some((r) => r.value === 'student')
        ? 'student'
        : assignableRoles[0]?.value || 'student',
    [assignableRoles]
  )
  const firstClass = activeClasses[0]
  const [batchDefaultRole, setBatchDefaultRole] = useState<SystemRole>(defaultRole)
  const [batchDefaultClassValue, setBatchDefaultClassValue] = useState<string>(
    firstClass ? firstClass.id : `sec:${activeSections[0] || 'A'}`
  )
  const [batchDefaultPassword, setBatchDefaultPassword] = useState('')
  const [showPasteBox, setShowPasteBox] = useState(false)
  const [pasteText, setPasteText] = useState('')

  const [createRows, setCreateRows] = useState<BulkCreateRow[]>([])
  const [editRows, setEditRows] = useState<BulkEditRow[]>([])

  // Bulk Edit quick-apply bar
  const [bulkApplyRole, setBulkApplyRole] = useState<string>('keep')
  const [bulkApplyClassValue, setBulkApplyClassValue] = useState<string>('keep')
  const [bulkApplyClubId, setBulkApplyClubId] = useState<string>('keep')
  const [bulkApplyPassword, setBulkApplyPassword] = useState<string>('')

  const resolveClassSelection = (
    selectedValue: string
  ): { classId: string; section: string } => {
    if (!selectedValue || selectedValue === 'none') {
      return { classId: '', section: 'none' }
    }
    if (selectedValue.startsWith('sec:')) {
      const sec = selectedValue.slice(4)
      const matched = activeClasses.find(
        (c) => c.section.toUpperCase() === sec.toUpperCase()
      )
      return { classId: matched?.id || '', section: sec }
    }
    const matched = classById.get(selectedValue)
    if (matched) {
      return { classId: matched.id, section: matched.section }
    }
    return { classId: '', section: selectedValue }
  }

  const getRowClassSelectValue = (row: { classId: string; section: string }): string => {
    if (row.classId && classById.has(row.classId)) return row.classId
    if (row.section === 'none' || !row.section) return 'none'
    const bySection = activeClasses.find(
      (c) => c.section.toUpperCase() === row.section.toUpperCase()
    )
    return bySection ? bySection.id : `sec:${row.section}`
  }

  useEffect(() => {
    if (!open) return
    void refreshClasses()
    setIsSubmitting(false)
    setShowPasteBox(false)
    setPasteText('')

    if (mode === 'create') {
      const defaultCls = activeClasses[0]
      const initialVal = defaultCls
        ? defaultCls.id
        : `sec:${activeSections[0] || 'A'}`
      setBatchDefaultRole(defaultRole)
      setBatchDefaultClassValue(initialVal)
      setBatchDefaultPassword('')
      setCreateRows([
        makeEmptyCreateRow(
          defaultRole,
          defaultCls?.id || '',
          defaultCls?.section || activeSections[0] || 'A',
          ''
        ),
        makeEmptyCreateRow(
          defaultRole,
          defaultCls?.id || '',
          defaultCls?.section || activeSections[0] || 'A',
          ''
        ),
      ])
    } else {
      setBulkApplyRole('keep')
      setBulkApplyClassValue('keep')
      setBulkApplyClubId('keep')
      setBulkApplyPassword('')
      setEditRows(
        initialEditAccounts.map((acc) => {
          const matchedClass =
            (acc.class_id && classById.get(acc.class_id)) ||
            (acc.section
              ? activeClasses.find(
                  (c) => c.section.toUpperCase() === acc.section!.toUpperCase()
                )
              : undefined)
          return {
            rowKey: acc.id,
            userId: acc.id,
            fullName: acc.full_name || '',
            email: acc.email || '',
            niatId: acc.niat_id || '',
            rollNo: acc.roll_no || '',
            newPassword: '',
            systemRole: acc.system_role,
            classId: matchedClass?.id || '',
            section: matchedClass?.section || acc.section || 'none',
            clubId: acc.club_id || '',
            serverError: null,
          }
        })
      )
    }
  }, [open, mode, defaultRole, initialEditAccounts, activeClasses, activeSections, classById, refreshClasses])

  const existingEmailSet = useMemo(() => {
    const map = new Map<string, string>()
    existingAccounts.forEach((a) => {
      if (a.email) map.set(a.email.trim().toLowerCase(), a.id)
    })
    return map
  }, [existingAccounts])

  const existingRollSet = useMemo(() => {
    const map = new Map<string, string>()
    existingAccounts.forEach((a) => {
      if (a.roll_no) map.set(a.roll_no.trim().toLowerCase(), a.id)
    })
    return map
  }, [existingAccounts])

  const existingNiatSet = useMemo(() => {
    const map = new Map<string, string>()
    existingAccounts.forEach((a) => {
      if (a.niat_id) map.set(a.niat_id.trim().toLowerCase(), a.id)
    })
    return map
  }, [existingAccounts])

  // Client-side validation for Create rows
  const createValidation = useMemo(() => {
    const seenEmails = new Map<string, number>()
    const seenRolls = new Map<string, number>()
    const seenNiats = new Map<string, number>()

    createRows.forEach((r) => {
      const em = r.email.trim().toLowerCase()
      const rl = r.rollNo.trim().toLowerCase()
      const ni = r.niatId.trim().toLowerCase()
      if (em) seenEmails.set(em, (seenEmails.get(em) || 0) + 1)
      if (rl) seenRolls.set(rl, (seenRolls.get(rl) || 0) + 1)
      if (ni) seenNiats.set(ni, (seenNiats.get(ni) || 0) + 1)
    })

    return createRows.map((row) => {
      const parsed = accountCreateSchema.safeParse({
        fullName: row.fullName,
        email: row.email,
        password: row.password,
        systemRole: row.systemRole,
        niatId: row.niatId,
        rollNo: row.rollNo,
        section: row.section,
        clubId: row.clubId || null,
        avatarUrl: null,
      })

      if (!parsed.success) {
        return parsed.error.issues[0].message
      }

      if (
        (row.systemRole === 'student' ||
          row.systemRole === 'president' ||
          row.systemRole === 'vice_president') &&
        row.section === 'none'
      ) {
        return 'Section is required for students & club leaders.'
      }

      const em = row.email.trim().toLowerCase()
      if (existingEmailSet.has(em)) {
        return 'Email already exists in system.'
      }
      if ((seenEmails.get(em) || 0) > 1) {
        return 'Duplicate email in batch.'
      }

      const ni = row.niatId.trim().toLowerCase()
      if (existingNiatSet.has(ni)) {
        return 'NIAT ID already exists in system.'
      }
      if ((seenNiats.get(ni) || 0) > 1) {
        return 'Duplicate NIAT ID in batch.'
      }

      const rl = row.rollNo.trim().toLowerCase()
      if (existingRollSet.has(rl)) {
        return 'Roll / Register Number already exists in system.'
      }
      if ((seenRolls.get(rl) || 0) > 1) {
        return 'Duplicate Roll / Register Number in batch.'
      }

      return null
    })
  }, [createRows, existingEmailSet, existingRollSet, existingNiatSet])

  // Client-side validation for Edit rows
  const editValidation = useMemo(() => {
    const seenEmails = new Map<string, number>()
    const seenRolls = new Map<string, number>()
    const seenNiats = new Map<string, number>()

    editRows.forEach((r) => {
      const em = r.email.trim().toLowerCase()
      const rl = r.rollNo.trim().toLowerCase()
      const ni = r.niatId.trim().toLowerCase()
      if (em) seenEmails.set(em, (seenEmails.get(em) || 0) + 1)
      if (rl) seenRolls.set(rl, (seenRolls.get(rl) || 0) + 1)
      if (ni) seenNiats.set(ni, (seenNiats.get(ni) || 0) + 1)
    })

    return editRows.map((row) => {
      const parsed = accountUpdateSchema.safeParse({
        fullName: row.fullName,
        systemRole: row.systemRole,
        niatId: row.niatId,
        rollNo: row.rollNo,
        section: row.section,
        newEmail: row.email || '',
        newPassword: row.newPassword || '',
        clubId: row.clubId || null,
        avatarUrl: null,
      })

      if (!parsed.success) {
        return parsed.error.issues[0].message
      }

      if (
        (row.systemRole === 'student' ||
          row.systemRole === 'president' ||
          row.systemRole === 'vice_president') &&
        row.section === 'none'
      ) {
        return 'Section is required for students & club leaders.'
      }

      const em = row.email.trim().toLowerCase()
      const existingEmailOwner = existingEmailSet.get(em)
      if (existingEmailOwner && existingEmailOwner !== row.userId) {
        return 'Email belongs to another user.'
      }
      if (em && (seenEmails.get(em) || 0) > 1) {
        return 'Duplicate email in selection.'
      }

      const ni = row.niatId.trim().toLowerCase()
      const existingNiatOwner = existingNiatSet.get(ni)
      if (existingNiatOwner && existingNiatOwner !== row.userId) {
        return 'NIAT ID belongs to another user.'
      }
      if (ni && (seenNiats.get(ni) || 0) > 1) {
        return 'Duplicate NIAT ID in selection.'
      }

      const rl = row.rollNo.trim().toLowerCase()
      const existingRollOwner = existingRollSet.get(rl)
      if (existingRollOwner && existingRollOwner !== row.userId) {
        return 'Roll / Register Number belongs to another user.'
      }
      if (rl && (seenRolls.get(rl) || 0) > 1) {
        return 'Duplicate Roll / Register Number in selection.'
      }

      return null
    })
  }, [editRows, existingEmailSet, existingRollSet, existingNiatSet])

  const handleParsePaste = () => {
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)

    if (lines.length === 0) {
      toast.error('Paste at least one row to import.')
      return
    }

    const allowedRoleValues = assignableRoles.map((r) => r.value)
    const parsed: BulkCreateRow[] = []

    lines.forEach((line, index) => {
      const delimiter = line.includes('\t') ? '\t' : line.includes('|') ? '|' : ','
      const cols = line.split(delimiter).map((c) => c.trim().replace(/^["']|["']$/g, ''))

      // Auto-skip header row if first row contains header words
      if (index === 0) {
        const joined = cols.join(' ').toLowerCase()
        if (
          (joined.includes('name') && joined.includes('email')) ||
          joined.includes('niat id') ||
          joined.includes('roll')
        ) {
          return
        }
      }

      const [
        rawName = '',
        rawEmail = '',
        rawNiatId = '',
        rawRoll = '',
        rawPassword = '',
        rawRole = '',
        rawSection = '',
        rawClub = '',
      ] = cols

      if (!rawName && !rawEmail && !rawNiatId && !rawRoll) return

      const matchedClub = rawClub
        ? clubsList.find(
            (c) =>
              c.name.toLowerCase() === rawClub.toLowerCase() ||
              c.slug.toLowerCase() === rawClub.toLowerCase()
          )
        : undefined

      const defaultResolved = resolveClassSelection(batchDefaultClassValue)
      const directClassMatch = rawSection
        ? activeClasses.find(
            (c) =>
              c.id === rawSection.trim() ||
              c.department.toLowerCase() === rawSection.trim().toLowerCase()
          )
        : undefined
      const parsedSec = directClassMatch
        ? directClassMatch.section
        : rawSection
          ? normalizeSectionToken(rawSection, activeSections)
          : defaultResolved.section
      const resolvedClassForSec =
        directClassMatch ||
        activeClasses.find((c) => c.section.toUpperCase() === parsedSec.toUpperCase())

      parsed.push({
        rowKey: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
        fullName: rawName,
        email: rawEmail,
        niatId: rawNiatId,
        rollNo: rawRoll,
        password: rawPassword || batchDefaultPassword,
        systemRole: rawRole
          ? normalizeRoleToken(rawRole, allowedRoleValues, batchDefaultRole)
          : batchDefaultRole,
        classId: resolvedClassForSec?.id || '',
        section: parsedSec,
        clubId: matchedClub?.id || '',
        serverError: null,
      })
    })

    if (parsed.length === 0) {
      toast.error('No valid data rows detected in pasted text.')
      return
    }

    const nonEmptyExisting = createRows.filter(
      (r) => r.fullName.trim() || r.email.trim() || r.niatId.trim() || r.rollNo.trim()
    )
    setCreateRows([...nonEmptyExisting, ...parsed])
    setPasteText('')
    setShowPasteBox(false)
    toast.success(`Imported ${parsed.length} row${parsed.length === 1 ? '' : 's'} into the queue.`)
  }

  const handleApplyCreateDefaults = () => {
    const resolvedDefault = resolveClassSelection(batchDefaultClassValue)
    const fallbackClass = activeClasses[0]
    const requiresClass =
      batchDefaultRole === 'student' ||
      batchDefaultRole === 'president' ||
      batchDefaultRole === 'vice_president'
    const finalClassId =
      requiresClass && resolvedDefault.section === 'none'
        ? fallbackClass?.id || ''
        : resolvedDefault.classId
    const finalSection =
      requiresClass && resolvedDefault.section === 'none'
        ? fallbackClass?.section || activeSections[0] || 'A'
        : resolvedDefault.section

    setCreateRows((prev) =>
      prev.map((row) => ({
        ...row,
        systemRole: batchDefaultRole,
        classId: finalClassId,
        section: finalSection,
        password: batchDefaultPassword ? row.password || batchDefaultPassword : row.password,
      }))
    )
    toast.success('Applied defaults to queued rows.')
  }

  const handleApplyEditToAll = () => {
    const resolvedBulk =
      bulkApplyClassValue !== 'keep' ? resolveClassSelection(bulkApplyClassValue) : null
    setEditRows((prev) =>
      prev.map((row) => ({
        ...row,
        systemRole:
          bulkApplyRole !== 'keep' ? (bulkApplyRole as SystemRole) : row.systemRole,
        classId: resolvedBulk ? resolvedBulk.classId : row.classId,
        section: resolvedBulk ? resolvedBulk.section : row.section,
        clubId:
          bulkApplyClubId === 'clear'
            ? ''
            : bulkApplyClubId !== 'keep'
              ? bulkApplyClubId
              : row.clubId,
        newPassword: bulkApplyPassword.trim() ? bulkApplyPassword : row.newPassword,
        serverError: null,
      }))
    )
    toast.success(`Applied bulk changes to ${editRows.length} selected account(s).`)
  }

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault()

    // Ignore completely blank trailing rows if there's at least 1 populated row
    const activeEntries = createRows
      .map((row, idx) => ({ row, err: createValidation[idx] }))
      .filter(
        ({ row }) =>
          row.fullName.trim() ||
          row.email.trim() ||
          row.niatId.trim() ||
          row.rollNo.trim() ||
          row.password
      )

    if (activeEntries.length === 0) {
      toast.error('Please fill in at least one account row.')
      return
    }

    const firstInvalid = activeEntries.find((item) => item.err !== null)
    if (firstInvalid) {
      toast.error(`Fix row errors before submitting (${firstInvalid.err})`)
      return
    }

    setIsSubmitting(true)
    try {
      const payload = activeEntries.map(({ row }) => ({
        full_name: row.fullName.trim(),
        email: row.email.trim().toLowerCase(),
        niat_id: row.niatId.trim(),
        roll_no: row.rollNo.trim() || null,
        password: row.password,
        system_role: row.systemRole,
        class_id: isValidUuid(row.classId) ? row.classId : null,
        section: row.section === 'none' ? null : row.section,
        club_id: row.clubId || null,
        avatar_url: null,
      }))

      const { data, error } = await supabase.rpc('admin_create_accounts_batch', {
        p_accounts: payload,
      })

      if (error) {
        toast.error(error.message || 'Bulk account creation failed.')
        return
      }

      const results = parseBatchRpcResults(data)
      const secretEntries = results
        .filter((r) => r.success && r.user_id)
        .map((r) => {
          const matchedRow = activeEntries[r.index]?.row
          return matchedRow?.password && r.user_id
            ? { userId: r.user_id, password: matchedRow.password }
            : null
        })
        .filter((entry): entry is { userId: string; password: string } => entry !== null)
      if (secretEntries.length > 0) {
        void storeAccountSecretAction(secretEntries)
      }

      const succeededCount = results.filter((r) => r.success).length
      const failedItems = results.filter((r) => !r.success)

      await onCompleted()

      if (failedItems.length === 0) {
        toast.success(
          `Successfully created ${succeededCount} account${succeededCount === 1 ? '' : 's'}!`
        )
        onOpenChange(false)
      } else {
        const failedByIndex = new Map(failedItems.map((f) => [f.index, f.error || 'Failed']))
        const remainingRows = activeEntries
          .filter((_, idx) => failedByIndex.has(idx))
          .map((entry, filteredIdx) => {
            const origIdx = activeEntries.findIndex((a) => a.row.rowKey === entry.row.rowKey)
            return {
              ...entry.row,
              serverError: failedByIndex.get(origIdx) || `Failed row ${filteredIdx + 1}`,
            }
          })
        setCreateRows(remainingRows)
        if (succeededCount > 0) {
          toast.warning(
            `Created ${succeededCount} account(s), but ${failedItems.length} failed. Review highlighted rows.`
          )
        } else {
          toast.error(`All ${failedItems.length} row(s) failed. Check highlighted errors.`)
        }
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Unexpected error during bulk creation.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (editRows.length === 0) {
      toast.error('Select at least one account to update.')
      return
    }

    const firstInvalid = editValidation.find((err) => err !== null)
    if (firstInvalid) {
      toast.error(`Fix row errors before saving (${firstInvalid})`)
      return
    }

    setIsSubmitting(true)
    try {
      const payload = editRows.map((row) => ({
        user_id: row.userId,
        full_name: row.fullName.trim(),
        niat_id: row.niatId.trim(),
        roll_no: row.rollNo.trim() || null,
        class_id: isValidUuid(row.classId) ? row.classId : null,
        section: row.section === 'none' ? null : row.section,
        system_role: row.systemRole,
        new_email: row.email.trim() || null,
        new_password: row.newPassword ? row.newPassword : null,
        club_id: row.clubId || null,
        avatar_url: null,
      }))

      const { data, error } = await supabase.rpc('admin_update_accounts_batch', {
        p_updates: payload,
      })

      if (error) {
        toast.error(error.message || 'Bulk account update failed.')
        return
      }

      const results = parseBatchRpcResults(data)
      const secretEntries = results
        .filter((r) => r.success && r.user_id)
        .map((r) => {
          const matchedRow = editRows[r.index]
          return matchedRow?.newPassword && r.user_id
            ? { userId: r.user_id, password: matchedRow.newPassword }
            : null
        })
        .filter((entry): entry is { userId: string; password: string } => entry !== null)
      if (secretEntries.length > 0) {
        void storeAccountSecretAction(secretEntries)
      }

      const succeededCount = results.filter((r) => r.success).length
      const failedItems = results.filter((r) => !r.success)

      await onCompleted()

      if (failedItems.length === 0) {
        toast.success(
          `Successfully updated ${succeededCount} account${succeededCount === 1 ? '' : 's'}!`
        )
        onOpenChange(false)
      } else {
        const failedByIndex = new Map(failedItems.map((f) => [f.index, f.error || 'Update failed']))
        setEditRows((prev) =>
          prev
            .map((row, idx) =>
              failedByIndex.has(idx) ? { ...row, serverError: failedByIndex.get(idx) } : null
            )
            .filter(Boolean) as BulkEditRow[]
        )
        if (succeededCount > 0) {
          toast.warning(
            `Updated ${succeededCount} account(s), but ${failedItems.length} failed. Review highlighted rows.`
          )
        } else {
          toast.error(`Failed to update ${failedItems.length} account(s). Check row errors.`)
        }
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Unexpected error during bulk update.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-w-6xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-4 border-b border-outline-variant/30 shrink-0">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
                {mode === 'create' ? (
                  <>
                    <UserPlus className="w-5 h-5 text-primary" />
                    <span>Bulk Create Accounts</span>
                  </>
                ) : (
                  <>
                    <Users className="w-5 h-5 text-primary" />
                    <span>Bulk Edit Multiple Accounts</span>
                  </>
                )}
              </DialogTitle>
              <DialogDescription className="text-xs text-on-surface-variant mt-1">
                {mode === 'create'
                  ? 'Add multiple accounts at once or paste rows directly from Sheets/CSV. NIAT ID is mandatory for every account.'
                  : `Editing ${editRows.length} selected account${editRows.length === 1 ? '' : 's'} — modify fields inline or apply batch values below.`}
              </DialogDescription>
            </div>
            <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-surface-container text-on-surface font-semibold">
              {mode === 'create' ? `${createRows.length} queued` : `${editRows.length} selected`}
            </span>
          </div>
        </DialogHeader>

        <form
          onSubmit={mode === 'create' ? handleSubmitCreate : handleSubmitEdit}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          {/* Top Controls Strip */}
          <div className="px-6 py-3 bg-surface-container-low/60 border-b border-outline-variant/30 space-y-3 shrink-0">
            {mode === 'create' ? (
              <>
                <div className="flex flex-wrap items-end gap-2.5">
                  <div className="space-y-1 min-w-[130px]">
                    <Label className="text-[11px] font-semibold text-on-surface-variant">
                      Default Role
                    </Label>
                    <Select
                      value={batchDefaultRole}
                      onValueChange={(v) => setBatchDefaultRole(v as SystemRole)}
                    >
                      <SelectTrigger className="h-8 rounded-xl border-outline-variant text-xs bg-surface-container-lowest">
                        <SelectValue />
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

                  <div className="space-y-1 min-w-[140px]">
                    <Label className="text-[11px] font-semibold text-on-surface-variant">
                      Default Class
                    </Label>
                    <Select
                      value={batchDefaultClassValue}
                      onValueChange={setBatchDefaultClassValue}
                    >
                      <SelectTrigger className="h-8 rounded-xl border-outline-variant text-xs bg-surface-container-lowest">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {activeClasses.length > 0
                          ? activeClasses.map((cls) => (
                              <SelectItem key={cls.id} value={cls.id}>
                                {formatClassLabel(cls, true)}
                              </SelectItem>
                            ))
                          : activeSections.map((sec) => (
                              <SelectItem key={sec} value={`sec:${sec}`}>
                                Section {sec}
                              </SelectItem>
                            ))}
                        <SelectItem value="none">None</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1 min-w-[160px] flex-1 max-w-[220px]">
                    <Label className="text-[11px] font-semibold text-on-surface-variant">
                      Default Password (Optional)
                    </Label>
                    <Input
                      type="text"
                      value={batchDefaultPassword}
                      onChange={(e) => setBatchDefaultPassword(e.target.value)}
                      placeholder="Fill empty rows..."
                      className="h-8 rounded-xl border-outline-variant text-xs bg-surface-container-lowest"
                    />
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleApplyCreateDefaults}
                    className="h-8 rounded-xl text-xs border-outline-variant gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5 text-primary" />
                    Apply Defaults
                  </Button>

                  <div className="flex items-center gap-2 ml-auto">
                    <Button
                      type="button"
                      variant={showPasteBox ? 'secondary' : 'outline'}
                      size="sm"
                      onClick={() => setShowPasteBox((v) => !v)}
                      className="h-8 rounded-xl text-xs border-outline-variant gap-1.5"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5 text-primary" />
                      Paste CSV / Sheets
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const resolved = resolveClassSelection(batchDefaultClassValue)
                        setCreateRows((prev) => [
                          ...prev,
                          makeEmptyCreateRow(
                            batchDefaultRole,
                            resolved.classId,
                            resolved.section,
                            batchDefaultPassword
                          ),
                        ])
                      }}
                      className="h-8 rounded-xl text-xs border-outline-variant gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Row
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const resolved = resolveClassSelection(batchDefaultClassValue)
                        setCreateRows((prev) => [
                          ...prev,
                          ...Array.from({ length: 5 }, () =>
                            makeEmptyCreateRow(
                              batchDefaultRole,
                              resolved.classId,
                              resolved.section,
                              batchDefaultPassword
                            )
                          ),
                        ])
                      }}
                      className="h-8 rounded-xl text-xs border-outline-variant gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />5 Rows
                    </Button>
                  </div>
                </div>

                {showPasteBox && (
                  <div className="p-3 rounded-xl bg-surface-container-lowest border border-outline-variant/60 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-on-surface-variant">
                        Columns (comma, tab, or pipe):{' '}
                        <strong className="text-on-surface">
                          Full Name, Institutional Email, NIAT ID, Roll / Reg No, Password, Role, Section, Club
                        </strong>
                      </span>
                    </div>
                    <Textarea
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      rows={4}
                      placeholder={
                        'Arun Kumar\tarun@snsct.org\tN00A00A0123\t713526TS058\tPass@123\tstudent\tA\nPriya Nair\tpriya@snsct.org\tN00A00A0124\t713526TS059\tPass@123\tstudent\tB'
                      }
                      className="text-xs font-mono rounded-xl border-outline-variant"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowPasteBox(false)}
                        className="h-7 text-xs rounded-lg"
                      >
                        Close
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleParsePaste}
                        className="h-7 text-xs rounded-lg bg-primary text-on-primary"
                      >
                        <Check className="w-3 h-3 mr-1" />
                        Parse into Rows
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-wrap items-end gap-2.5">
                <div className="space-y-1 min-w-[130px]">
                  <Label className="text-[11px] font-semibold text-on-surface-variant">
                    Set Role (All)
                  </Label>
                  <Select value={bulkApplyRole} onValueChange={setBulkApplyRole}>
                    <SelectTrigger className="h-8 rounded-xl border-outline-variant text-xs bg-surface-container-lowest">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="keep">Keep per row</SelectItem>
                      {assignableRoles.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1 min-w-[145px]">
                  <Label className="text-[11px] font-semibold text-on-surface-variant">
                    Set Class (All)
                  </Label>
                  <Select value={bulkApplyClassValue} onValueChange={setBulkApplyClassValue}>
                    <SelectTrigger className="h-8 rounded-xl border-outline-variant text-xs bg-surface-container-lowest">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="keep">Keep per row</SelectItem>
                      {activeClasses.length > 0
                        ? activeClasses.map((cls) => (
                            <SelectItem key={cls.id} value={cls.id}>
                              {formatClassLabel(cls, true)}
                            </SelectItem>
                          ))
                        : activeSections.map((sec) => (
                            <SelectItem key={sec} value={`sec:${sec}`}>
                              Section {sec}
                            </SelectItem>
                          ))}
                      <SelectItem value="none">No Specific Class</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1 min-w-[160px]">
                  <Label className="text-[11px] font-semibold text-on-surface-variant">
                    Set Club
                  </Label>
                  <Select value={bulkApplyClubId} onValueChange={setBulkApplyClubId}>
                    <SelectTrigger className="h-8 rounded-xl border-outline-variant text-xs bg-surface-container-lowest">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="keep">Keep per row</SelectItem>
                      <SelectItem value="clear">Clear Club</SelectItem>
                      {clubsList.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1 min-w-[155px] flex-1 max-w-[200px]">
                  <Label className="text-[11px] font-semibold text-on-surface-variant">
                    Reset Password (All)
                  </Label>
                  <Input
                    type="text"
                    value={bulkApplyPassword}
                    onChange={(e) => setBulkApplyPassword(e.target.value)}
                    placeholder="Min 6 chars (optional)"
                    className="h-8 rounded-xl border-outline-variant text-xs bg-surface-container-lowest"
                  />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleApplyEditToAll}
                  className="h-8 rounded-xl text-xs border-outline-variant gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 text-primary" />
                  Apply to All ({editRows.length})
                </Button>
              </div>
            )}
          </div>

          {/* Scrollable Editable Table */}
          <div className="flex-1 overflow-auto p-4">
            {mode === 'create' ? (
              <div className="overflow-x-auto border border-outline-variant/40 rounded-xl">
                <table className="w-full text-left border-collapse min-w-[1060px]">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant/40 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                      <th className="py-2.5 px-2.5 w-8">#</th>
                      <th className="py-2.5 px-2">Full Name *</th>
                      <th className="py-2.5 px-2">Institutional Email *</th>
                      <th className="py-2.5 px-2">NIAT ID *</th>
                      <th className="py-2.5 px-2">Roll / Reg No</th>
                      <th className="py-2.5 px-2">Password *</th>
                      <th className="py-2.5 px-2 w-[140px]">Role</th>
                      <th className="py-2.5 px-2 w-[135px]">Class</th>
                      <th className="py-2.5 px-2 w-[160px]">Club</th>
                      <th className="py-2.5 px-2 w-10 text-center">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30 text-xs">
                    {createRows.map((row, idx) => {
                      const hasContent = Boolean(
                        row.fullName.trim() ||
                          row.email.trim() ||
                          row.niatId.trim() ||
                          row.rollNo.trim() ||
                          row.password
                      )
                      const clientErr = hasContent ? createValidation[idx] : null
                      const rowErr = row.serverError || clientErr

                      return (
                        <React.Fragment key={row.rowKey}>
                          <tr className={rowErr ? 'bg-rose-500/[0.04]' : 'hover:bg-surface-container-low/40'}>
                            <td className="py-2 px-2.5 font-mono text-[11px] text-on-surface-variant">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                value={row.fullName}
                                onChange={(e) =>
                                  setCreateRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, fullName: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Arun Kumar"
                                className="h-8 text-xs rounded-lg border-outline-variant/70"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                type="email"
                                value={row.email}
                                onChange={(e) =>
                                  setCreateRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, email: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                placeholder="arun@snsct.org"
                                className="h-8 text-xs rounded-lg border-outline-variant/70 font-mono"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                value={row.niatId}
                                onChange={(e) =>
                                  setCreateRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, niatId: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                placeholder="N00A00A0123"
                                className="h-8 text-xs rounded-lg border-outline-variant/70 font-mono"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                value={row.rollNo}
                                onChange={(e) =>
                                  setCreateRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, rollNo: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                placeholder="713526TS058"
                                className="h-8 text-xs rounded-lg border-outline-variant/70 font-mono"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                type="text"
                                value={row.password}
                                onChange={(e) =>
                                  setCreateRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, password: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Min 6 chars"
                                className="h-8 text-xs rounded-lg border-outline-variant/70"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <Select
                                value={row.systemRole}
                                onValueChange={(value) =>
                                  setCreateRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? {
                                            ...r,
                                            systemRole: value as SystemRole,
                                            serverError: null,
                                          }
                                        : r
                                    )
                                  )
                                }
                              >
                                <SelectTrigger className="w-full h-8 px-2 rounded-lg border-outline-variant/70 bg-surface-container-lowest text-xs text-on-surface">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {assignableRoles.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="py-2 px-1.5">
                              <Select
                                value={getRowClassSelectValue(row)}
                                onValueChange={(value) => {
                                  const resolved = resolveClassSelection(value)
                                  setCreateRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? {
                                            ...r,
                                            classId: resolved.classId,
                                            section: resolved.section,
                                            serverError: null,
                                          }
                                        : r
                                    )
                                  )
                                }}
                              >
                                <SelectTrigger className="w-full h-8 px-2 rounded-lg border-outline-variant/70 bg-surface-container-lowest text-xs text-on-surface">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {activeClasses.length > 0
                                    ? activeClasses.map((cls) => (
                                        <SelectItem key={cls.id} value={cls.id}>
                                          {formatClassLabel(cls, true)}
                                        </SelectItem>
                                      ))
                                    : activeSections.map((sec) => (
                                        <SelectItem key={sec} value={`sec:${sec}`}>
                                          Sec {sec}
                                        </SelectItem>
                                      ))}
                                  {(row.systemRole === 'developer' || row.systemRole === 'faculty') && (
                                    <SelectItem value="none">None</SelectItem>
                                  )}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="py-2 px-1.5">
                              <Select
                                value={row.clubId || '__none__'}
                                onValueChange={(value) =>
                                  setCreateRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? {
                                            ...r,
                                            clubId: value === '__none__' ? '' : value,
                                            serverError: null,
                                          }
                                        : r
                                    )
                                  )
                                }
                              >
                                <SelectTrigger className="w-full h-8 px-2 rounded-lg border-outline-variant/70 bg-surface-container-lowest text-xs text-on-surface">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__none__">
                                    {row.systemRole === 'president' ||
                                    row.systemRole === 'vice_president'
                                      ? 'Required...'
                                      : 'Optional club...'}
                                  </SelectItem>
                                  {clubsList.map((c) => (
                                    <SelectItem key={c.id} value={c.id}>
                                      {c.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="py-2 px-1.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setCreateRows((prev) =>
                                    prev.length > 1
                                      ? prev.filter((r) => r.rowKey !== row.rowKey)
                                      : prev
                                  )
                                }
                                disabled={createRows.length <= 1 || isSubmitting}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 disabled:opacity-30"
                                title="Remove row"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                          {rowErr && (
                            <tr className="bg-rose-500/[0.05]">
                              <td colSpan={10} className="px-3 py-1 text-[11px] text-rose-600 dark:text-rose-400">
                                <span className="inline-flex items-center gap-1.5 font-medium">
                                  <AlertCircle className="w-3 h-3 shrink-0" />
                                  Row {idx + 1}: {rowErr}
                                </span>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : editRows.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-outline-variant/60 rounded-xl text-on-surface-variant text-xs">
                No accounts selected. Select rows from the Account Directory table first, then click{' '}
                <strong>Bulk Edit Selected</strong>.
              </div>
            ) : (
              <div className="overflow-x-auto border border-outline-variant/40 rounded-xl">
                <table className="w-full text-left border-collapse min-w-[1060px]">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant/40 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant">
                      <th className="py-2.5 px-2.5 w-8">#</th>
                      <th className="py-2.5 px-2">Full Name *</th>
                      <th className="py-2.5 px-2">NIAT ID *</th>
                      <th className="py-2.5 px-2">Roll / Reg No</th>
                      <th className="py-2.5 px-2">Institutional Email</th>
                      <th className="py-2.5 px-2 w-[140px]">Role</th>
                      <th className="py-2.5 px-2 w-[135px]">Class</th>
                      <th className="py-2.5 px-2 w-[165px]">Club</th>
                      <th className="py-2.5 px-2">New Password</th>
                      <th className="py-2.5 px-2 w-10 text-center">Drop</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/30 text-xs">
                    {editRows.map((row, idx) => {
                      const rowErr = row.serverError || editValidation[idx]
                      return (
                        <React.Fragment key={row.rowKey}>
                          <tr className={rowErr ? 'bg-rose-500/[0.04]' : 'hover:bg-surface-container-low/40'}>
                            <td className="py-2 px-2.5 font-mono text-[11px] text-on-surface-variant">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                value={row.fullName}
                                onChange={(e) =>
                                  setEditRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, fullName: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                className="h-8 text-xs rounded-lg border-outline-variant/70"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                value={row.niatId}
                                onChange={(e) =>
                                  setEditRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, niatId: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                placeholder="N00A00A0123"
                                className="h-8 text-xs rounded-lg border-outline-variant/70 font-mono"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                value={row.rollNo}
                                onChange={(e) =>
                                  setEditRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, rollNo: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                placeholder="713526TS058"
                                className="h-8 text-xs rounded-lg border-outline-variant/70 font-mono"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                type="email"
                                value={row.email}
                                onChange={(e) =>
                                  setEditRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, email: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                className="h-8 text-xs rounded-lg border-outline-variant/70 font-mono"
                              />
                            </td>
                            <td className="py-2 px-1.5">
                              <Select
                                value={row.systemRole}
                                onValueChange={(value) =>
                                  setEditRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? {
                                            ...r,
                                            systemRole: value as SystemRole,
                                            serverError: null,
                                          }
                                        : r
                                    )
                                  )
                                }
                              >
                                <SelectTrigger className="w-full h-8 px-2 rounded-lg border-outline-variant/70 bg-surface-container-lowest text-xs text-on-surface">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {assignableRoles.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="py-2 px-1.5">
                              <Select
                                value={getRowClassSelectValue(row)}
                                onValueChange={(value) => {
                                  const resolved = resolveClassSelection(value)
                                  setEditRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? {
                                            ...r,
                                            classId: resolved.classId,
                                            section: resolved.section,
                                            serverError: null,
                                          }
                                        : r
                                    )
                                  )
                                }}
                              >
                                <SelectTrigger className="w-full h-8 px-2 rounded-lg border-outline-variant/70 bg-surface-container-lowest text-xs text-on-surface">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {activeClasses.length > 0
                                    ? activeClasses.map((cls) => (
                                        <SelectItem key={cls.id} value={cls.id}>
                                          {formatClassLabel(cls, true)}
                                        </SelectItem>
                                      ))
                                    : activeSections.map((sec) => (
                                        <SelectItem key={sec} value={`sec:${sec}`}>
                                          Sec {sec}
                                        </SelectItem>
                                      ))}
                                  {(row.systemRole === 'developer' || row.systemRole === 'faculty') && (
                                    <SelectItem value="none">None</SelectItem>
                                  )}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="py-2 px-1.5">
                              <Select
                                value={row.clubId || '__none__'}
                                onValueChange={(value) =>
                                  setEditRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? {
                                            ...r,
                                            clubId: value === '__none__' ? '' : value,
                                            serverError: null,
                                          }
                                        : r
                                    )
                                  )
                                }
                              >
                                <SelectTrigger className="w-full h-8 px-2 rounded-lg border-outline-variant/70 bg-surface-container-lowest text-xs text-on-surface">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__none__">
                                    {row.systemRole === 'president' ||
                                    row.systemRole === 'vice_president'
                                      ? 'Required...'
                                      : 'None'}
                                  </SelectItem>
                                  {clubsList.map((c) => (
                                    <SelectItem key={c.id} value={c.id}>
                                      {c.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="py-2 px-1.5">
                              <Input
                                type="text"
                                value={row.newPassword}
                                onChange={(e) =>
                                  setEditRows((prev) =>
                                    prev.map((r) =>
                                      r.rowKey === row.rowKey
                                        ? { ...r, newPassword: e.target.value, serverError: null }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Unchanged"
                                className="h-8 text-xs rounded-lg border-outline-variant/70"
                              />
                            </td>
                            <td className="py-2 px-1.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditRows((prev) =>
                                    prev.length > 1
                                      ? prev.filter((r) => r.rowKey !== row.rowKey)
                                      : prev
                                  )
                                }
                                disabled={editRows.length <= 1 || isSubmitting}
                                className="p-1.5 rounded-lg text-on-surface-variant hover:text-rose-500 hover:bg-rose-500/10 disabled:opacity-30"
                                title="Remove from selection"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                          {rowErr && (
                            <tr className="bg-rose-500/[0.05]">
                              <td colSpan={10} className="px-3 py-1 text-[11px] text-rose-600 dark:text-rose-400">
                                <span className="inline-flex items-center gap-1.5 font-medium">
                                  <AlertCircle className="w-3 h-3 shrink-0" />
                                  {row.fullName || `Row ${idx + 1}`}: {rowErr}
                                </span>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <DialogFooter className="px-6 py-4 border-t border-outline-variant/30 bg-surface-container-low/40 shrink-0 flex items-center justify-between gap-3">
            <div className="text-[11px] text-on-surface-variant flex items-center gap-1.5 mr-auto">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>
                {mode === 'create'
                  ? 'Valid accounts are provisioned cleanly even if another row has an error.'
                  : 'Club leadership & system roles sync automatically when saving.'}
              </span>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || (mode === 'edit' && editRows.length === 0)}
              className="rounded-xl text-xs bg-primary text-on-primary hover:bg-primary/90 gap-1.5"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {mode === 'create'
                ? 'Create All Queued Accounts'
                : `Save Changes (${editRows.length})`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
