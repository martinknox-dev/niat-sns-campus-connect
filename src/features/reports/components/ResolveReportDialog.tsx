'use client';

import React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { CampusReport } from '@/types';

export interface ResolveReportDialogProps {
  resolvingReport: CampusReport | null;
  resolutionNotes: string;
  onResolutionNotesChange: (value: string) => void;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ResolveReportDialog({
  resolvingReport,
  resolutionNotes,
  onResolutionNotesChange,
  isSubmitting,
  onClose,
  onSubmit,
}: ResolveReportDialogProps) {
  return (
    <Dialog
      open={Boolean(resolvingReport)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-xl w-[95vw] bg-surface-container-lowest border border-outline-variant/60 shadow-2xl rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader className="space-y-1.5 text-left">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <DialogTitle className="font-sans text-base font-semibold text-primary">
              Mark Report as Resolved
            </DialogTitle>
          </div>
          <DialogDescription className="font-sans text-xs text-on-surface-variant">
            Provide resolution notes to record how this student concern was addressed.
          </DialogDescription>
        </DialogHeader>

        {resolvingReport && (
          <div className="p-3 rounded-xl bg-surface-container text-xs space-y-1">
            <p className="font-semibold text-primary">{resolvingReport.targetTitle}</p>
            <p className="text-on-surface-variant font-mono">
              Reported by {resolvingReport.reporterName} • {resolvingReport.reason}
            </p>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <Label
              htmlFor="report-resolution-notes"
              className="font-sans text-xs font-semibold text-on-surface"
            >
              Resolution Action / Notes (Optional)
            </Label>
            <Textarea
              id="report-resolution-notes"
              rows={3}
              value={resolutionNotes}
              onChange={(e) => onResolutionNotesChange(e.target.value)}
              placeholder="E.g., Corrected the broken link, updated the venue timing, verified registration quota..."
              className="rounded-xl text-xs resize-none"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-surface-container">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs flex items-center gap-1.5"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Confirm Resolution</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
