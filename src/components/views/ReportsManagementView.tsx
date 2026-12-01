'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  Trash2,
  ExternalLink,
  MessageSquare,
  User,
  Layers,
  FileCheck2,
  Calendar,
  ChevronRight,
  Eye,
  Check,
  XCircle,
  Loader2,
  AlertCircle,
  HelpCircle,
  FileSpreadsheet,
  Briefcase,
  Archive,
  Users,
  LifeBuoy,
  Lightbulb,
  Building2,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ReportsManagementSkeleton } from '@/components/skeletons/CampusSkeletons';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { formatDateWithTime } from '@/lib/dateUtils';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { toast } from 'sonner';
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown';
import type { CampusReport, StudentProfile } from '@/types';

export type ReportSortOption = 'newest' | 'oldest' | 'status' | 'type';

const REPORT_SORT_OPTIONS: SortOption<ReportSortOption>[] = [
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
  { value: 'status', label: 'Status' },
  { value: 'type', label: 'Target Type' },
];

interface ReportsManagementViewProps {
  student: StudentProfile;
  reports: CampusReport[];
  onUpdateStatus?: (
    reportId: string,
    status: 'pending' | 'investigating' | 'resolved' | 'dismissed',
    notes?: string
  ) => Promise<boolean>;
  onDeleteReport?: (reportId: string) => Promise<boolean>;
  onClearAllReports?: () => void;
  isLoading?: boolean;
}

