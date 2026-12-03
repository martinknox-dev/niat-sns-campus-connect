'use client';

import React from 'react';
import { ArrowUpRight, Calendar, Crown, Settings2, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/user-avatar';
import type { ClassOverview } from '../types';

interface ClassCardProps {
  item: ClassOverview;
  canManageClassEntity: boolean;
  canAssignCR: boolean;
  onOpenRoster: (item: ClassOverview) => void;
  onOpenEdit: (item: ClassOverview) => void;
  onOpenManageCRs: (item: ClassOverview) => void;
  onOpenPromote: (item: ClassOverview) => void;
  onOpenDeleteClass: (item: ClassOverview) => void;
}

export function ClassCard({
  item,
  canManageClassEntity,
  canAssignCR,
  onOpenRoster,
  onOpenEdit,
  onOpenManageCRs,
  onOpenPromote,
  onOpenDeleteClass,
}: ClassCardProps) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-bold text-primary tracking-wider uppercase truncate">
            Class: {item.department}
          </span>
          <Badge
            variant="outline"
            className={`font-mono text-[11px] font-semibold shrink-0 ${
              item.status === 'active'
                ? 'border-emerald-500/30 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10'
                : 'border-slate-500/30 text-slate-600 dark:text-slate-400 bg-slate-500/10'
            }`}
          >
            {item.status === 'active' ? '● Active' : 'Graduated'}
          </Badge>
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-2xl font-bold font-sans text-on-surface tracking-tight">
              Year {item.current_year} • Section {item.section}
            </h3>
            <span className="font-mono text-xs font-semibold text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-md">
              Batch {item.batch_label}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
              <Calendar className="w-3.5 h-3.5" />
              Semester {item.current_semester}
            </span>
            <button
              type="button"
              onClick={() => onOpenRoster(item)}
              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface transition-all cursor-pointer border border-outline-variant/50 hover:border-primary/40 group shadow-2xs"
              title="Click to view enrolled students in this section"
            >
              <Users className="w-3.5 h-3.5 text-primary group-hover:scale-110 transition-transform" />
              <span>
                {item.student_count} Student{item.student_count === 1 ? '' : 's'}
              </span>
            </button>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-surface-container/60 border border-outline-variant/40">
          <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/80 block mb-1">
            Faculty Class Advisor
          </span>
          {item.advisor_name ? (
            <div className="flex items-center gap-2.5">
              <UserAvatar name={item.advisor_name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-on-surface truncate">{item.advisor_name}</p>
                <p className="text-[11px] text-on-surface-variant">Academic Incharge</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span className="italic">Not assigned yet</span>
              {canManageClassEntity && (
                <button
                  onClick={() => onOpenEdit(item)}
                  className="text-primary hover:underline font-medium text-xs"
                >
                  Assign
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/80">
            <div className="flex items-center gap-1.5">
              <span>Class Representatives</span>
              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-surface-container-high text-on-surface-variant font-medium">
                {item.class_reps?.length || 0}
              </span>
            </div>
            {canAssignCR && (
              <button
                onClick={() => onOpenManageCRs(item)}
                className="text-primary hover:underline lowercase font-medium text-xs normal-case"
              >
                + Add CR
              </button>
            )}
          </div>

          {item.class_reps && item.class_reps.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {item.class_reps.map((cr) => (
                <div
                  key={cr.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container text-xs text-on-surface border border-outline-variant/40"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span className="font-medium truncate max-w-[120px]">{cr.student_name}</span>
                  <span className="text-[10px] text-on-surface-variant font-mono bg-surface-container-high px-1 rounded">
                    {cr.role_title}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-on-surface-variant/70 italic">
              No Class Representatives assigned.
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 pt-3.5 border-t border-outline-variant/40 flex items-center justify-between gap-2">
        {canAssignCR ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenManageCRs(item)}
            className="rounded-xl text-xs h-8 px-3 border-outline-variant"
          >
            <Crown className="w-3.5 h-3.5 mr-1 text-amber-500" />
            CRs
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenRoster(item)}
            className="rounded-xl text-xs h-8 px-3 border-outline-variant"
          >
            <Users className="w-3.5 h-3.5 mr-1 text-primary" />
            Class Roster
          </Button>
        )}

        <div className="flex items-center gap-1.5">
          {canManageClassEntity && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenPromote(item)}
                className="h-8 px-2.5 text-xs text-primary hover:bg-primary/10 rounded-xl"
                title="Promote Semester / Year"
              >
                <ArrowUpRight className="w-4 h-4 mr-1" />
                Promote
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenEdit(item)}
                className="h-8 w-8 p-0 text-on-surface-variant hover:text-on-surface rounded-xl"
                title="Edit Class"
              >
                <Settings2 className="w-4 h-4" />
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenDeleteClass(item)}
                className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 rounded-xl"
                title="Delete Class"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
