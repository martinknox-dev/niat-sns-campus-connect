'use client'

import React, { useEffect } from 'react'
import { AlertTriangle, RefreshCw, Home } from 'lucide-react'
import { Button } from '@/components/ui/button'
import Link from 'next/link'

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Unhandled Campus App Error:', error)
  }, [error])

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md w-full p-8 rounded-3xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-bold font-sans text-on-surface">
            Something went wrong
          </h2>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            An unexpected error occurred while loading this campus module. Technical telemetry has been recorded.
          </p>
          {error.message && (
            <div className="p-3 mt-3 rounded-xl bg-surface-container-low border border-surface-container text-left">
              <p className="font-mono text-[11px] text-rose-400 break-all">
                {error.message}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            onClick={() => reset()}
            variant="default"
            size="sm"
            className="rounded-xl flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Try again
          </Button>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="rounded-xl border-outline-variant"
          >
            <Link href="/" className="flex items-center gap-2">
              <Home className="w-4 h-4" />
              Return home
            </Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
