'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  ScrollText,
  Search,
  Filter,
  RefreshCw,
  Loader2,
  Terminal,
  Shield,
  GraduationCap,
  Laptop,
  Smartphone,
  Globe,
  Monitor,
  Calendar,
  Clock,
  Layers,
  FileCheck2,
  CheckCircle2,
  X,
  ChevronRight,
  Info,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { SystemLogsTableSkeleton } from '@/components/skeletons/CampusSkeletons'
import type { SystemAuditLogRow } from '@/types/database.types'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { formatDateWithTime, formatRelativeTime } from '@/lib/dateUtils'
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown'

export type LogSortOption = 'newest' | 'oldest' | 'action-asc'

const LOG_SORT_OPTIONS: SortOption<LogSortOption>[] = [
  { value: 'newest', label: 'Timestamp: Newest First' },
  { value: 'oldest', label: 'Timestamp: Oldest First' },
  { value: 'action-asc', label: 'Action: A–Z' },
]

export function SystemLogsView() {
  const [supabase] = useState(() => createClient())
  const [logs, setLogs] = useState<SystemAuditLogRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortOption, setSortOption] = useState<LogSortOption>('newest')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [selectedLog, setSelectedLog] = useState<SystemAuditLogRow | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)

  const fetchLogs = useCallback(async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase
        .from('system_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200)

      if (error) {
        console.error('Error fetching system audit logs:', error)
      } else if (data) {
        setLogs(data)
      }
    } catch (err) {
      console.error('Audit logs fetch failed:', err)
    } finally {
      setIsLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    fetchLogs()

    // Realtime channel for live audit events
    const channel = supabase
      .channel('audit-logs-feed')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'system_audit_logs' },
        (payload) => {
          setLogs((prev) => [payload.new as SystemAuditLogRow, ...prev])
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase, fetchLogs])

  const filteredLogs = useMemo(() => {
    return logs
      .filter((log) => {
        const matchesCat =
          categoryFilter === 'all' ||
          log.category.toLowerCase() === categoryFilter.toLowerCase()

        const query = searchTerm.toLowerCase().trim()
        const matchesSearch =
          !query ||
          log.description.toLowerCase().includes(query) ||
          log.actor_name.toLowerCase().includes(query) ||
          (log.actor_email && log.actor_email.toLowerCase().includes(query)) ||
          log.action_type.toLowerCase().includes(query)

        return matchesCat && matchesSearch
      })
      .sort((a, b) => {
        switch (sortOption) {
          case 'newest': {
            const timeA = a.created_at ? new Date(a.created_at).getTime() : 0
            const timeB = b.created_at ? new Date(b.created_at).getTime() : 0
            return timeB - timeA
          }
          case 'oldest': {
            const timeA = a.created_at ? new Date(a.created_at).getTime() : 0
            const timeB = b.created_at ? new Date(b.created_at).getTime() : 0
            return timeA - timeB
          }
          case 'action-asc':
            return a.action_type.localeCompare(b.action_type)
          default:
            return 0
        }
      })
  }, [logs, categoryFilter, searchTerm, sortOption])

  const handleRowClick = (log: SystemAuditLogRow) => {
    setSelectedLog(log)
    setIsDetailsOpen(true)
  }

  const categoryCounts = useMemo(() => {
    return {
      all: logs.length,
      auth: logs.filter((l) => l.category === 'auth').length,
      account: logs.filter((l) => l.category === 'account').length,
      club: logs.filter((l) => l.category === 'club').length,
      post: logs.filter((l) => l.category === 'post').length,
      compliance: logs.filter((l) => l.category === 'compliance').length,
      system: logs.filter((l) => l.category === 'system').length,
    }
  }, [logs])

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <ScrollText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-sans text-on-surface">System Audit Logs</h2>
              <p className="text-sm text-on-surface-variant font-sans">
                Real-time forensic telemetry of authentication, modifications, and administrative actions
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchLogs}
            disabled={isLoading}
            className="rounded-xl border-outline-variant"
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {[
            { id: 'all', label: 'All Events', count: categoryCounts.all },
            { id: 'auth', label: 'Auth & Login', count: categoryCounts.auth },
            { id: 'account', label: 'Accounts', count: categoryCounts.account },
            { id: 'club', label: 'Clubs & Squads', count: categoryCounts.club },
            { id: 'post', label: 'Posts & Notices', count: categoryCounts.post },
            { id: 'compliance', label: 'Compliance', count: categoryCounts.compliance },
            { id: 'system', label: 'System', count: categoryCounts.system },
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setCategoryFilter(pill.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                categoryFilter === pill.id
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              <span>{pill.label}</span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full ${
                  categoryFilter === pill.id
                    ? 'bg-white/20 text-white'
                    : 'bg-surface-container-highest text-on-surface'
                }`}
              >
                {pill.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search Bar & Sort */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search action, actor, email..."
              className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-sm"
            />
          </div>
          <SortDropdown
            options={LOG_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
      </div>

      {/* Logs Table / List (Simple overview, click for device & raw payload) */}
      <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/60 shadow-xs overflow-hidden">
        {isLoading ? (
          <SystemLogsTableSkeleton rows={6} />
        ) : filteredLogs.length === 0 ? (
          <div className="py-16 text-center text-on-surface-variant">
            <ScrollText className="w-10 h-10 mx-auto text-outline mb-2" />
            <p className="text-sm font-medium">No audit events match your filter criteria</p>
          </div>
        ) : (
          <div className="divide-y divide-surface-container">
            {filteredLogs.map((log) => {
              const meta = (log.metadata || {}) as Record<string, any>
              const deviceType = meta.device_type || 'Desktop'

              return (
                <div
                  key={log.id}
                  onClick={() => handleRowClick(log)}
                  className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-surface-container-low/70 transition-colors cursor-pointer"
                >
                  {/* Left: Actor & What was done */}
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center shrink-0 mt-0.5 text-on-surface-variant">
                      {log.actor_role === 'developer' && <Terminal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
                      {log.actor_role === 'faculty' && <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />}
                      {log.actor_role === 'student' && <GraduationCap className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-semibold text-sm text-on-surface">
                          {log.actor_name}
                        </span>

                        {/* Actor Role Pill */}
                        <span
                          className={`font-mono text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                            log.actor_role === 'developer'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : log.actor_role === 'faculty'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300'
                                : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                          }`}
                        >
                          {log.actor_role.toUpperCase()}
                        </span>

                        {/* Action Type Badge */}
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary uppercase font-bold">
                          {log.action_type}
                        </span>

                        {/* Category Badge */}
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant uppercase font-medium">
                          {log.category}
                        </span>
                      </div>

                      {/* Clean Message of what has been done */}
                      <p className="text-sm text-on-surface leading-snug line-clamp-1">
                        {log.description}
                      </p>
                    </div>
                  </div>

                  {/* Right: Timestamp & Chevron */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 text-xs text-on-surface-variant">
                    <div className="flex items-center gap-1 font-mono">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{formatRelativeTime(log.created_at)}</span>
                    </div>

                    <div className="flex items-center text-primary group-hover:translate-x-0.5 transition-transform">
                      <span className="text-[11px] font-medium hidden sm:inline mr-1">Details</span>
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* LOG DETAILS / FORENSICS MODAL (Opened on click) */}
      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="max-w-2xl rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl p-6 max-h-[85vh] overflow-y-auto">
          {selectedLog && (
            <div className="space-y-5">
              <DialogHeader>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold uppercase">
                    {selectedLog.action_type}
                  </span>
                  <span className="font-mono text-xs text-on-surface-variant">
                    ID: {selectedLog.id}
                  </span>
                </div>
                <DialogTitle className="text-xl font-bold font-sans text-on-surface leading-snug">
                  {selectedLog.description}
                </DialogTitle>
                <DialogDescription className="text-xs text-on-surface-variant font-mono">
                  Recorded at {formatDateWithTime(selectedLog.created_at)}
                </DialogDescription>
              </DialogHeader>

              {/* Actor Details Card */}
              <div className="p-4 rounded-xl bg-surface-container-low border border-surface-container space-y-2">
                <h4 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Identity Details
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-on-surface-variant block">Actor Name:</span>
                    <strong className="text-on-surface">{selectedLog.actor_name}</strong>
                  </div>
                  <div>
                    <span className="text-on-surface-variant block">Account Email:</span>
                    <span className="font-mono text-on-surface">
                      {selectedLog.actor_email || 'No email attached'}
                    </span>
                  </div>
                  <div>
                    <span className="text-on-surface-variant block">Access Role:</span>
                    <span className="font-mono font-semibold uppercase text-primary">
                      {selectedLog.actor_role}
                    </span>
                  </div>
                  <div>
                    <span className="text-on-surface-variant block">User UUID:</span>
                    <span className="font-mono text-[11px] text-on-surface-variant">
                      {selectedLog.actor_id || 'System Generated'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Client & Device Telemetry */}
              {selectedLog.metadata && typeof selectedLog.metadata === 'object' && (
                <div className="p-4 rounded-xl bg-surface-container-low border border-surface-container space-y-2">
                  <h4 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
                    <Laptop className="w-3.5 h-3.5" />
                    Device &amp; Telemetry
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {(selectedLog.metadata as any).device_type && (
                      <div>
                        <span className="text-on-surface-variant block">Device Form Factor:</span>
                        <strong className="text-on-surface">
                          {(selectedLog.metadata as any).device_type}
                        </strong>
                      </div>
                    )}
                    {(selectedLog.metadata as any).platform && (
                      <div>
                        <span className="text-on-surface-variant block">Platform / OS:</span>
                        <span className="font-mono text-on-surface">
                          {(selectedLog.metadata as any).platform}
                        </span>
                      </div>
                    )}
                    {(selectedLog.metadata as any).screen_resolution && (
                      <div>
                        <span className="text-on-surface-variant block">Screen Resolution:</span>
                        <span className="font-mono text-on-surface">
                          {(selectedLog.metadata as any).screen_resolution}
                        </span>
                      </div>
                    )}
                    {(selectedLog.metadata as any).language && (
                      <div>
                        <span className="text-on-surface-variant block">Client Language:</span>
                        <span className="font-mono text-on-surface">
                          {(selectedLog.metadata as any).language}
                        </span>
                      </div>
                    )}
                  </div>

                  {(selectedLog.metadata as any).user_agent && (
                    <div className="pt-2 border-t border-surface-container text-xs">
                      <span className="text-on-surface-variant block mb-1">User Agent:</span>
                      <p className="font-mono text-[11px] bg-surface-container-lowest p-2 rounded-lg border border-surface-container text-on-surface break-all">
                        {(selectedLog.metadata as any).user_agent}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Raw JSON Payload */}
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-primary" />
                  Structured Event Payload
                </h4>
                <pre className="p-3 bg-slate-950 text-emerald-400 font-mono text-[11px] rounded-xl overflow-x-auto max-h-48 border border-slate-800">
                  {JSON.stringify(selectedLog.metadata || {}, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
