'use client';

import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export interface TagChipInputProps {
  tags: string[];
  onChange: (nextTags: string[]) => void;
  label?: string;
  placeholder?: string;
  suggestedTags?: readonly string[];
  maxTags?: number;
  prefixHash?: boolean;
  disabled?: boolean;
  className?: string;
}

export function TagChipInput({
  tags,
  onChange,
  label,
  placeholder,
  suggestedTags,
  maxTags = 12,
  prefixHash = true,
  disabled = false,
  className,
}: TagChipInputProps) {
  const [inputValue, setInputValue] = useState('');

  const addTag = (raw: string) => {
    const clean = raw.replace(/^#+/, '').trim();
    if (!clean) return;
    if (tags.length >= maxTags) return;
    const exists = tags.some((t) => t.toLowerCase() === clean.toLowerCase());
    if (!exists) {
      onChange([...tags, clean]);
    }
    setInputValue('');
  };

  const removeTag = (target: string) => {
    onChange(tags.filter((t) => t !== target));
  };

  const remainingSuggestions = (suggestedTags || [])
    .filter((s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase()))
    .slice(0, 8);

  return (
    <div className={cn('space-y-2', className)}>
      {label && <Label className="text-xs font-semibold">{label}</Label>}

      <div className="flex flex-wrap gap-1.5 min-h-[36px] p-2 rounded-xl border border-outline-variant bg-surface-container-lowest focus-within:border-primary">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-primary/10 text-primary"
          >
            <span>{prefixHash ? `#${tag}` : tag}</span>
            {!disabled && (
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`Remove ${tag}`}
                className="text-rose-500 hover:text-rose-700 transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </span>
        ))}

        {!disabled && (
          <input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                addTag(inputValue);
              } else if (e.key === 'Backspace' && !inputValue && tags.length > 0) {
                removeTag(tags[tags.length - 1]);
              }
            }}
            placeholder={
              placeholder ||
              (tags.length === 0 ? 'Type tag and press Enter...' : '+ Add tag...')
            }
            className="flex-1 min-w-[120px] bg-transparent text-xs outline-none text-on-surface placeholder:text-outline"
          />
        )}
      </div>

      {!disabled && remainingSuggestions.length > 0 && (
        <div className="space-y-1">
          <span className="text-[10px] text-on-surface-variant font-medium block">
            Suggested tags (click to add):
          </span>
          <div className="flex flex-wrap gap-1">
            {remainingSuggestions.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => addTag(tag)}
                className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors"
              >
                <Plus className="w-2.5 h-2.5 text-secondary" />
                <span>{tag}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
