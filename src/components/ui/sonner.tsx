'use client'

import { Toaster as Sonner } from 'sonner'

type ToasterProps = React.ComponentProps<typeof Sonner>

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            'group toast group-[.toaster]:bg-surface-container-lowest group-[.toaster]:text-on-surface group-[.toaster]:border-outline-variant/60 group-[.toaster]:shadow-xl group-[.toaster]:rounded-2xl font-sans',
          description: 'group-[.toast]:text-on-surface-variant font-sans',
          actionButton:
            'group-[.toast]:bg-primary group-[.toast]:text-on-primary font-medium rounded-xl',
          cancelButton:
            'group-[.toast]:bg-surface-container group-[.toast]:text-on-surface-variant rounded-xl',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
