'use client';

import React, { useState } from 'react';
import { FileText, CheckCircle2 } from 'lucide-react';
import { ComplianceForm } from '@/types';

interface ComplianceFormsWidgetProps {
  forms: ComplianceForm[];
}

export function ComplianceFormsWidget({ forms }: ComplianceFormsWidgetProps) {
  const [completedIds, setCompletedIds] = useState<Record<string, boolean>>({});

  // When no forms exist or are provided, collapse and render nothing
  if (!forms || forms.length === 0) {
    return null;
  }

  const pendingCount = forms.filter((f) => !completedIds[f.id]).length;

  const handleFill = (formId: string) => {
    setCompletedIds((prev) => ({
      ...prev,
      [formId]: true,
    }));
  };

  return (
    <div
      id="unfilled-forms-widget"
      className="bg-surface-container-lowest rounded-2xl shadow-sm p-space-md space-y-space-md border border-surface-container"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-space-xs">
          <FileText className="w-5 h-5 text-secondary" />
          {/* Renamed from Action Required: Unfilled Forms to Unfilled Forms */}
          <h3 className="font-sans text-headline-sm text-primary font-semibold">
            Unfilled Forms
          </h3>
        </div>
        <span className="font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-surface-container text-secondary font-semibold">
          {pendingCount} Pending
        </span>
      </div>

      <div className="space-y-space-sm">
        {forms.map((form) => {
          const isDone = completedIds[form.id];

          return (
            <div
              key={form.id}
              className="bg-surface-container-low p-space-sm rounded-xl space-y-space-xs border border-outline-variant/40 transition-colors"
            >
              <div className="flex items-start justify-between gap-space-xs">
                <div>
                  <h4 className="font-sans text-label-md text-on-surface font-semibold leading-tight">
                    {form.title}
                  </h4>
                  <span className="font-mono text-label-code-sm text-secondary font-medium block mt-0.5">
                    Deadline: {form.deadline}
                  </span>
                </div>

                {isDone ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-mono text-label-code-sm font-semibold shrink-0 py-1 whitespace-nowrap">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Done</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleFill(form.id)}
                    className="px-3.5 py-1.5 bg-primary text-on-primary rounded-full font-sans text-label-md hover:bg-primary-container transition-all shrink-0 font-medium shadow-xs active:scale-95 whitespace-nowrap"
                  >
                    Fill Now
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
