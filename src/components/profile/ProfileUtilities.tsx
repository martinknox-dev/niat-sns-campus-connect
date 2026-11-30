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
import {
  Check,
  Copy,
  FileSpreadsheet,
  Sparkles,
  UserCheck,
  X,
  Plus,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import {
  PROFILE_PREFILL_FIELDS,
  generateTsvFromHeaderRow,
  getProfileFieldValue,
  normalizeSectionDbValue,
  type ProfileFieldKey,
} from '@/lib/formPrefill';
import type { StudentProfile } from '@/types';
import type { ProfileUpdate } from '@/types/database.types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const PRESET_SHEET_HEADERS = [
  {
    label: 'Roll | Name | Section | DOB | Email',
    value: 'Roll No | Name | Section | DOB | Email',
  },
  {
    label: 'Reg No | Name | Dept | Batch | Phone',
    value: 'Register No | Full Name | Department | Batch | Phone',
  },
  {
    label: 'Name | Roll No | GitHub | LinkedIn',
    value: 'Name | Roll No | GitHub | LinkedIn',
  },
];

interface SpreadsheetTsvUtilityProps {
  student: StudentProfile;
  compact?: boolean;
}

/**
 * Reusable Spreadsheet (TSV) Row Generator shared across Profile page and Form Pocket dialog.
 */
export function SpreadsheetTsvUtility({ student, compact = false }: SpreadsheetTsvUtilityProps) {
  const [headerInput, setHeaderInput] = useState('Roll No | Name | Section | DOB | Email');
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
    <div className={cn('space-y-3', !compact && 'p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xs')}>
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="font-sans text-sm font-semibold text-on-surface flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Copy Row for Spreadsheet (TSV)</span>
          </h3>
          <p className="text-xs text-on-surface-variant">
            Paste a faculty spreadsheet&apos;s header row (tab, pipe, or comma separated) and paste the result directly into Google Sheets with Ctrl+V.
          </p>
        </div>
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
        <Label className="text-xs font-medium text-on-surface">
          Spreadsheet Header Row
        </Label>
        <Textarea
          value={headerInput}
          onChange={(e) => setHeaderInput(e.target.value)}
          placeholder="e.g. Roll No | Name | Section | DOB | Email"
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
 * 1-Tap Quick-Copy Pocket buttons shared by Student Profile page and External Form Pocket Modal.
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
        Fill out your profile fields to unlock 1-Tap Quick Copy buttons.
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
              <span className="block text-xs font-medium text-on-surface truncate">
                {value}
              </span>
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
  missingFields: { key: ProfileFieldKey; label: string; placeholder: string; inputType: string; options?: string[] }[];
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
        switch (field.key) {
          case 'full_name':
            dbUpdates.full_name = rawVal;
            nextStudent.fullName = rawVal;
            break;
          case 'roll_no':
            dbUpdates.roll_no = rawVal;
            nextStudent.rollNo = rawVal;
            break;
          case 'register_no':
            dbUpdates.register_no = rawVal;
            nextStudent.registerNo = rawVal;
            break;
          case 'section': {
            const norm = normalizeSectionDbValue(rawVal);
            dbUpdates.section = norm;
            if (norm) nextStudent.section = norm;
            break;
          }
          case 'email':
            dbUpdates.email = rawVal;
            nextStudent.email = rawVal;
            break;
          case 'personal_email':
            dbUpdates.personal_email = rawVal;
            nextStudent.personalEmail = rawVal;
            break;
          case 'phone':
            dbUpdates.phone = rawVal;
            nextStudent.phone = rawVal;
            break;
          case 'dob':
            dbUpdates.dob = rawVal;
            nextStudent.dob = rawVal;
            break;
          case 'gender':
            dbUpdates.gender = rawVal;
            nextStudent.gender = rawVal;
            break;
          case 'department':
            dbUpdates.department = rawVal;
            nextStudent.department = rawVal;
            break;
          case 'batch_year':
            dbUpdates.batch_year = rawVal;
            nextStudent.batchYear = rawVal;
            break;
          case 'college_name':
            dbUpdates.college_name = rawVal;
            nextStudent.collegeName = rawVal;
            break;
          case 'github_url':
            dbUpdates.github_url = rawVal;
            nextStudent.githubUrl = rawVal;
            break;
          case 'linkedin_url':
            dbUpdates.linkedin_url = rawVal;
            nextStudent.linkedinUrl = rawVal;
            break;
          case 'portfolio_url':
            dbUpdates.portfolio_url = rawVal;
            nextStudent.portfolioUrl = rawVal;
            break;
          case 'skills': {
            const list = rawVal
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
            dbUpdates.skills = list;
            nextStudent.skills = list;
            break;
          }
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
            ) : (
              <Input
                type={field.inputType === 'date' ? 'date' : field.inputType === 'email' ? 'email' : field.inputType === 'url' ? 'url' : 'text'}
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

/**
 * Helper hook-friendly tag chip input for technical skills.
 */
export function SkillsTagEditor({
  skills,
  onChange,
}: {
  skills: string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const SUGGESTED = ['React', 'Next.js', 'TypeScript', 'Python', 'Tailwind CSS', 'Supabase', 'Node.js', 'AI / ML', 'UI / UX'];

  const addSkill = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setDraft('');
      return;
    }
    if (skills.length >= 30) {
      toast.error('Maximum 30 skills supported.');
      return;
    }
    onChange([...skills, clean]);
    setDraft('');
  };

  return (
    <div className="space-y-2.5">
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addSkill(draft);
            }
          }}
          placeholder="Add skill (e.g. Next.js, Python) and press Enter"
          className="rounded-xl border-outline-variant text-xs"
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => addSkill(draft)}
          className="rounded-xl text-xs shrink-0 gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add</span>
        </Button>
      </div>

      {skills.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {skills.map((skill) => (
            <Badge
              key={skill}
              variant="secondary"
              className="rounded-full pl-3 pr-1.5 py-1 text-xs font-medium gap-1 bg-primary/10 text-primary border border-primary/20"
            >
              <span>{skill}</span>
              <button
                type="button"
                onClick={() => onChange(skills.filter((s) => s !== skill))}
                className="p-0.5 rounded-full hover:bg-primary/20 transition-colors"
                aria-label={`Remove ${skill}`}
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-on-surface-variant mr-1">Quick add:</span>
        {SUGGESTED.filter((s) => !skills.some((k) => k.toLowerCase() === s.toLowerCase()))
          .slice(0, 6)
          .map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => addSkill(preset)}
              className="text-[11px] px-2 py-0.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface-variant transition-colors"
            >
              + {preset}
            </button>
          ))}
      </div>
    </div>
  );
}
