'use client';

import React from 'react';
import { EventPass, ComplianceForm } from '@/types';
import { UpcomingCalendar } from '../sidebar-rail/UpcomingCalendar';
import { ComplianceFormsWidget } from '../sidebar-rail/ComplianceFormsWidget';

interface RightUtilityRailProps {
  events: EventPass[];
  forms?: ComplianceForm[];
  onViewPass: (pass: EventPass) => void;
}

export function RightUtilityRail({
  events,
  forms,
  onViewPass,
}: RightUtilityRailProps) {
  const hasEvents = events && events.length > 0;
  const hasForms = forms && forms.length > 0;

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
        <UpcomingCalendar events={events} onViewPass={onViewPass} />
      )}

      {/* 2. Unfilled Forms Widget (if in feed mode) */}
      {hasForms && forms && <ComplianceFormsWidget forms={forms} />}
    </div>
  );
}
