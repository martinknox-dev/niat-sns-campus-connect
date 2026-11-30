'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Layers,
  Plus,
  Search,
  Settings2,
  Trash2,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  Crown,
  Award,
  Users,
  UserPlus,
  ArrowRightLeft,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { logClientAction } from '@/lib/auditLogger'
import { ClubManagementGridSkeleton } from '@/components/skeletons/CampusSkeletons'
import type { Club } from '@/types/database.types'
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
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { formatDateWithTime } from '@/lib/dateUtils'
import { getInitials, slugify } from '@/lib/utils'
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog'
import { ClubMembersDialog } from '@/components/modals/ClubMembersDialog'
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown'
import { StudentSelectDropdown, type StudentOption } from '@/components/ui/student-select-dropdown'
import { SupabaseFileDropzone } from '@/components/ui/supabase-file-dropzone'

export type ClubDevSortOption = 'name-asc' | 'name-desc' | 'newest' | 'oldest';

const CLUB_DEV_SORT_OPTIONS: SortOption<ClubDevSortOption>[] = [
  { value: 'name-asc', label: 'Name: A–Z' },
  { value: 'name-desc', label: 'Name: Z–A' },
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
];

interface ClubWithLeadership extends Club {
  president_name?: string | null
  vice_president_name?: string | null
  member_count?: number
}

interface UserCandidate {
  id: string
  full_name: string
  roll_no: string | null
  system_role: string
}

