'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import type {
  Notice,
  ComplianceForm,
  SubmittedFormRecord,
  StudentProfile,
  NoticeProtocols,
  NoticeActionLinks,
  NoticeKitStatus,
  EventPass,
  CampusReport,
  FormCategory,
  FormType,
  ParticipationType,
} from '@/types'
import type { Tables, TablesUpdate } from '@/types/database.types'
import {
  formatRelativeTime,
  formatDateWithTime,
  computeUrgencyText,
  formatDeadlineText,
  formatEventDateTime,
} from '@/lib/dateUtils'
import {
  formatEventSlotsInfo,
  getErrorMessage,
  getInitials,
  isValidUuid,
  matchesTargetAudience,
} from '@/lib/utils'
import { logClientAction } from '@/lib/auditLogger'
import {
  dispatchCampusPushNotification,
  dispatchTargetedPushNotification,
} from '@/app/actions/notifications'
import { playCampusSound } from '@/lib/soundEffects'
import { showBrowserNotification } from '@/lib/notificationService'
import { useAuth } from '@/context/AuthContext'
import { registerCacheReset } from '@/lib/cacheRegistry'
import { toast } from 'sonner'

interface SessionSpecs {
  author_name?: string
  author_role?: string
  author_avatar_url?: string
  circular_no?: string
  protocols?: NoticeProtocols
  category?: 'announcements' | 'priority' | 'workshops' | 'hackathons' | 'inductions'
  department?: string
  action_links?: NoticeActionLinks
  questions_count?: number
  image_poster_url?: string
  kit_status?: NoticeKitStatus
  tags?: string[]
  spots_open?: number
  closes_at?: string
}

let memoryCache: {
  notices: Notice[]
  forms: ComplianceForm[]
  history: SubmittedFormRecord[]
  events: EventPass[]
  reports: CampusReport[]
} | null = null

export function clearCampusMemoryCache() {
  memoryCache = null
}

registerCacheReset(clearCampusMemoryCache)

interface FormSubmissionSlice {
  id: string
  form_id: string
  submitted_at: string
  user_id: string
}

interface AuthorDirectorySlice {
  id: string | null
  full_name: string | null
  avatar_url: string | null
}

interface AnonIdentitySlice {
  submission_id: string
  full_name: string
  email: string | null
  roll_no: string | null
  section: string | null
}

type ReportStatus = CampusReport['status']
type ReportPriority = NonNullable<CampusReport['priority']>

