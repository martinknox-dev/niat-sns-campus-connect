'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'bg-surface-container-lowest rounded-2xl border border-surface-container p-10 sm:p-12 text-center text-on-surface-variant space-y-2',
        className
      )}
    >
      {icon && <div className="flex justify-center text-outline mb-2">{icon}</div>}
      <p className="text-sm font-semibold text-on-surface">{title}</p>
      {description && <p className="text-xs text-on-surface-variant max-w-md mx-auto">{description}</p>}
      {action && <div className="pt-2 flex justify-center">{action}</div>}
    </div>
  );
}
