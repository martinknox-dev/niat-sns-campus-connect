'use client';

import React, { useState, useMemo, useEffect } from 'react';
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

interface ToastItem {
  id: string;
  formId: string;
  formTitle: string;
  message: string;
  duration: number; // in ms
  isExiting?: boolean;
}

interface FormsComplianceViewProps {
  student: StudentProfile;
  forms: ComplianceForm[];
  completedHistory: SubmittedFormRecord[];
  onCompleteForm: (formId: string) => void;
  onUndoComplete: (formId: string) => void;
  isLoading?: boolean;
}

function formatPickerToDeadline(pickerVal: string): string {
  if (!pickerVal) return '';
  const d = new Date(pickerVal);
  if (isNaN(d.getTime())) return pickerVal;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = monthNames[d.getMonth()];
  const day = d.getDate();
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hoursStr = String(hours).padStart(2, '0');
  return `${month} ${day}, ${year} • ${hoursStr}:${minutes} ${ampm}`;
}

function parseDeadlineToPicker(deadlineText: string): string {
  if (!deadlineText) return '';
  const parsed = Date.parse(deadlineText.replace('•', ''));
  if (!isNaN(parsed)) {
    const d = new Date(parsed);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return '';
}

export function FormsComplianceView({
  student,
  forms,
  completedHistory,
  onCompleteForm,
  onUndoComplete,
  isLoading = false,
}: FormsComplianceViewProps) {
  const { user, canAccessReports } = useAuth();
  const isDeveloper = user?.system_role === 'developer';
  const isFaculty = user?.system_role === 'faculty';
  const isStudent = !user || user.system_role === 'student';
  const canReport = !canAccessReports && !isDeveloper && !isFaculty;
  const [supabase] = useState(() => createClient());

  const [localForms, setLocalForms] = useState<ComplianceForm[]>(forms);
  useEffect(() => {
    setLocalForms(forms);
  }, [forms]);

  const [activeTab, setActiveTab] = useState<string>('active');
  const [copiedTsvQuick, setCopiedTsvQuick] = useState(false);
  const [copiedFormId, setCopiedFormId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Track locally ticked/completed forms so they stay visible with tick animation until reload
  const [locallyCompletedIds, setLocallyCompletedIds] = useState<Set<string>>(new Set());

  // Stack of active toast messages
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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
  const [createCategory, setCreateCategory] = useState<string>('Academic & LMS');
  const [createTargetSection, setCreateTargetSection] = useState<'ALL' | 'A' | 'B'>('ALL');
  const [createPrefillUrl, setCreatePrefillUrl] = useState('');
  const [createFormType, setCreateFormType] = useState<'google-form' | 'spreadsheet'>('google-form');

  // Edit form fields
  const [editTitle, setEditTitle] = useState('');
  const [editIssuer, setEditIssuer] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editDeadlinePicker, setEditDeadlinePicker] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState<string>('Academic & LMS');
  const [editTargetSection, setEditTargetSection] = useState<'ALL' | 'A' | 'B'>('ALL');
  const [editPrefillUrl, setEditPrefillUrl] = useState('');
  const [editFormType, setEditFormType] = useState<'google-form' | 'spreadsheet'>('google-form');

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
  }, [localForms.length, activeTab]);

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

  // Default student TSV line
  const defaultTsv = `${student.rollNo}\t${student.fullName}\tSec-${student.section}\t${student.githubHandle || 'github.com/arun-k'}`;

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

  // Google Form Prefill URL constructor
  const constructPrefillUrl = (baseUrl: string) => {
    const params = new URLSearchParams({
      'entry.rollNo': student.rollNo,
      'entry.name': student.fullName,
      'entry.section': student.section,
      'entry.email': student.email,
    });
    return `${baseUrl}?${params.toString()}`;
  };

  // Open Form / Spreadsheet in new tab
  const handleOpenLink = (url: string, isGoogleForm: boolean) => {
    const targetUrl = isGoogleForm ? constructPrefillUrl(url) : url;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  // Dismiss a toast by ID with smooth exit animation
  const dismissToast = (id: string) => {
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, isExiting: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 300);
  };

  const showNotificationToast = (message: string) => {
    const toastId = `notification-${Date.now()}`;
    const newToast: ToastItem = {
      id: toastId,
      formId: 'system',
      formTitle: 'Notice',
      message,
      duration: 5000,
    };
    setToasts((prev) => [newToast, ...prev]);
    setTimeout(() => {
      dismissToast(toastId);
    }, 5000);
  };

  const isValidUuid = (id?: string) =>
    Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

  const [reportingForm, setReportingForm] = useState<ComplianceForm | null>(null);

  const handleReportForm = (form: ComplianceForm) => {
    setReportingForm(form);
  };

  const handleOpenCreate = () => {
    setCreateTitle('');
    setCreateIssuer(user?.full_name || 'Academic Administration');
    const defaultDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const defaultPicker = `${defaultDate.getFullYear()}-${pad(defaultDate.getMonth() + 1)}-${pad(defaultDate.getDate())}T18:00`;
    setCreateDeadlinePicker(defaultPicker);
    setCreateDeadline(formatPickerToDeadline(defaultPicker));
    setCreateDescription('');
    setCreateCategory('Academic & LMS');
    setCreateTargetSection('ALL');
    setCreatePrefillUrl('https://docs.google.com/forms');
    setCreateFormType('google-form');
    setModalError(null);
    setIsCreateOpen(true);
  };

  const handleSaveCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTitle.trim() || !createIssuer.trim()) {
      setModalError('Title and Issuer are required.');
      return;
    }

    setActionLoading(true);
    setModalError(null);

    try {
      const deadlineString = createDeadline || formatPickerToDeadline(createDeadlinePicker) || 'No Deadline Set';
      const { data, error } = await supabase
        .from('compliance_forms')
        .insert({
          title: createTitle.trim(),
          issuer_name: createIssuer.trim(),
          description: createDescription.trim(),
          category: createCategory,
          target_section: createTargetSection,
          prefill_url: createPrefillUrl.trim() || 'https://docs.google.com/forms',
          form_type: createFormType,
          deadline: deadlineString,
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
        deadline: data.deadline,
        formType: (data.form_type as any) || 'google-form',
        prefillBaseUrl: data.prefill_url,
        status: 'pending',
      };

      setLocalForms((prev) => [newForm, ...prev]);

      await logClientAction(supabase, {
        actionType: 'form.create',
        category: 'compliance',
        description: `Created compliance form: "${data.title}"`,
        metadata: { form_id: data.id, title: data.title },
      });

      setIsCreateOpen(false);
      showNotificationToast(`Compliance form "${data.title}" published successfully.`);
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
    setEditDeadlinePicker(parseDeadlineToPicker(form.deadline || ''));
    setEditDescription(form.description || '');
    setEditCategory(form.category || 'Academic & LMS');
    setEditTargetSection((form.targetSection as any) || 'ALL');
    setEditPrefillUrl(form.prefillBaseUrl || '');
    setEditFormType(form.formType);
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

    setActionLoading(true);
    setModalError(null);

    try {
      const finalDeadline = editDeadline || formatPickerToDeadline(editDeadlinePicker) || 'No Deadline Set';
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
            form_type: editFormType,
            deadline: finalDeadline,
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
                formType: editFormType,
                deadline: finalDeadline,
              }
            : f
        )
      );

      setIsEditOpen(false);
      showNotificationToast(`Form "${editTitle.trim()}" updated successfully.`);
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
      showNotificationToast(`Form "${deletingForm.title}" deleted successfully.`);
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
      // Unmark / Undo
      setLocallyCompletedIds((prev) => {
        const next = new Set(prev);
        next.delete(formId);
        return next;
      });
      onUndoComplete(formId);
      // Remove any existing toast for this form
      setToasts((prev) => prev.filter((t) => t.formId !== formId));
    } else {
      // Mark as completed: card stays in place with tick animation
      setLocallyCompletedIds((prev) => new Set(prev).add(formId));
      onCompleteForm(formId);

      // Stack new toast with 5s duration & auto-removal
      const toastId = `${formId}-${Date.now()}`;
      const duration = 5000;
      const newToast: ToastItem = {
        id: toastId,
        formId,
        formTitle,
        message: `Marked "${formTitle}" as completed.`,
        duration,
      };

      setToasts((prev) => [newToast, ...prev]);

      setTimeout(() => {
        dismissToast(toastId);
      }, duration);
    }
  };

  // Handle undo from a specific toast
  const handleToastUndo = (formId: string, toastId: string) => {
    setLocallyCompletedIds((prev) => {
      const next = new Set(prev);
      next.delete(formId);
      return next;
    });
    onUndoComplete(formId);
    dismissToast(toastId);
  };

  // Globally pinned forms toggle (Restricted to Authorities only; shows at top for everyone)
  const handleTogglePinForm = async (formId: string) => {
    if (isStudent) return;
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
        showNotificationToast('Failed to update pin state.');
        return;
      }

      await logClientAction(supabase, {
        actionType: 'form.update',
        category: 'compliance',
        description: `${newPinned ? 'Pinned' : 'Unpinned'} campus form "${form.title}" globally for all users`,
        metadata: { form_id: formId, is_pinned: newPinned },
      });

      showNotificationToast(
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
      showNotificationToast('All campus compliance forms have been deleted.');
    } catch (err: any) {
      showNotificationToast(err.message || 'Failed to delete all forms.');
    } finally {
      setDeleteAllLoading(false);
    }
  };

  // Filter forms based on active tab and sort globally pinned forms to top
  const filteredForms = visibleActiveForms
    .filter((form) => {
      if (activeTab === 'active') return true;
      return form.category === activeTab;
    })
    .sort((a, b) => {
      const aPinned = a.isPinned ? 1 : 0;
      const bPinned = b.isPinned ? 1 : 0;
      return bPinned - aPinned;
    });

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

        <div className="flex items-center gap-2 self-start sm:self-auto">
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

          {!isStudent && (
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

      {/* 2. Floating Stacked Toast Notifications with Progress Indicator Fading to Left */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col-reverse gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-emerald-300 dark:border-emerald-600/70 shadow-2xl rounded-2xl p-3.5 px-4 overflow-hidden relative transition-all duration-300 ${
              toast.isExiting ? 'toast-animate-out' : 'toast-animate-in'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="font-sans text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {toast.message}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleToastUndo(toast.formId, toast.id)}
                className="px-3 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 rounded-full font-sans text-xs font-semibold flex items-center gap-1 transition-all shadow-xs active:scale-95 shrink-0 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
            </div>

            {/* Progress indicator fading to the left */}
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-100/70 overflow-hidden">
              <div
                className="h-full bg-emerald-500 animate-shrink-progress"
                style={{
                  ['--toast-duration' as any]: `${toast.duration}ms`,
                }}
              />
            </div>
          </div>
        ))}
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

          <button
            type="button"
            onClick={handleCopyQuickTsv}
            className="w-full py-2.5 px-4 bg-primary text-on-primary hover:bg-primary-container font-mono text-xs rounded-full transition-all flex items-center justify-center gap-2 shadow-xs active:scale-95 font-medium whitespace-nowrap"
          >
            {copiedTsvQuick ? (
              <>
                <Check className="w-4 h-4 text-emerald-300" />
                <span className="text-white font-semibold">Copied to Clipboard!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy My TSV Row for Faculty Sheets</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 4. Dynamic Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-container pb-3">
        <div className="flex items-center overflow-x-auto gap-2 no-scrollbar py-1">
          {/* Active Due tab */}
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`px-4 py-2 rounded-full font-sans text-sm font-medium transition-all whitespace-nowrap ${
              activeTab === 'active'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
            }`}
          >
            Active Due ({pendingCount})
          </button>

          {/* Render category tabs dynamically ONLY if active uncompleted forms exist in that category */}
          {Array.from(activeCategories.entries()).map(([categoryName, count]) => (
            <button
              key={categoryName}
              type="button"
              onClick={() => setActiveTab(categoryName)}
              className={`px-4 py-2 rounded-full font-sans text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === categoryName
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
              }`}
            >
              {categoryName} ({count})
            </button>
          ))}

          {/* Submission History tab */}
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-full font-sans text-sm font-medium transition-all whitespace-nowrap ${
              activeTab === 'history'
                ? 'bg-primary text-on-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
            }`}
          >
            Submission History ({completedCount})
          </button>
        </div>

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
                  <div
                    key={form.id}
                    id={`form-${form.id}`}
                    className={`bg-surface-container-lowest rounded-2xl shadow-sm p-6 border transition-all duration-300 flex flex-col justify-between space-y-4 ${
                      isDone
                        ? 'border-emerald-300/80 bg-emerald-50/20 shadow-xs'
                        : 'border-surface-container hover:shadow-md'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Header with Form Type badge & Urgency */}
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Form Type Badge: #5746e3 for Google Form, "Spreadsheet" for spreadsheet */}
                          {isSpreadsheet ? (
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

                          <span className="font-mono text-label-code-sm text-secondary bg-surface-container px-2.5 py-0.5 rounded-full font-medium whitespace-nowrap shrink-0">
                            {form.category || 'Academic & LMS'}
                          </span>
                        </div>

                        {/* Right side: Urgency / Done badge + Pin + Actions (No pills, icons only) */}
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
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

                          {/* Pin Toggle Button (Restricted to authorities only) */}
                          {!isStudent ? (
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

                          {/* Student: Report Icon Button (Hidden for Developer, Faculty, and Authorities with Report Access) */}
                          {canReport ? (
                            <button
                              type="button"
                              onClick={() => handleReportForm(form)}
                              title="Report this form"
                              className="p-1.5 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition-colors"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          ) : (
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
                          )}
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
                    </div>

                    {/* Action Toolbar with Circular To-Do Tick Button & "Register Now" */}
                    <div className="pt-3 flex items-center justify-between gap-2 border-t border-surface-container">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Primary button: "Register Now" */}
                        <button
                          type="button"
                          onClick={() => handleOpenLink(form.prefillBaseUrl, !isSpreadsheet)}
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
                {completedHistory
                  .filter((item) =>
                    searchQuery
                      ? item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        item.issuer.toLowerCase().includes(searchQuery.toLowerCase())
                      : true
                  )
                  .map((record) => (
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
                          handleOpenLink(
                            selectedHistoryForm.prefillBaseUrl ||
                              'https://docs.google.com/spreadsheets',
                            false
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
                        handleOpenLink(
                          selectedHistoryForm.prefillBaseUrl ||
                            'https://docs.google.com/forms',
                          true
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
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" />
              <span>Publish Compliance Form</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Create a new campus undertaking, survey, or compliance form for student cohorts.
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveCreate} className="space-y-4 py-2">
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
                >
                  <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                    <SelectValue placeholder="Select section" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="ALL">All Sections (Campus Wide)</SelectItem>
                    <SelectItem value="A">Section A Only</SelectItem>
                    <SelectItem value="B">Section B Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">Category</Label>
                <Select
                  value={createCategory}
                  onValueChange={(val) => setCreateCategory(val)}
                >
                  <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                    <SelectValue placeholder="Select category" />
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
                <Label className="text-xs font-semibold text-on-surface">Form Type</Label>
                <Select
                  value={createFormType}
                  onValueChange={(val: any) => setCreateFormType(val)}
                >
                  <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="google-form">Google Form</SelectItem>
                    <SelectItem value="spreadsheet">Shared Spreadsheet</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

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

            <DialogFooter className="gap-2 pt-2">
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
        <DialogContent className="max-w-lg rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <Edit3 className="w-5 h-5 text-blue-600" />
              <span>Edit Compliance Form</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Update form parameters, deadlines, target student sections, and URLs.
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <form onSubmit={handleSaveEdit} className="space-y-4 py-2">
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
                >
                  <SelectTrigger className="rounded-xl border-outline-variant">
                    <SelectValue placeholder="Select section" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="ALL">All Sections (Campus Wide)</SelectItem>
                    <SelectItem value="A">Section A Only</SelectItem>
                    <SelectItem value="B">Section B Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-on-surface">Category</Label>
                <Select
                  value={editCategory}
                  onValueChange={(val) => setEditCategory(val)}
                >
                  <SelectTrigger className="rounded-xl border-outline-variant">
                    <SelectValue placeholder="Select category" />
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
                <Label className="text-xs font-semibold text-on-surface">Form Type</Label>
                <Select
                  value={editFormType}
                  onValueChange={(val: any) => setEditFormType(val)}
                >
                  <SelectTrigger className="rounded-xl border-outline-variant">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="google-form">Google Form</SelectItem>
                    <SelectItem value="spreadsheet">Shared Spreadsheet</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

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

            <DialogFooter className="gap-2 pt-2">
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
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>Delete Compliance Form</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Are you sure you want to delete this compliance form? It will no longer be visible to students in their due list.
            </DialogDescription>
          </DialogHeader>

          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          {deletingForm && (
            <div className="p-3.5 bg-surface-container-low rounded-xl border border-surface-container space-y-1 text-xs">
              <p className="font-semibold text-on-surface">{deletingForm.title}</p>
              <p className="text-on-surface-variant font-mono">Issuer: {deletingForm.issuer}</p>
            </div>
          )}

          <DialogFooter className="gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDeleteOpen(false)}
              className="rounded-xl"
              disabled={actionLoading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={actionLoading}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5"
            >
              {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Delete Form</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE ALL FORMS DIALOG (Developer Only) */}
      <Dialog open={isDeleteAllOpen} onOpenChange={setIsDeleteAllOpen}>
        <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-rose-600 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              <span>Purge All Compliance Forms</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Are you sure you want to permanently delete ALL {localForms.length} compliance forms? This developer action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300">
            <strong>Warning:</strong> All compliance records, surveys, and tracking entries will be wiped immediately.
          </div>

          <DialogFooter className="gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDeleteAllOpen(false)}
              className="rounded-xl"
              disabled={deleteAllLoading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDeleteAll}
              disabled={deleteAllLoading}
              className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5"
            >
              {deleteAllLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Delete All Forms</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
            showNotificationToast(msg);
          }}
        />
      )}
    </div>
  );
}
