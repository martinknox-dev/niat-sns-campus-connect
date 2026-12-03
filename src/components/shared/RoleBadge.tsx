'use client';

import React from 'react';
import { Award, Crown, User } from 'lucide-react';
import { ROLE_METADATA, type BuiltInRoleKey } from '@/lib/permissions';
import { cn } from '@/lib/utils';

export interface RoleBadgeProps {
  role: string;
  label?: string;
  short?: boolean;
  icon?: React.ReactNode;
  variant?: 'default' | 'compact' | 'club';
  className?: string;
}

const CLUB_ROLE_STYLES: Record<string, string> = {
  president: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
  vice_president: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25',
  member: 'bg-surface-container text-on-surface-variant border-outline-variant/40',
};

const COMPACT_ROLE_STYLES: Record<string, string> = {
  developer: 'bg-primary/10 text-primary border-primary/20',
  faculty: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  president: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
  vice_president: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25',
  class_rep: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20',
  student: 'bg-surface-container text-on-surface-variant border-outline-variant/40',
  organizer: 'bg-secondary-container text-on-secondary-container border-outline-variant/40',
};

function getDefaultClubIcon(role: string): React.ReactNode {
  if (role === 'president') return <Crown className="w-3 h-3 shrink-0" />;
  if (role === 'vice_president') return <Award className="w-3 h-3 shrink-0" />;
  if (role === 'member') return <User className="w-3 h-3 shrink-0" />;
  return null;
}

export function RoleBadge({
  role,
  label,
  short = false,
  icon,
  variant = 'default',
  className,
}: RoleBadgeProps) {
  const normalized = (role || 'student').toLowerCase().trim();
  const meta =
    normalized in ROLE_METADATA ? ROLE_METADATA[normalized as BuiltInRoleKey] : undefined;

  const displayLabel =
    label ||
    (meta
      ? short
        ? meta.shortLabel
        : meta.label
      : normalized === 'member'
        ? 'Member'
        : role);

  const colorClasses =
    variant === 'club'
      ? CLUB_ROLE_STYLES[normalized] || CLUB_ROLE_STYLES.member
      : variant === 'compact'
        ? COMPACT_ROLE_STYLES[normalized] || COMPACT_ROLE_STYLES.student
        : meta?.badgeColor ||
          'bg-surface-container text-on-surface border border-outline-variant/60';

  const resolvedIcon = icon !== undefined ? icon : variant === 'club' ? getDefaultClubIcon(normalized) : null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide',
        colorClasses,
        className
      )}
    >
      {resolvedIcon}
      <span>{displayLabel}</span>
    </span>
  );
}
