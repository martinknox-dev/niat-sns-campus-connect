'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface InlineEditableLabelProps {
  value: string;
  canEdit: boolean;
  onCommit: (nextValue: string) => void;
  className?: string;
  inputClassName?: string;
  forceEditing?: boolean;
  onEditCancelOrDone?: () => void;
  as?: 'span' | 'label' | 'h2';
  htmlFor?: string;
}

/**
 * Reusable inline double-click label editor for Categories, Fields, and Options.
 */
export function InlineEditableLabel({
  value,
  canEdit,
  onCommit,
  className,
  inputClassName,
  forceEditing = false,
  onEditCancelOrDone,
  as = 'span',
  htmlFor,
}: InlineEditableLabelProps) {
  const [isEditing, setIsEditing] = useState(forceEditing);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (forceEditing) {
      setDraft(value);
      setIsEditing(true);
    }
  }, [forceEditing, value]);

  useEffect(() => {
    if (isEditing) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [isEditing]);

  const finishCancel = () => {
    setDraft(value);
    setIsEditing(false);
    onEditCancelOrDone?.();
  };

  const commit = () => {
    const trimmed = draft.trim();
    setIsEditing(false);
    onEditCancelOrDone?.();
    if (!trimmed) {
      setDraft(value);
      return;
    }
    if (trimmed !== value) {
      onCommit(trimmed);
    }
  };

  if (isEditing && canEdit) {
    return (
      <Input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            finishCancel();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className={cn(
          'h-7 px-2 py-0.5 text-xs rounded-lg bg-surface-container-lowest border-primary/60 focus-visible:ring-1',
          inputClassName
        )}
      />
    );
  }

  const interactiveProps = canEdit
    ? {
        onDoubleClick: (e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          setDraft(value);
          setIsEditing(true);
        },
        title: 'Double-click to rename',
      }
    : {};

  if (as === 'label') {
    return (
      <label
        htmlFor={htmlFor}
        {...interactiveProps}
        className={cn(
          canEdit && 'cursor-text hover:text-primary transition-colors',
          className
        )}
      >
        {value}
      </label>
    );
  }

  if (as === 'h2') {
    return (
      <h2
        {...interactiveProps}
        className={cn(
          canEdit && 'cursor-text hover:text-primary/80 transition-colors',
          className
        )}
      >
        {value}
      </h2>
    );
  }

  return (
    <span
      {...interactiveProps}
      className={cn(
        canEdit && 'cursor-text hover:text-primary transition-colors',
        className
      )}
    >
      {value}
    </span>
  );
}
