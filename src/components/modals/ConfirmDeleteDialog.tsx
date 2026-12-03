'use client'

import React from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'

interface ConfirmDeleteDialogProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => Promise<void> | void
  title: string
  description?: React.ReactNode
  confirmLabel?: string
  loadingLabel?: string
  variant?: 'danger' | 'primary'
  isLoading?: boolean
}

export function ConfirmDeleteDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Delete Permanently',
  loadingLabel,
  variant = 'danger',
  isLoading = false,
}: ConfirmDeleteDialogProps) {
  const isPrimary = variant === 'primary'
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl">
        <DialogHeader>
          <div
            className={
              isPrimary
                ? 'flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400'
                : 'flex items-center gap-2.5 text-rose-600 dark:text-rose-400'
            }
          >
            <div
              className={
                isPrimary
                  ? 'w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center'
                  : 'w-9 h-9 rounded-xl bg-rose-500/10 flex items-center justify-center'
              }
            >
              {isPrimary ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
              )}
            </div>
            <DialogTitle className="text-lg font-bold font-sans text-on-surface">
              {title}
            </DialogTitle>
          </div>
          {description && (
            <DialogDescription className="text-sm text-on-surface-variant pt-2">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>

        <DialogFooter className="gap-2 sm:gap-0 pt-4 border-t border-outline-variant/30">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
            className="rounded-xl border-outline-variant"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={
              isPrimary
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-medium'
                : 'bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-medium'
            }
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {loadingLabel || (isPrimary ? 'Confirming...' : 'Deleting...')}
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
