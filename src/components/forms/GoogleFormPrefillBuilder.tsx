'use client';

import React, { useState, useMemo } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileCode2,
  ArrowRight,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { FormErrorAlert } from '@/components/shared/FormErrorAlert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  PROFILE_PREFILL_FIELDS,
  buildTemplatedPrefillUrl,
  getProfileFieldValue,
  parseGoogleFormInput,
  type ParsedGoogleFormField,
  type ProfileFieldKey,
} from '@/lib/formPrefill';
import { useAutofillSchema } from '@/features/profile-autofill/hooks/useAutofillSchema';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { StudentProfile } from '@/types';

interface GoogleFormPrefillBuilderProps {
  currentUrl: string;
  student?: Partial<StudentProfile> | null;
  onApplyUrl: (templatedUrl: string) => void;
  onSuggestTitle?: (title: string) => void;
  defaultOpen?: boolean;
}

const CUSTOM_OPTION_SENTINEL = '__custom_default__';

export function GoogleFormPrefillBuilder({
  currentUrl,
  student,
  onApplyUrl,
  onSuggestTitle,
  defaultOpen = false,
}: GoogleFormPrefillBuilderProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [rawSource, setRawSource] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [baseUrl, setBaseUrl] = useState<string>('');
  const [extractedTitle, setExtractedTitle] = useState<string>('');
  const [fields, setFields] = useState<ParsedGoogleFormField[]>([]);
  const [customModeIndexes, setCustomModeIndexes] = useState<Set<number>>(() => new Set());
  const [isExtracting, setIsExtracting] = useState(false);
  const { allFields: dynamicSchemaFields } = useAutofillSchema();

  const availableProfileFields = useMemo(() => {
    const seen = new Set<string>();
    const combined: Array<{ key: string; label: string }> = [];

    for (const df of dynamicSchemaFields) {
      if (!seen.has(df.key)) {
        seen.add(df.key);
        combined.push({ key: df.key, label: df.label });
      }
    }
    for (const pf of PROFILE_PREFILL_FIELDS) {
      if (!seen.has(pf.key)) {
        seen.add(pf.key);
        combined.push({ key: pf.key, label: pf.label });
      }
    }
    return combined;
  }, [dynamicSchemaFields]);

  const profileOptionLabels = useMemo(() => {
    const map = new Map<string, string>();
    availableProfileFields.forEach((pf) => {
      const rawVal = student ? getProfileFieldValue(student, pf.key) : '';
      if (rawVal) {
        const preview = rawVal.length > 26 ? `${rawVal.slice(0, 24)}…` : rawVal;
        map.set(pf.key, `${pf.label} (${preview})`);
      } else {
        map.set(pf.key, pf.label);
      }
    });
    return map;
  }, [availableProfileFields, student]);

  const applyUpdatedFields = (updated: ParsedGoogleFormField[], overrideBase?: string) => {
    setFields(updated);
    const rebuiltUrl = buildTemplatedPrefillUrl(overrideBase || baseUrl || currentUrl, updated);
    onApplyUrl(rebuiltUrl);
  };

  const handleExtract = () => {
    if (isExtracting) return;
    setParseError(null);
    setIsExtracting(true);

    // Yield one frame so React renders the loading indicator before parsing large HTML payloads
    setTimeout(() => {
      try {
        const result = parseGoogleFormInput(rawSource, currentUrl);
        if (!result.ok) {
          setParseError(result.error);
          return;
        }

        const { data } = result;
        setBaseUrl(data.baseUrl);
        setExtractedTitle(data.title);
        setCustomModeIndexes(new Set());
        applyUpdatedFields(data.fields, data.baseUrl);

        if (onSuggestTitle && data.title && data.title !== 'Google Form') {
          onSuggestTitle(data.title);
        }

        const mappedCount = data.fields.filter((f) => f.mappedKey !== null).length;
        toast.success(`Extracted ${data.fields.length} fields (${mappedCount} matched).`);
      } finally {
        setIsExtracting(false);
      }
    }, 30);
  };

  const handleRemapField = (index: number, newKey: string) => {
    const mappedKey = newKey === '__none__' ? null : (newKey as ProfileFieldKey);
    const updated = fields.map((f, idx) =>
      idx === index ? { ...f, mappedKey, useDefaultValue: false } : f
    );
    applyUpdatedFields(updated);
  };

  const handleToggleDefault = (index: number, useDefault: boolean) => {
    if (!useDefault) {
      setCustomModeIndexes((prev) => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
    }
    const updated = fields.map((f, idx) =>
      idx === index ? { ...f, useDefaultValue: useDefault } : f
    );
    applyUpdatedFields(updated);
  };

  const handleDefaultValueChange = (index: number, value: string) => {
    const updated = fields.map((f, idx) =>
      idx === index ? { ...f, defaultValue: value, useDefaultValue: true } : f
    );
    applyUpdatedFields(updated);
  };

  const handleToggleCheckboxOption = (index: number, option: string, checked: boolean) => {
    const updated = fields.map((f, idx) => {
      if (idx !== index) return f;
      const existing = f.defaultValues || [];
      const nextValues = checked
        ? Array.from(new Set([...existing, option]))
        : existing.filter((v) => v !== option);
      return { ...f, defaultValues: nextValues, useDefaultValue: true };
    });
    applyUpdatedFields(updated);
  };

  const configuredCount = useMemo(
    () =>
      fields.filter((f) =>
        f.useDefaultValue
          ? Boolean(f.defaultValue?.trim() || (f.defaultValues && f.defaultValues.length > 0))
          : f.mappedKey !== null
      ).length,
    [fields]
  );

  return (
    <div className="rounded-2xl border border-primary/25 bg-primary/[0.03] overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-primary/[0.05] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-4 h-4 text-primary shrink-0" />
          <span className="text-xs font-semibold text-primary truncate">
            Auto-Prefill Extractor
          </span>
          {fields.length > 0 && (
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-mono">
              {configuredCount}/{fields.length} mapped
            </Badge>
          )}
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-secondary shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-secondary shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-3 border-t border-primary/15 space-y-3">
          <Textarea
            value={rawSource}
            onChange={(e) => {
              setRawSource(e.target.value);
              if (parseError) setParseError(null);
            }}
            placeholder="Paste form source..."
            rows={5}
            disabled={isExtracting}
            className="rounded-xl text-xs font-mono border-outline-variant bg-surface-container-lowest resize-y"
          />

          <div className="flex items-center justify-between gap-2">
            {isExtracting ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-primary font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Parsing form fields...</span>
              </span>
            ) : (
              <span />
            )}
            <Button
              type="button"
              size="sm"
              onClick={handleExtract}
              disabled={!rawSource.trim() || isExtracting}
              className="rounded-xl text-xs bg-primary text-on-primary gap-1.5"
            >
              {isExtracting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowRight className="w-3.5 h-3.5" />
              )}
              <span>{isExtracting ? 'Extracting...' : 'Extract'}</span>
            </Button>
          </div>

          <FormErrorAlert message={parseError} />
        </div>
      )}

      {/* Field Mapping + Default Value Switch */}
      {fields.length > 0 && (
        <div className="px-4 pb-4 pt-3 border-t border-primary/15 bg-surface-container-lowest/70 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="truncate">{extractedTitle || 'Detected Questions'}</span>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {fields.map((field, index) => {
              const isDefaultOn = Boolean(field.useDefaultValue);
              const isConfigured = isDefaultOn
                ? Boolean(
                    field.defaultValue?.trim() ||
                      (field.defaultValues && field.defaultValues.length > 0)
                  )
                : field.mappedKey !== null;
              const isCheckboxes =
                field.fieldType === 'Checkboxes' && field.options.length > 0;
              const hasChoiceOptions = !isCheckboxes && field.options.length > 0;
              const isCustomTextOnChoice =
                hasChoiceOptions &&
                (customModeIndexes.has(index) ||
                  (Boolean(field.defaultValue) &&
                    !field.options.includes(field.defaultValue || '')));

              return (
                <div
                  key={`${field.entryId}-${index}`}
                  className={cn(
                    'px-3 py-2.5 rounded-xl border space-y-2',
                    isConfigured
                      ? 'bg-emerald-500/[0.06] border-emerald-500/25'
                      : 'bg-surface-container/40 border-outline-variant/40'
                  )}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-on-surface break-words">
                        {field.label}
                      </p>
                      <p className="text-[11px] font-mono text-on-surface-variant truncate">
                        {field.entryId} • {field.fieldType}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 flex-wrap sm:flex-nowrap">
                      <label className="flex items-center gap-1.5 cursor-pointer select-none">
                        <Switch
                          checked={isDefaultOn}
                          onCheckedChange={(checked) => handleToggleDefault(index, checked)}
                          aria-label={`Use default value for ${field.label}`}
                        />
                        <span className="text-[11px] font-medium text-on-surface-variant">
                          Default
                        </span>
                      </label>

                      {!isDefaultOn ? (
                        <Select
                          value={field.mappedKey || '__none__'}
                          onValueChange={(val) => handleRemapField(index, val)}
                        >
                          <SelectTrigger className="w-full sm:w-64 h-8 rounded-lg text-xs border-outline-variant/60 bg-surface-container-lowest">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl max-w-[90vw]">
                            <SelectItem value="__none__">Skip (Unmapped)</SelectItem>
                            {availableProfileFields.map((pf) => (
                              <SelectItem key={pf.key} value={pf.key}>
                                {profileOptionLabels.get(pf.key) || pf.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : hasChoiceOptions ? (
                        isCustomTextOnChoice ? (
                          <div className="flex items-center gap-1.5 w-full sm:w-64">
                            <Input
                              value={field.defaultValue || ''}
                              onChange={(e) => handleDefaultValueChange(index, e.target.value)}
                              placeholder="Type custom default..."
                              className="h-8 text-xs rounded-lg border-outline-variant/70 bg-surface-container-lowest"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setCustomModeIndexes((prev) => {
                                  const next = new Set(prev);
                                  next.delete(index);
                                  return next;
                                });
                                handleDefaultValueChange(index, '');
                              }}
                              className="text-[11px] text-primary hover:underline shrink-0 font-medium"
                            >
                              List
                            </button>
                          </div>
                        ) : (
                          <Select
                            value={field.defaultValue || '__pick__'}
                            onValueChange={(val) => {
                              if (val === CUSTOM_OPTION_SENTINEL) {
                                setCustomModeIndexes((prev) => new Set(prev).add(index));
                                handleDefaultValueChange(index, '');
                                return;
                              }
                              handleDefaultValueChange(index, val === '__pick__' ? '' : val);
                            }}
                          >
                            <SelectTrigger className="w-full sm:w-64 h-8 rounded-lg text-xs border-outline-variant/60 bg-surface-container-lowest">
                              <SelectValue placeholder="Choose default option..." />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl max-w-[90vw]">
                              <SelectItem value="__pick__">Choose option...</SelectItem>
                              {field.options.map((opt) => (
                                <SelectItem key={opt} value={opt}>
                                  {opt}
                                </SelectItem>
                              ))}
                              <SelectItem value={CUSTOM_OPTION_SENTINEL}>
                                Type custom value...
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        )
                      ) : !isCheckboxes ? (
                        <Input
                          type={field.fieldType === 'Date' ? 'date' : 'text'}
                          value={field.defaultValue || ''}
                          onChange={(e) => handleDefaultValueChange(index, e.target.value)}
                          placeholder="Type default value..."
                          className="w-full sm:w-64 h-8 text-xs rounded-lg border-outline-variant/70 bg-surface-container-lowest"
                        />
                      ) : null}
                    </div>
                  </div>

                  {/* Checkboxes Multi-Option Default Picker */}
                  {isDefaultOn && isCheckboxes && (
                    <div className="pt-2 border-t border-outline-variant/30 flex flex-wrap gap-2">
                      {field.options.map((opt) => {
                        const checked = Boolean(field.defaultValues?.includes(opt));
                        return (
                          <label
                            key={opt}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors',
                              checked
                                ? 'bg-primary/10 border-primary/40 text-primary font-medium'
                                : 'bg-surface-container-lowest border-outline-variant/50 text-on-surface'
                            )}
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(c) =>
                                handleToggleCheckboxOption(index, opt, Boolean(c))
                              }
                              className="h-3.5 w-3.5"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
