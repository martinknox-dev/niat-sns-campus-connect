'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Copy,
  Check,
  Table,
  ShieldCheck,
  Search,
  RotateCcw,
  FileSpreadsheet,
  Flag,
  Edit3,
  Trash2,
  Loader2,
  AlertCircle,
  Plus,
  Pin,
  Sparkles,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { StudentProfile, ComplianceForm, SubmittedFormRecord } from '@/types';
import { FormsGridSkeleton } from '@/components/skeletons/CampusSkeletons';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import { usePostViews } from '@/hooks/usePostViews';
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown';
import { GoogleFormPrefillBuilder } from '@/components/forms/GoogleFormPrefillBuilder';
import { QuickCopyPocketModal } from '@/components/forms/FormRegistrationDialogs';
import {
  formatSectionLabel,
  isGoogleFormUrl,
  resolvePrefillTemplateUrl,
} from '@/lib/formPrefill';

export type FormSortOption = 'deadline-asc' | 'deadline-desc' | 'title-asc' | 'newest';

const FORM_SORT_OPTIONS: SortOption<FormSortOption>[] = [
  { value: 'deadline-asc', label: 'Deadline: Soonest First' },
  { value: 'deadline-desc', label: 'Deadline: Latest First' },
  { value: 'title-asc', label: 'Title: A–Z' },
  { value: 'newest', label: 'Created: Newest First' },
];
import { formatPickerToDeadline, parseDateToPicker, formatDeadlineText, computeUrgencyText } from '@/lib/dateUtils';
import { toast } from 'sonner';

interface FormsComplianceViewProps {
  student: StudentProfile;
  forms: ComplianceForm[];
  completedHistory: SubmittedFormRecord[];
  onCompleteForm: (formId: string) => void;
  onUndoComplete: (formId: string) => void;
  isLoading?: boolean;
}

