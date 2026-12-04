'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { logClientAction } from '@/lib/auditLogger';
import { getErrorMessage } from '@/lib/utils';
import { extractDistinctOptions } from '@/lib/filterUtils';
import type { CampusReport } from '@/types';
import type { ReportSortOption, ReportStatusFilter } from '../types';

export function useReportsManagement({
  reports,
  onUpdateStatus,
  onDeleteReport,
  onClearAllReports,
}: {
  reports: CampusReport[];
  onUpdateStatus?: (
    reportId: string,
    status: 'pending' | 'investigating' | 'resolved' | 'dismissed',
    notes?: string
  ) => Promise<boolean>;
  onDeleteReport?: (reportId: string) => Promise<boolean>;
  onClearAllReports?: () => void;
}) {
  const { isDeveloper, hasPermission } = useAuth();
  const canManageReportsAction =
    isDeveloper || hasPermission('action.reports.manage');
  const [supabase] = useState(() => createClient());

  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<ReportSortOption>('newest');
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [clubFilter, setClubFilter] = useState<string>('all');
  const [messagePostMap, setMessagePostMap] = useState<Record<string, string>>(
    {}
  );

  const [resolvingReport, setResolvingReport] = useState<CampusReport | null>(
    null
  );
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isResolveSubmitting, setIsResolveSubmitting] = useState(false);

  const [deletingReport, setDeletingReport] = useState<CampusReport | null>(
    null
  );
  const [isDeleteSubmitting, setIsDeleteSubmitting] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [isDeleteAllSubmitting, setIsDeleteAllSubmitting] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  useEffect(() => {
    const messageTargetIds = Array.from(
      new Set(
        reports
          .filter(
            (r) =>
              (r.targetType === 'team_post_message' ||
                r.targetType === 'team_message') &&
              Boolean(r.targetId)
          )
          .map((r) => r.targetId)
      )
    );

    if (messageTargetIds.length === 0) {
      setMessagePostMap({});
      return;
    }

    let cancelled = false;
    async function fetchMessagePostMap() {
      try {
        const { data, error } = await supabase
          .from('team_post_messages')
          .select('id, post_id')
          .in('id', messageTargetIds);
        if (cancelled) return;
        if (error) {
          console.error('Failed to map message posts:', error);
          return;
        }
        if (data) {
          const map: Record<string, string> = {};
          data.forEach((m) => {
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
    return () => {
      cancelled = true;
    };
  }, [supabase, reports]);

  const counts = useMemo(
    () => ({
      total: reports.length,
      pending: reports.filter((r) => r.status === 'pending').length,
      investigating: reports.filter((r) => r.status === 'investigating').length,
      resolved: reports.filter((r) => r.status === 'resolved').length,
      dismissed: reports.filter((r) => r.status === 'dismissed').length,
    }),
    [reports]
  );

  const typeOptions = useMemo(() => {
    const LABEL_MAP: Record<string, string> = {
      support_ticket: 'Support',
      suggestion_box: 'Suggestions',
      notice: 'Circulars',
      form: 'Forms',
      event: 'Events',
      team_post_message: 'Squad Messages',
      team_message: 'Squad Messages',
      team_post: 'Team Posts',
      opportunity: 'Opportunities',
      showcase: 'Showcase',
      media: 'Media',
      resource: 'Resources',
    };
    const distinct = extractDistinctOptions(
      reports.map((r) =>
        r.targetType === 'team_post_message' || r.targetType === 'team_message'
          ? 'messages'
          : r.targetType
      )
    );
    return distinct.map((val) => ({
      value: val,
      label: val === 'messages' ? 'Squad Messages' : LABEL_MAP[val] || val,
    }));
  }, [reports]);

  const clubOptions = useMemo(
    () =>
      extractDistinctOptions(reports.flatMap((r) => r.clubNames || [])).map((name) => ({
        value: name,
        label: name,
      })),
    [reports]
  );

  const filteredReports = useMemo(() => {
    return reports
      .filter((report) => {
        if (statusFilter !== 'all' && report.status !== statusFilter) {
          return false;
        }

        if (clubFilter !== 'all' && !(report.clubNames || []).includes(clubFilter)) {
          return false;
        }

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

        if (searchTerm.trim()) {
          const query = searchTerm.toLowerCase();
          const matchesTitle = report.targetTitle?.toLowerCase().includes(query);
          const matchesIssuer = report.targetIssuer
            ?.toLowerCase()
            .includes(query);
          const matchesReason = report.reason?.toLowerCase().includes(query);
          const matchesDesc = report.description?.toLowerCase().includes(query);
          const matchesReporter = report.reporterName
            ?.toLowerCase()
            .includes(query);
          const matchesRoll = report.reporterRollNo
            ?.toLowerCase()
            .includes(query);
          const matchesClub = report.clubNames?.some((c) =>
            c.toLowerCase().includes(query)
          );
          return Boolean(
            matchesTitle ||
              matchesIssuer ||
              matchesReason ||
              matchesDesc ||
              matchesReporter ||
              matchesRoll ||
              matchesClub
          );
        }

        return true;
      })
      .sort((a, b) => {
        switch (sortOption) {
          case 'newest':
            return (
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          case 'oldest':
            return (
              new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
            );
          case 'status':
            return a.status.localeCompare(b.status);
          case 'type':
            return a.targetType.localeCompare(b.targetType);
          default:
            return 0;
        }
      });
  }, [reports, statusFilter, typeFilter, clubFilter, searchTerm, sortOption]);

  const handleSetStatus = async (
    report: CampusReport,
    newStatus: 'pending' | 'investigating' | 'resolved' | 'dismissed'
  ) => {
    if (!onUpdateStatus) return;
    setActionLoadingId(report.id);
    try {
      const ok = await onUpdateStatus(report.id, newStatus);
      if (ok === false) {
        throw new Error('Failed to update report status.');
      }
      toast.success(`Report status updated to ${newStatus}.`);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update report status.'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleOpenResolve = (report: CampusReport) => {
    setResolvingReport(report);
    setResolutionNotes(report.resolutionNotes || '');
  };

  const handleConfirmResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingReport || !onUpdateStatus) return;

    setIsResolveSubmitting(true);
    try {
      const ok = await onUpdateStatus(
        resolvingReport.id,
        'resolved',
        resolutionNotes.trim() || undefined
      );
      if (ok === false) {
        throw new Error('Failed to resolve report.');
      }
      toast.success('Report resolved with official notes.');
      setResolvingReport(null);
      setResolutionNotes('');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to resolve report.'));
    } finally {
      setIsResolveSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isDeveloper || !deletingReport || !onDeleteReport) return;
    setIsDeleteSubmitting(true);
    try {
      const ok = await onDeleteReport(deletingReport.id);
      if (ok === false) {
        throw new Error('Failed to delete report.');
      }
      toast.success('Report deleted successfully.');
      setDeletingReport(null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete report.'));
    } finally {
      setIsDeleteSubmitting(false);
    }
  };

  const handleConfirmDeleteAll = async () => {
    if (!isDeveloper) return;
    setIsDeleteAllSubmitting(true);
    try {
      const [reportsDel, supportDel] = await Promise.all([
        supabase
          .from('campus_reports')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000')
          .select('id'),
        supabase
          .from('support_submissions')
          .delete()
          .neq('id', '00000000-0000-0000-0000-000000000000')
          .select('id'),
      ]);
      if (reportsDel.error) throw reportsDel.error;
      if (supportDel.error) throw supportDel.error;
      if (
        reports.length > 0 &&
        (reportsDel.data?.length ?? 0) === 0 &&
        (supportDel.data?.length ?? 0) === 0
      ) {
        throw new Error('Reports could not be deleted or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'report.delete',
        category: 'system',
        description: 'Purged all campus reports (Developer Bulk Action)',
      });

      onClearAllReports?.();
      toast.success('All reports purged successfully.');
      setIsDeleteAllOpen(false);
    } catch (err: unknown) {
      console.error('Failed to delete all reports:', err);
      toast.error(getErrorMessage(err, 'Failed to delete all reports.'));
    } finally {
      setIsDeleteAllSubmitting(false);
    }
  };

  return {
    isDeveloper,
    canManageReportsAction,
    searchTerm,
    setSearchTerm,
    sortOption,
    setSortOption,
    statusFilter,
    setStatusFilter,
    typeFilter,
    setTypeFilter,
    typeOptions,
    clubFilter,
    setClubFilter,
    clubOptions,
    messagePostMap,
    counts,
    filteredReports,
    resolvingReport,
    setResolvingReport,
    resolutionNotes,
    setResolutionNotes,
    isResolveSubmitting,
    deletingReport,
    setDeletingReport,
    isDeleteSubmitting,
    isDeleteAllOpen,
    setIsDeleteAllOpen,
    isDeleteAllSubmitting,
    actionLoadingId,
    handleSetStatus,
    handleOpenResolve,
    handleConfirmResolve,
    handleConfirmDelete,
    handleConfirmDeleteAll,
  };
}
