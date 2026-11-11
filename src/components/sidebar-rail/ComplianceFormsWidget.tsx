'use client';

import React from 'react';
import Link from 'next/link';
import { FileText, ChevronRight } from 'lucide-react';
import { ComplianceForm } from '@/types';

interface ComplianceFormsWidgetProps {
  forms: ComplianceForm[];
}

export function ComplianceFormsWidget({ forms }: ComplianceFormsWidgetProps) {
  // When no forms exist or are provided, collapse and render nothing
  if (!forms || forms.length === 0) {
    return null;
  }

  const pendingCount = forms.filter((f) => f.status === 'pending').length;

  return (
    <div
      id="unfilled-forms-widget"
      className="bg-surface-container-lowest rounded-2xl shadow-sm p-space-md space-y-space-md border border-surface-container"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-space-xs">
          <FileText className="w-5 h-5 text-secondary" />
          <h3 className="font-sans text-headline-sm text-primary font-semibold">
            Unfilled Forms
          </h3>
        </div>

        {/* Animated Pill Linking to Forms page */}
        <Link
          href="/forms"
          className="group font-mono text-label-code-sm px-2.5 py-0.5 rounded-full bg-surface-container hover:bg-surface-container-high text-secondary hover:text-primary transition-all flex items-center gap-0.5 cursor-pointer"
          title="View all unfilled compliance forms"
        >
          <span>{pendingCount} Pending</span>
          <ChevronRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
        </Link>
      </div>

      <div className="space-y-space-sm">
        {forms.map((form) => (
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

              <Link
                href={`/forms#form-${form.id}`}
                className="px-3.5 py-1.5 bg-primary text-on-primary rounded-full font-sans text-label-md hover:bg-primary-container transition-all shrink-0 font-medium shadow-xs active:scale-95 whitespace-nowrap"
              >
                Fill Now
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
