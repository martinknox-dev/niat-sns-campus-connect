'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useCampus } from '@/components/dashboard/CampusDataContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { usePostViews } from '@/hooks/usePostViews';
import { useHashHighlight } from '@/hooks/useHashHighlight';
import { formatSectionLabel, isGoogleFormUrl, resolvePrefillTemplateUrl } from '@/lib/formPrefill';
import { getErrorMessage, isValidUuid, matchesTargetAudience } from '@/lib/utils';
import { extractDistinctOptions } from '@/lib/filterUtils';
import { toast } from 'sonner';
import type { ComplianceForm, StudentProfile, SubmittedFormRecord } from '@/types';
import type { FormSortOption, FormsComplianceViewProps, PocketDialogState } from '../types';

export function useFormsCompliance({
  student,
  forms,
  completedHistory,
  onCompleteForm,
  onUndoComplete,
}: Pick<
  FormsComplianceViewProps,
  'student' | 'forms' | 'completedHistory' | 'onCompleteForm' | 'onUndoComplete'
>) {
  const router = useRouter();
  const { user, canAccessReports, hasPermission, hasNonRepPermission, isClassRep, repSections, repClassIds } =
    useAuth();
  const { upsertForm, removeForm } = useCampus();
  const [supabase] = useState(() => createClient());

  const isDeveloper = user?.system_role === 'developer';
  const isFaculty = user?.system_role === 'faculty';
  const isStudent = !user || user.system_role === 'student';
  const isScopedClassRep =
    isClassRep && !isDeveloper && !isFaculty && !hasNonRepPermission('action.forms.manage');
  const canManageForms = isDeveloper || hasPermission('action.forms.manage');
  const canReport = isDeveloper || (!canAccessReports && !isFaculty && !canManageForms);

  const canManageThisForm = useCallback(
    (form: ComplianceForm): boolean => {
      if (!canManageForms) return false;
      if (!isScopedClassRep) return true;
      if (form.targetClassIds && form.targetClassIds.length > 0) {
        return form.targetClassIds.some((id) => repClassIds.includes(id));
      }
      return Boolean(
        form.targetSection &&
          form.targetSection !== 'ALL' &&
          repSections.includes(form.targetSection.toUpperCase())
      );
    },
    [canManageForms, isScopedClassRep, repSections, repClassIds]
  );

  const [localForms, setLocalForms] = useState<ComplianceForm[]>(forms);
  useEffect(() => {
    setLocalForms(forms);
  }, [forms]);

  const formIds = useMemo(() => localForms.map((f) => f.id), [localForms]);
  const { statsById: formViewStats, recordView: recordFormView } = usePostViews('form', formIds);

  const [activeTab, setActiveTab] = useState<string>('active');
  const [copiedTsvQuick, setCopiedTsvQuick] = useState(false);
  const [copiedFormId, setCopiedFormId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<FormSortOption>('deadline-asc');
  const [issuerFilter, setIssuerFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [completionFilter, setCompletionFilter] = useState('all');
  const [locallyCompletedIds, setLocallyCompletedIds] = useState<Set<string>>(new Set());
  const [selectedHistoryForm, setSelectedHistoryForm] = useState<SubmittedFormRecord | null>(null);

  // Modals State
  const [formDialogMode, setFormDialogMode] = useState<'create' | 'edit' | null>(null);
  const [editingForm, setEditingForm] = useState<ComplianceForm | null>(null);
  const [deletingForm, setDeletingForm] = useState<ComplianceForm | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [deleteAllLoading, setDeleteAllLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [pocketDialogState, setPocketDialogState] = useState<PocketDialogState | null>(null);
  const [reportingForm, setReportingForm] = useState<ComplianceForm | null>(null);

  // Highlight referenced card on hash change
  useHashHighlight({
    prefix: '#form-',
    onBeforeHighlight: (elementId) => {
      const formId = elementId.replace(/^form-/, '');
      const targetForm = localForms.find((f) => f.id === formId);
      if (targetForm && activeTab !== 'active' && targetForm.category !== activeTab) {
        setActiveTab('active');
      }
    },
    deps: [localForms, activeTab],
  });

  const visibleActiveForms = useMemo(
    () =>
      localForms.filter(
        (f) =>
          f.status === 'pending' &&
          (isDeveloper ||
            isFaculty ||
            matchesTargetAudience({
              targetSection: f.targetSection,
              targetClassIds: f.targetClassIds,
              userSection: student.section,
              userClassId: student.classId,
            }))
      ),
    [localForms, student.section, student.classId, isDeveloper, isFaculty]
  );

  const pendingCount = visibleActiveForms.filter((f) => !locallyCompletedIds.has(f.id)).length;
  const completedCount = completedHistory.length;

  const activeCategories = useMemo(() => {
    const cats = new Map<string, number>();
    visibleActiveForms.forEach((form) => {
      if (!locallyCompletedIds.has(form.id) && form.category) {
        cats.set(form.category, (cats.get(form.category) || 0) + 1);
      }
    });
    return cats;
  }, [visibleActiveForms, locallyCompletedIds]);

  useEffect(() => {
    if (activeTab !== 'active' && activeTab !== 'history' && !activeCategories.has(activeTab)) {
      setActiveTab('active');
    }
  }, [activeCategories, activeTab]);

  const defaultTsv = `${student.rollNo}\t${student.fullName}\t${student.branch || ''}\t${
    formatSectionLabel(student.section) || student.section
  }\t${student.phone || ''}\t${student.email}\t${student.dob || ''}`;

  const handleCopyQuickTsv = () => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(defaultTsv).then(() => {
        setCopiedTsvQuick(true);
        setTimeout(() => setCopiedTsvQuick(false), 2000);
      });
    }
  };

  const handleCopyFormTsv = (formId: string, customPayload?: string) => {
    const payload = customPayload || defaultTsv;
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(payload).then(() => {
        setCopiedFormId(formId);
        setTimeout(() => setCopiedFormId(null), 2000);
      });
    }
  };

  const launchResolvedForm = (
    title: string,
    rawUrl: string,
    formType: string | undefined,
    resolvedStudent: StudentProfile
  ) => {
    const targetUrl = rawUrl.trim();
    if (!targetUrl) {
      toast.error('No registration URL is configured for this form.');
      return;
    }

    const resolvedUrl = resolvePrefillTemplateUrl(targetUrl, resolvedStudent);
    window.open(resolvedUrl, '_blank', 'noopener,noreferrer');

    const googleForm = isGoogleFormUrl(targetUrl) || formType === 'google-form';
    if (!googleForm) {
      setPocketDialogState({ title, url: resolvedUrl });
    }
  };

  const handleRegisterClick = (title: string, rawUrl: string, formType?: string) => {
    launchResolvedForm(title, rawUrl, formType, student);
  };

  const handleOpenCreate = () => {
    setEditingForm(null);
    setFormDialogMode('create');
  };

  const handleOpenEdit = (form: ComplianceForm) => {
    setEditingForm(form);
    setFormDialogMode('edit');
  };

  const handleFormSaved = (saved: ComplianceForm, mode: 'create' | 'edit') => {
    upsertForm(saved, mode);
    if (mode === 'create') {
      setLocalForms((prev) =>
        prev.some((f) => f.id === saved.id) ? prev : [saved, ...prev]
      );
    } else {
      setLocalForms((prev) => prev.map((f) => (f.id === saved.id ? saved : f)));
    }
  };

  const handleOpenDelete = (form: ComplianceForm) => {
    setDeletingForm(form);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingForm) return;
    setActionLoading(true);
    try {
      if (isValidUuid(deletingForm.id)) {
        const { data: deletedRows, error } = await supabase
          .from('compliance_forms')
          .delete()
          .eq('id', deletingForm.id)
          .select('id');

        if (error) {
          toast.error(error.message);
          return;
        }
        if (!deletedRows || deletedRows.length === 0) {
          toast.error('Form could not be deleted or permission was denied.');
          return;
        }

        await logClientAction(supabase, {
          actionType: 'form.delete',
          category: 'compliance',
          description: `Deleted compliance form: "${deletingForm.title}"`,
          metadata: { form_id: deletingForm.id, title: deletingForm.title },
        });
      }

      removeForm(deletingForm.id);
      setLocalForms((prev) => prev.filter((f) => f.id !== deletingForm.id));
      setIsDeleteOpen(false);
      toast.success(`Form "${deletingForm.title}" deleted successfully.`);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete form.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleComplete = async (formId: string, formTitle: string) => {
    const isCurrentlyDone = locallyCompletedIds.has(formId);

    if (isCurrentlyDone) {
      await onUndoComplete(formId);
      setLocallyCompletedIds((prev) => {
        const next = new Set(prev);
        next.delete(formId);
        return next;
      });
      toast.info(`Unmarked "${formTitle}".`);
    } else {
      const completed = await onCompleteForm(formId);
      if (completed === false) return;

      setLocallyCompletedIds((prev) => new Set(prev).add(formId));
      toast.success(`Marked "${formTitle}" as completed.`, {
        action: {
          label: 'Undo',
          onClick: () => {
            void onUndoComplete(formId);
            setLocallyCompletedIds((prev) => {
              const next = new Set(prev);
              next.delete(formId);
              return next;
            });
          },
        },
      });
    }
  };

  const handleTogglePinForm = async (formId: string) => {
    const form = localForms.find((f) => f.id === formId);
    if (!form || !canManageThisForm(form)) return;
    const newPinned = !form.isPinned;

    setLocalForms((prev) =>
      prev.map((f) => (f.id === formId ? { ...f, isPinned: newPinned } : f))
    );

    try {
      const { data: updatedRows, error } = await supabase
        .from('compliance_forms')
        .update({ is_pinned: newPinned })
        .eq('id', formId)
        .select('id');

      if (error || !updatedRows || updatedRows.length === 0) {
        console.error('Failed to update form pin in Supabase:', error);
        setLocalForms((prev) =>
          prev.map((f) => (f.id === formId ? { ...f, isPinned: !newPinned } : f))
        );
        toast.error(error?.message || 'Failed to update pin state or permission denied.');
        return;
      }

      await logClientAction(supabase, {
        actionType: 'form.update',
        category: 'compliance',
        description: `${newPinned ? 'Pinned' : 'Unpinned'} campus form "${form.title}" globally for all users`,
        metadata: { form_id: formId, is_pinned: newPinned },
      });

      toast.success(
        newPinned
          ? 'Form pinned to top globally for all campus users.'
          : 'Form unpinned from top.'
      );
    } catch (err: unknown) {
      console.error('Error toggling pin:', err);
    }
  };

  const handleConfirmDeleteAll = async () => {
    if (!isDeveloper) return;
    setDeleteAllLoading(true);
    try {
      const { data: deletedRows, error } = await supabase
        .from('compliance_forms')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000')
        .select('id');
      if (error) throw error;
      if (!deletedRows) {
        throw new Error('Bulk delete could not be completed or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'form.delete',
        category: 'compliance',
        description: 'Purged all campus compliance forms (Developer Bulk Action)',
      });

      setLocalForms([]);
      setIsDeleteAllOpen(false);
      toast.success('All campus compliance forms have been deleted.');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete all forms.'));
    } finally {
      setDeleteAllLoading(false);
    }
  };

  const handleRestoreFromHistory = (formId: string) => {
    onUndoComplete(formId);
    setLocallyCompletedIds((prev) => {
      const next = new Set(prev);
      next.delete(formId);
      return next;
    });
    setSelectedHistoryForm(null);
  };

  const issuerOptions = useMemo(
    () =>
      extractDistinctOptions(visibleActiveForms.map((f) => f.issuer)).map((issuer) => ({
        value: issuer,
        label: issuer,
      })),
    [visibleActiveForms]
  );

  const sectionOptions = useMemo(
    () =>
      extractDistinctOptions(visibleActiveForms.map((f) => f.targetSection)).map((sec) => ({
        value: sec,
        label: sec === 'ALL' ? 'All Sections' : formatSectionLabel(sec) || `Section ${sec}`,
      })),
    [visibleActiveForms]
  );

  const completionOptions = useMemo(() => {
    const hasPending = visibleActiveForms.some((f) => !locallyCompletedIds.has(f.id));
    const hasDone = visibleActiveForms.some((f) => locallyCompletedIds.has(f.id));
    const opts: Array<{ value: string; label: string }> = [];
    if (hasPending) opts.push({ value: 'pending', label: 'Pending Action' });
    if (hasDone) opts.push({ value: 'done', label: 'Marked Done' });
    return opts;
  }, [visibleActiveForms, locallyCompletedIds]);

  const filteredForms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleActiveForms
      .filter((form) => {
        if (activeTab !== 'active' && form.category !== activeTab) return false;
        if (issuerFilter !== 'all' && form.issuer !== issuerFilter) return false;
        if (sectionFilter !== 'all' && form.targetSection !== sectionFilter) return false;
        if (completionFilter !== 'all') {
          const isDone = locallyCompletedIds.has(form.id);
          if (completionFilter === 'done' && !isDone) return false;
          if (completionFilter === 'pending' && isDone) return false;
        }
        if (!q) return true;
        return (
          form.title.toLowerCase().includes(q) ||
          form.issuer.toLowerCase().includes(q) ||
          (form.description || '').toLowerCase().includes(q) ||
          (form.category || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aPinned = a.isPinned ? 1 : 0;
        const bPinned = b.isPinned ? 1 : 0;
        if (bPinned !== aPinned) return bPinned - aPinned;

        switch (sortOption) {
          case 'deadline-asc': {
            const rawA = a.deadlineIso || a.deadline;
            const rawB = b.deadlineIso || b.deadline;
            const timeA = rawA ? new Date(rawA).getTime() : Infinity;
            const timeB = rawB ? new Date(rawB).getTime() : Infinity;
            return (Number.isNaN(timeA) ? Infinity : timeA) - (Number.isNaN(timeB) ? Infinity : timeB);
          }
          case 'deadline-desc': {
            const rawA = a.deadlineIso || a.deadline;
            const rawB = b.deadlineIso || b.deadline;
            const timeA = rawA ? new Date(rawA).getTime() : -Infinity;
            const timeB = rawB ? new Date(rawB).getTime() : -Infinity;
            return (Number.isNaN(timeB) ? -Infinity : timeB) - (Number.isNaN(timeA) ? -Infinity : timeA);
          }
          case 'title-asc':
            return a.title.localeCompare(b.title);
          case 'newest': {
            const rawA = a.createdAtIso || a.createdAt;
            const rawB = b.createdAtIso || b.createdAt;
            const timeA = rawA ? new Date(rawA).getTime() : 0;
            const timeB = rawB ? new Date(rawB).getTime() : 0;
            return (Number.isNaN(timeB) ? 0 : timeB) - (Number.isNaN(timeA) ? 0 : timeA);
          }
          default:
            return 0;
        }
      });
  }, [
    visibleActiveForms,
    activeTab,
    issuerFilter,
    sectionFilter,
    completionFilter,
    locallyCompletedIds,
    sortOption,
    searchQuery,
  ]);

  const sortedHistory = useMemo(() => {
    return [...completedHistory]
      .filter((item) =>
        searchQuery
          ? item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            item.issuer.toLowerCase().includes(searchQuery.toLowerCase())
          : true
      )
      .sort((a, b) => {
        switch (sortOption) {
          case 'deadline-asc': {
            const rawA = a.deadlineIso || a.deadline;
            const rawB = b.deadlineIso || b.deadline;
            const timeA = rawA ? new Date(rawA).getTime() : Infinity;
            const timeB = rawB ? new Date(rawB).getTime() : Infinity;
            return (Number.isNaN(timeA) ? Infinity : timeA) - (Number.isNaN(timeB) ? Infinity : timeB);
          }
          case 'deadline-desc': {
            const rawA = a.deadlineIso || a.deadline;
            const rawB = b.deadlineIso || b.deadline;
            const timeA = rawA ? new Date(rawA).getTime() : -Infinity;
            const timeB = rawB ? new Date(rawB).getTime() : -Infinity;
            return (Number.isNaN(timeB) ? -Infinity : timeB) - (Number.isNaN(timeA) ? -Infinity : timeA);
          }
          case 'title-asc':
            return a.title.localeCompare(b.title);
          case 'newest': {
            const rawA = a.submittedAtIso || a.submittedAt;
            const rawB = b.submittedAtIso || b.submittedAt;
            const timeA = rawA ? new Date(rawA).getTime() : 0;
            const timeB = rawB ? new Date(rawB).getTime() : 0;
            return (Number.isNaN(timeB) ? 0 : timeB) - (Number.isNaN(timeA) ? 0 : timeA);
          }
          default:
            return 0;
        }
      });
  }, [completedHistory, searchQuery, sortOption]);

  return {
    router,
    isDeveloper,
    isStudent,
    isScopedClassRep,
    repSections,
    canManageForms,
    canManageThisForm,
    canReport,
    localForms,
    formViewStats,
    recordFormView,
    activeTab,
    setActiveTab,
    copiedTsvQuick,
    copiedFormId,
    searchQuery,
    setSearchQuery,
    sortOption,
    setSortOption,
    issuerFilter,
    setIssuerFilter,
    issuerOptions,
    sectionFilter,
    setSectionFilter,
    sectionOptions,
    completionFilter,
    setCompletionFilter,
    completionOptions,
    locallyCompletedIds,
    selectedHistoryForm,
    setSelectedHistoryForm,
    formDialogMode,
    setFormDialogMode,
    editingForm,
    setEditingForm,
    deletingForm,
    isDeleteOpen,
    setIsDeleteOpen,
    isDeleteAllOpen,
    setIsDeleteAllOpen,
    deleteAllLoading,
    actionLoading,
    pocketDialogState,
    setPocketDialogState,
    reportingForm,
    setReportingForm,
    pendingCount,
    completedCount,
    activeCategories,
    filteredForms,
    sortedHistory,
    handleCopyQuickTsv,
    handleCopyFormTsv,
    handleRegisterClick,
    handleOpenCreate,
    handleOpenEdit,
    handleFormSaved,
    handleOpenDelete,
    handleConfirmDelete,
    handleToggleComplete,
    handleTogglePinForm,
    handleConfirmDeleteAll,
    handleRestoreFromHistory,
  };
}
