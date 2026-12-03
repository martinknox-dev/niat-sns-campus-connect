'use client';

import React from 'react';
import {
  Check,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Flag,
  Pin,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { PostViewBadge, PostVisibilityTracker } from '@/components/modals/PostViewersDialog';
import type { PostViewStat } from '@/hooks/usePostViews';
import type { ComplianceForm } from '@/types';

interface FormCardProps {
  form: ComplianceForm;
  viewStat?: PostViewStat;
  isStudent: boolean;
  isCopied: boolean;
  isDone: boolean;
  canManageThisForm: boolean;
  canReport: boolean;
  onRecordView: (formId?: string | null) => Promise<void> | void;
  onTogglePin: (formId: string) => void;
  onReport: (form: ComplianceForm) => void;
  onEdit: (form: ComplianceForm) => void;
  onDelete: (form: ComplianceForm) => void;
  onRegisterClick: (title: string, rawUrl: string, formType?: string) => void;
  onCopyFormTsv: (formId: string, customPayload?: string) => void;
  onToggleComplete: (formId: string, formTitle: string) => void;
}

export function FormCard({
  form,
  viewStat,
  isStudent,
  isCopied,
  isDone,
  canManageThisForm,
  canReport,
  onRecordView,
  onTogglePin,
  onReport,
  onEdit,
  onDelete,
  onRegisterClick,
  onCopyFormTsv,
  onToggleComplete,
}: FormCardProps) {
  const isSpreadsheet = form.formType === 'spreadsheet';

  return (
    <PostVisibilityTracker postId={form.id} recordView={onRecordView} className="h-full">
      <div
        id={`form-${form.id}`}
        className={`h-full bg-surface-container-lowest rounded-2xl shadow-sm p-6 border transition-all duration-300 flex flex-col justify-between space-y-4 ${
          isDone
            ? 'border-emerald-300/80 bg-emerald-50/20 shadow-xs'
            : 'border-surface-container hover:shadow-md'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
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

            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <PostViewBadge
                targetType="form"
                targetId={form.id}
                targetTitle={form.title}
                stat={viewStat}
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

              {canManageThisForm ? (
                <button
                  type="button"
                  onClick={() => onTogglePin(form.id)}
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

              {canReport ? (
                <button
                  type="button"
                  onClick={() => onReport(form)}
                  title="Report this form"
                  className="p-1.5 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 transition-colors"
                >
                  <Flag className="w-3.5 h-3.5" />
                </button>
              ) : canManageThisForm ? (
                <>
                  <button
                    type="button"
                    onClick={() => onEdit(form)}
                    title="Edit form details"
                    className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(form)}
                    title="Delete this form"
                    className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : null}
            </div>
          </div>

          <div>
            <h3 className="font-sans text-headline-sm font-semibold text-primary leading-snug">
              {form.title}
            </h3>
            <p className="font-mono text-xs text-secondary mt-1 font-medium">
              Issuer: {form.issuer}
            </p>
          </div>

          {form.description && (
            <p className="font-sans text-body-md text-on-surface pt-1">{form.description}</p>
          )}

          <div className="flex items-center gap-1.5 font-mono text-xs text-on-surface-variant pt-1 whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-secondary" />
            <span>Deadline: {form.deadline}</span>
          </div>

          {!isStudent && (form.createdByName || form.createdBy) && (
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-secondary pt-0.5 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5 text-secondary shrink-0" />
              <span>Created by: {form.createdByName || form.issuer}</span>
            </div>
          )}
        </div>

        <div className="pt-3 flex items-center justify-between gap-2 border-t border-surface-container">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onRecordView(form.id);
                onRegisterClick(form.title, form.prefillBaseUrl, form.formType);
              }}
              className="px-4 py-2 bg-primary text-on-primary hover:bg-primary-container font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium shadow-xs active:scale-95 whitespace-nowrap"
            >
              <span>Register Now</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>

            {isSpreadsheet && (
              <button
                type="button"
                onClick={() => onCopyFormTsv(form.id, form.customTsvPayload)}
                className="px-4 py-2 bg-surface-container-high hover:bg-surface-variant text-primary font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium whitespace-nowrap active:scale-95"
              >
                {isCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700 font-semibold">Copied TSV!</span>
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

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-sans text-xs text-on-surface-variant hidden sm:inline select-none whitespace-nowrap">
              {isDone ? 'Done' : 'Mark Done'}
            </span>
            <button
              type="button"
              onClick={() => onToggleComplete(form.id, form.title)}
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
}
