'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createUniqueId, reorderArray } from '../defaultSchema';
import {
  VALUE_TYPE_OPTIONS,
  type AutofillFieldDefinition,
  type AutofillFieldOption,
  type AutofillFieldValueType,
} from '../types';
import { InlineEditableLabel } from './InlineEditableLabel';

interface FieldConfigDialogProps {
  isOpen: boolean;
  mode: 'add' | 'edit';
  initialField?: AutofillFieldDefinition | null;
  categoryTitle?: string;
  onClose: () => void;
  onSave: (data: {
    label: string;
    placeholder: string;
    valueType: AutofillFieldValueType;
    options: AutofillFieldOption[];
    colSpan: 1 | 2 | 3;
  }) => void;
}

export function FieldConfigDialog({
  isOpen,
  mode,
  initialField,
  categoryTitle,
  onClose,
  onSave,
}: FieldConfigDialogProps) {
  const [label, setLabel] = useState('');
  const [placeholder, setPlaceholder] = useState('');
  const [valueType, setValueType] = useState<AutofillFieldValueType>('text');
  const [options, setOptions] = useState<AutofillFieldOption[]>([]);
  const [colSpan, setColSpan] = useState<1 | 2 | 3>(1);
  const [newOptionText, setNewOptionText] = useState('');
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [draggedOptIndex, setDraggedOptIndex] = useState<number | null>(null);
  const [dragOverOptIndex, setDragOverOptIndex] = useState<number | null>(null);
  const optionDragActiveRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && initialField) {
      setLabel(initialField.label);
      setPlaceholder(initialField.placeholder || '');
      setValueType(initialField.valueType);
      setOptions(initialField.options.map((o) => ({ ...o })));
      setColSpan(initialField.colSpan || 1);
    } else {
      setLabel('');
      setPlaceholder('');
      setValueType('text');
      setOptions([]);
      setColSpan(1);
    }
    setNewOptionText('');
    setEditingOptionId(null);
    setDraggedOptIndex(null);
    setDragOverOptIndex(null);
  }, [isOpen, mode, initialField]);

  const typeMeta = VALUE_TYPE_OPTIONS.find((t) => t.value === valueType);
  const needsOptions = Boolean(typeMeta?.hasOptions);
  const showsPlaceholder = Boolean(typeMeta?.hasPlaceholder);

  const handleAddOption = () => {
    const trimmed = newOptionText.trim();
    if (!trimmed) return;
    setOptions((prev) => [...prev, { id: createUniqueId('opt'), label: trimmed }]);
    setNewOptionText('');
  };

  const handleRenameOption = (optId: string, nextLabel: string) => {
    setOptions((prev) =>
      prev.map((opt) => (opt.id === optId ? { ...opt, label: nextLabel } : opt))
    );
  };

  const handleDeleteOption = (optId: string) => {
    setOptions((prev) => prev.filter((opt) => opt.id !== optId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLabel = label.trim();
    if (!trimmedLabel) return;
    if (needsOptions && options.length === 0) return;

    onSave({
      label: trimmedLabel,
      placeholder: showsPlaceholder ? placeholder.trim() : '',
      valueType,
      options: needsOptions ? options : [],
      colSpan,
    });
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-sans text-base font-bold text-on-surface">
            {mode === 'add' ? 'Add Autofill Field' : 'Edit Field Settings'}
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            {categoryTitle
              ? `Configure field label, placeholder, and input type inside "${categoryTitle}".`
              : 'Configure field label, placeholder, value type, and choice options.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Field Label</Label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. T-Shirt Size / Blood Group / Hackathon Track"
              className="rounded-xl text-xs"
              autoFocus
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Value Type</Label>
              <Select
                value={valueType}
                onValueChange={(v) => setValueType(v as AutofillFieldValueType)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {VALUE_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Field Width</Label>
              <Select
                value={String(colSpan)}
                onValueChange={(v) => setColSpan(Number(v) as 1 | 2 | 3)}
              >
                <SelectTrigger className="rounded-xl text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="1">Standard (1 Column)</SelectItem>
                  <SelectItem value="2">Wide (2 Columns)</SelectItem>
                  <SelectItem value="3">Full Row (3 Columns)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {showsPlaceholder && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Placeholder</Label>
              <Input
                value={placeholder}
                onChange={(e) => setPlaceholder(e.target.value)}
                placeholder={
                  valueType === 'select'
                    ? 'e.g. Select an option'
                    : 'e.g. Enter details here...'
                }
                className="rounded-xl text-xs"
              />
            </div>
          )}

          {needsOptions && (
            <div className="p-3.5 rounded-xl bg-surface-container-low/70 border border-outline-variant/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface">
                  {valueType === 'radio' ? 'MCQ Radio Options' : 'Dropdown Options'}
                </Label>
                <span className="text-[11px] text-on-surface-variant">
                  Drag to arrange • Double-click option to rename
                </span>
              </div>

              {options.length > 0 && (
                <div className="space-y-1.5">
                  {options.map((opt, idx) => (
                    <div
                      key={opt.id}
                      draggable
                      onDragStart={(e) => {
                        if (!optionDragActiveRef.current) {
                          e.preventDefault();
                          return;
                        }
                        setDraggedOptIndex(idx);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (draggedOptIndex === null) return;
                        e.preventDefault();
                        setDragOverOptIndex(idx);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedOptIndex !== null && draggedOptIndex !== idx) {
                          setOptions((prev) => reorderArray(prev, draggedOptIndex, idx));
                        }
                        setDraggedOptIndex(null);
                        setDragOverOptIndex(null);
                        optionDragActiveRef.current = false;
                      }}
                      onDragEnd={() => {
                        setDraggedOptIndex(null);
                        setDragOverOptIndex(null);
                        optionDragActiveRef.current = false;
                      }}
                      className={cn(
                        'flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-surface-container-lowest border transition-colors',
                        dragOverOptIndex === idx && draggedOptIndex !== idx
                          ? 'border-primary bg-primary/5'
                          : 'border-outline-variant/50',
                        draggedOptIndex === idx && 'opacity-50'
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          onPointerDown={() => {
                            optionDragActiveRef.current = true;
                          }}
                          onPointerUp={() => {
                            optionDragActiveRef.current = false;
                          }}
                          title="Drag to reorder option"
                          className="cursor-grab active:cursor-grabbing text-on-surface-variant hover:text-on-surface p-0.5 shrink-0"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>
                        <InlineEditableLabel
                          value={opt.label}
                          canEdit
                          forceEditing={editingOptionId === opt.id}
                          onEditCancelOrDone={() => setEditingOptionId(null)}
                          onCommit={(nextVal) => handleRenameOption(opt.id, nextVal)}
                          className="text-xs font-medium text-on-surface truncate"
                          inputClassName="h-6 text-xs"
                        />
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setEditingOptionId(opt.id)}
                          title="Edit option"
                          aria-label={`Edit option ${opt.label}`}
                          className="h-6 w-6 rounded-md text-on-surface-variant hover:text-primary"
                        >
                          <Pencil className="w-3 h-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteOption(opt.id)}
                          title="Delete option"
                          aria-label={`Delete option ${opt.label}`}
                          className="h-6 w-6 rounded-md text-on-surface-variant hover:text-rose-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <Input
                  value={newOptionText}
                  onChange={(e) => setNewOptionText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddOption();
                    }
                  }}
                  placeholder="Type option label and press + or Enter..."
                  className="h-8 rounded-lg text-xs bg-surface-container-lowest"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={handleAddOption}
                  disabled={!newOptionText.trim()}
                  title="Add option"
                  aria-label="Add option"
                  className="h-8 w-8 rounded-lg shrink-0 border-outline-variant"
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>

              {options.length === 0 && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Add at least one option for {valueType === 'radio' ? 'MCQ' : 'Dropdown'}.
                </p>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0 pt-3 border-t border-outline-variant/30">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!label.trim() || (needsOptions && options.length === 0)}
              className="rounded-xl bg-primary text-on-primary text-xs font-semibold"
            >
              {mode === 'add' ? 'Add Field' : 'Save Field'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