export function FormsComplianceView({
  student,
  forms,
  completedHistory,
  onCompleteForm,
  onUndoComplete,
  isLoading = false,
}: FormsComplianceViewProps) {
  const router = useRouter();
  const { user, canAccessReports, hasPermission, hasNonRepPermission, isClassRep, repSections } = useAuth();
  const isDeveloper = user?.system_role === 'developer';
  const isFaculty = user?.system_role === 'faculty';
  const isStudent = !user || user.system_role === 'student';
  const isScopedClassRep = isClassRep && !isDeveloper && !isFaculty && !hasNonRepPermission('action.forms.manage');
  const canManageForms = isDeveloper || hasPermission('action.forms.manage');
  const canManageThisForm = (form: ComplianceForm): boolean => {
    if (!canManageForms) return false;
    if (!isScopedClassRep) return true;
    return Boolean(
      form.targetSection &&
        form.targetSection !== 'ALL' &&
        repSections.includes(form.targetSection.toUpperCase())
    );
  };
  const canReport = !canAccessReports && !isDeveloper && !isFaculty && !canManageForms;
  const [supabase] = useState(() => createClient());

  const [localForms, setLocalForms] = useState<ComplianceForm[]>(forms);
  useEffect(() => {
    setLocalForms(forms);
  }, [forms]);

  const formIds = useMemo(() => localForms.map((f) => f.id), [localForms]);
  const { statsById: formViewStats, recordView: recordFormView } = usePostViews(
    'form',
    formIds
  );

  const [activeTab, setActiveTab] = useState<string>('active');
  const [copiedTsvQuick, setCopiedTsvQuick] = useState(false);
  const [copiedFormId, setCopiedFormId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<FormSortOption>('deadline-asc');
  
  // Track locally ticked/completed forms so they stay visible with tick animation until reload
  const [locallyCompletedIds, setLocallyCompletedIds] = useState<Set<string>>(new Set());

  // Selected history record to inspect in Dialog modal
  const [selectedHistoryForm, setSelectedHistoryForm] =
    useState<SubmittedFormRecord | null>(null);

  // Form Management Modals State
  const [editingForm, setEditingForm] = useState<ComplianceForm | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [deletingForm, setDeletingForm] = useState<ComplianceForm | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
  const [deleteAllLoading, setDeleteAllLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Create form modal & fields
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createIssuer, setCreateIssuer] = useState('');
  const [createDeadline, setCreateDeadline] = useState('');
  const [createDeadlinePicker, setCreateDeadlinePicker] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createCategory, setCreateCategory] = useState<string>('');
  const defaultScopedSection: 'ALL' | 'A' | 'B' =
    isScopedClassRep && repSections[0] && (repSections[0] === 'A' || repSections[0] === 'B')
      ? (repSections[0] as 'A' | 'B')
      : 'ALL';
  const [createTargetSection, setCreateTargetSection] = useState<'ALL' | 'A' | 'B'>(defaultScopedSection);

  useEffect(() => {
    if (isScopedClassRep && repSections[0] && (repSections[0] === 'A' || repSections[0] === 'B')) {
      setCreateTargetSection(repSections[0] as 'A' | 'B');
    }
  }, [isScopedClassRep, repSections]);
  const [createPrefillUrl, setCreatePrefillUrl] = useState('');
  const [createFormType, setCreateFormType] = useState<string>('');
  const [createCustomFormType, setCreateCustomFormType] = useState('');

  // Edit form fields
  const [editTitle, setEditTitle] = useState('');
  const [editIssuer, setEditIssuer] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editDeadlinePicker, setEditDeadlinePicker] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState<string>('');
  const [editTargetSection, setEditTargetSection] = useState<'ALL' | 'A' | 'B'>('ALL');
  const [editPrefillUrl, setEditPrefillUrl] = useState('');
  const [editFormType, setEditFormType] = useState<string>('');
  const [editCustomFormType, setEditCustomFormType] = useState('');

  // Highlight referenced card on hash change (e.g. #form-{id}) with double blink
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const triggerHighlight = () => {
      const hash = window.location.hash;
      if (hash && hash.startsWith('#form-')) {
        const formId = hash.replace('#form-', '');
        const targetForm = localForms.find((f) => f.id === formId);
        if (targetForm && activeTab !== 'active' && targetForm.category !== activeTab) {
          setActiveTab('active');
        }
        setTimeout(() => {
          const el = document.getElementById(hash.slice(1));
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.classList.add('animate-double-blink');
            setTimeout(() => {
              el.classList.remove('animate-double-blink');
            }, 1800);
          }
        }, 250);
      }
    };

    triggerHighlight();
    window.addEventListener('hashchange', triggerHighlight);
    return () => window.removeEventListener('hashchange', triggerHighlight);
  }, [localForms, activeTab]);

  // Active pending forms filtered by student section internally
  const visibleActiveForms = localForms.filter(
    (f) =>
      f.status === 'pending' &&
      (f.targetSection === 'ALL' || f.targetSection === student.section)
  );

  // Pending count considers forms not completed
  const pendingCount = visibleActiveForms.filter(
    (f) => !locallyCompletedIds.has(f.id)
  ).length;
  const completedCount = completedHistory.length;

  // Dynamic categories: only show category tabs if an active uncompleted form exists with that category
  const activeCategories = useMemo(() => {
    const cats = new Map<string, number>();
    visibleActiveForms.forEach((form) => {
      if (!locallyCompletedIds.has(form.id) && form.category) {
        cats.set(form.category, (cats.get(form.category) || 0) + 1);
      }
    });
    return cats;
  }, [visibleActiveForms, locallyCompletedIds]);

  // If the active category tab no longer has active forms, fallback to 'active'
  useEffect(() => {
    if (
      activeTab !== 'active' &&
      activeTab !== 'history' &&
      !activeCategories.has(activeTab)
    ) {
      setActiveTab('active');
    }
  }, [activeCategories, activeTab]);

  // Quick-Copy Pocket modal state
  const [pocketDialogState, setPocketDialogState] = useState<{
    title: string;
    url: string;
  } | null>(null);

  // Default student TSV line built from unified profile
  const defaultTsv = `${student.rollNo}\t${student.fullName}\t${student.branch || ''}\t${formatSectionLabel(student.section) || student.section}\t${student.phone || ''}\t${student.email}\t${student.dob || ''}`;

  // Handle Quick Tool TSV copy
  const handleCopyQuickTsv = () => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(defaultTsv).then(() => {
        setCopiedTsvQuick(true);
        setTimeout(() => setCopiedTsvQuick(false), 2000);
      });
    }
  };

  // Handle specific form TSV copy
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

  // Student "Register Now" resolver: opens Google Form with filled fields (leaving unfilled fields blank) OR external Quick-Copy Pocket
  const handleRegisterClick = (title: string, rawUrl: string, formType?: string) => {
    launchResolvedForm(title, rawUrl, formType, student);
  };

  const isValidUuid = (id?: string) =>
    Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

  const [reportingForm, setReportingForm] = useState<ComplianceForm | null>(null);

  const handleReportForm = (form: ComplianceForm) => {
    setReportingForm(form);
  };

  const isValidUrl = (url: string) => {
    if (!url) return true;
    try {
      const full = url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
      const parsed = new URL(full);
      return Boolean(parsed.hostname && parsed.hostname.includes('.'));
    } catch {
      return false;
    }
  };

  const handleOpenCreate = () => {
    setCreateTitle('');
    setCreateIssuer('');
    setCreateDeadlinePicker('');
    setCreateDeadline('');
    setCreateDescription('');
    setCreateCategory('');
    setCreateTargetSection(defaultScopedSection);
    setCreatePrefillUrl('');
    setCreateFormType('');
    setCreateCustomFormType('');
    setModalError(null);
    setIsCreateOpen(true);
  };

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTitle.trim()) {
      setModalError('Form title is required.');
      return;
    }
    if (!createIssuer.trim()) {
      setModalError('Issuer name is required.');
      return;
    }
    if (!createCategory) {
      setModalError('Please select a category.');
      return;
    }
    if (!createFormType) {
      setModalError('Please select a form type.');
      return;
    }
    if (createFormType === 'custom' && !createCustomFormType.trim()) {
      setModalError('Please enter a custom form type name.');
      return;
    }
    if (!createDeadlinePicker) {
      setModalError('Please select a deadline date and time.');
      return;
    }
    const d = new Date(createDeadlinePicker);
    if (isNaN(d.getTime())) {
      setModalError('Invalid deadline date and time.');
      return;
    }
    if (d.getTime() < Date.now()) {
      setModalError('Deadline cannot be in the past.');
      return;
    }
    if (createPrefillUrl.trim() && !isValidUrl(createPrefillUrl.trim())) {
      setModalError('Please enter a valid URL (e.g. https://forms.google.com/...)');
      return;
    }

    setActionLoading(true);
    setModalError(null);

    try {
      const finalFormType = createFormType === 'custom' ? createCustomFormType.trim() : createFormType;
      const isoDeadline = d.toISOString();
      const { data, error } = await supabase
        .from('compliance_forms')
        .insert({
          title: createTitle.trim(),
          issuer_name: createIssuer.trim(),
          description: createDescription.trim(),
          category: createCategory,
          target_section: createTargetSection,
          prefill_url: createPrefillUrl.trim() || '',
          form_type: finalFormType,
          deadline: isoDeadline,
          created_by: user?.id || null,
          created_by_name: user?.full_name || createIssuer.trim() || null,
        })
        .select()
        .single();

      if (error) {
        setModalError(error.message);
        setActionLoading(false);
        return;
      }

      const newForm: ComplianceForm = {
        id: data.id,
        title: data.title,
        issuer: data.issuer_name,
        description: data.description || '',
        category: data.category as any,
        targetSection: data.target_section,
        deadline: formatDeadlineText(data.deadline),
        urgencyText: computeUrgencyText(data.deadline),
        formType: (data.form_type as any) || 'google-form',
        prefillBaseUrl: data.prefill_url,
        status: 'pending',
        createdByName: data.created_by_name || user?.full_name || null,
        createdBy: data.created_by || null,
      };

      setLocalForms((prev) => [newForm, ...prev]);

      await logClientAction(supabase, {
        actionType: 'form.create',
        category: 'compliance',
        description: `Created compliance form: "${data.title}"`,
        metadata: { form_id: data.id, title: data.title },
      });

      setIsCreateOpen(false);
      toast.success(`Compliance form "${data.title}" published successfully.`);
    } catch (err: any) {
      setModalError(err.message || 'Failed to create compliance form.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenEdit = (form: ComplianceForm) => {
    setEditingForm(form);
    setEditTitle(form.title);
    setEditIssuer(form.issuer);
    setEditDeadline(form.deadline || '');
    setEditDeadlinePicker(parseDateToPicker(form.deadline || ''));
    setEditDescription(form.description || '');
    setEditCategory(form.category || '');
    setEditTargetSection((form.targetSection as any) || 'ALL');
    setEditPrefillUrl(form.prefillBaseUrl || '');
    if (form.formType === 'google-form' || form.formType === 'spreadsheet' || form.formType === 'others') {
      setEditFormType(form.formType);
      setEditCustomFormType('');
    } else {
      setEditFormType('custom');
      setEditCustomFormType(form.formType);
    }
    setModalError(null);
    setIsEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingForm) return;

    if (!editTitle.trim() || !editIssuer.trim()) {
      setModalError('Title and Issuer are required.');
      return;
    }
    if (!editCategory) {
      setModalError('Please select a category.');
      return;
    }
    if (!editFormType) {
      setModalError('Please select a form type.');
      return;
    }
    if (editFormType === 'custom' && !editCustomFormType.trim()) {
      setModalError('Please enter a custom form type name.');
      return;
    }
    if (editPrefillUrl.trim() && !isValidUrl(editPrefillUrl.trim())) {
      setModalError('Please enter a valid URL (e.g. https://forms.google.com/...)');
      return;
    }

    setActionLoading(true);
    setModalError(null);

    try {
      const finalFormType = editFormType === 'custom' ? editCustomFormType.trim() : editFormType;
      let isoDeadline = editingForm.deadline;
      if (editDeadlinePicker) {
        const d = new Date(editDeadlinePicker);
        if (!isNaN(d.getTime())) {
          isoDeadline = d.toISOString();
        }
      }

      if (isValidUuid(editingForm.id)) {
        const { error } = await supabase
          .from('compliance_forms')
          .update({
            title: editTitle.trim(),
            issuer_name: editIssuer.trim(),
            description: editDescription.trim(),
            category: editCategory,
            target_section: editTargetSection,
            prefill_url: editPrefillUrl.trim(),
            form_type: finalFormType,
            deadline: isoDeadline,
          })
          .eq('id', editingForm.id);

        if (error) {
          setModalError(error.message);
          setActionLoading(false);
          return;
        }

        await logClientAction(supabase, {
          actionType: 'form.update',
          category: 'compliance',
          description: `Updated compliance form: "${editTitle.trim()}"`,
          metadata: { form_id: editingForm.id, title: editTitle.trim() },
        });
      }

      setLocalForms((prev) =>
        prev.map((f) =>
          f.id === editingForm.id
            ? {
                ...f,
                title: editTitle.trim(),
                issuer: editIssuer.trim(),
                description: editDescription.trim(),
                category: editCategory as any,
                targetSection: editTargetSection,
                prefillBaseUrl: editPrefillUrl.trim(),
                formType: finalFormType,
                deadline: formatDeadlineText(isoDeadline),
                urgencyText: computeUrgencyText(isoDeadline),
              }
            : f
        )
      );

      setIsEditOpen(false);
      toast.success(`Form "${editTitle.trim()}" updated successfully.`);
    } catch (err: any) {
      setModalError(err.message || 'Failed to update form.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenDelete = (form: ComplianceForm) => {
    setDeletingForm(form);
    setModalError(null);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingForm) return;

    setActionLoading(true);
    setModalError(null);

    try {
      if (isValidUuid(deletingForm.id)) {
        const { error } = await supabase
          .from('compliance_forms')
          .delete()
          .eq('id', deletingForm.id);

        if (error) {
          setModalError(error.message);
          setActionLoading(false);
          return;
        }

        await logClientAction(supabase, {
          actionType: 'form.delete',
          category: 'compliance',
          description: `Deleted compliance form: "${deletingForm.title}"`,
          metadata: { form_id: deletingForm.id, title: deletingForm.title },
        });
      }

      setLocalForms((prev) => prev.filter((f) => f.id !== deletingForm.id));
      setIsDeleteOpen(false);
      toast.success(`Form "${deletingForm.title}" deleted successfully.`);
    } catch (err: any) {
      setModalError(err.message || 'Failed to delete form.');
    } finally {
      setActionLoading(false);
    }
  };

  // Toggle Mark as completed with smooth circular tick button and stacked toast
  const handleToggleComplete = (formId: string, formTitle: string) => {
    const isCurrentlyDone = locallyCompletedIds.has(formId);

    if (isCurrentlyDone) {
      setLocallyCompletedIds((prev) => {
        const next = new Set(prev);
        next.delete(formId);
        return next;
      });
      onUndoComplete(formId);
      toast.info(`Unmarked "${formTitle}".`);
    } else {
      setLocallyCompletedIds((prev) => new Set(prev).add(formId));
      onCompleteForm(formId);

      toast.success(`Marked "${formTitle}" as completed.`, {
        action: {
          label: 'Undo',
          onClick: () => {
            setLocallyCompletedIds((prev) => {
              const next = new Set(prev);
              next.delete(formId);
              return next;
            });
            onUndoComplete(formId);
          },
        },
      });
    }
  };

  // Globally pinned forms toggle (Restricted to roles with action.forms.manage; shows at top for everyone)
  const handleTogglePinForm = async (formId: string) => {
    if (!canManageForms) return;
    const form = localForms.find((f) => f.id === formId);
    if (!form) return;
    const newPinned = !form.isPinned;

    setLocalForms((prev) =>
      prev.map((f) => (f.id === formId ? { ...f, isPinned: newPinned } : f))
    );

    try {
      const { error } = await supabase
        .from('compliance_forms')
        .update({ is_pinned: newPinned })
        .eq('id', formId);

      if (error) {
        console.error('Failed to update form pin in Supabase:', error);
        setLocalForms((prev) =>
          prev.map((f) => (f.id === formId ? { ...f, isPinned: !newPinned } : f))
        );
        toast.error('Failed to update pin state.');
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
    } catch (err: any) {
      console.error('Error toggling pin:', err);
    }
  };

  // Developer-only: Bulk Delete All Compliance Forms
  const handleConfirmDeleteAll = async () => {
    if (!isDeveloper) return;
    setDeleteAllLoading(true);
    try {
      const { error } = await supabase
        .from('compliance_forms')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'form.delete',
        category: 'compliance',
        description: 'Purged all campus compliance forms (Developer Bulk Action)',
      });

      setLocalForms([]);
      setIsDeleteAllOpen(false);
      toast.success('All campus compliance forms have been deleted.');
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete all forms.');
    } finally {
      setDeleteAllLoading(false);
    }
  };

  // Filter forms based on active tab and sort globally pinned forms to top, then apply user-selected sort
  const filteredForms = useMemo(() => {
    return visibleActiveForms
      .filter((form) => {
        if (activeTab === 'active') return true;
        return form.category === activeTab;
      })
      .sort((a, b) => {
        const aPinned = a.isPinned ? 1 : 0;
        const bPinned = b.isPinned ? 1 : 0;
        if (bPinned !== aPinned) {
          return bPinned - aPinned;
        }

        switch (sortOption) {
          case 'deadline-asc': {
            const timeA = a.deadline ? new Date(a.deadline).getTime() : Infinity;
            const timeB = b.deadline ? new Date(b.deadline).getTime() : Infinity;
            return timeA - timeB;
          }
          case 'deadline-desc': {
            const timeA = a.deadline ? new Date(a.deadline).getTime() : -Infinity;
            const timeB = b.deadline ? new Date(b.deadline).getTime() : -Infinity;
            return timeB - timeA;
          }
          case 'title-asc':
            return a.title.localeCompare(b.title);
          case 'newest': {
            const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return timeB - timeA;
          }
          default:
            return 0;
        }
      });
  }, [visibleActiveForms, activeTab, sortOption]);

  // Filtered and sorted submission history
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
            const timeA = a.deadline ? new Date(a.deadline).getTime() : Infinity;
            const timeB = b.deadline ? new Date(b.deadline).getTime() : Infinity;
            return timeA - timeB;
          }
          case 'deadline-desc': {
            const timeA = a.deadline ? new Date(a.deadline).getTime() : -Infinity;
            const timeB = b.deadline ? new Date(b.deadline).getTime() : -Infinity;
            return timeB - timeA;
          }
          case 'title-asc':
            return a.title.localeCompare(b.title);
          case 'newest': {
            const timeA = new Date(a.submittedAt).getTime();
            const timeB = new Date(b.submittedAt).getTime();
            return timeB - timeA;
          }
          default:
            return 0;
        }
      });
  }, [completedHistory, searchQuery, sortOption]);

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-space-lg">
      {/* 1. Header & Title Banner with Create Form Button for Authorities */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-sans text-headline-xl font-semibold text-primary tracking-tight">
            Forms &amp; Compliance Hub
          </h1>
          <p className="font-sans text-body-md text-on-surface-variant">
            Track mandatory submissions, prefill faculty surveys, and manage club registrations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => router.push('/profile')}
            className="px-3.5 py-2.5 bg-surface-container-lowest hover:bg-surface-container text-primary border border-outline-variant/60 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 shrink-0"
            title="Edit your Student Profile details for form auto-prefill & TSV copy"
          >
            <Sparkles className="w-3.5 h-3.5 text-secondary" />
            <span>My Autofill Profile</span>
          </button>

          {isDeveloper && localForms.length > 0 && (
            <button
              type="button"
              onClick={() => setIsDeleteAllOpen(true)}
              className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl font-sans text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 shrink-0"
              title="Delete all compliance forms (Developer Only)"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete All</span>
            </button>
          )}

          {canManageForms && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-4 py-2.5 bg-primary text-on-primary hover:bg-primary-container rounded-xl font-sans text-xs font-semibold flex items-center gap-2 shadow-xs transition-all active:scale-95 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create Form</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Metrics Bar & Spreadsheet Tool */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">
        {/* Metric Pills (lg:col-span-7) */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Pending Action Metric */}
          <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 flex flex-col justify-between space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-semibold text-amber-900 uppercase tracking-wider">
                Pending Action
              </span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-sans text-3xl font-bold text-amber-900">
                {pendingCount}
              </span>
              <span className="font-mono text-xs text-amber-700">Due immediately</span>
            </div>
          </div>

          {/* Completed Metric - Subtitle "Records Submitted" */}
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex flex-col justify-between space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-sans text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                Completed
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-sans text-3xl font-bold text-emerald-900">
                {completedCount}
              </span>
              <span className="font-mono text-xs text-emerald-700">Records Submitted</span>
            </div>
          </div>
        </div>

        {/* Spreadsheet Quick Tool (lg:col-span-5) */}
        <div className="lg:col-span-5 bg-surface-container-lowest border border-surface-container rounded-2xl p-4 shadow-sm flex flex-col justify-between space-y-2">
          <div>
            <div className="flex items-center gap-2 text-primary font-semibold text-sm">
              <Table className="w-4 h-4 text-secondary" />
              <span>Spreadsheet Quick Tool</span>
            </div>
            <p className="font-sans text-xs text-on-surface-variant mt-1">
              Copies tab-separated identity line for instant Google Sheets pasting:
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handleCopyQuickTsv}
              className="flex-1 py-2.5 px-4 bg-primary text-on-primary hover:bg-primary-container font-mono text-xs rounded-full transition-all flex items-center justify-center gap-2 shadow-xs active:scale-95 font-medium whitespace-nowrap"
            >
              {copiedTsvQuick ? (
                <>
                  <Check className="w-4 h-4 text-emerald-300" />
                  <span className="text-white font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy TSV Row</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                setPocketDialogState({
                  title: 'Faculty Spreadsheets & Portals',
                  url: 'https://docs.google.com/spreadsheets',
                })
              }
              className="py-2.5 px-3.5 bg-surface-container-high hover:bg-surface-variant text-primary font-sans text-xs rounded-full transition-all flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap active:scale-95"
              title="Open Custom Header TSV & 1-Tap Quick-Copy Pocket"
            >
              <Sparkles className="w-3.5 h-3.5 text-secondary" />
              <span>Custom Headers &amp; Pocket</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4. Dynamic Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-container pb-3">
        <div className="flex items-center overflow-x-auto gap-2 no-scrollbar py-1">
          {/* Active Due tab */}
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`px-4 py-2 rounded-full font-sans text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'active'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
            }`}
          >
            <span>Active Due</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-mono font-medium ${
                activeTab === 'active'
                  ? 'bg-white/20 text-white'
                  : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {pendingCount}
            </span>
          </button>

          {/* Render category tabs dynamically ONLY if active uncompleted forms exist in that category */}
          {Array.from(activeCategories.entries()).map(([categoryName, count]) => (
            <button
              key={categoryName}
              type="button"
              onClick={() => setActiveTab(categoryName)}
              className={`px-4 py-2 rounded-full font-sans text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2 ${
                activeTab === categoryName
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
              }`}
            >
              <span>{categoryName}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-mono font-medium ${
                  activeTab === categoryName
                    ? 'bg-white/20 text-white'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                {count}
              </span>
            </button>
          ))}

          {/* Submission History tab */}
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-full font-sans text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'history'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
            }`}
          >
            <span>Submission History</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full font-mono font-medium ${
                activeTab === 'history'
                  ? 'bg-white/20 text-white'
                  : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {completedCount}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          {activeTab === 'history' && (
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
              <input
                type="text"
                placeholder="Search history..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-xs rounded-full bg-surface-container-low border border-outline-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          )}
          <SortDropdown
            options={FORM_SORT_OPTIONS}
            value={sortOption}
            onChange={setSortOption}
          />
        </div>
      </div>

      {/* Content Canvas: Active Forms Grid or Submission History Table */}
      {activeTab !== 'history' ? (
        <div className="space-y-4">
          {isLoading && forms.length === 0 ? (
            <FormsGridSkeleton count={4} />
          ) : filteredForms.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {filteredForms.map((form) => {
                const isSpreadsheet = form.formType === 'spreadsheet';
                const isCopied = copiedFormId === form.id;
                const isDone = locallyCompletedIds.has(form.id);

                return (
                  <PostVisibilityTracker
                    key={form.id}
                    postId={form.id}
                    recordView={recordFormView}
                    className="h-full"
                  >
                  <div
                    id={`form-${form.id}`}
                    className={`h-full bg-surface-container-lowest rounded-2xl shadow-sm p-6 border transition-all duration-300 flex flex-col justify-between space-y-4 ${
                      isDone
                        ? 'border-emerald-300/80 bg-emerald-50/20 shadow-xs'
                        : 'border-surface-container hover:shadow-md'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Header with Form Type badge & Urgency */}
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Form Type Badge: #5746e3 for Google Form, "Spreadsheet" for spreadsheet, or custom */}
                          {isSpreadsheet ? (
                            <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0">
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Spreadsheet</span>
                            </span>
                          ) : form.formType === 'google-form' ? (
                            <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-[#5746e3]/10 text-[#5746e3] border border-[#5746e3]/20 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0">
                              <FileText className="w-3.5 h-3.5 text-[#5746e3]" />
                              <span>Google Form</span>
                            </span>
                          ) : (
                            <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0">
                              <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                              <span className="capitalize">{form.formType}</span>
                            </span>
                          )}

                          <span className="font-mono text-label-code-sm text-secondary bg-surface-container px-2.5 py-0.5 rounded-full font-medium whitespace-nowrap shrink-0">
                            {form.category || 'Academic & LMS'}
                          </span>
                        </div>

                        {/* Right side: Urgency / Done badge + Views + Pin + Actions (No pills, icons only) */}
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          <PostViewBadge
                            targetType="form"
                            targetId={form.id}
                            targetTitle={form.title}
                            stat={formViewStats[form.id]}
                          />
                          {form.urgencyText && !isDone && (
                            <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5" />
                              <span>{form.urgencyText}</span>
                            </span>
                          )}

                          {isDone && (
                            <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap">
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Completed</span>
                            </span>
                          )}

                          {/* Pin Toggle Button */}
                          {canManageThisForm(form) ? (
                            <button
                              type="button"
                              onClick={() => handleTogglePinForm(form.id)}
                              title={form.isPinned ? 'Unpin form from top (Global)' : 'Pin form to top globally'}
                              className={`p-1.5 rounded-lg transition-colors ${
                                form.isPinned
                                  ? 'text-primary bg-primary/10 hover:bg-primary/20'
                                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                              }`}
                            >
                              <Pin className={`w-3.5 h-3.5 ${form.isPinned ? 'fill-primary rotate-45' : ''}`} />
                            </button>
                          ) : (
                            form.isPinned && (
                              <span
                                title="Pinned to top by campus authority"
                                className="p-1.5 rounded-lg text-primary bg-primary/10"
                              >
                                <Pin className="w-3.5 h-3.5 fill-primary rotate-45" />
                              </span>
                            )
                          )}

                          {/* Student: Report Icon Button / Authority: Edit & Delete Icon Buttons */}
                          {canReport ? (
                            <button
                              type="button"
                              onClick={() => handleReportForm(form)}
                              title="Report this form"
                              className="p-1.5 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition-colors"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          ) : canManageThisForm(form) ? (
                            /* Authorities: Edit & Delete Icon Buttons */
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(form)}
                                title="Edit form details"
                                className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenDelete(form)}
                                title="Delete this form"
                                className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>

                      {/* Title & Issuer */}
                      <div>
                        <h3 className="font-sans text-headline-sm font-semibold text-primary leading-snug">
                          {form.title}
                        </h3>
                        <p className="font-mono text-xs text-secondary mt-1 font-medium">
                          Issuer: {form.issuer}
                        </p>
                      </div>

                      {/* Description */}
                      {form.description && (
                        <p className="font-sans text-body-md text-on-surface pt-1">
                          {form.description}
                        </p>
                      )}

                      {/* Deadline info */}
                      <div className="flex items-center gap-1.5 font-mono text-xs text-on-surface-variant pt-1 whitespace-nowrap">
                        <Clock className="w-3.5 h-3.5 text-secondary" />
                        <span>Deadline: {form.deadline}</span>
                      </div>

                      {/* Created by info (Authority only) */}
                      {!isStudent && (form.createdByName || form.createdBy) && (
                        <div className="flex items-center gap-1.5 font-mono text-[11px] text-secondary pt-0.5 whitespace-nowrap">
                          <ShieldCheck className="w-3.5 h-3.5 text-secondary shrink-0" />
                          <span>Created by: {form.createdByName || form.issuer}</span>
                        </div>
                      )}
                    </div>

                    {/* Action Toolbar with Circular To-Do Tick Button & "Register Now" */}
                    <div className="pt-3 flex items-center justify-between gap-2 border-t border-surface-container">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Primary button: "Register Now" */}
                        <button
                          type="button"
                          onClick={() => {
                            recordFormView(form.id);
                            handleRegisterClick(form.title, form.prefillBaseUrl, form.formType);
                          }}
                          className="px-4 py-2 bg-primary text-on-primary hover:bg-primary-container font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium shadow-xs active:scale-95 whitespace-nowrap"
                        >
                          <span>Register Now</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>

                        {/* Copy TSV Row for Spreadsheets */}
                        {isSpreadsheet && (
                          <button
                            type="button"
                            onClick={() => handleCopyFormTsv(form.id, form.customTsvPayload)}
                            className="px-4 py-2 bg-surface-container-high hover:bg-surface-variant text-primary font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium whitespace-nowrap active:scale-95"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700 font-semibold">
                                  Copied TSV!
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-secondary" />
                                <span>Copy TSV Row</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Right side: Circular To-Do Tick Button ONLY */}
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-sans text-xs text-on-surface-variant hidden sm:inline select-none whitespace-nowrap">
                          {isDone ? 'Done' : 'Mark Done'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleComplete(form.id, form.title)}
                          title={isDone ? 'Completed (Click to unmark)' : 'Mark as completed'}
                          className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all duration-300 active:scale-90 shrink-0 ${
                            isDone
                              ? 'bg-emerald-500 border-emerald-500 text-white shadow-xs scale-105'
                              : 'border-outline-variant hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-transparent hover:text-emerald-400'
                          }`}
                        >
                          <Check
                            className={`w-4 h-4 stroke-[2.5] transition-transform duration-200 ${
                              isDone ? 'scale-100' : 'scale-75'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                  </PostVisibilityTracker>
                );
              })}
            </div>
          ) : (
            <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-12 text-center space-y-2 border border-surface-container">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <h3 className="font-sans text-headline-sm font-semibold text-primary">
                All Caught Up!
              </h3>
              <p className="font-sans text-body-md text-on-surface-variant max-w-md mx-auto">
                No active forms are pending action for your section. Check the Submission History tab to review past submissions.
              </p>
            </div>
          )}
        </div>
      ) : (
        /* Submission History Tab: Table adjusts responsively on its own with single-line guarantee */
        <div className="bg-surface-container-lowest rounded-2xl shadow-sm border border-surface-container overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-surface-container flex items-center justify-between">
            <div>
              <h3 className="font-sans text-headline-sm font-semibold text-primary">
                Submission History
              </h3>
              <p className="font-sans text-xs text-on-surface-variant">
                Click any row below to view details, copy spreadsheet values, or re-open registration.
              </p>
            </div>
            <span className="font-mono text-xs px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>{completedHistory.length} Records Submitted</span>
            </span>
          </div>

          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left font-sans text-sm min-w-[720px]">
              <thead className="bg-surface-container-low font-mono text-xs text-on-surface-variant uppercase tracking-wider border-b border-surface-container">
                <tr>
                  <th className="py-3 px-4 min-w-[200px]">Form Title</th>
                  <th className="py-3 px-4 min-w-[160px]">Issuer / Department</th>
                  <th className="py-3 px-4 whitespace-nowrap w-[1%]">Type</th>
                  <th className="py-3 px-4 whitespace-nowrap w-[1%]">Category</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right w-[1%]">Submitted At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {sortedHistory.map((record) => (
                    <tr
                      key={record.id}
                      onClick={() => setSelectedHistoryForm(record)}
                      className="hover:bg-surface-container-low/70 cursor-pointer transition-colors group"
                    >
                      <td className="py-3.5 px-4 font-medium text-on-surface group-hover:text-primary transition-colors">
                        <div className="flex items-center gap-2">
                          <span>{record.title}</span>
                          <span className="text-secondary opacity-0 group-hover:opacity-100 transition-opacity font-mono text-xs whitespace-nowrap">
                            (click to view)
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-on-surface-variant font-sans text-xs">
                        {record.issuer}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap w-[1%]">
                        {record.formType === 'spreadsheet' ? (
                          <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Spreadsheet</span>
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[#5746e3]/10 text-[#5746e3] border border-[#5746e3]/20 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                            <FileText className="w-3.5 h-3.5 text-[#5746e3] shrink-0" />
                            <span>Google Form</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap w-[1%]">
                        <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-surface-container text-secondary font-medium whitespace-nowrap shrink-0 inline-block">
                          {record.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-on-surface-variant text-right whitespace-nowrap w-[1%]">
                        {record.submittedAt}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dialog Modal for inspecting submitted form */}
      {selectedHistoryForm && (
        <Dialog
          open={Boolean(selectedHistoryForm)}
          onOpenChange={(open) => {
            if (!open) setSelectedHistoryForm(null);
          }}
        >
          <DialogContent className="max-w-md w-full p-6 bg-surface-container-lowest rounded-3xl shadow-2xl border border-surface-container space-y-4 [&>button.absolute]:hidden">
            <DialogHeader className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-label-code-sm text-secondary bg-surface-container px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap">
                  {selectedHistoryForm.category}
                </span>

                {selectedHistoryForm.formType === 'spreadsheet' ? (
                  <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Spreadsheet</span>
                  </span>
                ) : (
                  <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-[#5746e3]/10 text-[#5746e3] border border-[#5746e3]/20 font-semibold flex items-center gap-1 whitespace-nowrap shrink-0">
                    <FileText className="w-3.5 h-3.5 text-[#5746e3]" />
                    <span>Google Form</span>
                  </span>
                )}
              </div>

              <DialogTitle className="font-sans text-headline-sm font-semibold text-primary pt-1">
                {selectedHistoryForm.title}
              </DialogTitle>
              <p className="font-mono text-xs text-secondary font-medium">
                Issuer: {selectedHistoryForm.issuer}
              </p>
            </DialogHeader>

            {/* Description & Submitted status (Strictly no "• Verified", clean 12-hour format) */}
            <div className="space-y-3 pt-1">
              {selectedHistoryForm.description && (
                <p className="font-sans text-body-md text-on-surface">
                  {selectedHistoryForm.description}
                </p>
              )}

              <div className="p-3 bg-surface-container-low rounded-xl font-mono text-xs text-on-surface-variant space-y-1 border border-surface-container">
                <div className="flex items-center justify-between">
                  <span>Submitted At:</span>
                  <span className="font-semibold text-primary">
                    {selectedHistoryForm.submittedAt}
                  </span>
                </div>
                {selectedHistoryForm.deadline && (
                  <div className="flex items-center justify-between">
                    <span>Original Deadline:</span>
                    <span>{selectedHistoryForm.deadline}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Action buttons & Bottom Right Close button */}
            <div className="pt-3 border-t border-surface-container space-y-3">
              <span className="font-sans text-xs font-semibold text-on-surface-variant block">
                Form Actions &amp; Values:
              </span>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedHistoryForm.formType === 'spreadsheet' ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          handleRegisterClick(
                            selectedHistoryForm.title,
                            selectedHistoryForm.prefillBaseUrl ||
                              'https://docs.google.com/spreadsheets',
                            'spreadsheet'
                          )
                        }
                        className="px-4 py-2 bg-primary text-on-primary hover:bg-primary-container font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium shadow-xs whitespace-nowrap active:scale-95"
                      >
                        <span>Register Now</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyFormTsv(
                            selectedHistoryForm.formId,
                            selectedHistoryForm.customTsvPayload
                          )
                        }
                        className="px-4 py-2 bg-surface-container-high hover:bg-surface-variant text-primary font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium whitespace-nowrap active:scale-95"
                      >
                        {copiedFormId === selectedHistoryForm.formId ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700 font-semibold">
                              Copied TSV!
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-secondary" />
                            <span>Copy TSV Row</span>
                          </>
                        )}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        handleRegisterClick(
                          selectedHistoryForm.title,
                          selectedHistoryForm.prefillBaseUrl ||
                            'https://docs.google.com/forms',
                          selectedHistoryForm.formType
                        )
                      }
                      className="px-4 py-2 bg-primary text-on-primary hover:bg-primary-container font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium shadow-xs whitespace-nowrap active:scale-95"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Register Now</span>
                    </button>
                  )}

                  {/* Move back to active due button */}
                  <button
                    type="button"
                    onClick={() => {
                      onUndoComplete(selectedHistoryForm.formId);
                      setLocallyCompletedIds((prev) => {
                        const next = new Set(prev);
                        next.delete(selectedHistoryForm.formId);
                        return next;
                      });
                      setSelectedHistoryForm(null);
                    }}
                    className="px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium whitespace-nowrap active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore to Active Due</span>
                  </button>
                </div>

                {/* Clean 'Close' button at bottom right */}
                <button
                  type="button"
                  onClick={() => setSelectedHistoryForm(null)}
                  className="px-5 py-2 bg-surface-container-high hover:bg-surface-variant text-on-surface font-sans text-xs rounded-full transition-all font-medium active:scale-95 ml-auto whitespace-nowrap"
                >
                  Close
                </button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* CREATE COMPLIANCE FORM DIALOG (Authorities Only) */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-7xl w-[96vw] h-[94vh] max-h-[94vh] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-outline-variant/30 shrink-0">
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" />
              <span>Publish Compliance Form</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Create a campus undertaking, registration, or compliance form.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveCreate} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Form Title <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      value={createTitle}
                      onChange={(e) => setCreateTitle(e.target.value)}
                      placeholder="e.g. Sports & Gymnasium Access Undertaking"
                      className="rounded-xl border-outline-variant text-xs"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">
                        Issuer Name <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        value={createIssuer}
                        onChange={(e) => setCreateIssuer(e.target.value)}
                        placeholder="e.g. Physical Education Director"
                        className="rounded-xl border-outline-variant text-xs"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Target Section</Label>
                      <Select
                        value={createTargetSection}
                        onValueChange={(val: any) => setCreateTargetSection(val)}
                        disabled={isScopedClassRep}
                      >
                        <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                          <SelectValue placeholder="Select One..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {!isScopedClassRep && <SelectItem value="ALL">All Section</SelectItem>}
                          {(!isScopedClassRep || repSections.includes('A')) && (
                            <SelectItem value="A">Section A Only</SelectItem>
                          )}
                          {(!isScopedClassRep || repSections.includes('B')) && (
                            <SelectItem value="B">Section B Only</SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">
                        Category <span className="text-rose-500">*</span>
                      </Label>
                      <Select
                        value={createCategory}
                        onValueChange={(val) => setCreateCategory(val)}
                      >
                        <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                          <SelectValue placeholder="Select One..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="Academic & LMS">Academic & LMS</SelectItem>
                          <SelectItem value="Placement & Training">Placement & Training</SelectItem>
                          <SelectItem value="Hostel & Campus Life">Hostel & Campus Life</SelectItem>
                          <SelectItem value="Sports & Recreation">Sports & Recreation</SelectItem>
                          <SelectItem value="Administrative">Administrative</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">
                        Form Type <span className="text-rose-500">*</span>
                      </Label>
                      <Select
                        value={createFormType}
                        onValueChange={(val: any) => setCreateFormType(val)}
                      >
                        <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                          <SelectValue placeholder="Select One..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="google-form">Google Form</SelectItem>
                          <SelectItem value="spreadsheet">Spreadsheet</SelectItem>
                          <SelectItem value="others">Others</SelectItem>
                          <SelectItem value="custom">Custom</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {createFormType === 'custom' && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">
                        Custom Form Type Name <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        value={createCustomFormType}
                        onChange={(e) => setCreateCustomFormType(e.target.value)}
                        placeholder="e.g. Typeform, Microsoft Form, Notion Sheet"
                        className="rounded-xl border-outline-variant text-xs"
                        required
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">Registration / Prefill URL</Label>
                    <Input
                      value={createPrefillUrl}
                      onChange={(e) => setCreatePrefillUrl(e.target.value)}
                      placeholder="https://docs.google.com/forms/..."
                      className="rounded-xl border-outline-variant text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface flex items-center justify-between">
                      <span>Deadline Date &amp; Time</span>
                      <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      type="datetime-local"
                      value={createDeadlinePicker}
                      onChange={(e) => {
                        setCreateDeadlinePicker(e.target.value);
                        setCreateDeadline(formatPickerToDeadline(e.target.value));
                      }}
                      className="rounded-xl border-outline-variant text-xs"
                      required
                    />
                    {createDeadline && (
                      <p className="text-[11px] font-mono text-primary flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 text-secondary" />
                        <span>Formatted: {createDeadline}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">Description (Optional)</Label>
                    <Textarea
                      value={createDescription}
                      onChange={(e) => setCreateDescription(e.target.value)}
                      placeholder="Brief summary or guidelines for students..."
                      className="rounded-xl border-outline-variant text-xs"
                      rows={3}
                    />
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <GoogleFormPrefillBuilder
                    currentUrl={createPrefillUrl}
                    student={student}
                    defaultOpen
                    onApplyUrl={(url) => setCreatePrefillUrl(url)}
                    onSuggestTitle={(suggested) => {
                      if (!createTitle.trim()) setCreateTitle(suggested);
                    }}
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 px-6 py-4 border-t border-outline-variant/30 bg-surface-container-low/40 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                className="rounded-xl"
                disabled={actionLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionLoading}
                className="rounded-xl bg-primary hover:bg-primary/90 text-on-primary flex items-center gap-1.5"
              >
                {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Publish Form</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT COMPLIANCE FORM DIALOG */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="max-w-7xl w-[96vw] h-[94vh] max-h-[94vh] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-6 pt-5 pb-4 border-b border-outline-variant/30 shrink-0">
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-blue-600" />
              <span>Edit Compliance Form</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Update form parameters, deadlines, target student sections, and URLs.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">
                      Form Title <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="e.g. Odd Sem Mid-Term Showcase Undertaking"
                      className="rounded-xl border-outline-variant"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">
                        Issuer Name <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        value={editIssuer}
                        onChange={(e) => setEditIssuer(e.target.value)}
                        placeholder="e.g. Dean of Academics"
                        className="rounded-xl border-outline-variant"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">Target Section</Label>
                      <Select
                        value={editTargetSection}
                        onValueChange={(val: any) => setEditTargetSection(val)}
                        disabled={isScopedClassRep}
                      >
                        <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                          <SelectValue placeholder="Select One..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {!isScopedClassRep && <SelectItem value="ALL">All Section</SelectItem>}
                          {(!isScopedClassRep || repSections.includes('A')) && (
                            <SelectItem value="A">Section A Only</SelectItem>
                          )}
                          {(!isScopedClassRep || repSections.includes('B')) && (
                            <SelectItem value="B">Section B Only</SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">
                        Category <span className="text-rose-500">*</span>
                      </Label>
                      <Select
                        value={editCategory}
                        onValueChange={(val) => setEditCategory(val)}
                      >
                        <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                          <SelectValue placeholder="Select One..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="Academic & LMS">Academic & LMS</SelectItem>
                          <SelectItem value="Placement & Training">Placement & Training</SelectItem>
                          <SelectItem value="Hostel & Campus Life">Hostel & Campus Life</SelectItem>
                          <SelectItem value="Sports & Recreation">Sports & Recreation</SelectItem>
                          <SelectItem value="Administrative">Administrative</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">
                        Form Type <span className="text-rose-500">*</span>
                      </Label>
                      <Select
                        value={editFormType}
                        onValueChange={(val: any) => setEditFormType(val)}
                      >
                        <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                          <SelectValue placeholder="Select One..." />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="google-form">Google Form</SelectItem>
                          <SelectItem value="spreadsheet">Spreadsheet</SelectItem>
                          <SelectItem value="others">Others</SelectItem>
                          <SelectItem value="custom">Custom</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {editFormType === 'custom' && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-on-surface">
                        Custom Form Type Name <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        value={editCustomFormType}
                        onChange={(e) => setEditCustomFormType(e.target.value)}
                        placeholder="e.g. Typeform, Microsoft Form, Notion Sheet"
                        className="rounded-xl border-outline-variant text-xs"
                        required
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">Registration / Prefill URL</Label>
                    <Input
                      value={editPrefillUrl}
                      onChange={(e) => setEditPrefillUrl(e.target.value)}
                      placeholder="https://docs.google.com/..."
                      className="rounded-xl border-outline-variant text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface flex items-center justify-between">
                      <span>Deadline Date &amp; Time</span>
                      <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      type="datetime-local"
                      value={editDeadlinePicker}
                      onChange={(e) => {
                        setEditDeadlinePicker(e.target.value);
                        setEditDeadline(formatPickerToDeadline(e.target.value));
                      }}
                      className="rounded-xl border-outline-variant text-xs"
                      required
                    />
                    {editDeadline && (
                      <p className="text-[11px] font-mono text-primary flex items-center gap-1 mt-0.5">
                        <Clock className="w-3 h-3 text-secondary" />
                        <span>Formatted: {editDeadline}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-on-surface">Description (Optional)</Label>
                    <Textarea
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder="Brief summary or guidelines for students..."
                      className="rounded-xl border-outline-variant text-xs"
                      rows={3}
                    />
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <GoogleFormPrefillBuilder
                    currentUrl={editPrefillUrl}
                    student={student}
                    defaultOpen
                    onApplyUrl={(url) => setEditPrefillUrl(url)}
                    onSuggestTitle={(suggested) => {
                      if (!editTitle.trim()) setEditTitle(suggested);
                    }}
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 px-6 py-4 border-t border-outline-variant/30 bg-surface-container-low/40 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditOpen(false)}
                className="rounded-xl"
                disabled={actionLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionLoading}
                className="rounded-xl bg-primary hover:bg-primary/90 text-on-primary flex items-center gap-1.5"
              >
                {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Changes</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DELETE COMPLIANCE FORM DIALOG */}
      <ConfirmDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Compliance Form"
        confirmLabel="Delete Form"
        isLoading={actionLoading}
        description={
          deletingForm ? (
            <div className="space-y-2">
              <p>Are you sure you want to delete this compliance form? It will no longer be visible to students in their due list.</p>
              <div className="p-3.5 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
                <p className="font-semibold text-on-surface">{deletingForm.title}</p>
                <p className="text-on-surface-variant font-mono">Issuer: {deletingForm.issuer}</p>
              </div>
            </div>
          ) : (
            'Are you sure you want to delete this compliance form?'
          )
        }
      />

      {/* DELETE ALL FORMS DIALOG (Developer Only) */}
      <ConfirmDeleteDialog
        isOpen={isDeleteAllOpen}
        onClose={() => setIsDeleteAllOpen(false)}
        onConfirm={handleConfirmDeleteAll}
        title="Purge All Compliance Forms"
        confirmLabel="Delete All Forms"
        isLoading={deleteAllLoading}
        description="Are you sure you want to permanently delete ALL compliance forms? All compliance records, surveys, and tracking entries will be wiped immediately. This developer action cannot be undone."
      />

      {/* Student Report Modal */}
      {reportingForm && (
        <ReportIssueDialog
          open={Boolean(reportingForm)}
          onOpenChange={(open) => {
            if (!open) setReportingForm(null);
          }}
          targetType="form"
          targetId={reportingForm.id}
          targetTitle={reportingForm.title}
          targetIssuer={reportingForm.issuer}
          onSubmitSuccess={(msg) => {
            toast.success(msg);
          }}
        />
      )}

      {/* 1-Tap Quick-Copy Pocket for External Portals & Spreadsheets */}
      {pocketDialogState && (
        <QuickCopyPocketModal
          isOpen={Boolean(pocketDialogState)}
          formTitle={pocketDialogState.title}
          targetUrl={pocketDialogState.url}
          student={student}
          onClose={() => setPocketDialogState(null)}
        />
      )}
    </div>
  );
}
