'use client'

import { useState, useEffect, useCallback } from 'react'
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
} from '@/types'
import {
  formatRelativeTime,
  formatDateWithTime,
  computeUrgencyText,
  formatDeadlineText,
  formatEventDateTime,
} from '@/lib/dateUtils'
import { getInitials } from '@/lib/utils'
import { logClientAction } from '@/lib/auditLogger'
import { playCampusSound } from '@/lib/soundEffects'
import { showBrowserNotification } from '@/lib/notificationService'
import { useAuth } from '@/context/AuthContext'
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

const isValidUuid = (id?: string) =>
  Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

export function useCampusData(student: StudentProfile) {
  const [supabase] = useState(() => createClient())
  const { isDeveloper } = useAuth()
  const [notices, setNotices] = useState<Notice[]>(() => memoryCache?.notices || [])
  const [forms, setForms] = useState<ComplianceForm[]>(() => memoryCache?.forms || [])
  const [history, setHistory] = useState<SubmittedFormRecord[]>(() => memoryCache?.history || [])
  const [events, setEvents] = useState<EventPass[]>(() => memoryCache?.events || [])
  const [reports, setReports] = useState<CampusReport[]>(() => memoryCache?.reports || [])
  const [isLoading, setIsLoading] = useState<boolean>(() => !memoryCache)
  const [error, setError] = useState<string | null>(null)

  const fetchAllData = useCallback(async () => {
    try {
      setError(null)

      // 1. Fetch notices for the student
      const { data: noticesData, error: noticesErr } = await supabase
        .from('notices')
        .select(`
          id,
          title,
          circular_no,
          content,
          target_section,
          is_pinned,
          status,
          session_specs,
          created_at,
          club:clubs (
            id,
            name,
            slug
          ),
          author:profiles (
            id,
            full_name,
            avatar_url
          )
        `)
        .order('is_pinned', { ascending: false })
        .order('created_at', { ascending: false })

      if (noticesErr) {
        console.error('Error fetching notices:', noticesErr)
      }

      // 2. Fetch compliance forms with student submissions
      const { data: formsData, error: formsErr } = await supabase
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
          prefill_url,
          custom_tsv_payload,
          is_pinned,
          created_at,
          created_by,
          created_by_name,
          user_form_submissions (
            id,
            submitted_at,
            user_id
          )
        `)
        .order('deadline', { ascending: true })

      if (formsErr) {
        console.error('Error fetching compliance forms:', formsErr)
      }

      // Transform notices
      let mappedNotices: Notice[] = []
      if (noticesData) {
        mappedNotices = noticesData.map((row: any) => {
          const specs = (row.session_specs || {}) as SessionSpecs
          return {
            id: row.id,
            title: row.title,
            issuerClub: row.club?.name || 'Campus Club',
            issuerClubCode: getInitials(row.club?.name || 'Campus Club', 'CC'),
            authorName:
              specs.author_name || row.author?.full_name || 'Faculty Advisor',
            authorRole: specs.author_role || 'Advisor',
            authorAvatarUrl:
              specs.author_avatar_url ||
              row.author?.avatar_url ||
              undefined,
            circularNo: row.circular_no || undefined,
            summary: row.content,
            protocols: specs.protocols,
            targetSection: row.target_section,
            isPinned: row.is_pinned ?? false,
            createdAt: formatRelativeTime(row.created_at),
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

      // Transform forms and history
      let mappedForms: ComplianceForm[] = []
      let mappedHistory: SubmittedFormRecord[] = []
      if (formsData) {
        formsData.forEach((row: any) => {
          const userSubmissions = (row.user_form_submissions || []).filter(
            (s: any) => s.user_id === student.id
          )
          const isSubmitted = userSubmissions.length > 0
          const submission = isSubmitted ? userSubmissions[0] : null

          const formRecord: ComplianceForm = {
            id: row.id,
            title: row.title,
            issuer: row.issuer_name,
            deadline: formatDeadlineText(row.deadline),
            urgencyText: computeUrgencyText(row.deadline),
            description: row.description || '',
            category: (row.category as any) || 'Academic & LMS',
            formType: (row.form_type as any) || 'google-form',
            targetSection: row.target_section,
            prefillBaseUrl: row.prefill_url,
            customTsvPayload: row.custom_tsv_payload || undefined,
            status: isSubmitted ? 'completed' : 'pending',
            isPinned: Boolean(row.is_pinned),
            submittedAt: isSubmitted
              ? formatDateWithTime(submission.submitted_at)
              : undefined,
            createdAt: row.created_at,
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
              category: (row.category as any) || 'Academic & LMS',
              formType: (row.form_type as any) || 'google-form',
              description: row.description || '',
              deadline: formatDeadlineText(row.deadline),
              prefillBaseUrl: row.prefill_url,
              customTsvPayload: row.custom_tsv_payload || undefined,
              submittedAt: formatDateWithTime(submission.submitted_at),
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

        // Sort history by submission timestamp descending
        mappedHistory.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))

        setForms(mappedForms)
        setHistory(mappedHistory)
      }

      // 3. Fetch campus events and user registrations from Supabase
      const { data: eventsData, error: eventsErr } = await supabase
        .from('campus_events')
        .select('*')
        .order('start_time', { ascending: true })

      if (eventsErr) {
        console.error('Error fetching campus events:', eventsErr)
      }

      let regMap = new Map<string, any>()
      if (student.id) {
        const { data: userRegsData } = await supabase
          .from('event_registrations')
          .select('*')
          .eq('user_id', student.id)

        if (userRegsData) {
          userRegsData.forEach((r: any) => {
            regMap.set(r.event_id, r)
          })
        }
      }

      let mappedEvents: EventPass[] = []
      if (eventsData) {
        mappedEvents = eventsData.map((row: any) => {
          const isWaitlist = row.slots_capacity !== null && row.registered_count >= row.slots_capacity
          let slotsInfo: string | undefined = undefined
          if (row.slots_capacity === null) {
            slotsInfo = 'Open Entry'
          } else if (isWaitlist) {
            slotsInfo = 'Waitlist'
          } else {
            slotsInfo = `${row.registered_count}/${row.slots_capacity} slots`
          }

          const userReg = regMap.get(row.id)
          const isRegistered = Boolean(userReg && userReg.status !== 'cancelled')
          const effectivePassCode = userReg?.pass_code || `SNSCT-PASS-${row.id.slice(0, 4).toUpperCase()}`

          return {
            id: row.id,
            title: row.title,
            club: row.club_name,
            venue: row.venue,
            time: row.time_display || formatEventDateTime(row.start_time, row.end_time),
            startTime: row.start_time,
            endTime: row.end_time,
            hasEndTime: row.has_end_time,
            slotsCapacity: row.slots_capacity,
            registeredCount: row.registered_count,
            slotsInfo,
            entryType: row.entry_type || undefined,
            participationType: row.participation_type || null,
            category: row.category || 'General',
            tags: (row as any).tags || [],
            actionLabel: 'View',
            description: row.description || '',
            isWaitlist,
            attendeeName: student.fullName,
            attendeeRollNo: student.rollNo,
            attendeeSection: `Sec-${student.section}`,
            passCode: effectivePassCode,
            isRegistered,
            userPassCode: userReg?.pass_code,
            registrationStatus: userReg?.status,
            attendedAt: userReg?.attended_at,
          }
        })
        setEvents(mappedEvents)
      }

      // 4. Fetch campus reports + Help & Support / Suggestion Box submissions in parallel
      const [reportsRes, supportRes] = await Promise.all([
        supabase
          .from('campus_reports')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('support_submissions')
          .select('*')
          .order('created_at', { ascending: false }),
      ])

      if (reportsRes.error) {
        console.error('Error fetching campus reports:', reportsRes.error)
      }
      if (supportRes.error) {
        console.error('Error fetching support submissions:', supportRes.error)
      }

      const supportRows = (supportRes.data || []) as any[]
      const anonIdentityMap = new Map<
        string,
        { full_name: string; email: string | null; roll_no: string | null; section: string | null }
      >()

      if (isDeveloper && supportRows.some((r) => r.is_anonymous)) {
        const anonIds = supportRows.filter((r) => r.is_anonymous).map((r) => r.id)
        const { data: identitiesData } = await supabase
          .from('support_submission_identities')
          .select('submission_id, full_name, email, roll_no, section')
          .in('submission_id', anonIds)

        ;(identitiesData || []).forEach((ident: any) => {
          anonIdentityMap.set(ident.submission_id, {
            full_name: ident.full_name,
            email: ident.email,
            roll_no: ident.roll_no,
            section: ident.section,
          })
        })
      }

      const mappedContentReports: CampusReport[] = (reportsRes.data || []).map((row: any) => ({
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
        status: row.status as any,
        priority: (row.priority as any) || 'medium',
        resolutionNotes: row.resolution_notes,
        resolvedBy: row.resolved_by,
        resolvedAt: row.resolved_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        sourceTable: 'campus_reports',
      }))

      const mappedSupportReports: CampusReport[] = supportRows.map((row: any) => {
        const devResolved =
          isDeveloper && row.is_anonymous
            ? anonIdentityMap.get(row.id)
            : undefined
        const clubNames: string[] = Array.isArray(row.club_names) ? row.club_names : []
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
          status: (row.status as any) || 'pending',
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
    } catch (err: any) {
      console.error('Campus data fetch error:', err)
      setError(err?.message || 'Failed to sync campus records.')
    } finally {
      setIsLoading(false)
    }
  }, [supabase, student.id, student.fullName, student.rollNo, student.section, isDeveloper])

  // Realtime subscription & initial load with auditory & visual alerts
  useEffect(() => {
    fetchAllData()

    const channel = supabase
      .channel('campus-live-updates')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notices' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const prefNotices = typeof window !== 'undefined' ? localStorage.getItem('campus_pref_notices') !== 'false' : true
            if (prefNotices) {
              playCampusSound('notice')
              toast.info(`New Circular: ${payload.new?.title || 'Notice Published'}`, {
                description: `Issued by ${payload.new?.issuer_club || 'Campus Council'}`,
                action: {
                  label: 'View',
                  onClick: () => {
                    if (typeof window !== 'undefined') {
                      window.location.assign(`/#notice-${payload.new?.id}`)
                    }
                  },
                },
              })
              showBrowserNotification({
                title: 'New Campus Circular',
                body: `${payload.new?.title || 'Notice Published'} • ${payload.new?.issuer_club || 'Council'}`,
                url: `/#notice-${payload.new?.id}`,
              })
            }
          }
          fetchAllData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'compliance_forms' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const prefForms = typeof window !== 'undefined' ? localStorage.getItem('campus_pref_forms') !== 'false' : true
            if (prefForms) {
              playCampusSound('form')
              toast.warning(`Mandatory Form: ${payload.new?.title || 'New Form'}`, {
                description: `Due by ${payload.new?.deadline || 'Upcoming'}`,
                action: {
                  label: 'Open Form',
                  onClick: () => {
                    if (typeof window !== 'undefined') {
                      window.location.assign(`/forms#form-${payload.new?.id}`)
                    }
                  },
                },
              })
              showBrowserNotification({
                title: 'Compliance Form Required',
                body: `${payload.new?.title || 'New Form'} (Due: ${payload.new?.deadline || 'Upcoming'})`,
                url: `/forms#form-${payload.new?.id}`,
              })
            }
          }
          fetchAllData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_form_submissions' },
        (payload: any) => {
          if (payload.eventType === 'INSERT' && payload.new?.user_id === student.id) {
            playCampusSound('success')
          }
          fetchAllData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_events' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const prefEvents = typeof window !== 'undefined' ? localStorage.getItem('campus_pref_events') !== 'false' : true
            if (prefEvents) {
              playCampusSound('event')
              toast.success(`New Event: ${payload.new?.title || 'Event Announced'}`, {
                description: `${payload.new?.club || 'Campus'} • ${payload.new?.venue || 'Campus'}`,
                action: {
                  label: 'Register',
                  onClick: () => {
                    if (typeof window !== 'undefined') {
                      window.location.assign(`/events#event-${payload.new?.id}`)
                    }
                  },
                },
              })
              showBrowserNotification({
                title: 'New Campus Event Announced',
                body: `${payload.new?.title || 'Event'} • ${payload.new?.venue || 'Campus'}`,
                url: `/events#event-${payload.new?.id}`,
              })
            }
          }
          fetchAllData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_registrations' },
        (payload: any) => {
          if (payload.eventType === 'INSERT' && payload.new?.user_id === student.id) {
            playCampusSound('success')
          }
          fetchAllData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_opportunities' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            const prefOpp = typeof window !== 'undefined' ? localStorage.getItem('campus_pref_opportunities') !== 'false' : true
            if (prefOpp) {
              playCampusSound('opportunity')
              toast.info(`New Opportunity: ${payload.new?.title || 'Opportunity'}`, {
                description: `${payload.new?.company || 'Campus Vault'}`,
                action: {
                  label: 'Explore',
                  onClick: () => {
                    if (typeof window !== 'undefined') {
                      window.location.assign('/opportunities')
                    }
                  },
                },
              })
              showBrowserNotification({
                title: 'New Campus Opportunity',
                body: `${payload.new?.title || 'Opportunity'} • ${payload.new?.company || 'Vault'}`,
                url: '/opportunities',
              })
            }
          }
          fetchAllData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_reports' },
        () => fetchAllData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'support_submissions' },
        () => fetchAllData()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase, fetchAllData, student.id])

  // Complete a form (optimistic update + Supabase insert)
  const completeForm = async (formId: string) => {
    const targetForm = forms.find((f) => f.id === formId)
    if (!targetForm) return

    // 1. Optimistic Update
    setForms((prev) =>
      prev.map((f) =>
        f.id === formId
          ? { ...f, status: 'completed' as const, submittedAt: 'Just now' }
          : f
      )
    )

    const optimisticRecord: SubmittedFormRecord = {
      id: `sub-temp-${Date.now()}`,
      formId: targetForm.id,
      title: targetForm.title,
      issuer: targetForm.issuer,
      category: targetForm.category || 'Academic & LMS',
      formType: targetForm.formType,
      description: targetForm.description,
      deadline: targetForm.deadline,
      prefillBaseUrl: targetForm.prefillBaseUrl,
      customTsvPayload: targetForm.customTsvPayload,
      submittedAt: 'Just now',
      status: 'Verified Submitted',
    }

    setHistory((prev) => [optimisticRecord, ...prev])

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
        // Rollback
        setForms((prev) =>
          prev.map((f) =>
            f.id === formId
              ? { ...f, status: 'pending' as const, submittedAt: undefined }
              : f
          )
        )
        setHistory((prev) => prev.filter((h) => h.formId !== formId))
      } else if (data) {
        // Update optimistic record with server UUID
        setHistory((prev) =>
          prev.map((h) => (h.formId === formId ? { ...h, id: data.id } : h))
        )
      }
    } catch (err) {
      console.error('Error during form completion:', err)
      fetchAllData()
    }
  }

  // Undo a completed form (optimistic update + Supabase delete)
  const undoCompleteForm = async (formId: string) => {
    // 1. Optimistic Update
    setForms((prev) =>
      prev.map((f) =>
        f.id === formId
          ? { ...f, status: 'pending' as const, submittedAt: undefined }
          : f
      )
    )
    setHistory((prev) => prev.filter((h) => h.formId !== formId))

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
      const { data, error: insertErr } = await supabase
        .from('campus_events')
        .insert({
          title: event.title || 'Untitled Event',
          club_name: event.club || 'Campus Chapter',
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
      const isWaitlist = slotsCapacity !== null && registeredCount >= slotsCapacity
      const created: EventPass = {
        id: data.id,
        title: data.title,
        club: data.club_name,
        venue: data.venue,
        time: data.time_display || formatEventDateTime(data.start_time, data.end_time),
        startTime: data.start_time,
        endTime: data.end_time,
        hasEndTime,
        slotsCapacity,
        registeredCount,
        slotsInfo: slotsCapacity === null ? 'Open Entry' : (isWaitlist ? 'Waitlist' : `${registeredCount}/${slotsCapacity} slots`),
        entryType: data.entry_type || undefined,
        participationType: data.participation_type || null,
        category: data.category || 'General',
        tags: (data as any).tags || [],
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
        const { error: updErr } = await supabase
          .from('campus_events')
          .update({
            title: updated.title,
            club_name: updated.club,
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

        if (updErr) {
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
        const { error: delErr } = await supabase
          .from('campus_events')
          .delete()
          .eq('id', eventId)

        if (delErr) {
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

  // Register for an event
  const registerForEvent = async (
    eventId: string
  ): Promise<{ success: boolean; passCode?: string; message?: string }> => {
    try {
      if (!student.id) {
        return { success: false, message: 'You must be signed in to claim a pass.' }
      }

      // Check capacity
      const targetEvent = events.find((e) => e.id === eventId)
      const isWaitlist = Boolean(
        targetEvent?.slotsCapacity &&
        (targetEvent.registeredCount || 0) >= targetEvent.slotsCapacity
      )
      const regStatus = isWaitlist ? 'waitlist' : 'registered'

      const passCode = `SNSCT-EVT-${eventId.slice(0, 4).toUpperCase()}-${Math.floor(
        1000 + Math.random() * 9000
      )}`

      const { data, error } = await supabase
        .from('event_registrations')
        .insert({
          event_id: eventId,
          user_id: student.id,
          pass_code: passCode,
          status: regStatus,
        })
        .select()
        .single()

      if (error) {
        console.error('Event registration error:', error)
        return { success: false, message: error.message }
      }

      // Optimistically update local events list
      setEvents((prev) =>
        prev.map((e) =>
          e.id === eventId
            ? {
                ...e,
                isRegistered: true,
                userPassCode: passCode,
                passCode,
                registrationStatus: regStatus,
                registeredCount: (e.registeredCount || 0) + 1,
              }
            : e
        )
      )

      await logClientAction(supabase, {
        actionType: 'event.register',
        category: 'club',
        description: `Registered for event "${targetEvent?.title || eventId}" with pass code ${passCode}`,
        metadata: { event_id: eventId, pass_code: passCode, status: regStatus },
      })

      return { success: true, passCode }
    } catch (err: any) {
      console.error('registerForEvent failed:', err)
      return { success: false, message: err.message || 'Unknown error' }
    }
  }

  // Cancel registration for an event
  const cancelRegistration = async (eventId: string): Promise<boolean> => {
    try {
      if (!student.id) return false

      const { error } = await supabase
        .from('event_registrations')
        .delete()
        .eq('event_id', eventId)
        .eq('user_id', student.id)

      if (error) {
        console.error('Error cancelling event registration:', error)
        return false
      }

      setEvents((prev) =>
        prev.map((e) =>
          e.id === eventId
            ? {
                ...e,
                isRegistered: false,
                userPassCode: undefined,
                registrationStatus: undefined,
                attendedAt: null,
                registeredCount: Math.max(0, (e.registeredCount || 0) - 1),
              }
            : e
        )
      )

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
        status: data.status as any,
        priority: (data.priority as any) || 'medium',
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
        const updatePayload: any = {
          status,
          updated_at: now,
        }
        if (notes !== undefined) {
          updatePayload.resolution_notes = notes
        }
        if (status === 'resolved' || status === 'dismissed') {
          updatePayload.resolved_by = isValidUuid(student.id) ? student.id : null
          updatePayload.resolved_at = now
        } else if (status === 'pending' || status === 'investigating') {
          updatePayload.resolved_by = null
          updatePayload.resolved_at = null
        }

        const { error: updErr } = await supabase
          .from(tableName)
          .update(updatePayload)
          .eq('id', reportId)

        if (updErr) {
          console.error('Failed to update report status in Supabase:', updErr)
          fetchAllData()
          return false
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
