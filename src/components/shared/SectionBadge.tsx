'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface SectionBadgeProps {
  section?: string | null;
  variant?: 'pill' | 'chip';
  showAllLabel?: boolean;
  className?: string;
}

const SECTION_LABELS: Record<string, string> = {
  ALL: 'All Sections',
  A: 'Sec A',
  B: 'Sec B',
};

export function SectionBadge({
  section,
  variant = 'chip',
  showAllLabel = true,
  className,
}: SectionBadgeProps) {
  const raw = (section || '').trim();
  if (!raw || raw.toLowerCase() === 'none') return null;
  if (raw === 'ALL' && !showAllLabel) return null;

  const label = SECTION_LABELS[raw] || `Sec ${raw}`;

  return (
    <span
      className={cn(
        'inline-flex items-center font-mono text-[10px] font-semibold border shrink-0',
        variant === 'pill' ? 'rounded-full px-2.5 py-0.5' : 'rounded-md px-2 py-0.5',
        raw === 'ALL'
          ? 'bg-primary/10 text-primary border-primary/20'
          : 'bg-surface-container text-on-surface-variant border-outline-variant/50',
        className
      )}
    >
      {label}
    </span>
  );
}
