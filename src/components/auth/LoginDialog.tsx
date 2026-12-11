'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2, AlertCircle, Eye, EyeOff, ShieldAlert } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { logClientAction } from '@/lib/auditLogger'
import { signInAction } from '@/app/actions/auth'
import { CampusSpotlightLoader } from '@/components/feedback/CampusSpotlightLoader'
import { useSpotlightHold } from '@/hooks/useSpotlightHold'
import { syncSpotlightDeck } from '@/lib/loadingSpotlight'

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/

export function LoginDialog() {
  const router = useRouter()
  const { user, authUser, isLoading: authLoading, refreshProfile } = useAuth()
  const [supabase] = useState(() => createClient())

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [sessionTerminated, setSessionTerminated] = useState(false)
  const [emailError, setEmailError] = useState(false)
  const [emailErrorMessage, setEmailErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      if (params.get('terminated') === '1') {
        setSessionTerminated(true)
      }
      const errParam = params.get('error')
      if (errParam === 'google_not_linked') {
        setErrorMessage(
          'This Google account is not linked. Sign in with your NIAT ID or email first, then link Google in Settings.'
        )
      } else if (errParam === 'google_auth_failed') {
        setErrorMessage('Google sign-in could not be completed. Please try again.')
      }
    } catch {
      // Ignore query inspection errors
    }
  }, [])

  // Clear button spinners if user returns via browser back/forward cache (e.g. from Google OAuth)
  useEffect(() => {
    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setLoading(false)
        setGoogleLoading(false)
      }
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  const isAuthReadyForRedirect = !authLoading && Boolean(user || authUser)
  const isAuthPending = loading || googleLoading || (isRedirecting && !isAuthReadyForRedirect)
  const showOverlay = isAuthPending || isRedirecting || isAuthReadyForRedirect

  // Hand off the active quote cleanly into CampusAppShell on `/` so post-login only shows one quote
  const loginSpotlight = useSpotlightHold({
    active: isAuthPending,
    allowHold: false,
    preserveInFlightOnClose: isRedirecting || isAuthReadyForRedirect,
  })

  useEffect(() => {
    if (isAuthReadyForRedirect) {
      setErrorMessage(null)
      setLoading(false)
      setGoogleLoading(false)
      setIsRedirecting(true)
      router.replace('/')
    }
  }, [isAuthReadyForRedirect, router])

  const handleForgotPassword = (e: React.MouseEvent) => {
    e.preventDefault()
    const trimmed = identifier.trim()

    if (!trimmed) {
      setEmailError(true)
      setEmailErrorMessage('Please enter your institutional email first.')
      setErrorMessage(
        'Please enter your institutional email above before requesting password recovery.'
      )
      return
    }

    if (!EMAIL_REGEX.test(trimmed)) {
      setEmailError(true)
      setEmailErrorMessage('Please enter a valid email address (e.g., student@snsct.org).')
      setErrorMessage(
        'The email address is not valid. Please enter a valid institutional email address.'
      )
      return
    }

    setEmailError(false)
    setEmailErrorMessage(null)
    setErrorMessage(null)

    const targetEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@niat-sns.edu.in'
    const subject = encodeURIComponent(
      `Password Reset Request - NIAT Campus Connect (${trimmed})`
    )
    const body = encodeURIComponent(
      `Hello,\n\nI forgot my password for my NIAT Campus Connect account.\n\nAccount Email: ${trimmed}\n\nPlease help me reset my account password.\n\nThank you!`
    )

    window.location.href = `mailto:${targetEmail}?subject=${subject}&body=${body}`
  }

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (showOverlay) return
    setErrorMessage(null)

    const trimmedIdentifier = identifier.trim()
    if (!trimmedIdentifier) {
      setEmailError(true)
      setEmailErrorMessage('Enter your NIAT ID, roll number, or institutional email')
      setErrorMessage('Please enter your NIAT ID, roll number, or institutional email.')
      return
    }
    if (!password) {
      setErrorMessage('Please enter your account password.')
      return
    }

    setLoading(true)
    setEmailError(false)
    setEmailErrorMessage(null)

    try {
      const res = await signInAction(trimmedIdentifier, password)

      if (res.error) {
        setErrorMessage(res.error)
        setLoading(false)
        return
      }

      if (res.user) {
        setErrorMessage(null)
        setIsRedirecting(true)
        setLoading(false)
        void syncSpotlightDeck(true)
        logClientAction(supabase, {
          actionType: 'auth.login',
          category: 'auth',
          description: `${res.user.user_metadata?.full_name || res.user.email} signed into campus portal`,
          metadata: {
            identifier: trimmedIdentifier,
            user_id: res.user.id,
            email: res.user.email,
          },
        })

        await refreshProfile()
      } else {
        setErrorMessage('Could not complete sign-in. Please try again.')
        setLoading(false)
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'An unexpected authentication error occurred.'
      setErrorMessage(msg)
      setLoading(false)
      setIsRedirecting(false)
    }
  }

  return (
    <div className="relative w-full max-w-md bg-surface-container-lowest text-on-surface rounded-2xl border border-surface-container shadow-xl p-6 sm:p-8 transition-all overflow-hidden">
      {(showOverlay || loginSpotlight.shouldRender) && (
        <div
          role="status"
          aria-live="polite"
          className={`absolute inset-0 z-20 bg-surface-container-lowest/95 backdrop-blur-xs flex flex-col items-center justify-center p-6 transition-all duration-300 ease-out ${
            showOverlay || loginSpotlight.isVisible
              ? 'opacity-100 scale-100'
              : 'opacity-0 scale-[0.985] pointer-events-none'
          }`}
        >
          <CampusSpotlightLoader
            mode="overlay"
            item={loginSpotlight.item}
            showQuote={loginSpotlight.showQuote}
            isPaused={loginSpotlight.isPaused}
            hoverToPause={loginSpotlight.hoverToPause}
            durationMs={loginSpotlight.durationMs}
            cycleKey={loginSpotlight.cycleKey}
            onHoverChange={loginSpotlight.setHoverPaused}
            statusText={
              googleLoading
                ? 'Redirecting to Google...'
                : isRedirecting
                  ? isAuthReadyForRedirect
                    ? 'Portal ready'
                    : 'Opening campus portal...'
                  : 'Verifying your credentials...'
            }
            canContinue={loginSpotlight.canContinue && isAuthReadyForRedirect}
            onContinue={() => {
              loginSpotlight.dismissNow()
              router.replace('/')
            }}
          />
        </div>
      )}

      {/* Header */}
      <div className="text-left">
        <h1 className="text-2xl font-bold text-primary tracking-tight">
          Institutional Sign In
        </h1>
        <p className="text-sm text-on-surface-variant mt-1">
          Sign in with your NIAT ID, roll number, or email
        </p>
      </div>

      {/* Subtle Divider */}
      <div className="border-b border-surface-container my-5" />

      {/* Session Terminated Banner */}
      {sessionTerminated && !errorMessage && (
        <div className="mb-5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3 text-amber-800 dark:text-amber-300 text-xs sm:text-sm animate-in fade-in duration-200">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
          <div>
            <p className="font-semibold text-on-surface">Session Terminated</p>
            <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
              Your access on this device was revoked from another active session. Please sign in again to continue.
            </p>
          </div>
        </div>
      )}

      {/* Error Alert Banner */}
      {errorMessage && !showOverlay && (
        <div className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3 text-rose-700 dark:text-rose-400 text-sm animate-in fade-in duration-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="leading-snug">{errorMessage}</div>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSignIn} className="space-y-5">
        {/* Input 1: NIAT ID / Roll Number / Institutional Email */}
        <div className="space-y-1.5">
          <Label
            htmlFor="identifier"
            className="text-sm font-semibold text-on-surface"
          >
            NIAT ID / Roll No / Institutional Email
          </Label>
          <Input
            id="identifier"
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value)
              if (errorMessage) setErrorMessage(null)
              if (emailError) {
                setEmailError(false)
                setEmailErrorMessage(null)
              }
            }}
            placeholder="eg., student@snsct.org"
            className={`h-11 px-3.5 text-sm rounded-lg transition-colors bg-surface-container-lowest text-on-surface ${
              emailError
                ? 'border-rose-500 focus-visible:ring-rose-500 bg-rose-50/20'
                : 'border-outline-variant focus-visible:ring-primary focus-visible:border-primary'
            }`}
          />
          {emailError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium pt-0.5">
              {emailErrorMessage || 'Enter your NIAT ID, roll number, or institutional email'}
            </p>
          )}
        </div>

        {/* Input 2: Account Password */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label
              htmlFor="password"
              className="text-sm font-semibold text-on-surface"
            >
              Account Password
            </Label>
            <button
              type="button"
              onClick={handleForgotPassword}
              className="text-sm font-medium text-primary hover:underline transition-colors"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (errorMessage) setErrorMessage(null)
              }}
              placeholder="••••••••••••"
              className="h-11 pl-3.5 pr-10 text-sm rounded-lg border-outline-variant bg-surface-container-lowest text-on-surface focus-visible:ring-primary focus-visible:border-primary"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface transition-colors p-1"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={loading || googleLoading}
          className="w-full h-11 sm:h-12 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium text-sm rounded-xl flex items-center justify-center gap-2 transition-all shadow-sm active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed mt-2"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <span>Sign In to Portal</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>

        {/* Linked-Only Google Sign-In */}
        <div className="relative flex items-center justify-center py-1">
          <div className="border-t border-surface-container w-full" />
          <span className="px-3 text-[11px] font-mono uppercase tracking-wider text-on-surface-variant bg-surface-container-lowest shrink-0">
            or
          </span>
          <div className="border-t border-surface-container w-full" />
        </div>

        <button
          type="button"
          disabled={loading || googleLoading}
          onClick={async () => {
            setErrorMessage(null)
            setGoogleLoading(true)
            try {
              const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                  redirectTo: `${window.location.origin}/auth/callback?intent=login`,
                  queryParams: { prompt: 'select_account' },
                },
              })
              if (error) {
                setErrorMessage(error.message || 'Unable to start Google sign-in.')
                setGoogleLoading(false)
              }
            } catch (err: unknown) {
              setErrorMessage(
                err instanceof Error ? err.message : 'Unable to start Google sign-in.'
              )
              setGoogleLoading(false)
            }
          }}
          className="w-full h-11 rounded-xl border border-outline-variant bg-surface-container-lowest hover:bg-surface-container text-on-surface font-medium text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {googleLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Redirecting to Google...</span>
            </>
          ) : (
            <>
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        <p className="text-[11px] text-center text-on-surface-variant leading-relaxed">
          Works only with a Google account linked in Settings.
        </p>
      </form>
    </div>
  )
}
