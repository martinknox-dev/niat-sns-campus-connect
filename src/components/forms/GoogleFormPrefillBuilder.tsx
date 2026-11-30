'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Sparkles,
  Bookmark,
  Wand2,
  AlertCircle,
  CheckCircle2,
  Copy,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  PROFILE_PREFILL_FIELDS,
  buildExtractFieldsBookmarkletHref,
  buildTemplatedPrefillUrl,
  parseGoogleFormInput,
  type ParsedGoogleFormField,
  type ProfileFieldKey,
} from '@/lib/formPrefill';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface GoogleFormPrefillBuilderProps {
  currentUrl: string;
  onApplyUrl: (templatedUrl: string) => void;
  onSuggestTitle?: (title: string) => void;
}

export function GoogleFormPrefillBuilder({
  currentUrl,
  onApplyUrl,
  onSuggestTitle,
}: GoogleFormPrefillBuilderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [rawSource, setRawSource] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [baseUrl, setBaseUrl] = useState<string>('');
  const [extractedTitle, setExtractedTitle] = useState<string>('');
  const [collectsEmail, setCollectsEmail] = useState(false);
  const [fields, setFields] = useState<ParsedGoogleFormField[]>([]);
  const bookmarkletRef = useRef<HTMLAnchorElement | null>(null);

  // Attach javascript: bookmarklet href via DOM property to prevent JSX lint false positives
  useEffect(() => {
    if (isOpen && bookmarkletRef.current) {
      bookmarkletRef.current.setAttribute('href', buildExtractFieldsBookmarkletHref());
    }
  }, [isOpen]);

  const handleExtract = () => {
    setParseError(null);
    const result = parseGoogleFormInput(rawSource, currentUrl);
    if (!result.ok) {
      setParseError(result.error);
      return;
    }

    const { data } = result;
    setBaseUrl(data.baseUrl);
    setExtractedTitle(data.title);
    setCollectsEmail(data.collectsEmail);
    setFields(data.fields);
    onApplyUrl(data.templatedUrl);

    if (onSuggestTitle && data.title && data.title !== 'Google Form') {
      onSuggestTitle(data.title);
    }

    const mappedCount = data.fields.filter((f) => f.mappedKey !== null).length;
    toast.success(
      `Extracted ${data.fields.length} fields (${mappedCount} auto-mapped) and populated Prefill URL!`
    );
  };

  const handleRemapField = (index: number, newKey: string) => {
    const mappedKey = newKey === '__none__' ? null : (newKey as ProfileFieldKey);
    const updated = fields.map((f, idx) => (idx === index ? { ...f, mappedKey } : f));
    setFields(updated);
    const rebuiltUrl = buildTemplatedPrefillUrl(baseUrl || currentUrl, updated);
    onApplyUrl(rebuiltUrl);
  };

  const handleCopyBookmarkletCode = async () => {
    try {
      await navigator.clipboard.writeText(buildExtractFieldsBookmarkletHref());
      toast.success('Bookmarklet URL copied! Create a new browser bookmark and paste as the URL.');
    } catch {
      toast.error('Clipboard permission denied.');
    }
  };

  return (
    <div className="rounded-2xl border border-primary/25 bg-primary/[0.03] overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-primary/[0.05] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-primary shrink-0" />
          <span className="text-xs font-semibold text-primary truncate">
            Paste Form Source to Auto-Prefill
          </span>
          {fields.length > 0 && (
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-mono">
              {fields.filter((f) => f.mappedKey).length}/{fields.length} mapped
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
        <div className="px-3.5 pb-3.5 pt-2 border-t border-primary/15 space-y-3">
          {/* Draggable Bookmarklet Helper for Login-Restricted Google Forms */}
          <div className="p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-[11px] text-on-surface-variant leading-relaxed">
              <span className="font-semibold text-on-surface block">
                For login-restricted forms:
              </span>
              Drag this button to your bookmarks bar, click it inside the Google Form tab, then paste below.
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                ref={bookmarkletRef}
                draggable
                onClick={(e) => {
                  e.preventDefault();
                  toast.info(
                    'Drag "Extract Form Fields" onto your bookmarks bar, then click it on an open Google Form!'
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-on-primary text-[11px] font-semibold cursor-grab active:cursor-grabbing shadow-xs select-none"
                title="Drag me to your browser Bookmarks Bar"
              >
                <Bookmark className="w-3 h-3" />
                <span>Extract Form Fields</span>
              </a>
              <button
                type="button"
                onClick={handleCopyBookmarkletCode}
                title="Copy bookmarklet URL"
                className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container text-on-surface-variant transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Textarea
              value={rawSource}
              onChange={(e) => {
                setRawSource(e.target.value);
                if (parseError) setParseError(null);
              }}
              placeholder="Paste Google Form Ctrl+U HTML source OR Bookmarklet JSON here..."
              rows={3}
              className="rounded-xl text-[11px] font-mono border-outline-variant bg-surface-container-lowest"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-on-surface-variant">
                Tip: Public forms support Ctrl+U → Ctrl+A → Ctrl+C on the /viewform tab.
              </span>
              <Button
                type="button"
                size="sm"
                onClick={handleExtract}
                className="rounded-xl text-xs bg-primary text-on-primary gap-1.5 shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Extract &amp; Build URL</span>
              </Button>
            </div>
          </div>

          {parseError && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}
        </div>
      )}

      {/* Mapping Chips Bar shown right below drawer whenever fields are extracted */}
      {fields.length > 0 && (
        <div className="px-3.5 pb-3 pt-2.5 border-t border-primary/15 bg-surface-container-lowest/70 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-on-surface flex items-center gap-1.5 truncate">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">
                Detected Questions ({extractedTitle || 'Google Form'})
              </span>
            </span>
            {collectsEmail && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-300 shrink-0">
                emailAddress enabled
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
            {fields.map((field, index) => (
              <div
                key={`${field.entryId}-${index}`}
                className={cn(
                  'px-2.5 py-1.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2',
                  field.mappedKey
                    ? 'bg-emerald-500/[0.06] border-emerald-500/25'
                    : 'bg-surface-container/40 border-outline-variant/40'
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-on-surface truncate">
                    {field.label}
                  </p>
                  <p className="text-[10px] font-mono text-on-surface-variant truncate">
                    {field.entryId} • {field.fieldType}
                    {field.options.length > 0
                      ? ` (${field.options.slice(0, 3).join(', ')}${field.options.length > 3 ? '…' : ''})`
                      : ''}
                  </p>
                </div>

                <Select
                  value={field.mappedKey || '__none__'}
                  onValueChange={(val) => handleRemapField(index, val)}
                >
                  <SelectTrigger className="w-full sm:w-44 h-7 rounded-lg text-[11px] font-mono border-outline-variant/60 bg-surface-container-lowest">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="__none__">Skip (Unmapped)</SelectItem>
                    {PROFILE_PREFILL_FIELDS.map((pf) => (
                      <SelectItem key={pf.key} value={pf.key}>
                        {`{{${pf.key}}}`} — {pf.shortLabel}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
