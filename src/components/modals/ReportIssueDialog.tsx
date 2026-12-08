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
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FormErrorAlert } from '@/components/shared/FormErrorAlert';
import { TargetTypeBadge } from '@/components/shared/TargetTypeBadge';
import { ShieldAlert, Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { dispatchTargetedPushNotification } from '@/app/actions/notifications';
import { getErrorMessage } from '@/lib/utils';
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

      void dispatchTargetedPushNotification({
        category: 'reports',
        notifyStaff: true,
        title: `New Issue Report (${priority.toUpperCase()})`,
        body: `${targetTitle} • ${reason}`,
        url: '/reports',
        tag: `report-${data.id}`,
      });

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
    } catch (err: unknown) {
      console.error('Failed to submit report:', err);
      const msg = getErrorMessage(err, 'Failed to submit report. Please try again.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] bg-surface-container-lowest border border-outline-variant/60 shadow-2xl rounded-2xl p-6 sm:p-7 max-h-[90vh] overflow-y-auto">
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
                Flag inaccurate or inappropriate content for review.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Target Item Card Preview */}
        <div className="p-3.5 rounded-xl bg-surface-container/60 border border-outline-variant/40 space-y-1.5 my-1">
          <div className="flex items-center justify-between gap-2">
            <TargetTypeBadge
              targetType={targetType}
              className="rounded-full text-[11px] font-semibold normal-case tracking-normal px-2.5 py-0.5"
            />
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
              <Label
                htmlFor="report-issue-description"
                className="font-sans text-xs font-semibold text-on-surface"
              >
                Detailed Explanation / Note
              </Label>
              <span className="font-mono text-[10px] text-on-surface-variant">
                {description.length} chars
              </span>
            </div>
            <Textarea
              id="report-issue-description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What seems incorrect or problematic? E.g., The registration link leads to an 404 page, or the venue timing conflicts with lab schedules..."
              className="w-full px-3 py-2.5 rounded-xl bg-surface border-outline-variant/60 text-xs font-sans text-on-surface placeholder:text-on-surface-variant/60 resize-none"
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
                  onClick={() => setPriority(p.key as 'low' | 'medium' | 'high')}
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

          <FormErrorAlert
            message={errorMsg}
            onDismiss={() => setErrorMsg(null)}
          />

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-surface-container">
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs font-semibold text-on-surface-variant"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !description.trim()}
              className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-2 shadow-xs"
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
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