export function useCampusData(student: StudentProfile) {
  const [supabase] = useState(() => createClient())
  const { isDeveloper, canAccessReports } = useAuth()
  const [notices, setNotices] = useState<Notice[]>(() => memoryCache?.notices || [])
  const [forms, setForms] = useState<ComplianceForm[]>(() => memoryCache?.forms || [])
  const [history, setHistory] = useState<SubmittedFormRecord[]>(() => memoryCache?.history || [])
  const [events, setEvents] = useState<EventPass[]>(() => memoryCache?.events || [])
  const [reports, setReports] = useState<CampusReport[]>(() => memoryCache?.reports || [])
  const [isLoading, setIsLoading] = useState<boolean>(() => !memoryCache)
  const [error, setError] = useState<string | null>(null)
  const studentMetaRef = useRef({
    fullName: student.fullName,
    rollNo: student.rollNo,
    section: student.section,
  })
  studentMetaRef.current = {
    fullName: student.fullName,
    rollNo: student.rollNo,
    section: student.section,
  }

  const fetchAllData = useCallback(async () => {
    try {
      setError(null)
      const hasStudentId = Boolean(student.id)

      // 1. Fetch all independent primary datasets in parallel (no waterfalls)
      const [
        noticesRes,
        formsRes,
        submissionsRes,
        eventsRes,
        userRegsRes,
        reportsRes,
        supportRes,
      ] = await Promise.all([
        supabase
          .from('notices')
          .select(`
            id,
            author_id,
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
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('compliance_forms')
          .select(`
            id,
            title,
            issuer_name,
            deadline,
            description,
            category,
            form_type,
            target_section,
            target_class_ids,
            prefill_url,
            custom_tsv_payload,
            is_pinned,
            created_at,
            created_by,
            created_by_name
          `)
          .order('deadline', { ascending: true }),
        hasStudentId
          ? supabase
              .from('user_form_submissions')
              .select('id, form_id, submitted_at, user_id')
              .eq('user_id', student.id)
          : Promise.resolve({ data: [] as FormSubmissionSlice[], error: null }),
        supabase
          .from('campus_events')
          .select('*')
          .order('start_time', { ascending: true }),
        hasStudentId
          ? supabase
              .from('event_registrations')
              .select('*')
              .eq('user_id', student.id)
          : Promise.resolve({ data: [] as Tables<'event_registrations'>[], error: null }),
        canAccessReports
          ? supabase
              .from('campus_reports')
              .select('*')
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] as Tables<'campus_reports'>[], error: null }),
        canAccessReports
          ? supabase
              .from('support_submissions')
              .select('*')
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] as Tables<'support_submissions'>[], error: null }),
      ])

      const { data: noticesData, error: noticesErr } = noticesRes
      if (noticesErr) {
        console.error('Error fetching notices:', noticesErr)
      }

      const { data: formsData, error: formsErr } = formsRes
      if (formsErr) {
        console.error('Error fetching compliance forms:', formsErr)
      }

      if (submissionsRes.error) {
        console.error('Error fetching form submissions:', submissionsRes.error)
      }

      const { data: eventsData, error: eventsErr } = eventsRes
      if (eventsErr) {
        console.error('Error fetching campus events:', eventsErr)
      }

      if (canAccessReports && reportsRes.error) {
        console.error('Error fetching campus reports:', reportsRes.error)
      }
      if (canAccessReports && supportRes.error) {
        console.error('Error fetching support submissions:', supportRes.error)
      }

      // 2. Resolve dependent lookups (notice authors & dev anonymous report identities) in parallel
      const noticeAuthorIds = Array.from(
        new Set(
          (noticesData || [])
            .map((n) => n.author_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0)
        )
      )
      const supportRows = canAccessReports ? supportRes.data || [] : []
      const anonIds =
        isDeveloper && canAccessReports
          ? supportRows.filter((r) => r.is_anonymous).map((r) => r.id)
          : []

      const [authorProfilesRes, anonIdentitiesRes] = await Promise.all([
        noticeAuthorIds.length > 0
          ? supabase
              .from('public_profile_directory')
              .select('id, full_name, avatar_url')
              .in('id', noticeAuthorIds)
          : Promise.resolve({ data: [] as AuthorDirectorySlice[] }),
        anonIds.length > 0
          ? supabase
              .from('support_submission_identities')
              .select('submission_id, full_name, email, roll_no, section')
              .in('submission_id', anonIds)
          : Promise.resolve({ data: [] as AnonIdentitySlice[] }),
      ])

      const noticeAuthorMap = new Map<string, { full_name: string | null; avatar_url: string | null }>()
      ;(authorProfilesRes.data || []).forEach((p) => {
        if (p.id) {
          noticeAuthorMap.set(p.id, {
            full_name: p.full_name,
            avatar_url: p.avatar_url,
          })
        }
      })

      // Transform notices
      let mappedNotices: Notice[] = []
      if (noticesData) {
        mappedNotices = noticesData.map((row) => {
          const specs = (row.session_specs || {}) as SessionSpecs
          const authorProfile = row.author_id ? noticeAuthorMap.get(row.author_id) : undefined
          return {
            id: row.id,
            title: row.title,
            issuerClub: row.club?.name || 'Campus Club',
            issuerClubCode: getInitials(row.club?.name || 'Campus Club', 'CC'),
            authorName:
              specs.author_name || authorProfile?.full_name || 'Faculty Advisor',
            authorRole: specs.author_role || 'Advisor',
            authorAvatarUrl:
              specs.author_avatar_url ||
              authorProfile?.avatar_url ||
              undefined,
            circularNo: row.circular_no || undefined,
            summary: row.content,
            protocols: specs.protocols,
            targetSection: row.target_section,
            targetClassIds: row.target_class_ids,
            isPinned: row.is_pinned ?? false,
            createdAt: formatRelativeTime(row.created_at),
            createdAtIso: row.created_at,
            category: specs.category || 'priority',
            department: specs.department,
            clubId: row.club?.id,
            status: row.status || 'published',
            actionLinks: specs.action_links,
            questionsCount: specs.questions_count,
            imagePosterUrl: specs.image_poster_url,
            kitStatus: specs.kit_status,
            tags: specs.tags,
            spotsOpen: specs.spots_open,
            closesAt: specs.closes_at,
          }
        })
        setNotices(mappedNotices)
      }

      // Transform forms and history using scoped student submissions map
      const submissionByFormId = new Map<string, FormSubmissionSlice>()
      ;(submissionsRes.data || []).forEach((s) => {
        if (s.form_id && !submissionByFormId.has(s.form_id)) {
          submissionByFormId.set(s.form_id, s)
        }
      })

      let mappedForms: ComplianceForm[] = []
      let mappedHistory: SubmittedFormRecord[] = []
      if (formsData) {
        formsData.forEach((row) => {
          const submission = submissionByFormId.get(row.id) || null
          const isSubmitted = Boolean(submission)

          const formRecord: ComplianceForm = {
            id: row.id,
            title: row.title,
            issuer: row.issuer_name,
            deadline: formatDeadlineText(row.deadline),
            deadlineIso: row.deadline,
            urgencyText: computeUrgencyText(row.deadline),
            description: row.description || '',
            category: (row.category as FormCategory) || 'Academic & LMS',
            formType: (row.form_type as FormType) || 'google-form',
            targetSection: row.target_section,
            targetClassIds: row.target_class_ids,
            prefillBaseUrl: row.prefill_url,
            customTsvPayload: row.custom_tsv_payload || undefined,
            status: isSubmitted ? 'completed' : 'pending',
            isPinned: Boolean(row.is_pinned),
            submittedAt: isSubmitted
              ? formatDateWithTime(submission!.submitted_at)
              : undefined,
            submittedAtIso: isSubmitted ? submission!.submitted_at : undefined,
            createdAt: row.created_at,
            createdAtIso: row.created_at,
            createdBy: row.created_by || null,
            createdByName: row.created_by_name || null,
          }

          mappedForms.push(formRecord)

          if (isSubmitted && submission) {
            mappedHistory.push({
              id: submission.id,
              formId: row.id,
              title: row.title,
              issuer: row.issuer_name,
              category: (row.category as FormCategory) || 'Academic & LMS',
              formType: (row.form_type as FormType) || 'google-form',
              description: row.description || '',
              deadline: formatDeadlineText(row.deadline),
              deadlineIso: row.deadline,
              prefillBaseUrl: row.prefill_url,
              customTsvPayload: row.custom_tsv_payload || undefined,
              submittedAt: formatDateWithTime(submission.submitted_at),
              submittedAtIso: submission.submitted_at,
              status: 'Verified Submitted',
            })
          }
        })

        // Sort forms with globally pinned forms on top
        mappedForms.sort((a, b) => {
          const aPin = a.isPinned ? 1 : 0
          const bPin = b.isPinned ? 1 : 0
          return bPin - aPin
        })

        // Sort history by submission ISO timestamp descending
        mappedHistory.sort((a, b) =>
          (b.submittedAtIso || b.submittedAt).localeCompare(a.submittedAtIso || a.submittedAt)
        )

        setForms(mappedForms)
        setHistory(mappedHistory)
      }

      const regMap = new Map<string, Tables<'event_registrations'>>()
      ;(userRegsRes.data || []).forEach((r) => {
        regMap.set(r.event_id, r)
      })

      const activeStudentMeta = studentMetaRef.current
      let mappedEvents: EventPass[] = []
      if (eventsData) {
        mappedEvents = eventsData.map((row) => {
          const registeredCount = row.registered_count ?? 0
          const { isWaitlist, slotsInfo } = formatEventSlotsInfo(registeredCount, row.slots_capacity)

          const userReg = regMap.get(row.id)
          const isRegistered = Boolean(userReg && userReg.status !== 'cancelled')
          const effectivePassCode = userReg?.pass_code || `SNSCT-PASS-${row.id.slice(0, 4).toUpperCase()}`

          return {
            id: row.id,
            title: row.title,
            club: row.club_name,
            clubId: row.club_id,
            venue: row.venue,
            time: row.time_display || formatEventDateTime(row.start_time, row.end_time),
            startTime: row.start_time,
            endTime: row.end_time,
            hasEndTime: row.has_end_time ?? undefined,
            slotsCapacity: row.slots_capacity,
            registeredCount,
            slotsInfo,
            entryType: row.entry_type || undefined,
            participationType: (row.participation_type as ParticipationType | null) || null,
            category: row.category || 'General',
            tags: row.tags || [],
            actionLabel: 'View',
            description: row.description || '',
            isWaitlist,
            attendeeName: activeStudentMeta.fullName,
            attendeeRollNo: activeStudentMeta.rollNo,
            attendeeSection: `Sec-${activeStudentMeta.section}`,
            passCode: effectivePassCode,
            isRegistered,
            userPassCode: userReg?.pass_code,
            registrationStatus: userReg?.status as EventPass['registrationStatus'],
            attendedAt: userReg?.attended_at,
          }
        })
        setEvents(mappedEvents)
      }

      const anonIdentityMap = new Map<
        string,
        { full_name: string; email: string | null; roll_no: string | null; section: string | null }
      >()
      ;(anonIdentitiesRes.data || []).forEach((ident) => {
        anonIdentityMap.set(ident.submission_id, {
          full_name: ident.full_name,
          email: ident.email,
          roll_no: ident.roll_no,
          section: ident.section,
        })
      })

      const mappedContentReports: CampusReport[] = canAccessReports
        ? (reportsRes.data || []).map((row) => ({
            id: row.id,
            reporterId: row.reporter_id,
            reporterName: row.reporter_name,
            reporterEmail: row.reporter_email,
            reporterRollNo: row.reporter_roll_no,
            reporterSection: row.reporter_section,
            targetType: row.target_type,
            targetId: row.target_id,
            targetTitle: row.target_title,
            targetIssuer: row.target_issuer,
            reason: row.reason,
            description: row.description,
            status: row.status as ReportStatus,
            priority: (row.priority as ReportPriority) || 'medium',
            resolutionNotes: row.resolution_notes,
            resolvedBy: row.resolved_by,
            resolvedAt: row.resolved_at,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            sourceTable: 'campus_reports',
          }))
        : []

      const mappedSupportReports: CampusReport[] = canAccessReports
        ? supportRows.map((row) => {
            const devResolved =
              isDeveloper && row.is_anonymous
                ? anonIdentityMap.get(row.id)
                : undefined
            const clubNames: string[] = Array.isArray(row.club_names)
              ? row.club_names.filter((c): c is string => typeof c === 'string')
              : []
            const isSuggestion = row.submission_type === 'suggestion'

            return {
              id: row.id,
              reporterId: row.public_submitter_id || null,
              reporterName: devResolved ? devResolved.full_name : row.display_name || 'Anonymous',
              reporterEmail: devResolved ? devResolved.email : row.display_email || null,
              reporterRollNo: devResolved ? devResolved.roll_no : row.display_roll_no || null,
              reporterSection: devResolved ? devResolved.section : row.display_section || null,
              targetType: isSuggestion ? 'suggestion_box' : 'support_ticket',
              targetId: row.id,
              targetTitle:
                row.subject ||
                (isSuggestion ? 'Campus / Club Suggestion' : 'Contact Support Request'),
              targetIssuer: clubNames.length > 0 ? clubNames.join(', ') : 'General Campus',
              reason: isSuggestion ? 'Suggestion Box' : 'Contact Support',
              description: row.message,
              status: (row.status as ReportStatus) || 'pending',
              priority: isSuggestion ? 'suggestion' : 'high',
              resolutionNotes: row.resolution_notes || null,
              resolvedBy: row.resolved_by || null,
              resolvedAt: row.resolved_at || null,
              createdAt: row.created_at,
              updatedAt: row.updated_at,
              sourceTable: 'support_submissions',
              clubNames,
              isAnonymous: Boolean(row.is_anonymous),
            }
          })
        : []

      const mappedReports = [...mappedContentReports, ...mappedSupportReports].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      setReports(mappedReports)

      // Update in-memory cache for instant subsequent page renders
      memoryCache = {
        notices: mappedNotices,
        forms: mappedForms,
        history: mappedHistory,
        events: mappedEvents,
        reports: mappedReports,
      }
    } catch (err: unknown) {
      console.error('Campus data fetch error:', err)
      setError(getErrorMessage(err, 'Failed to sync campus records.'))
    } finally {
      setIsLoading(false)
    }
  }, [supabase, student.id, isDeveloper, canAccessReports])

  const fetchAllDataRef = useRef(fetchAllData)
  fetchAllDataRef.current = fetchAllData
  const studentSectionRef = useRef(student.section)
  studentSectionRef.current = student.section
  const studentClassIdRef = useRef(student.classId ?? null)
  studentClassIdRef.current = student.classId ?? null
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const scheduleRealtimeRefresh = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current)
    }
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null
      void fetchAllDataRef.current()
    }, 350)
  }, [])

  // Fetch initial campus datasets when user/role scope changes
  useEffect(() => {
    void fetchAllData()
  }, [fetchAllData])

  // Debounced Realtime subscription with stable dependencies (prevents teardown on profile hydration)
  useEffect(() => {
    const shouldShowRealtimeOsFallback = () =>
      typeof document !== 'undefined' &&
      (document.hidden || !document.hasFocus()) &&
      !localStorage.getItem('campus_fcm_token')

    const channel = supabase
      .channel('campus-live-updates')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notices' },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          if (payload.eventType === 'INSERT') {
            const next = payload.new as Record<string, unknown>
            const isPublished = next.status === 'published'
            const matchesAudience = matchesTargetAudience({
              targetSection: typeof next.target_section === 'string' ? next.target_section : 'ALL',
              targetClassIds: Array.isArray(next.target_class_ids)
                ? (next.target_class_ids as string[])
                : null,
              userSection: studentSectionRef.current,
              userClassId: studentClassIdRef.current,
            })
            const prefNotices = typeof window !== 'undefined' ? localStorage.getItem('campus_pref_notices') !== 'false' : true
            if (isPublished && matchesAudience && prefNotices) {
              playCampusSound('notice')
              toast.info(`New Circular: ${next.title || 'Notice Published'}`, {
                id: `notice-${next.id}`,
                description: next.category ? `Category: ${next.category}` : 'Issued by Campus Council',
                action: {
                  label: 'View',
                  onClick: () => {
                    if (typeof window !== 'undefined') {
                      window.location.assign(`/#notice-${next.id}`)
                    }
                  },
                },
              })
              if (shouldShowRealtimeOsFallback()) {
                showBrowserNotification({
                  title: 'New Campus Circular',
                  body: `${next.title || 'Notice Published'} • Campus Council`,
                  url: `/#notice-${next.id}`,
                })
              }
            }
          }
          scheduleRealtimeRefresh()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'compliance_forms' },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          if (payload.eventType === 'INSERT') {
            const next = payload.new as Record<string, unknown>
            const matchesAudience = matchesTargetAudience({
              targetSection: typeof next.target_section === 'string' ? next.target_section : 'ALL',
              targetClassIds: Array.isArray(next.target_class_ids)
                ? (next.target_class_ids as string[])
                : null,
              userSection: studentSectionRef.current,
              userClassId: studentClassIdRef.current,
            })
            const prefForms = typeof window !== 'undefined' ? localStorage.getItem('campus_pref_forms') !== 'false' : true
            if (matchesAudience && prefForms) {
              playCampusSound('form')
              toast.warning(`Mandatory Form: ${next.title || 'New Form'}`, {
                id: `form-${next.id}`,
                description: `Due by ${next.deadline || 'Upcoming'}`,
                action: {
                  label: 'Open Form',
                  onClick: () => {
                    if (typeof window !== 'undefined') {
                      window.location.assign(`/forms#form-${next.id}`)
                    }
                  },
                },
              })
              if (shouldShowRealtimeOsFallback()) {
                showBrowserNotification({
                  title: 'Compliance Form Required',
                  body: `${next.title || 'New Form'} (Due: ${next.deadline || 'Upcoming'})`,
                  url: `/forms#form-${next.id}`,
                })
              }
            }
          }
          scheduleRealtimeRefresh()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_form_submissions' },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          const next = payload.new as Record<string, string | undefined>
          if (payload.eventType === 'INSERT' && next.user_id === student.id) {
            playCampusSound('success')
          }
          scheduleRealtimeRefresh()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_events' },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          if (payload.eventType === 'INSERT') {
            const next = payload.new as Record<string, string | undefined>
            const prefEvents = typeof window !== 'undefined' ? localStorage.getItem('campus_pref_events') !== 'false' : true
            if (prefEvents) {
              playCampusSound('event')
              toast.success(`New Event: ${next.title || 'Event Announced'}`, {
                id: `event-${next.id}`,
                description: `${next.club_name || 'Campus'} • ${next.venue || 'Campus'}`,
                action: {
                  label: 'Register',
                  onClick: () => {
                    if (typeof window !== 'undefined') {
                      window.location.assign(`/events#event-${next.id}`)
                    }
                  },
                },
              })
              if (shouldShowRealtimeOsFallback()) {
                showBrowserNotification({
                  title: 'New Campus Event Announced',
                  body: `${next.title || 'Event'} • ${next.venue || 'Campus'}`,
                  url: `/events#event-${next.id}`,
                })
              }
            }
          }
          scheduleRealtimeRefresh()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_registrations' },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          const next = payload.new as Record<string, string | undefined>
          if (payload.eventType === 'INSERT' && next.user_id === student.id) {
            playCampusSound('success')
          }
          scheduleRealtimeRefresh()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_opportunities' },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          if (payload.eventType === 'INSERT') {
            const next = payload.new as Record<string, string | undefined>
            const isPublished = !next.status || next.status === 'published'
            const prefOpp = typeof window !== 'undefined' ? localStorage.getItem('campus_pref_opportunities') !== 'false' : true
            if (isPublished && prefOpp) {
              playCampusSound('opportunity')
              toast.info(`New Opportunity: ${next.title || 'Opportunity'}`, {
                id: `opportunity-${next.id}`,
                description: `${next.issuer || 'Campus Vault'}`,
                action: {
                  label: 'Explore',
                  onClick: () => {
                    if (typeof window !== 'undefined') {
                      window.location.assign('/opportunities')
                    }
                  },
                },
              })
              if (shouldShowRealtimeOsFallback()) {
                showBrowserNotification({
                  title: 'New Campus Opportunity',
                  body: `${next.title || 'Opportunity'} • ${next.issuer || 'Vault'}`,
                  url: '/opportunities',
                })
              }
            }
          }
          scheduleRealtimeRefresh()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'clubs' },
        () => scheduleRealtimeRefresh()
      )

    if (canAccessReports) {
      channel
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'campus_reports' },
          () => scheduleRealtimeRefresh()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'support_submissions' },
          () => scheduleRealtimeRefresh()
        )
    }

    channel.subscribe()

    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = null
      }
      supabase.removeChannel(channel)
    }
  }, [supabase, student.id, canAccessReports, scheduleRealtimeRefresh])

  // Complete a form (optimistic update + Supabase insert)
  const completeForm = async (formId: string): Promise<boolean> => {
    const targetForm = forms.find((f) => f.id === formId)
    if (!targetForm) return false

    const submittedIso = new Date().toISOString()

    const optimisticSubmittedLabel = formatRelativeTime(submittedIso)

    // 1. Optimistic Update
    setForms((prev) => {
      const next = prev.map((f) =>
        f.id === formId
          ? {
              ...f,
              status: 'completed' as const,
              submittedAt: optimisticSubmittedLabel,
              submittedAtIso: submittedIso,
            }
          : f
      )
      if (memoryCache) memoryCache.forms = next
      return next
    })

    const optimisticRecord: SubmittedFormRecord = {
      id: `sub-temp-${Date.now()}`,
      formId: targetForm.id,
      title: targetForm.title,
      issuer: targetForm.issuer,
      category: targetForm.category || 'Academic & LMS',
      formType: targetForm.formType,
      description: targetForm.description,
      deadline: targetForm.deadline,
      deadlineIso: targetForm.deadlineIso,
      prefillBaseUrl: targetForm.prefillBaseUrl,
      customTsvPayload: targetForm.customTsvPayload,
      submittedAt: optimisticSubmittedLabel,
      submittedAtIso: submittedIso,
      status: 'Verified Submitted',
    }

    setHistory((prev) => {
      const next = [optimisticRecord, ...prev]
      if (memoryCache) memoryCache.history = next
      return next
    })

    // 2. Persist to Supabase
    try {
      const { data, error: insertError } = await supabase
        .from('user_form_submissions')
        .insert({
          form_id: formId,
          user_id: student.id,
        })
        .select()
        .single()

      if (insertError) {
        console.error('Failed to save submission:', insertError)
        toast.error(insertError.message || 'Failed to save form submission.')
        // Rollback
        setForms((prev) => {
          const next = prev.map((f) =>
            f.id === formId
              ? { ...f, status: 'pending' as const, submittedAt: undefined, submittedAtIso: undefined }
              : f
          )
          if (memoryCache) memoryCache.forms = next
          return next
        })
        setHistory((prev) => {
          const next = prev.filter((h) => h.id !== optimisticRecord.id)
          if (memoryCache) memoryCache.history = next
          return next
        })
        return false
      } else if (data) {
        // Update optimistic record with server UUID and timestamp
        setHistory((prev) => {
          const next = prev.map((h) =>
            h.id === optimisticRecord.id
              ? { ...h, id: data.id, submittedAtIso: data.submitted_at || submittedIso }
              : h
          )
          if (memoryCache) memoryCache.history = next
          return next
        })
      }
      return true
    } catch (err) {
      console.error('Error during form completion:', err)
      fetchAllData()
      return false
    }
  }

  // Undo a completed form (optimistic update + Supabase delete)
  const undoCompleteForm = async (formId: string) => {
    // 1. Optimistic Update
    setForms((prev) => {
      const next = prev.map((f) =>
        f.id === formId
          ? { ...f, status: 'pending' as const, submittedAt: undefined, submittedAtIso: undefined }
          : f
      )
      if (memoryCache) memoryCache.forms = next
      return next
    })
    setHistory((prev) => {
      const next = prev.filter((h) => h.formId !== formId)
      if (memoryCache) memoryCache.history = next
      return next
    })

    // 2. Delete from Supabase
    try {
      const { error: deleteError } = await supabase
        .from('user_form_submissions')
        .delete()
        .match({
          form_id: formId,
          user_id: student.id,
        })

      if (deleteError) {
        console.error('Failed to undo submission in Supabase:', deleteError)
        fetchAllData()
      }
    } catch (err) {
      console.error('Error undoing form completion:', err)
      fetchAllData()
    }
  }

  // Event actions with Supabase persistence
  const addEvent = async (event: Partial<EventPass>): Promise<EventPass | null> => {
    try {
      const clubName = (event.club || 'Campus Chapter').trim()
      let resolvedClubId = event.clubId || null
      if (!resolvedClubId && clubName) {
        const { data: matchedClub } = await supabase
          .from('clubs')
          .select('id')
          .ilike('name', clubName)
          .maybeSingle()
        resolvedClubId = matchedClub?.id ?? null
      }

      const { data, error: insertErr } = await supabase
        .from('campus_events')
        .insert({
          title: event.title || 'Untitled Event',
          club_name: clubName,
          club_id: resolvedClubId,
          venue: event.venue || 'Campus Venue',
          start_time: event.startTime || new Date().toISOString(),
          end_time: event.endTime || null,
          has_end_time: event.hasEndTime ?? true,
          time_display: event.time || null,
          slots_capacity: event.slotsCapacity ?? null,
          registered_count: event.registeredCount ?? 0,
          entry_type: event.entryType?.trim() || null,
          participation_type: event.participationType || null,
          category: event.category || 'General',
          tags: event.tags || [],
          description: event.description || '',
        })
        .select()
        .single()

      if (insertErr || !data) {
        console.error('Failed to insert event in Supabase:', insertErr)
        return null
      }

      const registeredCount = data.registered_count ?? 0
      const hasEndTime = data.has_end_time ?? false
      const slotsCapacity = data.slots_capacity ?? null
      const { isWaitlist, slotsInfo } = formatEventSlotsInfo(registeredCount, slotsCapacity)
      const created: EventPass = {
        id: data.id,
        title: data.title,
        club: data.club_name,
        clubId: data.club_id,
        venue: data.venue,
        time: data.time_display || formatEventDateTime(data.start_time, data.end_time),
        startTime: data.start_time,
        endTime: data.end_time,
        hasEndTime,
        slotsCapacity,
        registeredCount,
        slotsInfo,
        entryType: data.entry_type || undefined,
        participationType: (data.participation_type as ParticipationType | null) || null,
        category: data.category || 'General',
        tags: data.tags || [],
        description: data.description || '',
        isWaitlist,
        attendeeName: student.fullName,
        attendeeRollNo: student.rollNo,
        attendeeSection: `Sec-${student.section}`,
        passCode: `SNSCT-PASS-${data.id.slice(0, 4).toUpperCase()}`,
      }

      setEvents((prev) => {
        const next = [created, ...prev]
        if (memoryCache) memoryCache.events = next
        return next
      })

      void dispatchCampusPushNotification({
        category: 'events',
        title: `New Event: ${created.title}`,
        body: `${created.club} · ${created.venue} · ${created.time}`,
        url: `/events#event-${created.id}`,
        tag: `event-${created.id}`,
      })

      return created
    } catch (err) {
      console.error('Error inserting event:', err)
      return null
    }
  }

  const editEvent = async (updated: EventPass): Promise<boolean> => {
    setEvents((prev) => {
      const next = prev.map((e) => (e.id === updated.id ? updated : e))
      if (memoryCache) memoryCache.events = next
      return next
    })

    try {
      if (isValidUuid(updated.id)) {
        let resolvedClubId = updated.clubId || null
        if (!resolvedClubId && updated.club?.trim()) {
          const { data: matchedClub } = await supabase
            .from('clubs')
            .select('id')
            .ilike('name', updated.club.trim())
            .maybeSingle()
          resolvedClubId = matchedClub?.id ?? null
        }

        const { data: updatedRows, error: updErr } = await supabase
          .from('campus_events')
          .update({
            title: updated.title,
            club_name: updated.club,
            club_id: resolvedClubId,
            venue: updated.venue,
            start_time: updated.startTime || new Date().toISOString(),
            end_time: updated.endTime || null,
            has_end_time: updated.hasEndTime ?? true,
            time_display: updated.time,
            slots_capacity: updated.slotsCapacity ?? null,
            entry_type: updated.entryType?.trim() || null,
            participation_type: updated.participationType || null,
            category: updated.category || 'General',
            tags: updated.tags || [],
            description: updated.description || '',
          })
          .eq('id', updated.id)
          .select('id')

        if (updErr || !updatedRows || updatedRows.length === 0) {
          console.error('Failed to update event in Supabase:', updErr)
          fetchAllData()
          return false
        }
      }
      return true
    } catch (err) {
      console.error('Error updating event:', err)
      fetchAllData()
      return false
    }
  }

  const deleteEvent = async (eventId: string): Promise<boolean> => {
    setEvents((prev) => {
      const next = prev.filter((e) => e.id !== eventId)
      if (memoryCache) memoryCache.events = next
      return next
    })

    try {
      if (isValidUuid(eventId)) {
        const { data: deletedRows, error: delErr } = await supabase
          .from('campus_events')
          .delete()
          .eq('id', eventId)
          .select('id')

        if (delErr || !deletedRows || deletedRows.length === 0) {
          console.error('Failed to delete event in Supabase:', delErr)
          fetchAllData()
          return false
        }
      }
      return true
    } catch (err) {
      console.error('Error deleting event:', err)
      fetchAllData()
      return false
    }
  }

  // Register for an event atomically via register_for_campus_event RPC
  const registerForEvent = async (
    eventId: string
  ): Promise<{
    success: boolean
    passCode?: string
    status?: 'registered' | 'waitlist' | 'attended'
    registeredCount?: number
    alreadyRegistered?: boolean
    message?: string
  }> => {
    try {
      if (!student.id) {
        return { success: false, message: 'You must be signed in to claim a pass.' }
      }

      const targetEvent = events.find((e) => e.id === eventId)
      const { data, error } = await supabase.rpc('register_for_campus_event', {
        p_event_id: eventId,
      })

      if (error) {
        console.error('Event registration error:', error)
        return { success: false, message: error.message }
      }

      const payload = (data || {}) as {
        registration_id?: string
        status?: 'registered' | 'waitlist' | 'attended'
        pass_code?: string
        already_registered?: boolean
        registered_count?: number
      }
      const regStatus = payload.status || 'registered'
      const passCode = payload.pass_code || ''
      const serverCount =
        typeof payload.registered_count === 'number'
          ? payload.registered_count
          : targetEvent?.registeredCount || 0

      // Sync local events list and memoryCache using authoritative RPC counts & status
      setEvents((prev) => {
        const next = prev.map((e) => {
          if (e.id !== eventId) return e
          const { isWaitlist, slotsInfo } = formatEventSlotsInfo(serverCount, e.slotsCapacity)
          return {
            ...e,
            isRegistered: true,
            userPassCode: passCode,
            passCode: passCode || e.passCode,
            registrationStatus: regStatus,
            registeredCount: serverCount,
            isWaitlist,
            slotsInfo,
          }
        })
        if (memoryCache) memoryCache.events = next
        return next
      })

      await logClientAction(supabase, {
        actionType: 'event.register',
        category: 'club',
        description: `${regStatus === 'waitlist' ? 'Joined waitlist' : 'Registered'} for event "${targetEvent?.title || eventId}" with pass code ${passCode}`,
        metadata: { event_id: eventId, pass_code: passCode, status: regStatus },
      })

      return {
        success: true,
        passCode,
        status: regStatus,
        registeredCount: serverCount,
        alreadyRegistered: Boolean(payload.already_registered),
      }
    } catch (err: unknown) {
      console.error('registerForEvent failed:', err)
      return { success: false, message: getErrorMessage(err, 'Unknown error') }
    }
  }

  // Cancel registration for an event
  const cancelRegistration = async (eventId: string): Promise<boolean> => {
    try {
      if (!student.id) return false

      const targetEvent = events.find((e) => e.id === eventId)
      const wasConfirmedSeat =
        targetEvent?.registrationStatus === 'registered' ||
        targetEvent?.registrationStatus === 'attended'

      const { data: updatedRows, error } = await supabase
        .from('event_registrations')
        .update({
          status: 'cancelled',
          attended_at: null,
          checked_in_by: null,
        })
        .eq('event_id', eventId)
        .eq('user_id', student.id)
        .select('id')

      if (error || !updatedRows || updatedRows.length === 0) {
        console.error('Error cancelling event registration:', error || 'No rows updated')
        return false
      }

      setEvents((prev) => {
        const next = prev.map((e) => {
          if (e.id !== eventId) return e
          const nextCount = wasConfirmedSeat
            ? Math.max(0, (e.registeredCount || 0) - 1)
            : e.registeredCount || 0
          const { isWaitlist, slotsInfo } = formatEventSlotsInfo(nextCount, e.slotsCapacity)
          return {
            ...e,
            isRegistered: false,
            userPassCode: undefined,
            registrationStatus: 'cancelled' as const,
            attendedAt: null,
            registeredCount: nextCount,
            isWaitlist,
            slotsInfo,
          }
        })
        if (memoryCache) memoryCache.events = next
        return next
      })

      await logClientAction(supabase, {
        actionType: 'event.cancel_registration',
        category: 'club',
        description: `Cancelled event registration for event ${eventId}`,
        metadata: { event_id: eventId },
      })

      return true
    } catch (err) {
      console.error('cancelRegistration failed:', err)
      return false
    }
  }

  // Submit a student report (Supabase insert + optimistic update)
  const submitReport = async (report: {
    targetType: string
    targetId: string
    targetTitle: string
    targetIssuer?: string
    reason: string
    description: string
    priority?: 'low' | 'medium' | 'high'
  }): Promise<CampusReport | null> => {
    try {
      const insertPayload = {
        reporter_id: student.id || null,
        reporter_name: student.fullName || 'Campus Student',
        reporter_email: student.email || null,
        reporter_roll_no: student.rollNo || null,
        reporter_section: student.section || null,
        target_type: report.targetType,
        target_id: report.targetId,
        target_title: report.targetTitle,
        target_issuer: report.targetIssuer || null,
        reason: report.reason,
        description: report.description,
        status: 'pending',
        priority: report.priority || 'medium',
      }

      const { data, error: insertErr } = await supabase
        .from('campus_reports')
        .insert(insertPayload)
        .select()
        .single()

      if (insertErr || !data) {
        console.error('Failed to submit report in Supabase:', insertErr)
        return null
      }

      const created: CampusReport = {
        id: data.id,
        reporterId: data.reporter_id,
        reporterName: data.reporter_name,
        reporterEmail: data.reporter_email,
        reporterRollNo: data.reporter_roll_no,
        reporterSection: data.reporter_section,
        targetType: data.target_type,
        targetId: data.target_id,
        targetTitle: data.target_title,
        targetIssuer: data.target_issuer,
        reason: data.reason,
        description: data.description,
        status: data.status as ReportStatus,
        priority: (data.priority as ReportPriority) || 'medium',
        resolutionNotes: data.resolution_notes,
        resolvedBy: data.resolved_by,
        resolvedAt: data.resolved_at,
        createdAt: data.created_at,
        updatedAt: data.updated_at,
      }

      setReports((prev) => {
        const next = [created, ...prev]
        if (memoryCache) memoryCache.reports = next
        return next
      })

      return created
    } catch (err) {
      console.error('Error submitting report:', err)
      return null
    }
  }

  // Update report / support status (investigating, resolved, dismissed)
  const updateReportStatus = async (
    reportId: string,
    status: 'pending' | 'investigating' | 'resolved' | 'dismissed',
    notes?: string
  ): Promise<boolean> => {
    const targetItem = reports.find((r) => r.id === reportId)
    const tableName =
      targetItem?.sourceTable === 'support_submissions' ? 'support_submissions' : 'campus_reports'
    const now = new Date().toISOString()
    setReports((prev) => {
      const next = prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status,
              resolutionNotes: notes !== undefined ? notes : r.resolutionNotes,
              resolvedBy: status === 'resolved' || status === 'dismissed' ? student.fullName : r.resolvedBy,
              resolvedAt: status === 'resolved' || status === 'dismissed' ? now : r.resolvedAt,
              updatedAt: now,
            }
          : r
      )
      if (memoryCache) memoryCache.reports = next
      return next
    })

    try {
      if (isValidUuid(reportId)) {
        const sharedFields = {
          status,
          updated_at: now,
          ...(notes !== undefined ? { resolution_notes: notes } : {}),
          ...(status === 'resolved' || status === 'dismissed'
            ? {
                resolved_by: isValidUuid(student.id) ? student.id : null,
                resolved_at: now,
              }
            : status === 'pending' || status === 'investigating'
              ? { resolved_by: null, resolved_at: null }
              : {}),
        }

        const { error: updErr } =
          tableName === 'support_submissions'
            ? await supabase
                .from('support_submissions')
                .update(sharedFields as TablesUpdate<'support_submissions'>)
                .eq('id', reportId)
            : await supabase
                .from('campus_reports')
                .update(sharedFields as TablesUpdate<'campus_reports'>)
                .eq('id', reportId)

        if (updErr) {
          console.error('Failed to update report status in Supabase:', updErr)
          fetchAllData()
          return false
        }

        if (
          targetItem?.reporterId &&
          isValidUuid(targetItem.reporterId) &&
          (status === 'resolved' || status === 'investigating' || status === 'dismissed')
        ) {
          const statusLabel =
            status === 'resolved'
              ? 'Resolved'
              : status === 'investigating'
                ? 'Under Review'
                : 'Closed'
          void dispatchTargetedPushNotification({
            category: 'reports',
            recipientUserIds: [targetItem.reporterId],
            title: `Report ${statusLabel}: ${targetItem.targetTitle || 'Your submission'}`,
            body: notes?.trim()
              ? notes.trim().slice(0, 160)
              : `Your issue report was marked ${statusLabel.toLowerCase()}.`,
            url: '/reports',
            tag: `report-status-${reportId}`,
          })
        }
      }
      return true
    } catch (err) {
      console.error('Error updating report status:', err)
      fetchAllData()
      return false
    }
  }

  // Delete a report or support submission
  const deleteReport = async (reportId: string): Promise<boolean> => {
    const targetItem = reports.find((r) => r.id === reportId)
    const tableName =
      targetItem?.sourceTable === 'support_submissions' ? 'support_submissions' : 'campus_reports'
    setReports((prev) => {
      const next = prev.filter((r) => r.id !== reportId)
      if (memoryCache) memoryCache.reports = next
      return next
    })

    try {
      if (isValidUuid(reportId)) {
        const { error: delErr } = await supabase
          .from(tableName)
          .delete()
          .eq('id', reportId)

        if (delErr) {
          console.error('Failed to delete report in Supabase:', delErr)
          fetchAllData()
          return false
        }
      }
      return true
    } catch (err) {
      console.error('Error deleting report:', err)
      fetchAllData()
      return false
    }
  }

  // Clear all events locally (after bulk delete)
  const clearAllEvents = () => {
    setEvents([])
    if (memoryCache) memoryCache.events = []
  }

  // Sync a newly created or edited form into shared state & memory cache
  const upsertForm = (saved: ComplianceForm, mode: 'create' | 'edit') => {
    setForms((prev) => {
      const exists = prev.some((f) => f.id === saved.id)
      const next =
        mode === 'create' && !exists
          ? [saved, ...prev]
          : prev.map((f) => (f.id === saved.id ? saved : f))
      if (memoryCache) memoryCache.forms = next
      return next
    })
  }

  const removeForm = (formId: string) => {
    setForms((prev) => {
      const next = prev.filter((f) => f.id !== formId)
      if (memoryCache) memoryCache.forms = next
      return next
    })
  }

  // Clear all reports locally (after bulk delete)
  const clearAllReports = () => {
    setReports([])
    if (memoryCache) memoryCache.reports = []
  }

  return {
    notices,
    forms,
    history,
    events,
    reports,
    isLoading,
    error,
    completeForm,
    undoCompleteForm,
    upsertForm,
    removeForm,
    addEvent,
    editEvent,
    deleteEvent,
    clearAllEvents,
    registerForEvent,
    cancelRegistration,
    submitReport,
    updateReportStatus,
    deleteReport,
    clearAllReports,
    refresh: fetchAllData,
  }
}
