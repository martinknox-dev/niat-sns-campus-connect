'use client';

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Sparkles, ExternalLink, Copy } from 'lucide-react';
import type { StudentProfile } from '@/types';
import type { ProfileFieldMeta } from '@/lib/formPrefill';
import {
  MissingProfileFieldsEditor,
  QuickCopyPocketGrid,
  SpreadsheetTsvUtility,
} from '@/components/profile/ProfileUtilities';

interface MissingFieldsModalProps {
  isOpen: boolean;
  formTitle: string;
  student: StudentProfile;
  missingFields: ProfileFieldMeta[];
  onClose: () => void;
  onSavedAndProceed: (updatedStudent: StudentProfile) => void;
}

export function MissingProfileFieldsModal({
  isOpen,
  formTitle,
  student,
  missingFields,
  onClose,
  onSavedAndProceed,
}: MissingFieldsModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            <span>Complete {missingFields.length} Quick Profile Field{missingFields.length > 1 ? 's' : ''}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            <strong>{formTitle}</strong> auto-prefills these details. Save them once to your Student Profile and we&apos;ll open your prefilled form automatically.
          </DialogDescription>
        </DialogHeader>

        <MissingProfileFieldsEditor
          student={student}
          missingFields={missingFields}
          onCancel={onClose}
          onSaved={onSavedAndProceed}
          submitLabel="Save & Open Prefilled Form"
        />
      </DialogContent>
    </Dialog>
  );
}

interface QuickCopyPocketModalProps {
  isOpen: boolean;
  formTitle: string;
  targetUrl: string;
  student: StudentProfile;
  onClose: () => void;
}

export function QuickCopyPocketModal({
  isOpen,
  formTitle,
  targetUrl,
  student,
  onClose,
}: QuickCopyPocketModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-4xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold font-sans text-on-surface flex items-center gap-2">
            <Copy className="w-5 h-5 text-primary" />
            <span>1-Tap Quick-Copy Pocket</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            Opened <strong>{formTitle}</strong> in a new tab. Because external portals (NxtWave, Unstop, Microsoft Forms, Spreadsheets) ignore URL parameters, tap any detail below to paste quickly.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <QuickCopyPocketGrid student={student} />

          <div className="pt-3 border-t border-surface-container">
            <SpreadsheetTsvUtility student={student} compact />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-surface-container">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.open(targetUrl, '_blank', 'noopener,noreferrer')}
              className="rounded-xl text-xs gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Re-open Portal</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onClose}
              className="rounded-xl text-xs bg-primary text-on-primary"
            >
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
