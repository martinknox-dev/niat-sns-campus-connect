'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  ShieldAlert,
  FileText,
  Calendar,
  Layers,
  FileCheck2,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Camera,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { toast } from 'sonner';

export interface ReportIssueDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: 'notice' | 'form' | 'event' | string;
  targetId: string;
  targetTitle: string;
  targetIssuer?: string;
  onSubmitSuccess?: (message: string) => void;
}

const REPORT_REASONS = [
  'Inaccurate or Misleading Information',
  'Broken Links, Form, or Deadlines',
  'Inappropriate or Offensive Content',
  'Technical Bug or System Malfunction',
  'Duplicate or Spam Post',
  'Other Campus Concern',
];

export function ReportIssueDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  targetTitle,
  targetIssuer,
  onSubmitSuccess,
}: ReportIssueDialogProps) {
  const { user } = useAuth();
  const [supabase] = useState(() => createClient());

  const [reason, setReason] = useState<string>(REPORT_REASONS[0]);
  const [description, setDescription] = useState<string>('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const getTargetBadge = () => {
    switch (targetType) {
      case 'notice':
        return {
          icon: <Layers className="w-3.5 h-3.5 text-primary" />,
          label: 'Notice / Circular',
          bgColor: 'bg-primary/10 text-primary border-primary/20',
        };
      case 'form':
        return {
          icon: <FileCheck2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />,
          label: 'Compliance Form',
          bgColor: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
        };
      case 'event':
        return {
          icon: <Calendar className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />,
          label: 'Campus Event',
          bgColor: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
        };
      case 'media':
        return {
          icon: <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
          label: 'Campus Media',
          bgColor: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        };
      default:
        return {
          icon: <FileText className="w-3.5 h-3.5 text-secondary" />,
          label: 'Campus Item',
          bgColor: 'bg-surface-container text-secondary',
        };
    }
  };

  const badge = getTargetBadge();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setErrorMsg('Please draft a brief description of the issue.');
      return;
    }
    if (description.trim().length < 8) {
      setErrorMsg('Please provide a little more detail (at least 8 characters).');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const reporterId = user?.id || null;
      const reporterName = user?.full_name || 'Campus Student';
      const reporterEmail = user?.email || null;
      const reporterRollNo = user?.roll_no || null;
      const reporterSection = user?.section || null;

      const { data, error: insertError } = await supabase
        .from('campus_reports')
        .insert({
          reporter_id: reporterId,
          reporter_name: reporterName,
          reporter_email: reporterEmail,
          reporter_roll_no: reporterRollNo,
          reporter_section: reporterSection,
          target_type: targetType,
          target_id: targetId,
          target_title: targetTitle,
          target_issuer: targetIssuer || null,
          reason,
          description: description.trim(),
          priority,
          status: 'pending',
        })
        .select()
        .single();

      if (insertError) {
        throw new Error(insertError.message || 'Failed to submit report');
      }

      await logClientAction(supabase, {
        actionType: 'report.create',
        category: 'compliance',
        description: `Student filed report on ${targetType}: "${targetTitle}" for "${reason}"`,
        metadata: {
          report_id: data.id,
          target_type: targetType,
          target_id: targetId,
          target_title: targetTitle,
          reason,
        },
      });

      // Reset fields
      setDescription('');
      setReason(REPORT_REASONS[0]);
      setPriority('medium');
      onOpenChange(false);

      toast.success('Report submitted. Campus authorities have been notified.');

      if (onSubmitSuccess) {
        onSubmitSuccess(`Report submitted. Campus authorities have been notified.`);
      }
    } catch (err: any) {
      console.error('Failed to submit report:', err);
      const msg = err.message || 'Failed to submit report. Please try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg w-full bg-surface-container-lowest border border-outline-variant/60 shadow-2xl rounded-2xl p-6 sm:p-7">
        <DialogHeader className="space-y-1.5 text-left">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="font-sans text-lg font-semibold text-primary">
                Report Campus Content
              </DialogTitle>
              <DialogDescription className="font-sans text-xs text-on-surface-variant">
                Notify campus council, faculty, and administrators of issues or inaccuracies.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Target Item Card Preview */}
        <div className="p-3.5 rounded-xl bg-surface-container/60 border border-outline-variant/40 space-y-1.5 my-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full border flex items-center gap-1.5 ${badge.bgColor}`}
            >
              {badge.icon}
              <span>{badge.label}</span>
            </span>
            {targetIssuer && (
              <span className="font-mono text-[11px] text-on-surface-variant truncate">
                by {targetIssuer}
              </span>
            )}
          </div>
          <p className="font-sans text-sm font-semibold text-primary line-clamp-2">
            {targetTitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Reason Selection */}
          <div className="space-y-1.5">
            <label className="font-sans text-xs font-semibold text-on-surface">
              Issue Category / Reason
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {REPORT_REASONS.map((r) => {
                const isSelected = reason === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`px-3 py-2 text-left rounded-lg text-xs font-sans font-medium transition-all border ${
                      isSelected
                        ? 'bg-primary/10 border-primary text-primary font-semibold shadow-xs'
                        : 'bg-surface-container hover:bg-surface-container-high border-transparent text-on-surface-variant'
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Description Textarea */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-sans text-xs font-semibold text-on-surface">
                Detailed Explanation / Note
              </label>
              <span className="font-mono text-[10px] text-on-surface-variant">
                {description.length} chars
              </span>
            </div>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What seems incorrect or problematic? E.g., The registration link leads to an 404 page, or the venue timing conflicts with lab schedules..."
              className="w-full px-3 py-2.5 rounded-xl bg-surface border border-outline-variant/60 focus:border-primary focus:ring-1 focus:ring-primary text-xs font-sans text-on-surface placeholder:text-on-surface-variant/60 resize-none transition-colors"
            />
          </div>

          {/* Priority Level */}
          <div className="space-y-1.5">
            <label className="font-sans text-xs font-semibold text-on-surface">
              Urgency / Severity
            </label>
            <div className="flex items-center gap-2">
              {[
                { key: 'low', label: 'Low', color: 'text-emerald-600 bg-emerald-500/10' },
                { key: 'medium', label: 'Medium', color: 'text-amber-600 bg-amber-500/10' },
                { key: 'high', label: 'High / Critical', color: 'text-rose-600 bg-rose-500/10' },
              ].map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPriority(p.key as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium font-sans border transition-all flex items-center gap-1.5 ${
                    priority === p.key
                      ? `border-primary bg-primary/10 text-primary font-semibold`
                      : 'border-transparent bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      p.key === 'low'
                        ? 'bg-emerald-500'
                        : p.key === 'medium'
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                  />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 flex items-center gap-2 text-rose-700 dark:text-rose-300 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-surface-container">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold font-sans text-on-surface-variant hover:bg-surface-container transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !description.trim()}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold font-sans flex items-center gap-2 shadow-xs transition-all active:scale-95"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Submitting Report...</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Submit Report</span>
                </>
              )}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
