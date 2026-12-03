'use client';

import React from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { SubmittedFormRecord } from '@/types';

interface SubmissionHistorySectionProps {
  completedCount: number;
  sortedHistory: SubmittedFormRecord[];
  selectedHistoryForm: SubmittedFormRecord | null;
  copiedFormId: string | null;
  onSelectHistoryForm: (record: SubmittedFormRecord | null) => void;
  onRegisterClick: (title: string, rawUrl: string, formType?: string) => void;
  onCopyFormTsv: (formId: string, customPayload?: string) => void;
  onRestoreFromHistory: (formId: string) => void;
}

export function SubmissionHistorySection({
  completedCount,
  sortedHistory,
  selectedHistoryForm,
  copiedFormId,
  onSelectHistoryForm,
  onRegisterClick,
  onCopyFormTsv,
  onRestoreFromHistory,
}: SubmissionHistorySectionProps) {
  return (
    <>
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
            <span>{completedCount} Records Submitted</span>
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
                  onClick={() => onSelectHistoryForm(record)}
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

      {selectedHistoryForm && (
        <Dialog
          open={Boolean(selectedHistoryForm)}
          onOpenChange={(open) => {
            if (!open) onSelectHistoryForm(null);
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
                          onRegisterClick(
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
                          onCopyFormTsv(
                            selectedHistoryForm.formId,
                            selectedHistoryForm.customTsvPayload
                          )
                        }
                        className="px-4 py-2 bg-surface-container-high hover:bg-surface-variant text-primary font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium whitespace-nowrap active:scale-95"
                      >
                        {copiedFormId === selectedHistoryForm.formId ? (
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
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onRegisterClick(
                          selectedHistoryForm.title,
                          selectedHistoryForm.prefillBaseUrl || 'https://docs.google.com/forms',
                          selectedHistoryForm.formType
                        )
                      }
                      className="px-4 py-2 bg-primary text-on-primary hover:bg-primary-container font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium shadow-xs whitespace-nowrap active:scale-95"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Register Now</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onRestoreFromHistory(selectedHistoryForm.formId)}
                    className="px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 font-sans text-xs rounded-full transition-all flex items-center gap-1.5 font-medium whitespace-nowrap active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore to Active Due</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectHistoryForm(null)}
                  className="px-5 py-2 bg-surface-container-high hover:bg-surface-variant text-on-surface font-sans text-xs rounded-full transition-all font-medium active:scale-95 ml-auto whitespace-nowrap"
                >
                  Close
                </button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