export function ReportsManagementView({
  student,
  reports = [],
  onUpdateStatus,
  onDeleteReport,
  onClearAllReports,
  isLoading = false,
}: ReportsManagementViewProps) {
  const { isDeveloper, hasPermission } = useAuth();
  const canManageReportsAction = isDeveloper || hasPermission('action.reports.manage');
  const [supabase] = useState(() => createClient());
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<ReportSortOption>('newest');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'investigating' | 'resolved' | 'dismissed'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [messagePostMap, setMessagePostMap] = useState<Record<string, string>>({});

  // Query message to post map for direct message linking
  useEffect(() => {
    async function fetchMessagePostMap() {
      try {
        const { data } = await supabase.from('team_post_messages').select('id, post_id');
        if (data) {
          const map: Record<string, string> = {};
          data.forEach((m: any) => {
            if (m.id && m.post_id) {
              map[m.id] = m.post_id;
            }
          });
          setMessagePostMap(map);
        }
      } catch (err) {
        console.error('Failed to map message posts:', err);
      }
    }
    fetchMessagePostMap();
  }, [supabase, reports]);

  // Resolve dialog state
  const [resolvingReport, setResolvingReport] = useState<CampusReport | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isResolveSubmitting, setIsResolveSubmitting] = useState(false);

  // Delete dialog state
  const [deletingReport, setDeletingReport] = useState<CampusReport | null>(null);
  const [isDeleteSubmitting, setIsDeleteSubmitting] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [isDeleteAllSubmitting, setIsDeleteAllSubmitting] = useState(false);

  // General action loader for instant updates
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Metrics summary
  const counts = useMemo(() => {
    return {
      total: reports.length,
      pending: reports.filter((r) => r.status === 'pending').length,
      investigating: reports.filter((r) => r.status === 'investigating').length,
      resolved: reports.filter((r) => r.status === 'resolved').length,
      dismissed: reports.filter((r) => r.status === 'dismissed').length,
      notice: reports.filter((r) => r.targetType === 'notice').length,
      form: reports.filter((r) => r.targetType === 'form').length,
      event: reports.filter((r) => r.targetType === 'event').length,
      messages: reports.filter(
        (r) => r.targetType === 'team_post_message' || r.targetType === 'team_message'
      ).length,
    };
  }, [reports]);

  // Filtered reports
  const filteredReports = useMemo(() => {
    return reports.filter((report) => {
      // 1. Status Filter
      if (statusFilter !== 'all' && report.status !== statusFilter) {
        return false;
      }

      // 2. Type Filter
      if (typeFilter !== 'all') {
        if (typeFilter === 'messages') {
          if (
            report.targetType !== 'team_post_message' &&
            report.targetType !== 'team_message'
          ) {
            return false;
          }
        } else if (report.targetType !== typeFilter) {
          return false;
        }
      }

      // 3. Search query
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchesTitle = report.targetTitle?.toLowerCase().includes(query);
        const matchesIssuer = report.targetIssuer?.toLowerCase().includes(query);
        const matchesReason = report.reason?.toLowerCase().includes(query);
        const matchesDesc = report.description?.toLowerCase().includes(query);
        const matchesReporter = report.reporterName?.toLowerCase().includes(query);
        const matchesRoll = report.reporterRollNo?.toLowerCase().includes(query);
        const matchesClub = report.clubNames?.some((c) => c.toLowerCase().includes(query));
        return Boolean(matchesTitle || matchesIssuer || matchesReason || matchesDesc || matchesReporter || matchesRoll || matchesClub);
      }

      return true;
    })
    .sort((a, b) => {
      switch (sortOption) {
        case 'newest': {
          const timeA = new Date(a.createdAt).getTime();
          const timeB = new Date(b.createdAt).getTime();
          return timeB - timeA;
        }
        case 'oldest': {
          const timeA = new Date(a.createdAt).getTime();
          const timeB = new Date(b.createdAt).getTime();
          return timeA - timeB;
        }
        case 'status':
          return a.status.localeCompare(b.status);
        case 'type':
          return a.targetType.localeCompare(b.targetType);
        default:
          return 0;
      }
    });
  }, [reports, statusFilter, typeFilter, searchTerm, sortOption]);

  // Handle simple status updates (investigating, dismissed, pending)
  const handleSetStatus = async (
    report: CampusReport,
    newStatus: 'pending' | 'investigating' | 'resolved' | 'dismissed'
  ) => {
    if (!onUpdateStatus) return;
    setActionLoadingId(report.id);
    try {
      await onUpdateStatus(report.id, newStatus);
      toast.success(`Report status updated to ${newStatus}.`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update report status.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Open Resolve Dialog
  const handleOpenResolve = (report: CampusReport) => {
    setResolvingReport(report);
    setResolutionNotes(report.resolutionNotes || '');
  };

  // Confirm Resolve with Notes
  const handleConfirmResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingReport || !onUpdateStatus) return;

    setIsResolveSubmitting(true);
    try {
      await onUpdateStatus(resolvingReport.id, 'resolved', resolutionNotes.trim() || undefined);
      toast.success('Report resolved with official notes.');
      setResolvingReport(null);
      setResolutionNotes('');
    } catch (err: any) {
      toast.error(err.message || 'Failed to resolve report.');
    } finally {
      setIsResolveSubmitting(false);
    }
  };

  // Confirm Delete (Restricted to Developer only)
  const handleConfirmDelete = async () => {
    if (!isDeveloper || !deletingReport || !onDeleteReport) return;
    setIsDeleteSubmitting(true);
    try {
      await onDeleteReport(deletingReport.id);
      toast.success('Report deleted successfully.');
      setDeletingReport(null);
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete report.');
    } finally {
      setIsDeleteSubmitting(false);
    }
  };

  // Confirm Delete All (Restricted to Developer only)
  const handleConfirmDeleteAll = async () => {
    if (!isDeveloper) return;
    setIsDeleteAllSubmitting(true);
    try {
      const [reportsDel, supportDel] = await Promise.all([
        supabase
          .from('campus_reports')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000'),
        supabase
          .from('support_submissions')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000'),
      ]);
      if (reportsDel.error) throw reportsDel.error;
      if (supportDel.error) throw supportDel.error;

      await logClientAction(supabase, {
        actionType: 'report.delete',
        category: 'system',
        description: 'Purged all campus reports (Developer Bulk Action)',
      });

      onClearAllReports?.();
      toast.success('All reports purged successfully.');
      setIsDeleteAllOpen(false);
    } catch (err: any) {
      console.error('Failed to delete all reports:', err);
      toast.error(err.message || 'Failed to delete all reports.');
    } finally {
      setIsDeleteAllSubmitting(false);
    }
  };

  const formatTimestamp = (iso: string) => formatDateWithTime(iso);

  const getTargetTypeBadge = (report: CampusReport) => {
    switch (report.targetType) {
      case 'notice':
        return {
          icon: <Layers className="w-3.5 h-3.5 text-primary" />,
          label: 'Notice / Circular',
          style: 'bg-primary/10 text-primary border-primary/20',
          href: `/#notice-${report.targetId}`,
          actionLabel: 'Inspect Circular',
        };
      case 'form':
        return {
          icon: <FileCheck2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />,
          label: 'Compliance Form',
          style: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
          href: `/forms#form-${report.targetId}`,
          actionLabel: 'Inspect Form',
        };
      case 'event':
        return {
          icon: <Calendar className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />,
          label: 'Campus Event',
          style: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
          href: `/events#event-${report.targetId}`,
          actionLabel: 'Inspect Event',
        };
      case 'team_post_message':
      case 'team_message': {
        const postId = messagePostMap[report.targetId];
        return {
          icon: <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
          label: 'Squad Message',
          style: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
          href: postId
            ? `/teams#discussion-${postId}&msg=${report.targetId}`
            : `/teams#msg-${report.targetId}`,
          actionLabel: 'Inspect Message',
        };
      }
      case 'team_finder_post':
        return {
          icon: <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />,
          label: 'Squad Listing',
          style: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
          href: `/teams#discussion-${report.targetId}`,
          actionLabel: 'Inspect Squad',
        };
      case 'opportunity':
        return {
          icon: <Briefcase className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
          label: 'Opportunity',
          style: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
          href: `/opportunities#opportunity-${report.targetId}`,
          actionLabel: 'Inspect Opportunity',
        };
      case 'vault':
      case 'showcase':
        return {
          icon: <Archive className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />,
          label: report.targetType === 'vault' ? 'Vault Resource' : 'Showcase Project',
          style: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
          href: `/vault#item-${report.targetId}`,
          actionLabel: 'Inspect Resource',
        };
      case 'support_ticket':
        return {
          icon: <LifeBuoy className="w-3.5 h-3.5 text-primary" />,
          label: 'Contact Support',
          style: 'bg-primary/10 text-primary border-primary/25',
          href: '',
          actionLabel: '',
        };
      case 'suggestion_box':
        return {
          icon: <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
          label: 'Suggestion Box',
          style: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
          href: '',
          actionLabel: '',
        };
      default:
        return {
          icon: <HelpCircle className="w-3.5 h-3.5 text-secondary" />,
          label: 'Campus Item',
          style: 'bg-surface-container text-secondary border-surface-container-high',
          href: `/#item-${report.targetId}`,
          actionLabel: 'View Item',
        };
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return {
          label: 'Pending Review',
          style: 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800',
          dot: 'bg-amber-500 animate-pulse',
        };
      case 'investigating':
        return {
          label: 'Under Investigation',
          style: 'bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800',
          dot: 'bg-sky-500',
        };
      case 'resolved':
        return {
          label: 'Resolved',
          style: 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800',
          dot: 'bg-emerald-500',
        };
      case 'dismissed':
        return {
          label: 'Dismissed',
          style: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700',
          dot: 'bg-slate-400',
        };
      default:
        return {
          label: status,
          style: 'bg-surface-container text-on-surface-variant border border-surface-container-high',
          dot: 'bg-secondary',
        };
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      {/* 1. Header & Authority Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <h1 className="font-sans text-headline-xl font-semibold text-primary tracking-tight">
              Campus Reports &amp; Resolution Hub
            </h1>
          </div>
          <p className="font-sans text-body-md text-on-surface-variant">
            Review student feedback, investigate anomalies, and resolve content or compliance issues.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {isDeveloper && reports.length > 0 && (
            <button
              type="button"
              onClick={() => setIsDeleteAllOpen(true)}
              className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95"
              title="Purge all campus reports (Developer Only)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete All</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Top Metrics Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {/* Total */}
        <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs space-y-1">
          <span className="font-sans text-xs text-on-surface-variant font-medium">
            Total Reports Filed
          </span>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-2xl font-bold text-primary">
              {counts.total}
            </span>
            <span className="font-mono text-[11px] text-secondary">
              All time
            </span>
          </div>
        </div>

        {/* Pending Review */}
        <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/40 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <span className="font-sans text-xs text-amber-900 dark:text-amber-200 font-semibold">
              Pending Review
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-2xl font-bold text-amber-900 dark:text-amber-200">
              {counts.pending}
            </span>
            <span className="font-mono text-[11px] text-amber-800 dark:text-amber-300">
              Requires attention
            </span>
          </div>
        </div>

        {/* Investigating */}
        <div className="p-4 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200/80 dark:border-sky-800/40 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-sky-500" />
            <span className="font-sans text-xs text-sky-900 dark:text-sky-200 font-semibold">
              Investigating
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-2xl font-bold text-sky-900 dark:text-sky-200">
              {counts.investigating}
            </span>
            <span className="font-mono text-[11px] text-sky-800 dark:text-sky-300">
              In progress
            </span>
          </div>
        </div>

        {/* Resolved */}
        <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/40 shadow-xs space-y-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="font-sans text-xs text-emerald-900 dark:text-emerald-200 font-semibold">
              Resolved &amp; Closed
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-2xl font-bold text-emerald-900 dark:text-emerald-200">
              {counts.resolved}
            </span>
            <span className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300">
              Addressed
            </span>
          </div>
        </div>
      </div>

      {/* 3. Filters and Search Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2">
        {/* Status Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(
            [
              { key: 'all', label: 'All', count: counts.total },
              { key: 'pending', label: 'Pending', count: counts.pending },
              { key: 'investigating', label: 'Investigating', count: counts.investigating },
              { key: 'resolved', label: 'Resolved', count: counts.resolved },
              { key: 'dismissed', label: 'Dismissed', count: counts.dismissed },
            ] as const
          ).map((tab) => {
            const isSelected = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3.5 py-1.5 rounded-full font-sans text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.2 rounded-full ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-surface-container-high text-secondary'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right side: Type Filter & Search Bar */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {/* Target Type Filter */}
          <div className="flex items-center gap-1 flex-wrap bg-surface-container-low p-1 rounded-xl border border-surface-container shrink-0">
            {(
              [
                { key: 'all', label: 'All Items' },
                { key: 'support_ticket', label: 'Support' },
                { key: 'suggestion_box', label: 'Suggestions' },
                { key: 'notice', label: 'Circulars' },
                { key: 'form', label: 'Forms' },
                { key: 'event', label: 'Events' },
                { key: 'messages', label: 'Squad Messages' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTypeFilter(t.key)}
                className={`px-2.5 py-1 rounded-lg text-xs font-sans font-medium transition-colors ${
                  typeFilter === t.key
                    ? 'bg-surface-container-lowest text-primary font-semibold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Search Box & Sort */}
          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap sm:flex-nowrap">
            <div className="relative w-full sm:w-64 flex-1">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search reports or roll no..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 focus:border-primary focus:ring-1 focus:ring-primary text-xs font-sans text-on-surface placeholder:text-on-surface-variant/60 transition-colors"
              />
            </div>
            <SortDropdown
              options={REPORT_SORT_OPTIONS}
              value={sortOption}
              onChange={setSortOption}
            />
          </div>
        </div>
      </div>

      {/* 4. Main Reports List Canvas */}
      {isLoading ? (
        <ReportsManagementSkeleton />
      ) : filteredReports.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-surface-container-lowest border border-surface-container space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-sans text-base font-semibold text-primary">
              {statusFilter === 'pending'
                ? 'All caught up! Zero pending reports.'
                : 'No matching campus reports found.'}
            </h3>
            <p className="font-sans text-xs text-on-surface-variant max-w-md mx-auto">
              {searchTerm || statusFilter !== 'all' || typeFilter !== 'all'
                ? 'Try resetting the active filters or search terms.'
                : 'All student concerns have been addressed or resolved by authorities.'}
            </p>
          </div>
          {(searchTerm || statusFilter !== 'all' || typeFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('all');
                setTypeFilter('all');
              }}
              className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-primary font-sans text-xs font-semibold transition-colors"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReports.map((report) => {
            const typeBadge = getTargetTypeBadge(report);
            const statusBadge = getStatusBadge(report.status);
            const isActionLoading = actionLoadingId === report.id;

            return (
              <div
                key={report.id}
                className="p-5 sm:p-6 rounded-2xl bg-surface-container-lowest border border-surface-container hover:border-outline-variant transition-all shadow-xs space-y-4"
              >
                {/* Header row: Status badge, Target Type, Priority, Date */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Status Pill */}
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1.5 whitespace-nowrap ${statusBadge.style}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
                      <span>{statusBadge.label}</span>
                    </span>

                    {/* Target Type */}
                    <span
                      className={`font-mono text-xs px-2.5 py-0.5 rounded-full border font-semibold flex items-center gap-1.5 whitespace-nowrap ${typeBadge.style}`}
                    >
                      {typeBadge.icon}
                      <span>{typeBadge.label}</span>
                    </span>

                    {/* Priority Level */}
                    <span
                      className={`font-mono text-[11px] px-2 py-0.5 rounded-full font-medium ${
                        report.priority === 'suggestion'
                          ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800'
                          : report.priority === 'high'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                          : report.priority === 'low'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                      }`}
                    >
                      Priority:{' '}
                      {report.priority === 'suggestion'
                        ? 'Suggestion'
                        : report.priority?.toUpperCase() || 'HIGH'}
                    </span>
                  </div>

                  {/* Date Submitted */}
                  <span className="font-mono text-xs text-on-surface-variant flex items-center gap-1 shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{formatTimestamp(report.createdAt)}</span>
                  </span>
                </div>

                {/* Target Item Card Preview (Shows what the user reported about!) */}
                <div className="p-4 rounded-xl bg-surface-container/60 border border-outline-variant/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[10px] text-secondary font-bold uppercase tracking-wider">
                        {report.sourceTable === 'support_submissions'
                          ? report.targetType === 'suggestion_box'
                            ? 'Suggestion Topic'
                            : 'Support Request'
                          : 'Reported Item'}
                      </span>
                      {report.clubNames && report.clubNames.length > 0 ? (
                        report.clubNames.map((clubName) => (
                          <span
                            key={clubName}
                            className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-surface-container-lowest text-on-surface border border-outline-variant/40 inline-flex items-center gap-1"
                          >
                            <Building2 className="w-3 h-3 text-secondary" />
                            <span>{clubName}</span>
                          </span>
                        ))
                      ) : (
                        report.targetIssuer && (
                          <span className="font-mono text-xs text-on-surface-variant truncate">
                            • {report.targetIssuer}
                          </span>
                        )
                      )}
                    </div>
                    <h3 className="font-sans text-sm sm:text-base font-semibold text-primary truncate">
                      {report.targetTitle || 'Untitled Item'}
                    </h3>
                  </div>

                  {/* Direct Link to View / Inspect the Item (Scrolls + double blinks) */}
                  {typeBadge.href && typeBadge.actionLabel && (
                    <Link
                      href={typeBadge.href}
                      className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high text-primary border border-surface-container-high rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors shrink-0 self-start sm:self-auto"
                    >
                      <span>{typeBadge.actionLabel}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                {/* Reporter Strip */}
                <div className="flex items-center gap-2 flex-wrap font-sans text-xs text-on-surface-variant bg-surface-container-low px-3 py-2 rounded-xl">
                  <User className="w-3.5 h-3.5 text-secondary shrink-0" />
                  <span className="font-semibold text-primary">
                    {report.reporterName || 'Anonymous Student'}
                  </span>
                  {report.reporterRollNo && (
                    <span className="font-mono text-secondary">
                      ({report.reporterRollNo.toUpperCase()})
                    </span>
                  )}
                  {report.reporterSection && (
                    <span className="font-mono px-1.5 py-0.2 rounded bg-surface-container text-secondary text-[11px]">
                      Sec {report.reporterSection}
                    </span>
                  )}
                  {report.reporterEmail && (
                    <span className="font-mono text-on-surface-variant/70 text-[11px]">
                      • {report.reporterEmail}
                    </span>
                  )}
                  {isDeveloper && report.isAnonymous && report.reporterName !== 'Anonymous' && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant/40 ml-auto">
                      Anonymous
                    </span>
                  )}
                </div>

                {/* Student's Drafted Issue & Reason (What they said) */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="font-sans text-xs font-bold text-amber-700 dark:text-amber-300">
                      Reason: {report.reason}
                    </span>
                  </div>

                  {/* Student's drafted message in a clean quote box */}
                  <div className="p-3.5 rounded-xl bg-surface-container border border-surface-container-high space-y-1">
                    <div className="flex items-center gap-1.5 text-secondary font-mono text-[11px] font-semibold">
                      <MessageSquare className="w-3 h-3" />
                      <span>Student&apos;s Description:</span>
                    </div>
                    <p className="font-sans text-xs text-on-surface leading-relaxed whitespace-pre-wrap">
                      {report.description}
                    </p>
                  </div>
                </div>

                {/* Resolution Notes display if resolved */}
                {report.resolutionNotes && (
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono text-emerald-800 dark:text-emerald-300 font-semibold">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Resolution Record</span>
                      </span>
                      {report.resolvedAt && (
                        <span>{formatTimestamp(report.resolvedAt)}</span>
                      )}
                    </div>
                    <p className="font-sans text-xs text-emerald-950 dark:text-emerald-100">
                      {report.resolutionNotes}
                    </p>
                  </div>
                )}

                {/* Action Bar for Authorities */}
                {(canManageReportsAction || isDeveloper) && (
                <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    {canManageReportsAction && (
                      <>
                        {/* If Pending: Mark Investigating or Resolve */}
                        {report.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={isActionLoading}
                              onClick={() => handleSetStatus(report, 'investigating')}
                              className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950 hover:bg-sky-100 dark:hover:bg-sky-900 text-sky-800 dark:text-sky-200 border border-sky-300 dark:border-sky-800 font-sans text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 shadow-xs"
                            >
                              {isActionLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>Start Investigation</span>
                            </button>

                            <button
                              type="button"
                              disabled={isActionLoading}
                              onClick={() => handleOpenResolve(report)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-sans text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 shadow-xs"
                            >
                              <Check className="w-3 h-3" />
                              <span>Resolve Issue</span>
                            </button>

                            <button
                              type="button"
                              disabled={isActionLoading}
                              onClick={() => handleSetStatus(report, 'dismissed')}
                              className="px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-sans text-xs font-medium transition-all"
                            >
                              <span>Dismiss</span>
                            </button>
                          </>
                        )}

                        {/* If Investigating: Resolve or Dismiss */}
                        {report.status === 'investigating' && (
                          <>
                            <button
                              type="button"
                              disabled={isActionLoading}
                              onClick={() => handleOpenResolve(report)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-sans text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 shadow-xs"
                            >
                              <Check className="w-3 h-3" />
                              <span>Resolve Issue</span>
                            </button>

                            <button
                              type="button"
                              disabled={isActionLoading}
                              onClick={() => handleSetStatus(report, 'dismissed')}
                              className="px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-sans text-xs font-medium transition-all"
                            >
                              <span>Dismiss</span>
                            </button>
                          </>
                        )}

                        {/* If Resolved or Dismissed: Can Reopen */}
                        {(report.status === 'resolved' || report.status === 'dismissed') && (
                          <button
                            type="button"
                            disabled={isActionLoading}
                            onClick={() => handleSetStatus(report, 'pending')}
                            className="px-3 py-1.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-primary font-sans text-xs font-medium flex items-center gap-1.5 transition-all"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reopen Report</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Delete button (Developer role strictly required) */}
                  {isDeveloper && (
                    <button
                      type="button"
                      onClick={() => setDeletingReport(report)}
                      className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      title="Delete report entry (Developer only)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 5. Resolve Report Dialog with Optional Notes */}
      <Dialog
        open={Boolean(resolvingReport)}
        onOpenChange={(open) => {
          if (!open) {
            setResolvingReport(null);
            setResolutionNotes('');
          }
        }}
      >
        <DialogContent className="max-w-md w-full bg-surface-container-lowest border border-outline-variant/60 shadow-2xl rounded-2xl p-6">
          <DialogHeader className="space-y-1.5 text-left">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <DialogTitle className="font-sans text-base font-semibold text-primary">
                Mark Report as Resolved
              </DialogTitle>
            </div>
            <DialogDescription className="font-sans text-xs text-on-surface-variant">
              Provide resolution notes to record how this student concern was addressed.
            </DialogDescription>
          </DialogHeader>

          {resolvingReport && (
            <div className="p-3 rounded-xl bg-surface-container text-xs space-y-1">
              <p className="font-semibold text-primary">{resolvingReport.targetTitle}</p>
              <p className="text-on-surface-variant font-mono">
                Reported by {resolvingReport.reporterName} • {resolvingReport.reason}
              </p>
            </div>
          )}

          <form onSubmit={handleConfirmResolve} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <label className="font-sans text-xs font-semibold text-on-surface">
                Resolution Action / Notes (Optional)
              </label>
              <Textarea
                rows={3}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="E.g., Corrected the broken link, updated the venue timing, verified registration quota..."
                className="rounded-xl text-xs resize-none"
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-surface-container">
              <Button
                type="button"
                variant="outline"
                disabled={isResolveSubmitting}
                onClick={() => setResolvingReport(null)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isResolveSubmitting}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs flex items-center gap-1.5"
              >
                {isResolveSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Resolution</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 6. Delete Confirmation Dialog */}
      <ConfirmDeleteDialog
        isOpen={Boolean(deletingReport)}
        onClose={() => setDeletingReport(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Report Record"
        confirmLabel="Delete Permanently"
        isLoading={isDeleteSubmitting}
        description={
          deletingReport ? (
            <div className="space-y-2">
              <p>Are you sure you want to delete this report? This cannot be undone.</p>
              <div className="p-3 rounded-xl bg-surface-container text-xs space-y-1">
                <p className="font-semibold text-primary">{deletingReport.targetTitle}</p>
                <p className="text-on-surface-variant font-mono">
                  {deletingReport.reason} • {deletingReport.reporterName}
                </p>
              </div>
            </div>
          ) : (
            'Are you sure you want to delete this report?'
          )
        }
      />

      {/* DELETE ALL REPORTS DIALOG (Developer Only) */}
      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Campus Reports"
        confirmLabel="Delete All Reports"
        isLoading={isDeleteAllSubmitting}
        description="Are you sure you want to permanently delete ALL report records? All pending, investigating, and resolved report tickets will be wiped immediately from the database. This developer action cannot be undone."
      />
    </div>
  );
}
