'use client';

import React from 'react';
import { CalendarCheck2, Eye } from 'lucide-react';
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
  events,
  forms,
  onViewPass,
  showFormsWidget = true,
}: RightUtilityRailProps) {
  const hasEvents = events && events.length > 0;
  const hasForms = showFormsWidget && forms && forms.length > 0;

  if (!hasEvents && !hasForms) {
    return null;
  }

  return (
    <div
      aria-label="Auxiliary Utilities"
      className="w-full space-y-space-lg"
    >
      {/* 1. Upcoming Calendar Timeline & Digital Pass */}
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

      {/* 2. Unfilled Forms Widget (if in feed mode) */}
      {hasForms && forms && <ComplianceFormsWidget forms={forms} />}
    </div>
  );
}
