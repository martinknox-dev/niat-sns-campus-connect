'use client'

import React from 'react'
import { AlertTriangle, Home, LogIn, RefreshCw, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function isSessionTerminationError(error?: Error | null): boolean {
  const msg = error?.message || ''
  return /session.*(not found|expired|revoked|terminated|invalid)|session_from_session_id|refresh_token|authsessionmissing|not authenticated/i.test(
    msg
  )
}

interface CampusStatusScreenProps {
  mode: 'terminated' | 'error'
  title?: string
  description?: string
  digest?: string
  onRetry?: () => void
  onGoHome?: () => void
  onSignIn?: () => void
}

/**
 * Shared themed full-screen recovery / session-termination view used across
 * error boundaries (error.tsx, global-error.tsx) and live session revocation.
 */
export function CampusStatusScreen({
  mode,
  title,
  description,
  digest,
  onRetry,
  onGoHome,
  onSignIn,
}: CampusStatusScreenProps) {
  const isTerminated = mode === 'terminated'

  const resolvedTitle =
    title || (isTerminated ? 'Session Terminated' : 'Something went wrong')
  const resolvedDescription =
    description ||
    (isTerminated
      ? 'Your access on this device was revoked from another active session. Please sign in again to continue.'
      : 'An unexpected error interrupted loading this page. Try refreshing below or return to the home feed.')

  const handleGoHome = () => {
    if (onGoHome) {
      onGoHome()
      return
    }
    window.location.assign('/')
  }

  const handleSignIn = () => {
    if (onSignIn) {
      onSignIn()
      return
    }
    window.location.assign('/login?terminated=1')
  }

  const handleRetry = () => {
    if (onRetry) {
      onRetry()
      return
    }
    window.location.reload()
  }

  return (
    <div className="min-h-[100dvh] w-full flex items-center justify-center p-4 sm:p-6 bg-surface text-on-surface">
      <div className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
        <div
          className={
            isTerminated
              ? 'w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-500 flex items-center justify-center mx-auto'
              : 'w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-500 flex items-center justify-center mx-auto'
          }
        >
          {isTerminated ? (
            <ShieldAlert className="w-7 h-7" />
          ) : (
            <AlertTriangle className="w-7 h-7" />
          )}
        </div>

        <div className="space-y-2">
          <span
            className={
              isTerminated
                ? 'inline-flex items-center font-mono text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-semibold'
                : 'inline-flex items-center font-mono text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-semibold'
            }
          >
            {isTerminated ? 'Access Revoked' : 'Campus Portal'}
          </span>

          <h1 className="text-xl font-bold font-sans text-on-surface tracking-tight">
            {resolvedTitle}
          </h1>

          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
            {resolvedDescription}
          </p>

          {!isTerminated && digest && (
            <p className="font-mono text-[11px] text-outline pt-1">
              Reference ID: {digest}
            </p>
          )}
        </div>

        {isTerminated ? (
          <div className="pt-1">
            <Button
              type="button"
              onClick={handleSignIn}
              className="w-full h-11 rounded-xl bg-primary text-on-primary hover:bg-primary/90 font-semibold gap-2"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In Again</span>
            </Button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <Button
              type="button"
              onClick={handleRetry}
              className="w-full sm:w-auto rounded-xl bg-primary text-on-primary hover:bg-primary/90 gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Try Again</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={handleGoHome}
              className="w-full sm:w-auto rounded-xl border-outline-variant gap-2"
            >
              <Home className="w-4 h-4" />
              <span>Return Home</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
