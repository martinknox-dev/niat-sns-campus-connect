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
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { StudentProfile, ComplianceForm, SubmittedFormRecord } from '@/types';

interface ToastItem {
  id: string;
  formId: string;
  formTitle: string;
  message: string;
  duration: number; // in ms
}

interface FormsComplianceViewProps {
  student: StudentProfile;
  forms: ComplianceForm[];
  completedHistory: SubmittedFormRecord[];
  onCompleteForm: (formId: string) => void;
  onUndoComplete: (formId: string) => void;
}

export function FormsComplianceView({
  student,
  forms,
  completedHistory,
  onCompleteForm,
  onUndoComplete,
}: FormsComplianceViewProps) {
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

  // Active pending forms filtered by student section internally
  const visibleActiveForms = forms.filter(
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

  // Remove a toast by ID
  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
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
        removeToast(toastId);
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
    removeToast(toastId);
  };

  // Filter forms based on active tab
  const filteredForms = visibleActiveForms.filter((form) => {
    if (activeTab === 'active') return true;
    return form.category === activeTab;
  });

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-space-lg">
      {/* 1. Header & Title Banner */}
      <div className="space-y-1">
        <h1 className="font-sans text-headline-xl font-semibold text-primary tracking-tight">
          Forms &amp; Compliance Hub
        </h1>
        <p className="font-sans text-body-md text-on-surface-variant">
          Track mandatory submissions, prefill faculty surveys, and manage club registrations.
        </p>
      </div>

      {/* 2. Floating Stacked Toast Notifications with Progress Indicator Fading to Left */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col-reverse gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto bg-surface-container-lowest text-on-surface border border-emerald-300 shadow-xl rounded-2xl p-3.5 px-4 overflow-hidden relative transition-all duration-200 animate-in slide-in-from-bottom-3 fade-in"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-sans text-xs font-medium text-emerald-950 truncate">
                  {toast.message}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleToastUndo(toast.formId, toast.id)}
                className="px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-full font-sans text-xs font-semibold flex items-center gap-1 transition-all shadow-xs active:scale-95 shrink-0 whitespace-nowrap"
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
          {filteredForms.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {filteredForms.map((form) => {
                const isSpreadsheet = form.formType === 'spreadsheet';
                const isCopied = copiedFormId === form.id;
                const isDone = locallyCompletedIds.has(form.id);

                return (
                  <div
                    key={form.id}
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

                        {form.urgencyText && !isDone && (
                          <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{form.urgencyText}</span>
                          </span>
                        )}

                        {isDone && (
                          <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap">
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Completed</span>
                          </span>
                        )}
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

                      {/* Circular To-Do Tick Button */}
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
                              : 'border-outline-variant hover:border-emerald-500 hover:bg-emerald-50 text-transparent hover:text-emerald-400'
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
    </div>
  );
}
