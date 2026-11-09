'use client';

import React, { useState } from 'react';
import { Copy, Check, Table, CalendarCheck2, Eye, ChevronRight } from 'lucide-react';
import { EventPass, StudentProfile, ComplianceForm } from '@/types';
import { ComplianceFormsWidget } from '../sidebar-rail/ComplianceFormsWidget';

interface RightUtilityRailProps {
  student: StudentProfile;
  events: EventPass[];
  forms?: ComplianceForm[];
  onViewPass: (pass: EventPass) => void;
  showFormsWidget?: boolean;
}

export function RightUtilityRail({
  student,
  events,
  forms,
  onViewPass,
  showFormsWidget = true,
}: RightUtilityRailProps) {
  const [copiedTsv, setCopiedTsv] = useState(false);

  const handleCopyTsv = () => {
    const tsvData = `${student.rollNo}\t${student.fullName}\tSec-${student.section}\t${student.githubHandle || ''}`;
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(tsvData).then(() => {
        setCopiedTsv(true);
        setTimeout(() => setCopiedTsv(false), 2000);
      });
    }
  };

  const hasEvents = events && events.length > 0;
  const hasForms = showFormsWidget && forms && forms.length > 0;

  if (!hasEvents && !hasForms) {
    return null;
  }

  return (
    <aside
      aria-label="Auxiliary Utilities"
      className="w-full lg:float-right lg:w-[360px] xl:w-[380px] lg:ml-8 lg:mb-8 space-y-space-lg mb-space-lg"
    >
      {/* 1. Spreadsheet Quick Tool / TSV Clipboard Widget */}
      <div className="bg-surface-container-lowest rounded-2xl shadow-sm p- space-y-3 p-4 border border-surface-container">
        <div className="flex items-center gap-2 text-primary font-semibold text-sm">
          <Table className="w-4 h-4 text-secondary" />
          <span>Faculty Spreadsheet Helper</span>
        </div>
        <p className="font-sans text-xs text-on-surface-variant">
          Instantly copy your tab-separated student record formatted for Google Sheets &amp; Excel rosters.
        </p>

        <button
          type="button"
          onClick={handleCopyTsv}
          className="w-full py-2 px-3 bg-surface-container-low hover:bg-surface-container text-primary font-mono text-xs rounded-xl border border-outline-variant/40 transition-all flex items-center justify-center gap-2 active:scale-98 font-medium"
        >
          {copiedTsv ? (
            <>
              <Check className="w-4 h-4 text-emerald-600" />
              <span className="text-emerald-700 font-semibold">Copied TSV to Clipboard!</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 text-secondary" />
              <span>Copy TSV Row for Sheets</span>
            </>
          )}
        </button>
      </div>

      {/* 2. Upcoming Calendar Timeline & Digital Pass */}
      {hasEvents && (
        <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-space-md space-y-space-md border border-surface-container">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-space-xs">
              <CalendarCheck2 className="w-5 h-5 text-secondary" />
              <h3 className="font-sans text-headline-sm text-primary font-semibold">
                Upcoming Calendar
              </h3>
            </div>
            <span className="font-mono text-xs text-secondary bg-surface-container px-2 py-0.5 rounded-full">
              {events.length} Events
            </span>
          </div>

          <div className="space-y-space-sm">
            {events.map((event) => (
              <div
                key={event.id}
                className="p-space-sm bg-surface-container-low rounded-xl space-y-space-xs border border-surface-container/60"
              >
                <div className="flex items-start justify-between gap-space-xs">
                  <div>
                    <span className="font-mono text-label-code-sm text-secondary font-semibold">
                      {event.time}
                    </span>
                    <h4 className="font-sans text-label-lg text-on-surface font-semibold leading-tight mt-0.5">
                      {event.title}
                    </h4>
                    <span className="font-sans text-body-sm text-on-surface-variant block mt-0.5">
                      {event.club} • {event.venue}
                    </span>
                  </div>

                  {event.slotsInfo && (
                    <span
                      className={`font-mono text-label-code-sm px-2 py-0.5 rounded-full shrink-0 font-medium ${
                        event.slotsInfo === 'Waitlist'
                          ? 'bg-surface-container-high text-secondary'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {event.slotsInfo}
                    </span>
                  )}
                </div>

                <div className="pt-1 flex items-center justify-between">
                  <span className="font-mono text-label-code-sm text-secondary font-medium">
                    {event.entryType}
                  </span>
                  <button
                    type="button"
                    onClick={() => onViewPass(event)}
                    className="px-3.5 py-1.5 bg-primary text-on-primary rounded-full font-sans text-label-md hover:bg-primary-container transition-all flex items-center gap-1.5 font-medium shadow-xs active:scale-95 whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Pass</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Unfilled Forms Widget (if in feed mode) */}
      {hasForms && forms && <ComplianceFormsWidget forms={forms} />}
    </aside>
  );
}
