'use client'

import React, { useEffect } from 'react'
import { Toaster as Sonner, toast, useSonner } from 'sonner'
import { CheckCircle2, AlertCircle, AlertTriangle, Info, Loader2 } from 'lucide-react'

type ToasterProps = React.ComponentProps<typeof Sonner>

function ToastQueueLimiter({ maxVisible = 4 }: { maxVisible?: number }) {
  const { toasts } = useSonner()

  useEffect(() => {
    // Dismiss oldest toasts if active queue exceeds maxVisible
    if (toasts.length > maxVisible) {
      const excess = toasts.length - maxVisible
      for (let i = 0; i < excess; i++) {
        const oldestToast = toasts[toasts.length - 1 - i]
        if (oldestToast?.id) {
          toast.dismiss(oldestToast.id)
        }
      }
    }
  }, [toasts, maxVisible])

  return null
}

export function Toaster({
  position = 'bottom-right',
  expand = false,
  visibleToasts = 4,
  duration = 4000,
  closeButton = false,
  gap = 10,
  ...props
}: ToasterProps) {
  return (
    <>
      <ToastQueueLimiter maxVisible={visibleToasts} />
      <Sonner
        position={position}
        expand={expand}
        visibleToasts={visibleToasts}
        duration={duration}
        closeButton={closeButton}
        gap={gap}
        className="toaster group font-sans"
        icons={{
          success: <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />,
          error: <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />,
          warning: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
          info: <Info className="w-5 h-5 text-blue-500 shrink-0" />,
          loading: <Loader2 className="w-5 h-5 text-primary animate-spin shrink-0" />,
        }}
        toastOptions={{
          duration,
          closeButton,
          classNames: {
            toast:
              'group toast group-[.toaster]:bg-surface-container-lowest/95 group-[.toaster]:backdrop-blur-md group-[.toaster]:text-on-surface group-[.toaster]:border group-[.toaster]:border-outline-variant/60 group-[.toaster]:shadow-2xl group-[.toaster]:rounded-2xl font-sans text-sm p-4 cursor-grab active:cursor-grabbing select-none',
            title: 'font-semibold text-sm text-on-surface tracking-tight',
            description: 'text-xs text-on-surface-variant font-normal mt-0.5 leading-relaxed',
            actionButton:
              'bg-primary text-on-primary font-medium text-xs px-3 py-1.5 rounded-xl transition hover:opacity-90 shadow-sm',
            cancelButton:
              'bg-surface-container text-on-surface-variant font-medium text-xs px-3 py-1.5 rounded-xl transition hover:bg-surface-container-high',
            success:
              '!border-emerald-500/30 !bg-emerald-500/[0.05] dark:!bg-emerald-950/25',
            error:
              '!border-rose-500/30 !bg-rose-500/[0.05] dark:!bg-rose-950/25',
            warning:
              '!border-amber-500/30 !bg-amber-500/[0.05] dark:!bg-amber-950/25',
            info:
              '!border-blue-500/30 !bg-blue-500/[0.05] dark:!bg-blue-950/25',
          },
        }}
        {...props}
      />
    </>
  )
}
