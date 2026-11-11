'use client';

import React from 'react';
import { EventPass, StudentProfile, ComplianceForm } from '@/types';
import { UpcomingCalendar } from '../sidebar-rail/UpcomingCalendar';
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
        <UpcomingCalendar events={events} onViewPass={onViewPass} />
      )}

      {/* 2. Unfilled Forms Widget (if in feed mode) */}
      {hasForms && forms && <ComplianceFormsWidget forms={forms} />}
    </div>
  );
}
