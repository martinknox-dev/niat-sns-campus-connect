'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface SidebarNavItemProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
  onMouseEnter?: () => void;
  badge?: React.ReactNode;
  badgeClassName?: string;
}

export function SidebarNavItem({
  icon,
  label,
  active,
  onClick,
  onMouseEnter,
  badge,
  badgeClassName,
}: SidebarNavItemProps) {
  return (
    <button
      type="button"
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      className={cn(
        'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-sans text-sm transition-colors duration-150',
        active
          ? 'bg-primary text-on-primary font-semibold shadow-xs'
          : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
      )}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
        {icon}
        <span className="font-sans text-sm truncate font-medium">{label}</span>
      </div>
      {badge !== undefined && badge !== null && (
        <span
          className={cn(
            'font-mono text-xs px-2.5 py-0.5 rounded-full font-semibold shrink-0 whitespace-nowrap transition-colors',
            active
              ? 'bg-white text-primary'
              : badgeClassName || 'bg-primary/10 text-primary border border-primary/20'
          )}
        >
          {badge}
        </span>
      )}
    </button>
  );
}
