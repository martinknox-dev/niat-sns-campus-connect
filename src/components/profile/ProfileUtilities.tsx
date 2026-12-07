'use client';

import React, { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Check, Copy, FileSpreadsheet } from 'lucide-react';
import {
  PROFILE_PREFILL_FIELDS,
  generateTsvFromHeaderRow,
  getProfileFieldValue,
} from '@/lib/formPrefill';
import { useAutofillSchema } from '@/features/profile-autofill/hooks/useAutofillSchema';
import type { StudentProfile } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const PRESET_SHEET_HEADERS = [
  {
    label: 'Name | Branch | Mobile | Email | DOB | Gender',
    value: "Full Name | Branch | Student's Mobile Number | E-Mail | D-O-B | Gender",
  },
  {
    label: 'Father | Mother | Community | Caste | Aadhar',
    value: "Father's Name | Mother's Name | Name of the community | Name of the Caste | Aadhar Number",
  },
  {
    label: 'Address | State | District | Taluk | Pin Code',
    value: 'Communication Address | State | District | Taluk | Pin Code',
  },
];

interface SpreadsheetTsvUtilityProps {
  student: StudentProfile;
  compact?: boolean;
}

/**
 * Reusable Spreadsheet (TSV) Row Generator used on Forms & Compliance page modals.
 */
export function SpreadsheetTsvUtility({ student, compact = false }: SpreadsheetTsvUtilityProps) {
  const [headerInput, setHeaderInput] = useState(
    "Full Name | Branch | Student's Mobile Number | E-Mail | D-O-B | Gender"
  );
  const [copied, setCopied] = useState(false);
  const { allFields: dynamicSchemaFields } = useAutofillSchema();

  const { columns, tsvLine } = useMemo(
    () => generateTsvFromHeaderRow(headerInput, student, dynamicSchemaFields),
    [headerInput, student, dynamicSchemaFields]
  );

  const handleCopyTsv = async () => {
    if (!tsvLine) {
      toast.error('Paste at least one header column first.');
      return;
    }
    try {
      await navigator.clipboard.writeText(tsvLine);
      setCopied(true);
      toast.success('TSV row copied! Press Ctrl+V in Google Sheets to fill all columns.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Clipboard access denied. Copy manually from the preview box.');
    }
  };

  return (
    <div
      className={cn(
        'space-y-3',
        !compact &&
          'p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xs'
      )}
    >
      <div className="space-y-0.5">
        <h3 className="font-sans text-sm font-semibold text-on-surface flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Copy Row for Spreadsheet (TSV)</span>
        </h3>
        <p className="text-xs text-on-surface-variant">
          Paste a faculty spreadsheet&apos;s header row (tab, pipe, or comma separated) and paste the result directly into Google Sheets with Ctrl+V.
        </p>
      </div>

      {/* Quick preset header chips */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_SHEET_HEADERS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => setHeaderInput(preset.value)}
            className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface-variant transition-colors"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs font-medium text-on-surface">Spreadsheet Header Row</Label>
        <Textarea
          value={headerInput}
          onChange={(e) => setHeaderInput(e.target.value)}
          placeholder="Paste tab, pipe, or comma separated column headers..."
          rows={2}
          className="rounded-xl text-xs font-mono border-outline-variant"
        />
      </div>

      {columns.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {columns.map((col, idx) => (
              <Badge
                key={`${col.header}-${idx}`}
                variant="outline"
                className={cn(
                  'text-[11px] font-mono gap-1.5 py-0.5 px-2 rounded-lg',
                  col.mappedKey
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                )}
              >
                <span>{col.header}</span>
                <span className="opacity-60">→</span>
                <span className="font-semibold">
                  {col.value || (col.mappedKey ? '(empty)' : 'unmatched')}
                </span>
              </Badge>
            ))}
          </div>

          <div className="p-2.5 rounded-xl bg-surface-container/60 border border-outline-variant/40 flex items-center justify-between gap-2">
            <code className="text-[11px] font-mono text-on-surface truncate">
              {tsvLine.replace(/\t/g, '  ⇥  ')}
            </code>
            <Button
              type="button"
              size="sm"
              onClick={handleCopyTsv}
              className="rounded-xl text-xs shrink-0 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied TSV!' : 'Copy TSV'}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

interface QuickCopyPocketGridProps {
  student: StudentProfile;
}

/**
 * 1-Tap Quick-Copy Pocket buttons for External Portals on Forms & Compliance page.
 */
export function QuickCopyPocketGrid({ student }: QuickCopyPocketGridProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const { allFields: dynamicSchemaFields } = useAutofillSchema();

  const populatedFields = useMemo(() => {
    const seen = new Set<string>();
    const combined: Array<{ key: string; shortLabel: string }> = [];
    for (const df of dynamicSchemaFields) {
      if (!seen.has(df.key)) {
        seen.add(df.key);
        combined.push({ key: df.key, shortLabel: df.label });
      }
    }
    for (const pf of PROFILE_PREFILL_FIELDS) {
      if (!seen.has(pf.key)) {
        seen.add(pf.key);
        combined.push({ key: pf.key, shortLabel: pf.shortLabel });
      }
    }
    return combined
      .map((meta) => ({
        meta,
        value: getProfileFieldValue(student, meta.key),
      }))
      .filter((entry) => entry.value.length > 0);
  }, [dynamicSchemaFields, student]);

  const handleCopy = async (key: string, label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`Copied ${label}`);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      toast.error('Clipboard permission denied.');
    }
  };

  if (populatedFields.length === 0) {
    return (
      <div className="p-4 rounded-xl bg-surface-container/50 border border-dashed border-outline-variant text-xs text-on-surface-variant text-center">
        Fill out your Student Profile fields to unlock 1-Tap Quick Copy buttons.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {populatedFields.map(({ meta, value }) => {
        const isCopied = copiedKey === meta.key;
        return (
          <button
            key={meta.key}
            type="button"
            onClick={() => handleCopy(meta.key, meta.shortLabel, value)}
            className={cn(
              'group text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 active:scale-[0.98]',
              isCopied
                ? 'bg-emerald-500/10 border-emerald-500/40'
                : 'bg-surface-container-low hover:bg-surface-container border-outline-variant/50'
            )}
          >
            <div className="min-w-0">
              <span className="block text-[10px] font-mono uppercase tracking-wider text-on-surface-variant">
                {meta.shortLabel}
              </span>
              <span className="block text-xs font-medium text-on-surface truncate">{value}</span>
            </div>
            <span className="p-1.5 rounded-lg bg-surface-container-high/80 text-secondary shrink-0">
              {isCopied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
