'use client'

import React, { useState, useEffect } from 'react'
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
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/context/AuthContext'
import { TargetAudienceField } from '@/components/shared/TargetAudienceField'
import { createClient } from '@/lib/supabase/client'
import { logClientAction } from '@/lib/auditLogger'
import {
  dispatchCampusPushNotification,
  dispatchTargetedPushNotification,
} from '@/app/actions/notifications'
import { noticeSchema } from '@/lib/validations'
import { toast } from 'sonner'
import { SupabaseFileDropzone } from '@/components/ui/supabase-file-dropzone'
import { PlusCircle, Loader2, Send } from 'lucide-react'
import type { Notice, TargetAudience, StudentProfile } from '@/types'
import { getErrorMessage, getInitials } from '@/lib/utils'
import { formatRelativeTime } from '@/lib/dateUtils'

interface ClubOption {
  id: string
  name: string
  slug: string
}

interface CreateNoticeDialogProps {
  student: StudentProfile
  isOpen: boolean
  onClose: () => void
  onNoticeCreated?: (notice: Notice) => void
}

export function CreateNoticeDialog({
  student,
  isOpen,
  onClose,
  onNoticeCreated,
}: CreateNoticeDialogProps) {
  const {
    user,
    isDeveloper,
    isFaculty,
    isClassRep,
    repSections,
    repClassIds,
    canManageClub,
    hasPermission,
    hasNonRepPermission,
  } = useAuth()
  const isScopedClassRep = isClassRep && !isDeveloper && !isFaculty && !hasNonRepPermission('action.notices.publish')
  const defaultSection: TargetAudience =
    isScopedClassRep && repSections[0]
      ? (repSections[0].toUpperCase() as TargetAudience)
      : ''
  const defaultClassIds: string[] = isScopedClassRep && repClassIds.length === 1 ? [repClassIds[0]] : []
  const canPublishDirectly = isDeveloper || hasPermission('action.notices.publish')
  const [supabase] = useState(() => createClient())

  const [clubs, setClubs] = useState<ClubOption[]>([])
  const [loadingClubs, setLoadingClubs] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Form Fields
  const [title, setTitle] = useState('')
  const [selectedClubId, setSelectedClubId] = useState('')
  const [circularNo, setCircularNo] = useState('')
  const [content, setContent] = useState('')
  const [targetSection, setTargetSection] = useState<TargetAudience>(defaultSection)
  const [targetClassIds, setTargetClassIds] = useState<string[]>(defaultClassIds)

  useEffect(() => {
    if (isScopedClassRep && repSections[0]) {
      setTargetSection(repSections[0].toUpperCase() as TargetAudience)
    }
    if (isScopedClassRep && repClassIds.length === 1) {
      setTargetClassIds([repClassIds[0]])
    }
  }, [isScopedClassRep, repSections, repClassIds])
  const [category, setCategory] = useState<
    '' | 'announcements' | 'priority' | 'workshops' | 'hackathons' | 'inductions'
  >('')
  const [isPinned, setIsPinned] = useState(false)
  const [directPublish, setDirectPublish] = useState(canPublishDirectly)

  // Protocols & links
  const [venueCheckIn, setVenueCheckIn] = useState('')
  const [registerUrl, setRegisterUrl] = useState('')
  const [posterUrl, setPosterUrl] = useState('')

  useEffect(() => {
    if (!isOpen) return

    async function loadAdminClubs() {
      setLoadingClubs(true)
      try {
        const { data, error } = await supabase
          .from('clubs')
          .select('id, name, slug')
          .order('name', { ascending: true })

        if (!error && data) {
          if (isDeveloper || isFaculty || canPublishDirectly) {
            setClubs(data)
          } else {
            const manageable = data.filter((c) => canManageClub(c.id))
            setClubs(manageable)
            if (manageable.length === 1 && !selectedClubId) {
              setSelectedClubId(manageable[0].id)
            }
          }
        }
      } catch (err) {
        console.error('Error loading clubs for notice creation:', err)
      } finally {
        setLoadingClubs(false)
      }
    }

    loadAdminClubs()
  }, [isOpen, isDeveloper, isFaculty, canPublishDirectly, canManageClub, selectedClubId, supabase])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const parseResult = noticeSchema.safeParse({
      title,
      content,
      club_id: selectedClubId,
      category,
      target_section: targetSection,
      target_class_ids: targetClassIds,
      circular_no: circularNo,
      is_pinned: isPinned,
      venue_checkin: venueCheckIn,
      register_url: registerUrl,
    })

    if (!parseResult.success) {
      const firstIssue = parseResult.error.issues[0]
      toast.error(firstIssue.message)
      return
    }

    const validData = parseResult.data
    const chosenClub = clubs.find((c) => c.id === selectedClubId)
    const initialStatus = (directPublish && canPublishDirectly)
      ? 'published'
      : 'pending_faculty_review'

    const authorName = user?.full_name || student.fullName
    const authorRole = isFaculty ? 'Faculty Advisor' : isDeveloper ? 'Lead Architect' : 'Club Lead'
    const authorAvatarUrl = user?.avatar_url || student.avatarUrl
    const imagePosterUrl = posterUrl.trim() || undefined
    const protocols = validData.venue_checkin ? { venueCheckIn: validData.venue_checkin } : undefined
    const actionLinks = validData.register_url ? { registerUrl: validData.register_url } : undefined

    const sessionSpecs = {
      author_name: authorName,
      author_role: authorRole,
      author_avatar_url: authorAvatarUrl,
      category: validData.category,
      ...(imagePosterUrl ? { image_poster_url: imagePosterUrl } : {}),
      ...(protocols ? { protocols } : {}),
      ...(actionLinks ? { action_links: actionLinks } : {}),
    }

    setIsSubmitting(true)
    try {
      const { data, error } = await supabase
        .from('notices')
        .insert({
          title: validData.title,
          circular_no: validData.circular_no || null,
          content: validData.content,
          club_id: validData.club_id,
          author_id: user?.id || student.id || null,
          target_section: validData.target_section as TargetAudience,
          target_class_ids:
            validData.target_class_ids.length > 0 ? validData.target_class_ids : null,
          is_pinned: validData.is_pinned,
          status: initialStatus,
          session_specs: sessionSpecs,
        })
        .select(`
          id,
          title,
          circular_no,
          content,
          target_section,
          target_class_ids,
          is_pinned,
          status,
          session_specs,
          created_at,
          club:clubs (
            id,
            name,
            slug
          )
        `)
        .single()

      if (error || !data) {
        throw error || new Error('Failed to create notice')
      }

      await logClientAction(supabase, {
        actionType: 'post.create',
        category: 'post',
        description: `Created campus circular: "${title.trim()}" (${initialStatus})`,
        metadata: { notice_id: data.id, club_id: selectedClubId, status: initialStatus },
      })

      const clubName = data.club?.name || chosenClub?.name || 'Campus Club'
      const newNotice: Notice = {
        id: data.id,
        title: data.title,
        issuerClub: clubName,
        issuerClubCode: getInitials(clubName, 'CC'),
        authorName,
        authorRole,
        authorAvatarUrl,
        circularNo: data.circular_no || undefined,
        summary: data.content,
        targetSection: data.target_section,
        targetClassIds: data.target_class_ids,
        isPinned: data.is_pinned,
        createdAt: formatRelativeTime(data.created_at),
        createdAtIso: data.created_at,
        category: category || 'announcements',
        clubId: selectedClubId,
        status: data.status,
        imagePosterUrl,
        protocols,
        actionLinks,
      }

      if (onNoticeCreated) {
        onNoticeCreated(newNotice)
      }

      if (initialStatus === 'published') {
        void dispatchCampusPushNotification({
          category: 'notices',
          title: `${clubName}: ${data.title}`,
          body: data.content.slice(0, 140),
          url: `/#notice-${data.id}`,
          targetSection: data.target_section,
          targetClassIds:
            data.target_class_ids && data.target_class_ids.length > 0
              ? data.target_class_ids
              : undefined,
          tag: `notice-${data.id}`,
        })
      } else {
        void dispatchTargetedPushNotification({
          category: 'notices',
          notifyStaff: true,
          title: `Review Needed: ${data.title}`,
          body: `${clubName} submitted a circular for approval.`,
          url: '/reviews',
          tag: `review-notice-${data.id}`,
        })
      }

      toast.success(
        initialStatus === 'published'
          ? 'Notice published live to student feeds!'
          : 'Notice submitted for faculty review.'
      )

      // Reset fields
      setTitle('')
      setSelectedClubId('')
      setCategory('')
      setTargetSection(defaultSection)
      setTargetClassIds(defaultClassIds)
      setCircularNo('')
      setContent('')
      setVenueCheckIn('')
      setRegisterUrl('')
      setPosterUrl('')
      setIsPinned(false)
      onClose()
    } catch (err: unknown) {
      console.error('Notice creation error:', err)
      toast.error(getErrorMessage(err, 'Failed to submit notice.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl p-6 sm:p-8">
        <DialogHeader className="space-y-1 text-left">
          <div className="flex items-center gap-2.5 text-primary">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center">
              <PlusCircle className="w-5 h-5 text-primary" />
            </div>
            <div>
              <DialogTitle className="text-xl font-bold font-sans text-on-surface">
                Compose Circular / Notice
              </DialogTitle>
              <DialogDescription className="text-xs text-on-surface-variant font-sans">
                Post a notice for all students or selected sections.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-3">
          {/* Club Selection & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Issuing Club / Entity <span className="text-rose-500">*</span>
              </Label>
              {loadingClubs ? (
                <div className="h-10 rounded-xl bg-surface-container animate-pulse" />
              ) : (
                <Select value={selectedClubId} onValueChange={setSelectedClubId}>
                  <SelectTrigger className="rounded-xl border-outline-variant/60">
                    <SelectValue placeholder="Select club..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {clubs.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Category <span className="text-rose-500">*</span>
              </Label>
              <Select
                value={category || undefined}
                onValueChange={(val) =>
                  setCategory(
                    val as 'announcements' | 'priority' | 'workshops' | 'hackathons' | 'inductions'
                  )
                }
              >
                <SelectTrigger className="rounded-xl border-outline-variant/60">
                  <SelectValue placeholder="Select category..." />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="announcements">Announcements</SelectItem>
                  <SelectItem value="priority">Priority & Pinned</SelectItem>
                  <SelectItem value="workshops">Workshops</SelectItem>
                  <SelectItem value="hackathons">Hackathons & Contests</SelectItem>
                  <SelectItem value="inductions">Club Inductions</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Title & Circular No */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Notice Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Annual Autonomous Robotics Hackathon 2026"
                className="rounded-xl border-outline-variant/60"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Circular No (Optional)</Label>
              <Input
                value={circularNo}
                onChange={(e) => setCircularNo(e.target.value)}
                placeholder="e.g. SNSCT/CIR/2026/042"
                className="rounded-xl border-outline-variant/60"
              />
            </div>
          </div>

          {/* Content / Body */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              Notice Content & Description <span className="text-rose-500">*</span>
            </Label>
            <Textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Detailed guidelines, timetable, prerequisites, and instructions..."
              rows={4}
              className="rounded-xl border-outline-variant/60 resize-none"
              required
            />
          </div>

          {/* Target Section & Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <TargetAudienceField
              label="Target Audience"
              required
              targetSection={targetSection}
              targetClassIds={targetClassIds}
              onChange={({ targetSection: nextSec, targetClassIds: nextClassIds }) => {
                setTargetSection(nextSec as TargetAudience)
                setTargetClassIds(nextClassIds)
              }}
              isScopedClassRep={isScopedClassRep}
              repSections={repSections}
              repClassIds={repClassIds}
            />

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Venue / Room Check-In</Label>
              <Input
                value={venueCheckIn}
                onChange={(e) => setVenueCheckIn(e.target.value)}
                placeholder="e.g. Lab 402, SNSCT Innovation Block"
                className="rounded-xl border-outline-variant/60"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">Registration URL (Optional)</Label>
            <Input
              value={registerUrl}
              onChange={(e) => setRegisterUrl(e.target.value)}
              placeholder="https://forms.gle/..."
              className="rounded-xl border-outline-variant/60"
            />
          </div>

          <div className="space-y-1.5">
            <SupabaseFileDropzone
              bucket="notice-posters"
              folder={selectedClubId || 'general'}
              value={posterUrl}
              onChange={setPosterUrl}
              acceptMode="image"
              previewShape="banner"
              label="Event Poster / Flyer Image (Optional)"
              hint="JPG, PNG, or WebP flyer attached to circular • Max 10 MB"
            />
          </div>

          {/* Publishing Mode Checkbox */}
          {canPublishDirectly && (
            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/40">
              <Checkbox
                id="directPublish"
                checked={directPublish}
                onCheckedChange={(checked) => setDirectPublish(Boolean(checked))}
              />
              <label htmlFor="directPublish" className="text-xs font-medium text-on-surface cursor-pointer">
                <strong>Publish Immediately</strong> (Bypasses Faculty review queue since you have approval authority)
              </label>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0 pt-4 border-t border-outline-variant/30">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border-outline-variant"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-primary text-on-primary hover:bg-primary/90 font-medium flex items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>{directPublish ? 'Publish Notice' : 'Submit for Review'}</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
