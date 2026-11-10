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
} from '@/types'
import {
  formatRelativeTime,
  formatDateWithTime,
  computeUrgencyText,
  formatDeadlineText,
} from '@/lib/dateUtils'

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

export function useCampusData(student: StudentProfile) {
  const [supabase] = useState(() => createClient())
  const [notices, setNotices] = useState<Notice[]>([])
  const [forms, setForms] = useState<ComplianceForm[]>([])
  const [history, setHistory] = useState<SubmittedFormRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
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
          created_at,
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
      if (noticesData) {
        const mappedNotices: Notice[] = noticesData.map((row: any) => {
          const specs = (row.session_specs || {}) as SessionSpecs
          return {
            id: row.id,
            title: row.title,
            issuerClub: row.club?.name || 'Campus Club',
            issuerClubCode: row.club?.slug
              ? row.club.slug.split('-')[0].toUpperCase()
              : 'CLUB',
            authorName:
              specs.author_name || row.author?.full_name || 'Faculty Advisor',
            authorRole: specs.author_role || 'Advisor',
            authorAvatarUrl:
              specs.author_avatar_url ||
              row.author?.avatar_url ||
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&h=120&fit=crop&crop=face',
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
      if (formsData) {
        const mappedForms: ComplianceForm[] = []
        const mappedHistory: SubmittedFormRecord[] = []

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
            submittedAt: isSubmitted
              ? formatDateWithTime(submission.submitted_at)
              : undefined,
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

        // Sort history by submission timestamp descending
        mappedHistory.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))

        setForms(mappedForms)
        setHistory(mappedHistory)
      }
    } catch (err: any) {
      console.error('Campus data fetch error:', err)
      setError(err?.message || 'Failed to sync campus records.')
    } finally {
      setIsLoading(false)
    }
  }, [supabase, student.id])

  // Realtime subscription & initial load
  useEffect(() => {
    fetchAllData()

    const channel = supabase
      .channel('campus-live-updates')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notices' },
        () => fetchAllData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'compliance_forms' },
        () => fetchAllData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_form_submissions' },
        () => fetchAllData()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase, fetchAllData])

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

  return {
    notices,
    forms,
    history,
    isLoading,
    error,
    completeForm,
    undoCompleteForm,
    refresh: fetchAllData,
  }
}
