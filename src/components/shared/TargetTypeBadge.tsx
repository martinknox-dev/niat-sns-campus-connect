'use client';

import React from 'react';
import {
  Archive,
  Briefcase,
  Calendar,
  FileCheck2,
  Flag,
  Layers,
  LifeBuoy,
  Lightbulb,
  MessageSquare,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TargetTypeMeta {
  icon: React.ReactNode;
  label: string;
  style: string;
  href: string;
  actionLabel: string;
}

export function getTargetTypeMeta(
  targetType: string,
  targetId: string,
  messagePostMap?: Record<string, string>
): TargetTypeMeta {
  switch (targetType) {
    case 'notice':
      return {
        icon: <Layers className="w-3.5 h-3.5 text-primary" />,
        label: 'Notice / Circular',
        style: 'bg-primary/10 text-primary border-primary/20',
        href: `/#notice-${targetId}`,
        actionLabel: 'Inspect Circular',
      };
    case 'form':
      return {
        icon: <FileCheck2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />,
        label: 'Compliance Form',
        style:
          'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
        href: `/forms#form-${targetId}`,
        actionLabel: 'Inspect Form',
      };
    case 'event':
      return {
        icon: <Calendar className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />,
        label: 'Campus Event',
        style:
          'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
        href: `/events#event-${targetId}`,
        actionLabel: 'Inspect Event',
      };
    case 'team_post_message':
    case 'team_message': {
      const postId = messagePostMap?.[targetId];
      return {
        icon: <MessageSquare className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
        label: 'Squad Message',
        style:
          'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
        href: postId ? `/teams#discussion-${postId}&msg=${targetId}` : `/teams#msg-${targetId}`,
        actionLabel: 'Inspect Message',
      };
    }
    case 'team_finder_post':
      return {
        icon: <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />,
        label: 'Squad Listing',
        style:
          'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
        href: `/teams#discussion-${targetId}`,
        actionLabel: 'Inspect Squad',
      };
    case 'opportunity':
      return {
        icon: <Briefcase className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
        label: 'Opportunity',
        style:
          'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        href: `/opportunities#opportunity-${targetId}`,
        actionLabel: 'Inspect Opportunity',
      };
    case 'vault':
    case 'showcase':
      return {
        icon: <Archive className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />,
        label: targetType === 'vault' ? 'Vault Resource' : 'Showcase Project',
        style:
          'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
        href: `/vault#item-${targetId}`,
        actionLabel: 'Inspect Resource',
      };
    case 'support_ticket':
      return {
        icon: <LifeBuoy className="w-3.5 h-3.5 text-primary" />,
        label: 'Contact Support',
        style: 'bg-primary/10 text-primary border-primary/25',
        href: '',
        actionLabel: '',
      };
    case 'suggestion_box':
      return {
        icon: <Lightbulb className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
        label: 'Suggestion Box',
        style:
          'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
        href: '',
        actionLabel: '',
      };
    default:
      return {
        icon: <Flag className="w-3.5 h-3.5 text-on-surface-variant" />,
        label: targetType,
        style: 'bg-surface-container text-on-surface-variant border-outline-variant',
        href: '/',
        actionLabel: 'View Campus',
      };
  }
}

export interface TargetTypeBadgeProps {
  targetType: string;
  targetId?: string;
  messagePostMap?: Record<string, string>;
  className?: string;
}

export function TargetTypeBadge({
  targetType,
  targetId = '',
  messagePostMap,
  className,
}: TargetTypeBadgeProps) {
  const meta = getTargetTypeMeta(targetType, targetId, messagePostMap);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border',
        meta.style,
        className
      )}
    >
      {meta.icon}
      <span>{meta.label}</span>
    </span>
  );
}
