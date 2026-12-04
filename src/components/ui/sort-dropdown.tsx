'use client';

import * as React from 'react';
import { ArrowUpDown, Check } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface SortOption<T extends string = string> {
  value: T;
  label: string;
}

interface SortDropdownProps<T extends string = string> {
  options: SortOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  triggerClassName?: string;
  menuTitle?: string;
}

export function SortDropdown<T extends string = string>({
  options,
  value,
  onChange,
  className,
  triggerClassName,
  menuTitle = 'Sort By',
}: SortDropdownProps<T>) {
  const currentOption = options.find((opt) => opt.value === value) || options[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            'h-9 px-3 rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container hover:text-primary transition-all gap-1.5 text-xs font-medium shadow-xs shrink-0 select-none',
            triggerClassName,
            className
          )}
        >
          <ArrowUpDown className="w-3.5 h-3.5 text-secondary shrink-0" />
          <span className="truncate max-w-[140px] sm:max-w-none">
            {currentOption ? currentOption.label : 'Sort'}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-52 rounded-xl bg-surface-container-lowest border border-outline-variant/60 shadow-lg p-1.5 z-[90]"
      >
        {menuTitle && (
          <>
            <DropdownMenuLabel className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-on-surface-variant font-semibold">
              {menuTitle}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-surface-container my-1" />
          </>
        )}
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <DropdownMenuItem
              key={option.value}
              onClick={() => onChange(option.value)}
              className={cn(
                'flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors',
                isSelected
                  ? 'bg-primary/10 text-primary font-semibold'
                  : 'text-on-surface hover:bg-surface-container hover:text-primary'
              )}
            >
              <span>{option.label}</span>
              {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
