'use client';

import React, { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Check, Copy, FileSpreadsheet, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import {
  PROFILE_PREFILL_FIELDS,
  generateTsvFromHeaderRow,
  getProfileFieldValue,
  getStudentPropForKey,
  normalizeSectionDbValue,
  type ProfileFieldKey,
  type ProfileFieldMeta,
} from '@/lib/formPrefill';
import type { StudentProfile } from '@/types';
import type { ProfileUpdate } from '@/types/database.types';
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

  const { columns, tsvLine } = useMemo(
    () => generateTsvFromHeaderRow(headerInput, student),
    [headerInput, student]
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
  const [copiedKey, setCopiedKey] = useState<ProfileFieldKey | null>(null);

  const populatedFields = useMemo(
    () =>
      PROFILE_PREFILL_FIELDS.map((meta) => ({
        meta,
        value: getProfileFieldValue(student, meta.key),
      })).filter((entry) => entry.value.length > 0),
    [student]
  );

  const handleCopy = async (key: ProfileFieldKey, label: string, value: string) => {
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

interface MissingProfileFieldsEditorProps {
  student: StudentProfile;
  missingFields: ProfileFieldMeta[];
  onSaved: (updatedStudent: StudentProfile) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

/**
 * Compact inline editor used inside Register Now prompt when a template URL requires missing fields.
 */
export function MissingProfileFieldsEditor({
  student,
  missingFields,
  onSaved,
  onCancel,
  submitLabel = 'Save & Continue to Form',
}: MissingProfileFieldsEditorProps) {
  const { refreshProfile } = useAuth();
  const [supabase] = useState(() => createClient());
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const f of missingFields) {
      init[f.key] = getProfileFieldValue(student, f.key);
    }
    return init;
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student.id) {
      toast.error('Please sign in again to save profile details.');
      return;
    }

    for (const field of missingFields) {
      if (!values[field.key]?.trim()) {
        toast.error(`Please fill in ${field.label}.`);
        return;
      }
    }

    setSaving(true);
    try {
      const dbUpdates: ProfileUpdate = {};
      const nextStudent: StudentProfile = { ...student };

      for (const field of missingFields) {
        const rawVal = values[field.key].trim();
        if (field.key === 'section') {
          const norm = normalizeSectionDbValue(rawVal);
          dbUpdates.section = norm;
          if (norm) nextStudent.section = norm;
        } else {
          (dbUpdates as Record<string, string>)[field.key] = rawVal;
          const prop = getStudentPropForKey(field.key);
          (nextStudent as unknown as Record<string, string>)[prop as string] = rawVal;
        }
      }

      const { error } = await supabase
        .from('profiles')
        .update(dbUpdates)
        .eq('id', student.id);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'profile.update',
        category: 'account',
        description: `Completed ${missingFields.length} missing autofill profile fields before form registration`,
      });

      await refreshProfile();
      toast.success('Saved to your Student Profile!');
      onSaved(nextStudent);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save missing fields.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
        {missingFields.map((field) => (
          <div key={field.key} className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              {field.label} <span className="text-rose-500">*</span>
            </Label>
            {field.options && field.options.length > 0 ? (
              <Select
                value={values[field.key] || ''}
                onValueChange={(val) =>
                  setValues((prev) => ({ ...prev, [field.key]: val }))
                }
              >
                <SelectTrigger className="rounded-xl border-outline-variant text-xs">
                  <SelectValue placeholder={`Select ${field.label}`} />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {field.options.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : field.inputType === 'textarea' ? (
              <Textarea
                value={values[field.key] || ''}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
                placeholder={field.placeholder}
                rows={2}
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            ) : (
              <Input
                type={
                  field.inputType === 'date'
                    ? 'date'
                    : field.inputType === 'email'
                      ? 'email'
                      : field.inputType === 'url'
                        ? 'url'
                        : 'text'
                }
                value={values[field.key] || ''}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
                placeholder={field.placeholder}
                className="rounded-xl border-outline-variant text-xs"
                required
              />
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-container">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={saving}
            className="rounded-xl text-xs"
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          disabled={saving}
          className="rounded-xl text-xs bg-primary text-on-primary gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : submitLabel}</span>
        </Button>
      </div>
    </form>
  );
}