export function ClubManagementView() {
  const [supabase] = useState(() => createClient())
  const { user: currentProfile, refreshProfile } = useAuth()

  const [clubs, setClubs] = useState<ClubWithLeadership[]>([])
  const [studentCandidates, setStudentCandidates] = useState<UserCandidate[]>([])
  const [occupiedMemberships, setOccupiedMemberships] = useState<
    Record<string, { clubId: string; clubName: string; role: string }>
  >({})
  const [leaderSwitchPrompt, setLeaderSwitchPrompt] = useState<{
    student: StudentOption
    fromClubName: string
    fromRole: string
    field: 'add_president' | 'add_vp' | 'edit_president' | 'edit_vp'
    targetClubName: string
  } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortOption, setSortOption] = useState<ClubDevSortOption>('name-asc')

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [selectedClub, setSelectedClub] = useState<ClubWithLeadership | null>(null)
  const [membersClub, setMembersClub] = useState<ClubWithLeadership | null>(null)

  // Form states
  const [actionLoading, setActionLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  // Add Form fields
  const [clubName, setClubName] = useState('')
  const [clubSlug, setClubSlug] = useState('')
  const [clubTag, setClubTag] = useState('')
  const [clubDescription, setClubDescription] = useState('')
  const [clubLogoUrl, setClubLogoUrl] = useState('')
  const [clubPresidentId, setClubPresidentId] = useState<string>('')
  const [clubVicePresidentId, setClubVicePresidentId] = useState<string>('')
  const [candidateSearchQuery, setCandidateSearchQuery] = useState('')

  // Edit Form fields
  const [editName, setEditName] = useState('')
  const [editSlug, setEditSlug] = useState('')
  const [editTag, setEditTag] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editLogoUrl, setEditLogoUrl] = useState('')
  const [editPresidentId, setEditPresidentId] = useState<string>('')
  const [editVicePresidentId, setEditVicePresidentId] = useState<string>('')
  const [editCandidateSearchQuery, setEditCandidateSearchQuery] = useState('')

  const isValidUrl = (url: string) => {
    if (!url) return true
    try {
      const full = url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`
      const parsed = new URL(full)
      return Boolean(parsed.hostname && parsed.hostname.includes('.'))
    } catch {
      return false
    }
  }

  const filteredStudentCandidates = useMemo(() => {
    const q = candidateSearchQuery.trim().toLowerCase()
    if (!q) return studentCandidates
    return studentCandidates.filter(
      (s) =>
        s.full_name?.toLowerCase().includes(q) ||
        (s.roll_no && s.roll_no.toLowerCase().includes(q))
    )
  }, [studentCandidates, candidateSearchQuery])

  const editFilteredCandidates = useMemo(() => {
    const q = editCandidateSearchQuery.trim().toLowerCase()
    if (!q) return studentCandidates
    return studentCandidates.filter(
      (s) =>
        s.id === editPresidentId ||
        s.id === editVicePresidentId ||
        s.full_name?.toLowerCase().includes(q) ||
        (s.roll_no && s.roll_no.toLowerCase().includes(q))
    )
  }, [studentCandidates, editCandidateSearchQuery, editPresidentId, editVicePresidentId])

  const fetchClubs = useCallback(async () => {
    try {
      setIsLoading(true)
      setErrorMessage(null)

      // Fetch clubs with president and vice president profiles + membership counts
      const [{ data, error }, { data: membershipRows }] = await Promise.all([
        supabase
          .from('clubs')
          .select(`
            id,
            name,
            slug,
            tag,
            description,
            logo_url,
            president_id,
            vice_president_id,
            created_at,
            president:profiles!clubs_president_id_fkey(full_name),
            vice_president:profiles!clubs_vice_president_id_fkey(full_name)
          `)
          .order('name', { ascending: true }),
        supabase.from('club_memberships').select('club_id, user_id, role'),
      ])

      if (error) {
        console.error('Error fetching clubs:', error)
        setErrorMessage(error.message)
      } else if (data) {
        const countMap = new Map<string, number>()
        const clubNameById = new Map<string, string>()
        const occupiedMap: Record<string, { clubId: string; clubName: string; role: string }> = {}

        data.forEach((c: any) => {
          clubNameById.set(c.id, c.name)
          if (c.president_id) {
            occupiedMap[c.president_id] = { clubId: c.id, clubName: c.name, role: 'president' }
          }
          if (c.vice_president_id) {
            occupiedMap[c.vice_president_id] = {
              clubId: c.id,
              clubName: c.name,
              role: 'vice_president',
            }
          }
        })

        ;(membershipRows || []).forEach((m: { club_id: string; user_id: string; role: string }) => {
          countMap.set(m.club_id, (countMap.get(m.club_id) || 0) + 1)
          if (!occupiedMap[m.user_id]) {
            occupiedMap[m.user_id] = {
              clubId: m.club_id,
              clubName: clubNameById.get(m.club_id) || 'Another Club',
              role: m.role || 'member',
            }
          }
        })
        setOccupiedMemberships(occupiedMap)

        const mapped: ClubWithLeadership[] = data.map((item: any) => ({
          id: item.id,
          name: item.name,
          slug: item.slug,
          tag: item.tag || null,
          description: item.description,
          logo_url: item.logo_url,
          president_id: item.president_id,
          vice_president_id: item.vice_president_id,
          created_at: item.created_at,
          president_name: item.president?.full_name || null,
          vice_president_name: item.vice_president?.full_name || null,
          member_count: countMap.get(item.id) || 0,
        }))
        setClubs(mapped)
      }

      // Fetch student / leader candidates for President and Vice President
      const { data: candidateData } = await supabase
        .from('profiles')
        .select('id, full_name, roll_no, system_role')
        .in('system_role', ['student', 'president', 'vice_president'])
        .order('full_name', { ascending: true })

      if (candidateData) {
        setStudentCandidates(candidateData)
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to load clubs.')
    } finally {
      setIsLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    fetchClubs()
  }, [fetchClubs])

  const filteredClubs = useMemo(() => {
    return clubs
      .filter((c) => {
        const query = searchTerm.toLowerCase().trim()
        return (
          !query ||
          c.name.toLowerCase().includes(query) ||
          c.slug.toLowerCase().includes(query) ||
          c.tag?.toLowerCase().includes(query) ||
          c.description?.toLowerCase().includes(query) ||
          c.president_name?.toLowerCase().includes(query) ||
          c.vice_president_name?.toLowerCase().includes(query)
        )
      })
      .sort((a, b) => {
        switch (sortOption) {
          case 'name-asc':
            return a.name.localeCompare(b.name)
          case 'name-desc':
            return b.name.localeCompare(a.name)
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
  }, [clubs, searchTerm, sortOption])

  // Auto-generate slug from name
  const handleNameChange = (val: string) => {
    setClubName(val)
    const generated = val
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    setClubSlug(generated)
  }

  const handleOpenAdd = () => {
    setClubName('')
    setClubSlug('')
    setClubTag('')
    setClubDescription('')
    setClubLogoUrl('')
    setClubPresidentId('')
    setClubVicePresidentId('')
    setCandidateSearchQuery('')
    setErrorMessage(null)
    setSuccessMessage(null)
    setIsAddOpen(true)
  }

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (!clubName.trim() || !clubSlug.trim() || !clubTag.trim()) {
      setErrorMessage('Club name, unique slug, and tag identifier are required.')
      return
    }

    if (clubLogoUrl.trim() && !isValidUrl(clubLogoUrl.trim())) {
      setErrorMessage('Please enter a valid logo URL (e.g. https://.../logo.png)')
      return
    }

    setActionLoading(true)
    try {
      const { data: newClub, error } = await supabase
        .from('clubs')
        .insert({
          name: clubName.trim(),
          slug: clubSlug.trim().toLowerCase(),
          tag: clubTag.trim() || null,
          description: clubDescription.trim() || null,
          logo_url: clubLogoUrl.trim() || null,
          president_id: clubPresidentId ? clubPresidentId : null,
          vice_president_id: clubVicePresidentId ? clubVicePresidentId : null,
        })
        .select()
        .single()

      if (error) {
        setErrorMessage(error.message)
      } else {
        // DB trigger trg_sync_clubs_leadership handles memberships + system_role sync; upsert as safety net
        if (clubPresidentId) {
          await supabase.from('club_memberships').upsert(
            {
              club_id: newClub.id,
              user_id: clubPresidentId,
              role: 'president',
            },
            { onConflict: 'club_id,user_id' }
          )
        }

        if (clubVicePresidentId && clubVicePresidentId !== clubPresidentId) {
          await supabase.from('club_memberships').upsert(
            {
              club_id: newClub.id,
              user_id: clubVicePresidentId,
              role: 'vice_president',
            },
            { onConflict: 'club_id,user_id' }
          )
        }

        await refreshProfile()

        await logClientAction(supabase, {
          actionType: 'club.create',
          category: 'club',
          description: `Created club: ${clubName.trim()}`,
          metadata: {
            club_id: newClub.id,
            slug: newClub.slug,
            president_id: clubPresidentId || null,
          },
        })

        setSuccessMessage(`Club "${clubName}" created successfully!`)
        setIsAddOpen(false)
        await fetchClubs()
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to create club.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleOpenEdit = (club: ClubWithLeadership) => {
    setSelectedClub(club)
    setEditName(club.name)
    setEditSlug(club.slug)
    setEditTag(club.tag || '')
    setEditDescription(club.description || '')
    setEditLogoUrl(club.logo_url || '')
    setEditPresidentId(club.president_id || '')
    setEditVicePresidentId(club.vice_president_id || '')
    setEditCandidateSearchQuery('')
    setErrorMessage(null)
    setSuccessMessage(null)
    setIsEditOpen(true)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedClub) return
    setErrorMessage(null)

    if (!editName.trim() || !editSlug.trim() || !editTag.trim()) {
      setErrorMessage('Club name, unique slug, and tag identifier are required.')
      return
    }

    if (editLogoUrl.trim() && !isValidUrl(editLogoUrl.trim())) {
      setErrorMessage('Please enter a valid logo URL (e.g. https://.../logo.png)')
      return
    }

    setActionLoading(true)
    try {
      const { error } = await supabase
        .from('clubs')
        .update({
          name: editName.trim(),
          slug: editSlug.trim().toLowerCase(),
          tag: editTag.trim() || null,
          description: editDescription.trim() || null,
          logo_url: editLogoUrl.trim() || null,
          president_id: editPresidentId ? editPresidentId : null,
          vice_president_id: editVicePresidentId ? editVicePresidentId : null,
        })
        .eq('id', selectedClub.id)

      if (error) {
        setErrorMessage(error.message)
      } else {
        // DB triggers handle club_memberships demotion/promotion + profiles.system_role sync automatically
        await refreshProfile()

        await logClientAction(supabase, {
          actionType: 'club.update',
          category: 'club',
          description: `Updated club details for "${editName.trim()}"`,
          metadata: {
            club_id: selectedClub.id,
            slug: editSlug,
            president_id: editPresidentId || null,
          },
        })

        setSuccessMessage(`Club "${editName}" updated successfully!`)
        setIsEditOpen(false)
        await fetchClubs()
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to update club.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleOpenDelete = (club: ClubWithLeadership) => {
    setSelectedClub(club)
    setErrorMessage(null)
    setIsDeleteOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!selectedClub) return
    setActionLoading(true)

    try {
      const { error } = await supabase.from('clubs').delete().eq('id', selectedClub.id)

      if (error) {
        setErrorMessage(error.message)
      } else {
        await logClientAction(supabase, {
          actionType: 'club.delete',
          category: 'club',
          description: `Deleted club: "${selectedClub.name}"`,
          metadata: {
            club_id: selectedClub.id,
            slug: selectedClub.slug,
          },
        })

        setSuccessMessage(`Club "${selectedClub.name}" deleted.`)
        setIsDeleteOpen(false)
        await fetchClubs()
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to delete club.')
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-sans text-on-surface">Club Management</h2>
              <p className="text-sm text-on-surface-variant font-sans">
                Create, update, and manage official campus club organizations and student leadership
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchClubs}
            disabled={isLoading}
            className="rounded-xl border-outline-variant"
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          <Button
            onClick={handleOpenAdd}
            size="sm"
            className="bg-primary text-on-primary hover:bg-primary/90 rounded-xl shadow-xs"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Add Club
          </Button>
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

      {/* Search Bar & Sort */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search clubs, presidents, or slugs..."
              className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-sm"
            />
          </div>
          <SortDropdown
            options={CLUB_DEV_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
        <span className="font-mono text-xs text-on-surface-variant">
          Total: <strong className="text-on-surface">{clubs.length}</strong> clubs
        </span>
      </div>

      {/* Clubs Grid / Cards */}
      {isLoading ? (
        <ClubManagementGridSkeleton count={6} />
      ) : filteredClubs.length === 0 ? (
        <div className="py-16 text-center text-on-surface-variant bg-surface-container-lowest rounded-2xl border border-outline-variant/60">
          <Layers className="w-10 h-10 mx-auto text-outline mb-2" />
          <p className="text-sm font-medium">No clubs found matching criteria</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredClubs.map((club) => {
            const initials = getInitials(club.name, 'CL')
            return (
              <div
                key={club.id}
                className="group relative flex flex-col justify-between bg-surface-container-lowest rounded-2xl border border-outline-variant/60 p-5 shadow-xs hover:border-primary/40 hover:shadow-sm transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    {/* Club Logo / Fallback Letter Avatar */}
                    {club.logo_url ? (
                      <img
                        src={club.logo_url}
                        alt={club.name}
                        className="w-12 h-12 rounded-xl object-cover ring-1 ring-outline-variant shrink-0"
                        onError={(e) => {
                          ;(e.target as HTMLElement).style.display = 'none'
                        }}
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary/80 to-primary text-on-primary font-bold font-sans text-sm flex items-center justify-center shrink-0 shadow-xs tracking-wider">
                        {initials}
                      </div>
                    )}

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setMembersClub(club)}
                        className="h-8 px-2 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10 text-xs font-medium gap-1"
                        title="Manage Club Members"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Members</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(club)}
                        className="h-8 w-8 p-0 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                        title="Edit Club"
                      >
                        <Settings2 className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenDelete(club)}
                        className="h-8 w-8 p-0 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title="Delete Club"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  <h3 className="font-bold text-base font-sans text-on-surface line-clamp-1">
                    {club.name}
                  </h3>
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className="font-mono text-xs text-primary">/{club.slug}</span>
                    {club.tag && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                        Tag: {club.tag}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-on-surface-variant line-clamp-2 leading-relaxed mb-4">
                    {club.description || 'No description provided yet.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-surface-container space-y-1.5 text-xs">
                  {/* President badge */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-on-surface-variant flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      President:
                    </span>
                    <strong className="text-on-surface font-sans truncate">
                      {club.president_name || <span className="text-outline font-normal">Unassigned</span>}
                    </strong>
                  </div>

                  {/* Vice President badge */}
                  {club.vice_president_name && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-on-surface-variant flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                        Vice President:
                      </span>
                      <strong className="text-on-surface font-sans truncate">
                        {club.vice_president_name}
                      </strong>
                    </div>
                  )}

                  {/* Member count & roster link */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-on-surface-variant flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-primary shrink-0" />
                      Members:
                    </span>
                    <button
                      type="button"
                      onClick={() => setMembersClub(club)}
                      className="font-mono text-xs font-medium text-primary hover:underline"
                    >
                      {club.member_count ?? 0} {(club.member_count ?? 0) === 1 ? 'student' : 'students'}
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* ADD CLUB DIALOG */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface">
              Add New Campus Club
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Register an official student guild or technical chapter and assign leadership
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Club Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={clubName}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Robotics & Automation Club"
                required
                className="rounded-xl border-outline-variant"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Slug identifier <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={clubSlug}
                onChange={(e) => setClubSlug(e.target.value)}
                placeholder="robotics-club"
                required
                className="rounded-xl border-outline-variant font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Club Tag / Identifier <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={clubTag}
                onChange={(e) => setClubTag(e.target.value)}
                placeholder="e.g. General, Robotics, GenAI, Sports"
                className="rounded-xl border-outline-variant text-xs"
                required
              />
              <p className="text-[11px] text-on-surface-variant">
                Clean short name used in dropdowns, event category filters, and cross-module referencing (e.g. &apos;General&apos; for NxtWave General Council).
              </p>
            </div>

            {/* Club President (Mandatory or Recommended) */}
            <div className="space-y-1.5 p-3 rounded-xl bg-surface-container-low border border-surface-container">
              <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5 mb-1">
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                Club President <span className="text-rose-500">*</span>
              </Label>
              <StudentSelectDropdown
                value={clubPresidentId}
                onChange={(id) => setClubPresidentId(id)}
                placeholder="Select President from students / leaders..."
                required
                occupiedMemberships={occupiedMemberships}
                onSelectOtherClubMember={(student, info) =>
                  setLeaderSwitchPrompt({
                    student,
                    fromClubName: info.clubName,
                    fromRole: info.role,
                    field: 'add_president',
                    targetClubName: clubName.trim() || 'this new club',
                  })
                }
              />
            </div>

            {/* Club Vice President (Optional) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between mb-1">
                <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-indigo-500" />
                  Vice President
                </Label>
                <span className="text-[11px] text-on-surface-variant font-mono">Optional</span>
              </div>
              <StudentSelectDropdown
                value={clubVicePresidentId}
                onChange={(id) => setClubVicePresidentId(id)}
                placeholder="None / Assign Later"
                occupiedMemberships={occupiedMemberships}
                onSelectOtherClubMember={(student, info) =>
                  setLeaderSwitchPrompt({
                    student,
                    fromClubName: info.clubName,
                    fromRole: info.role,
                    field: 'add_vp',
                    targetClubName: clubName.trim() || 'this new club',
                  })
                }
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">Description</Label>
                <span className="text-[11px] text-on-surface-variant font-mono">Optional</span>
              </div>
              <Textarea
                value={clubDescription}
                onChange={(e) => setClubDescription(e.target.value)}
                placeholder="Focus, mission, and activities of the club..."
                rows={3}
                className="rounded-xl border-outline-variant text-xs resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <SupabaseFileDropzone
                bucket="club-logos"
                folder="logos"
                value={clubLogoUrl}
                onChange={setClubLogoUrl}
                acceptMode="image"
                previewShape="square"
                label="Club Logo (Optional)"
                hint="PNG, JPG, WebP, or SVG • Fallback letter avatar if empty"
              />
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAddOpen(false)}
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
                Create Club
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT CLUB DIALOG */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface">
              Edit Club Details
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Update branding, mission, and assigned leadership
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Club Name <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                className="rounded-xl border-outline-variant"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Slug identifier <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={editSlug}
                onChange={(e) => setEditSlug(e.target.value)}
                required
                className="rounded-xl border-outline-variant font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Club Tag / Identifier <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={editTag}
                onChange={(e) => setEditTag(e.target.value)}
                placeholder="e.g. General, Robotics, GenAI, Sports"
                className="rounded-xl border-outline-variant text-xs"
                required
              />
              <p className="text-[11px] text-on-surface-variant">
                Clean short name used in dropdowns, event category filters, and cross-module referencing.
              </p>
            </div>

            {/* Club President */}
            <div className="space-y-1.5 p-3 rounded-xl bg-surface-container-low border border-surface-container">
              <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5 mb-1">
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                Club President
              </Label>
              <StudentSelectDropdown
                value={editPresidentId}
                onChange={(id) => setEditPresidentId(id)}
                placeholder="None / Unassigned"
                occupiedMemberships={occupiedMemberships}
                currentClubId={selectedClub?.id}
                onSelectOtherClubMember={(student, info) =>
                  setLeaderSwitchPrompt({
                    student,
                    fromClubName: info.clubName,
                    fromRole: info.role,
                    field: 'edit_president',
                    targetClubName: editName.trim() || selectedClub?.name || 'this club',
                  })
                }
              />
            </div>

            {/* Club Vice President */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between mb-1">
                <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-indigo-500" />
                  Vice President
                </Label>
                <span className="text-[11px] text-on-surface-variant font-mono">Optional</span>
              </div>
              <StudentSelectDropdown
                value={editVicePresidentId}
                onChange={(id) => setEditVicePresidentId(id)}
                placeholder="None / Unassigned"
                occupiedMemberships={occupiedMemberships}
                currentClubId={selectedClub?.id}
                onSelectOtherClubMember={(student, info) =>
                  setLeaderSwitchPrompt({
                    student,
                    fromClubName: info.clubName,
                    fromRole: info.role,
                    field: 'edit_vp',
                    targetClubName: editName.trim() || selectedClub?.name || 'this club',
                  })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Description</Label>
              <Textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                rows={3}
                className="rounded-xl border-outline-variant text-xs resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <SupabaseFileDropzone
                bucket="club-logos"
                folder="logos"
                value={editLogoUrl}
                onChange={setEditLogoUrl}
                acceptMode="image"
                previewShape="square"
                label="Club Logo (Optional)"
                hint="PNG, JPG, WebP, or SVG • Fallback letter avatar if empty"
              />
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

      {/* CLUB MEMBERS MANAGEMENT DIALOG */}
      <ClubMembersDialog
        club={membersClub}
        isOpen={Boolean(membersClub)}
        onClose={() => setMembersClub(null)}
        canManage={true}
        onMembershipChanged={fetchClubs}
      />

      {/* DELETE CLUB CONFIRMATION */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Delete Club"
        confirmLabel="Delete Club"
        isLoading={actionLoading}
        description={
          <>
            Are you sure you want to permanently delete the club{' '}
            <strong className="text-on-surface">{selectedClub?.name}</strong>?
            <br />
            <br />
            All notices and memberships linked to this club will also be deleted immediately.
          </>
        }
      />

      {/* SWITCH CLUB CONFIRMATION DIALOG FOR LEADERSHIP PICKERS */}
      <Dialog
        open={Boolean(leaderSwitchPrompt)}
        onOpenChange={(open) => {
          if (!open) setLeaderSwitchPrompt(null)
        }}
      >
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Switch Student to This Club?</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant leading-relaxed pt-1">
              <strong className="text-on-surface">{leaderSwitchPrompt?.student.full_name}</strong>{' '}
              is currently in{' '}
              <strong className="text-on-surface">{leaderSwitchPrompt?.fromClubName}</strong>.
              Since a student can only belong to one club at a time, assigning them to{' '}
              <strong className="text-on-surface">{leaderSwitchPrompt?.targetClubName}</strong> will
              switch them out of{' '}
              <strong className="text-on-surface">{leaderSwitchPrompt?.fromClubName}</strong> when
              you save.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLeaderSwitchPrompt(null)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!leaderSwitchPrompt) return
                const id = leaderSwitchPrompt.student.id
                if (leaderSwitchPrompt.field === 'add_president') setClubPresidentId(id)
                else if (leaderSwitchPrompt.field === 'add_vp') setClubVicePresidentId(id)
                else if (leaderSwitchPrompt.field === 'edit_president') setEditPresidentId(id)
                else if (leaderSwitchPrompt.field === 'edit_vp') setEditVicePresidentId(id)
                setLeaderSwitchPrompt(null)
              }}
              className="rounded-xl text-xs bg-primary text-on-primary hover:bg-primary/90 gap-1.5"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Switch to This Club</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
