'use client';

import React, { useState, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Copy, GripVertical, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AutofillFieldDefinition, AutofillFieldOption } from '../types';
import { InlineEditableLabel } from './InlineEditableLabel';

interface AutofillFieldCardProps {
  field: AutofillFieldDefinition;
  value: string;
  canManageSchema: boolean;
  isEditMode: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onValueChange: (nextVal: string) => void;
  onRenameField: (nextLabel: string) => void;
  onEditField: () => void;
  onDeleteField: () => void;
  onUpdateOptions?: (nextOptions: AutofillFieldOption[]) => void;
  onDragHandlePointerDown?: () => void;
  onDragStart?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
  showCopyCommAddress?: boolean;
  onCopyCommAddress?: () => void;
}

export function AutofillFieldCard({
  field,
  value,
  canManageSchema,
  isEditMode,
  isDragging = false,
  isDragOver = false,
  onValueChange,
  onRenameField,
  onEditField,
  onDeleteField,
  onUpdateOptions,
  onDragHandlePointerDown,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  showCopyCommAddress = false,
  onCopyCommAddress,
}: AutofillFieldCardProps) {
  const [editingOptId, setEditingOptId] = useState<string | null>(null);
  const [newOptDraft, setNewOptDraft] = useState('');
  const [showAddOptInput, setShowAddOptInput] = useState(false);
  const [draggedOptIdx, setDraggedOptIdx] = useState<number | null>(null);
  const optDragActiveRef = useRef(false);

  const showControls = canManageSchema && isEditMode;
  const colClass =
    field.colSpan === 3 || field.valueType === 'radio'
      ? 'sm:col-span-2 lg:col-span-3'
      : field.colSpan === 2
        ? 'sm:col-span-2'
        : '';

  const isMonospace =
    field.valueType === 'email' ||
    field.valueType === 'tel' ||
    field.valueType === 'url' ||
    field.key === 'niat_id' ||
    field.key === 'aadhar_number' ||
    field.key === 'community_certificate_no' ||
    field.key.endsWith('_year_of_passing');

  const handleRenameOption = (optId: string, nextLabel: string) => {
    if (!onUpdateOptions) return;
    const oldOpt = field.options.find((o) => o.id === optId);
    const nextOptions = field.options.map((o) =>
      o.id === optId ? { ...o, label: nextLabel } : o
    );
    onUpdateOptions(nextOptions);
    if (oldOpt && value === oldOpt.label) {
      onValueChange(nextLabel);
    }
  };

  const handleDeleteOption = (optId: string) => {
    if (!onUpdateOptions || field.options.length <= 1) return;
    const removed = field.options.find((o) => o.id === optId);
    const nextOptions = field.options.filter((o) => o.id !== optId);
    onUpdateOptions(nextOptions);
    if (removed && value === removed.label) {
      onValueChange('');
    }
  };

  const handleAddInlineOption = () => {
    if (!onUpdateOptions) return;
    const trimmed = newOptDraft.trim();
    if (!trimmed) return;
    const nextOption: AutofillFieldOption = {
      id: `${field.key}_opt_${Date.now().toString(36)}`,
      label: trimmed,
    };
    onUpdateOptions([...field.options, nextOption]);
    setNewOptDraft('');
    setShowAddOptInput(false);
  };

  return (
    <div
      draggable={showControls}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={cn(
        'space-y-1.5 rounded-xl transition-all',
        colClass,
        showControls &&
          'p-2.5 bg-surface-container-low/50 border border-outline-variant/40 hover:border-outline-variant/80',
        isDragOver && 'ring-2 ring-primary/50 border-primary bg-primary/[0.04]',
        isDragging && 'opacity-50'
      )}
    >
      <div className="flex items-center justify-between gap-2 min-h-[24px]">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {showControls && (
            <span
              onPointerDown={onDragHandlePointerDown}
              title="Drag to reorder field"
              className="cursor-grab active:cursor-grabbing text-on-surface-variant hover:text-primary shrink-0"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </span>
          )}
          <InlineEditableLabel
            as="label"
            htmlFor={`field-${field.id}`}
            value={field.label}
            canEdit={canManageSchema}
            onCommit={onRenameField}
            className="text-xs font-semibold text-on-surface leading-snug break-words"
            inputClassName="h-6 text-xs font-semibold"
          />
          {field.readOnly && (
            <Lock
              className="w-3 h-3 text-on-surface-variant shrink-0"
              aria-label="Managed by Admin"
            />
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {showCopyCommAddress && onCopyCommAddress && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onCopyCommAddress}
              title="Copy Communication Address"
              aria-label="Copy Communication Address"
              className="h-6 w-6 rounded-md text-primary hover:bg-primary/10"
            >
              <Copy className="w-3 h-3" />
            </Button>
          )}
          {showControls && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onEditField}
                title="Edit field"
                aria-label={`Edit ${field.label}`}
                className="h-6 w-6 rounded-md text-on-surface-variant hover:text-primary hover:bg-primary/10"
              >
                <Pencil className="w-3 h-3" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onDeleteField}
                title="Delete field"
                aria-label={`Delete ${field.label}`}
                className="h-6 w-6 rounded-md text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            </>
          )}
        </div>
      </div>

      {field.valueType === 'textarea' ? (
        <Textarea
          id={`field-${field.id}`}
          rows={2}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder={field.placeholder}
          readOnly={field.readOnly}
          disabled={field.readOnly}
          className={cn(
            'rounded-xl text-xs bg-surface-container-lowest',
            field.readOnly && 'bg-surface-container/60 cursor-not-allowed'
          )}
        />
      ) : field.valueType === 'select' ? (
        <Select
          value={value || undefined}
          onValueChange={onValueChange}
          disabled={field.readOnly}
        >
          <SelectTrigger
            id={`field-${field.id}`}
            className="rounded-xl text-xs bg-surface-container-lowest"
          >
            <SelectValue placeholder={field.placeholder || 'Select an option'} />
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            {field.options.map((opt) => (
              <SelectItem key={opt.id} value={opt.label}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : field.valueType === 'radio' ? (
        <div className="space-y-2 pt-0.5">
          <RadioGroup
            value={value}
            onValueChange={onValueChange}
            className="flex flex-wrap gap-2"
            disabled={field.readOnly}
          >
            {field.options.map((opt, optIdx) => {
              const radioId = `field-${field.id}-${opt.id}`;
              const isSelected = value === opt.label;
              return (
                <div
                  key={opt.id}
                  draggable={showControls && Boolean(onUpdateOptions)}
                  onDragStart={(e) => {
                    if (!optDragActiveRef.current) {
                      e.preventDefault();
                      return;
                    }
                    e.stopPropagation();
                    setDraggedOptIdx(optIdx);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    if (draggedOptIdx === null) return;
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    if (draggedOptIdx === null || !onUpdateOptions) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (draggedOptIdx !== optIdx) {
                      const next = [...field.options];
                      const [moved] = next.splice(draggedOptIdx, 1);
                      next.splice(optIdx, 0, moved);
                      onUpdateOptions(next);
                    }
                    setDraggedOptIdx(null);
                    optDragActiveRef.current = false;
                  }}
                  onDragEnd={() => {
                    setDraggedOptIdx(null);
                    optDragActiveRef.current = false;
                  }}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs transition-colors',
                    isSelected
                      ? 'bg-primary/10 border-primary/40 text-primary font-medium'
                      : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface',
                    draggedOptIdx === optIdx && 'opacity-50'
                  )}
                >
                  {showControls && (
                    <span
                      onPointerDown={() => {
                        optDragActiveRef.current = true;
                      }}
                      onPointerUp={() => {
                        optDragActiveRef.current = false;
                      }}
                      title="Drag to arrange MCQ option"
                      className="cursor-grab active:cursor-grabbing text-on-surface-variant hover:text-primary shrink-0"
                    >
                      <GripVertical className="w-3 h-3" />
                    </span>
                  )}
                  <RadioGroupItem value={opt.label} id={radioId} />
                  <InlineEditableLabel
                    as="label"
                    htmlFor={radioId}
                    value={opt.label}
                    canEdit={canManageSchema}
                    forceEditing={editingOptId === opt.id}
                    onEditCancelOrDone={() => setEditingOptId(null)}
                    onCommit={(nextVal) => handleRenameOption(opt.id, nextVal)}
                    className="text-xs cursor-pointer select-none"
                    inputClassName="h-5 text-xs w-28"
                  />
                  {showControls && onUpdateOptions && (
                    <div className="flex items-center gap-0.5 ml-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditingOptId(opt.id)}
                        title="Edit option"
                        aria-label={`Edit option ${opt.label}`}
                        className="h-5 w-5 rounded text-on-surface-variant hover:text-primary"
                      >
                        <Pencil className="w-2.5 h-2.5" />
                      </Button>
                      {field.options.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteOption(opt.id)}
                          title="Delete option"
                          aria-label={`Delete option ${opt.label}`}
                          className="h-5 w-5 rounded text-on-surface-variant hover:text-rose-600"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {showControls && onUpdateOptions && !showAddOptInput && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setShowAddOptInput(true)}
                title="Add MCQ option"
                aria-label="Add MCQ option"
                className="h-8 w-8 rounded-xl border-dashed border-outline-variant/80 text-on-surface-variant hover:text-primary"
              >
                <Plus className="w-3.5 h-3.5" />
              </Button>
            )}
          </RadioGroup>

          {showControls && onUpdateOptions && showAddOptInput && (
            <div className="flex items-center gap-1.5 max-w-xs">
              <Input
                value={newOptDraft}
                onChange={(e) => setNewOptDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddInlineOption();
                  } else if (e.key === 'Escape') {
                    setShowAddOptInput(false);
                    setNewOptDraft('');
                  }
                }}
                placeholder="New MCQ option..."
                className="h-7 rounded-lg text-xs bg-surface-container-lowest"
                autoFocus
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleAddInlineOption}
                disabled={!newOptDraft.trim()}
                title="Save option"
                aria-label="Save option"
                className="h-7 w-7 rounded-lg shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}
        </div>
      ) : (
        <Input
          id={`field-${field.id}`}
          type={field.valueType}
          inputMode={field.key === 'aadhar_number' || field.valueType === 'number' ? 'numeric' : undefined}
          maxLength={field.key === 'aadhar_number' ? 14 : undefined}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder={field.placeholder}
          readOnly={field.readOnly}
          disabled={field.readOnly}
          className={cn(
            'rounded-xl text-xs bg-surface-container-lowest',
            isMonospace && 'font-mono',
            field.readOnly && 'bg-surface-container/60 cursor-not-allowed'
          )}
        />
      )}
    </div>
  );
}
