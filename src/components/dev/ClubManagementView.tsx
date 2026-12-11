'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import Image from 'next/image'
import {
  Layers,
  Plus,
  Settings2,
  Trash2,
  RefreshCw,
  Loader2,
  Crown,
  Award,
  Users,
  UserPlus,
  ArrowRightLeft,
} from 'lucide-react'
import { toast } from 'sonner'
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
import { buildClubOccupancyMap } from '@/lib/clubRoster'
import { getErrorMessage, getInitials, slugify } from '@/lib/utils'
import { extractDistinctOptions } from '@/lib/filterUtils'
import { clubSchema } from '@/lib/validations'
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog'
import { ClubMembersDialog } from '@/components/modals/ClubMembersDialog'
import { clearClubsMemoryCache } from '@/components/views/ClubsDirectoryView'
import { clearStudentSelectDropdownCache } from '@/components/ui/student-select-dropdown'
import { PageHeaderCard } from '@/components/shared/PageHeaderCard'
import { FilterToolbar } from '@/components/shared/FilterToolbar'
import { FacetSelect } from '@/components/shared/FacetSelect'
import { EmptyState } from '@/components/shared/EmptyState'
import { FormErrorAlert } from '@/components/shared/FormErrorAlert'
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown'
import { StudentSelectDropdown, type StudentOption } from '@/components/ui/student-select-dropdown'
import { GeminiImagePlaceholder } from '@/components/shared/CampusImage'

