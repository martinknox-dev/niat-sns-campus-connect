'use client';

import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { shouldShowFilter } from '@/lib/filterUtils';

export interface FacetSelectOption {
  value: string;
  label: string;
}

interface FacetSelectProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: FacetSelectOption[];
  allLabel?: string;
  allValue?: string;
  className?: string;
}

export function FacetSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
  allValue = 'all',
  className,
}: FacetSelectProps) {
  if (!shouldShowFilter(options)) return null;

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        className={
          className ||
          'h-9 w-auto min-w-[128px] max-w-[190px] rounded-full border border-outline-variant bg-surface-container-lowest text-xs font-medium px-3'
        }
      >
        <SelectValue placeholder={allLabel || `All ${label}`} />
      </SelectTrigger>
      <SelectContent className="rounded-xl">
        <SelectItem value={allValue}>{allLabel || `All ${label}`}</SelectItem>
        {options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
