'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MessageSquare,
  RotateCcw,
  Trash2,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  TargetTypeBadge,
  getTargetTypeMeta,
} from '@/components/shared/TargetTypeBadge';
import { SectionBadge } from '@/components/shared/SectionBadge';
import { formatDateWithTime } from '@/lib/dateUtils';
import type { CampusReport } from '@/types';

function getReportStatusBadge(status: string) {
  switch (status) {
    case 'pending':
      return {
        label: 'Pending Review',
        style:
          'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800',
        dot: 'bg-amber-500 animate-pulse',
      };
    case 'investigating':
      return {
        label: 'Under Investigation',
        style:
          'bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800',
        dot: 'bg-sky-500',
      };
    case 'resolved':
      return {
        label: 'Resolved',
        style:
          'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800',
        dot: 'bg-emerald-500',
      };
    case 'dismissed':
      return {
        label: 'Dismissed',
        style:
          'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700',
        dot: 'bg-slate-400',
      };
    default:
      return {
        label: status,
        style:
          'bg-surface-container text-on-surface-variant border border-surface-container-high',
        dot: 'bg-secondary',
      };
  }
}

export interface ReportCardProps {
  report: CampusReport;
  messagePostMap: Record<string, string>;
  isActionLoading: boolean;
  canManageReportsAction: boolean;
  isDeveloper: boolean;
  onSetStatus: (
    report: CampusReport,
    status: 'pending' | 'investigating' | 'resolved' | 'dismissed'
  ) => void;
  onOpenResolve: (report: CampusReport) => void;
  onDelete: (report: CampusReport) => void;
}

export function ReportCard({
  report,
  messagePostMap,
  isActionLoading,
  canManageReportsAction,
  isDeveloper,
  onSetStatus,
  onOpenResolve,
  onDelete,
}: ReportCardProps) {
  const typeBadge = getTargetTypeMeta(
    report.targetType,
    report.targetId,
    messagePostMap
  );
  const statusBadge = getReportStatusBadge(report.status);

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-surface-container-lowest border border-surface-container hover:border-outline-variant transition-all shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1.5 whitespace-nowrap ${statusBadge.style}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} />
            <span>{statusBadge.label}</span>
          </span>

          <TargetTypeBadge
            targetType={report.targetType}
            targetId={report.targetId}
            messagePostMap={messagePostMap}
            className="text-xs normal-case tracking-normal"
          />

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

        <span className="font-mono text-xs text-on-surface-variant flex items-center gap-1 shrink-0">
          <Clock className="w-3.5 h-3.5" />
          <span>{formatDateWithTime(report.createdAt)}</span>
        </span>
      </div>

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
        <SectionBadge section={report.reporterSection} />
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

      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="font-sans text-xs font-bold text-amber-700 dark:text-amber-300">
            Reason: {report.reason}
          </span>
        </div>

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

      {report.resolutionNotes && (
        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-emerald-800 dark:text-emerald-300 font-semibold">
            <span className="flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              <span>Resolution Record</span>
            </span>
            {report.resolvedAt && (
              <span>{formatDateWithTime(report.resolvedAt)}</span>
            )}
          </div>
          <p className="font-sans text-xs text-emerald-950 dark:text-emerald-100">
            {report.resolutionNotes}
          </p>
        </div>
      )}

      {(canManageReportsAction || isDeveloper) && (
        <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {canManageReportsAction && (
              <>
                {report.status === 'pending' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isActionLoading}
                    onClick={() => onSetStatus(report, 'investigating')}
                    className="rounded-xl bg-sky-50 dark:bg-sky-950 hover:bg-sky-100 dark:hover:bg-sky-900 text-sky-800 dark:text-sky-200 border-sky-300 dark:border-sky-800 text-xs font-semibold gap-1.5"
                  >
                    {isActionLoading && (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    )}
                    <span>Start Investigation</span>
                  </Button>
                )}

                {(report.status === 'pending' ||
                  report.status === 'investigating') && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isActionLoading}
                      onClick={() => onOpenResolve(report)}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold gap-1.5"
                    >
                      <Check className="w-3 h-3" />
                      <span>Resolve Issue</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={isActionLoading}
                      onClick={() => onSetStatus(report, 'dismissed')}
                      className="rounded-xl text-xs font-medium"
                    >
                      Dismiss
                    </Button>
                  </>
                )}

                {(report.status === 'resolved' ||
                  report.status === 'dismissed') && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={isActionLoading}
                    onClick={() => onSetStatus(report, 'pending')}
                    className="rounded-xl text-primary text-xs font-medium gap-1.5"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reopen Report</span>
                  </Button>
                )}
              </>
            )}
          </div>

          {isDeveloper && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => onDelete(report)}
              className="h-7 w-7 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 hover:text-rose-600"
              title="Delete report entry (Developer only)"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