function ClubLogoAvatar({ logoUrl, name, initials }: { logoUrl?: string | null; name: string; initials: string }) {
  const [imageError, setImageError] = useState(false)
  const [imageLoaded, setImageLoaded] = useState(false)

  useEffect(() => {
    setImageError(false)
    setImageLoaded(false)
  }, [logoUrl])

  const showImage = Boolean(logoUrl && !imageError)

  return (
    <div className="relative w-12 h-12 rounded-xl bg-gradient-to-br from-primary/80 to-primary text-on-primary font-bold font-sans text-sm flex items-center justify-center shrink-0 shadow-xs tracking-wider overflow-hidden ring-1 ring-outline-variant">
      {showImage && !imageLoaded && <GeminiImagePlaceholder variant="subtle" />}
      <span className="relative z-10" aria-hidden={showImage && imageLoaded}>{initials}</span>
      {showImage && logoUrl && (
        <Image
          src={logoUrl}
          alt={name}
          width={48}
          height={48}
          unoptimized
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageError(true)}
          className={`absolute inset-0 z-20 w-full h-full object-cover transition-opacity duration-300 ${
            imageLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  )
}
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

export function ClubManagementView() {
  const [supabase] = useState(() => createClient())
  const { refreshProfile } = useAuth()

  const [clubs, setClubs] = useState<ClubWithLeadership[]>([])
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
  const [tagFilter, setTagFilter] = useState('all')
  const [leadershipFilter, setLeadershipFilter] = useState('all')

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [selectedClub, setSelectedClub] = useState<ClubWithLeadership | null>(null)
  const [membersClub, setMembersClub] = useState<ClubWithLeadership | null>(null)

  // Form states
  const [actionLoading, setActionLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Add Form fields
  const [clubName, setClubName] = useState('')
  const [clubSlug, setClubSlug] = useState('')
  const [clubTag, setClubTag] = useState('')
  const [clubDescription, setClubDescription] = useState('')
  const [clubLogoUrl, setClubLogoUrl] = useState('')
  const [clubPresidentId, setClubPresidentId] = useState<string>('')
  const [clubVicePresidentId, setClubVicePresidentId] = useState<string>('')

  // Edit Form fields
  const [editName, setEditName] = useState('')
  const [editSlug, setEditSlug] = useState('')
  const [editTag, setEditTag] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editLogoUrl, setEditLogoUrl] = useState('')
  const [editPresidentId, setEditPresidentId] = useState<string>('')
  const [editVicePresidentId, setEditVicePresidentId] = useState<string>('')

  const fetchClubs = useCallback(async () => {
    try {
      setIsLoading(true)
      setErrorMessage(null)

      // Fetch clubs + membership counts, then resolve leader names via public_profile_directory
      const [{ data, error }, { data: membershipRows }] = await Promise.all([
        supabase
          .from('clubs')
          .select('id, name, slug, tag, description, logo_url, president_id, vice_president_id, created_at')
          .order('name', { ascending: true }),
        supabase.from('club_memberships').select('club_id, user_id, role'),
      ])

      if (error) {
        console.error('Error fetching clubs:', error)
        setErrorMessage(error.message)
      } else if (data) {
        const typedClubs = data as Club[]
        const leaderIds = Array.from(
          new Set(
            typedClubs
              .flatMap((c) => [c.president_id, c.vice_president_id])
              .filter((id): id is string => Boolean(id))
          )
        )
        const { data: leaderProfiles } =
          leaderIds.length > 0
            ? await supabase
                .from('public_profile_directory')
                .select('id, full_name')
                .in('id', leaderIds)
            : { data: [] as Array<{ id: string | null; full_name: string | null }> }

        const leaderNameMap = new Map(
          (leaderProfiles || [])
            .filter((p): p is { id: string; full_name: string | null } => Boolean(p.id))
            .map((p) => [p.id, p.full_name])
        )

        const { occupiedMap, countMap } = buildClubOccupancyMap(
          typedClubs,
          (membershipRows || []) as { club_id: string; user_id: string; role: string }[]
        )
        setOccupiedMemberships(occupiedMap)

        const mapped: ClubWithLeadership[] = typedClubs.map((item) => ({
          id: item.id,
          name: item.name,
          slug: item.slug,
          tag: item.tag || null,
          description: item.description,
          logo_url: item.logo_url,
          president_id: item.president_id,
          vice_president_id: item.vice_president_id,
          created_at: item.created_at,
          president_name: item.president_id ? leaderNameMap.get(item.president_id) || null : null,
          vice_president_name: item.vice_president_id
            ? leaderNameMap.get(item.vice_president_id) || null
            : null,
          member_count: countMap.get(item.id) || 0,
        }))
        setClubs(mapped)
      }
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Failed to load clubs.'))
    } finally {
      setIsLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    void fetchClubs()

    let debounceTimer: ReturnType<typeof setTimeout> | null = null
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        void fetchClubs()
      }, 350)
    }

    const channel = supabase
      .channel('realtime:club_management_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clubs' }, scheduleSync)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_memberships' },
        scheduleSync
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, scheduleSync)
      .subscribe()

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer)
      supabase.removeChannel(channel)
    }
  }, [fetchClubs, supabase])

  const tagOptions = useMemo(
    () =>
      extractDistinctOptions(clubs.map((c) => c.tag)).map((tag) => ({
        value: tag,
        label: tag,
      })),
    [clubs]
  )

  const leadershipOptions = useMemo(() => {
    const hasBoth = clubs.some((c) => Boolean(c.president_id && c.vice_president_id))
    const hasPartial = clubs.some((c) => !c.president_id || !c.vice_president_id)
    const opts: Array<{ value: string; label: string }> = []
    if (hasBoth) opts.push({ value: 'complete', label: 'Full Leadership' })
    if (hasPartial) opts.push({ value: 'open_roles', label: 'Open Officer Slots' })
    return opts
  }, [clubs])

  const filteredClubs = useMemo(() => {
    return clubs
      .filter((c) => {
        if (tagFilter !== 'all' && (c.tag || '') !== tagFilter) return false
        if (leadershipFilter === 'complete' && (!c.president_id || !c.vice_president_id)) {
          return false
        }
        if (leadershipFilter === 'open_roles' && c.president_id && c.vice_president_id) {
          return false
        }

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
  }, [clubs, tagFilter, leadershipFilter, searchTerm, sortOption])

  // Auto-generate slug from name
  const handleNameChange = (val: string) => {
    setClubName(val)
    setClubSlug(slugify(val))
  }

  const handleOpenAdd = () => {
    setClubName('')
    setClubSlug('')
    setClubTag('')
    setClubDescription('')
    setClubLogoUrl('')
    setClubPresidentId('')
    setClubVicePresidentId('')
    setErrorMessage(null)
    setIsAddOpen(true)
  }

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    const parsed = clubSchema.safeParse({
      name: clubName,
      slug: clubSlug,
      tag: clubTag,
      description: clubDescription,
      logoUrl: clubLogoUrl,
      presidentId: clubPresidentId,
      vicePresidentId: clubVicePresidentId,
    })
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message || 'Invalid club details.')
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
          const { data: presRows, error: presErr } = await supabase
            .from('club_memberships')
            .upsert(
              {
                club_id: newClub.id,
                user_id: clubPresidentId,
                role: 'president',
              },
              { onConflict: 'club_id,user_id' }
            )
            .select('id')
          if (presErr || !presRows || presRows.length === 0) {
            toast.error(presErr?.message || 'Club created, but president membership failed to sync.')
          }
        }

        if (clubVicePresidentId && clubVicePresidentId !== clubPresidentId) {
          const { data: vpRows, error: vpErr } = await supabase
            .from('club_memberships')
            .upsert(
              {
                club_id: newClub.id,
                user_id: clubVicePresidentId,
                role: 'vice_president',
              },
              { onConflict: 'club_id,user_id' }
            )
            .select('id')
          if (vpErr || !vpRows || vpRows.length === 0) {
            toast.error(vpErr?.message || 'Club created, but vice president membership failed to sync.')
          }
        }

        clearClubsMemoryCache()
        clearStudentSelectDropdownCache()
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

        toast.success(`Club "${clubName}" created successfully!`)
        setIsAddOpen(false)
        await fetchClubs()
      }
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Failed to create club.'))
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
    setErrorMessage(null)
    setIsEditOpen(true)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedClub) return
    setErrorMessage(null)

    const parsed = clubSchema.safeParse({
      name: editName,
      slug: editSlug,
      tag: editTag,
      description: editDescription,
      logoUrl: editLogoUrl,
      presidentId: editPresidentId,
      vicePresidentId: editVicePresidentId,
    })
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message || 'Invalid club details.')
      return
    }

    setActionLoading(true)
    try {
      const { data: updatedRows, error } = await supabase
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
        .select('id')

      if (error || !updatedRows || updatedRows.length === 0) {
        setErrorMessage(error?.message || 'Club could not be updated or permission was denied.')
      } else {
        // DB triggers handle club_memberships demotion/promotion + profiles.system_role sync automatically
        clearClubsMemoryCache()
        clearStudentSelectDropdownCache()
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

        toast.success(`Club "${editName}" updated successfully!`)
        setIsEditOpen(false)
        await fetchClubs()
      }
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Failed to update club.'))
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
      const { data: deletedRows, error } = await supabase
        .from('clubs')
        .delete()
        .eq('id', selectedClub.id)
        .select('id')

      if (error || !deletedRows || deletedRows.length === 0) {
        setErrorMessage(error?.message || 'Club could not be deleted or permission was denied.')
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

        toast.success(`Club "${selectedClub.name}" deleted.`)
        clearClubsMemoryCache()
        clearStudentSelectDropdownCache()
        void refreshProfile()
        setIsDeleteOpen(false)
        await fetchClubs()
      }
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, 'Failed to delete club.'))
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <PageHeaderCard
        icon={<Layers className="w-5 h-5" />}
        title="Club Management"
        description="Create clubs and assign presidents and VPs."
        actions={
          <>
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
          </>
        }
      />

      <FormErrorAlert
        message={errorMessage}
        onDismiss={() => setErrorMessage(null)}
        className="text-sm px-4 py-3"
      />

      {/* Search Bar & Sort */}
      <FilterToolbar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search clubs, presidents, or slugs..."
        searchMaxWidthClass="sm:max-w-xs"
      >
        <FacetSelect
          label="Category"
          value={tagFilter}
          onChange={setTagFilter}
          options={tagOptions}
          allLabel="All Categories"
        />
        <FacetSelect
          label="Leadership"
          value={leadershipFilter}
          onChange={setLeadershipFilter}
          options={leadershipOptions}
          allLabel="All Clubs"
        />
        <SortDropdown
          options={CLUB_DEV_SORT_OPTIONS}
          value={sortOption}
          onChange={setSortOption}
        />
        <span className="font-mono text-xs text-on-surface-variant ml-auto">
          Total: <strong className="text-on-surface">{clubs.length}</strong> clubs
        </span>
      </FilterToolbar>

      {/* Clubs Grid / Cards */}
      {isLoading ? (
        <ClubManagementGridSkeleton count={6} />
      ) : filteredClubs.length === 0 ? (
        <EmptyState
          icon={<Layers className="w-10 h-10" />}
          title="No clubs found matching criteria"
        />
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
                    <ClubLogoAvatar logoUrl={club.logo_url} name={club.name} initials={initials} />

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
        <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface">
              Add New Campus Club
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Create a club and assign its president and VP.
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
                Short label used in filters (e.g. General, Robotics).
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
        <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface">
              Edit Club Details
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Update club details and leaders.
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
        <DialogContent className="max-w-xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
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
