'use client';

import React, { useState, useEffect } from 'react';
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
import {
  CATEGORY_ICON_OPTIONS,
  type AutofillCategoryDefinition,
  type AutofillCategoryIconKey,
} from '../types';

interface CategoryConfigDialogProps {
  isOpen: boolean;
  mode: 'add' | 'edit';
  initialCategory?: AutofillCategoryDefinition | null;
  onClose: () => void;
  onSave: (data: { title: string; icon: AutofillCategoryIconKey }) => void;
}

export function CategoryConfigDialog({
  isOpen,
  mode,
  initialCategory,
  onClose,
  onSave,
}: CategoryConfigDialogProps) {
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState<AutofillCategoryIconKey>('sparkles');

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && initialCategory) {
      setTitle(initialCategory.title);
      setIcon(initialCategory.icon);
    } else {
      setTitle('');
      setIcon('sparkles');
    }
  }, [isOpen, mode, initialCategory]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onSave({ title: trimmed, icon });
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
        <DialogHeader>
          <DialogTitle className="font-sans text-base font-bold text-on-surface">
            {mode === 'add' ? 'Add Autofill Category' : 'Edit Category'}
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            {mode === 'add'
              ? 'Create a new category section for student autofill details.'
              : 'Update the category heading or icon.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Category Name</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Hostel, Transport & Emergency Contact"
              className="rounded-xl text-xs"
              autoFocus
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Category Icon</Label>
            <Select
              value={icon}
              onValueChange={(v) => setIcon(v as AutofillCategoryIconKey)}
            >
              <SelectTrigger className="rounded-xl text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {CATEGORY_ICON_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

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
              disabled={!title.trim()}
              className="rounded-xl bg-primary text-on-primary text-xs font-semibold"
            >
              {mode === 'add' ? 'Add Category' : 'Save Category'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
