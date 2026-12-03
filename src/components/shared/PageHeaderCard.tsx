'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface PageHeaderCardProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  variant?: 'card' | 'inline';
  className?: string;
}

export function PageHeaderCard({
  icon,
  title,
  description,
  actions,
  variant = 'card',
  className,
}: PageHeaderCardProps) {
  if (variant === 'inline') {
    return (
      <div
        className={cn(
          'flex flex-col sm:flex-row sm:items-center justify-between gap-4',
          className
        )}
      >
        <div className="space-y-1">
          <h1 className="font-sans text-headline-xl font-semibold text-primary tracking-tight flex items-center gap-2.5">
            {icon}
            <span>{title}</span>
          </h1>
          {description && (
            <p className="font-sans text-body-md text-on-surface-variant">{description}</p>
          )}
        </div>
        {actions && (
          <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
            {actions}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4',
        className
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        {icon && (
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h2 className="text-xl font-bold font-sans text-on-surface truncate">{title}</h2>
          {description && (
            <p className="text-sm text-on-surface-variant font-sans">{description}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
