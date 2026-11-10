'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2, AlertCircle, Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/context/AuthContext'
import { logClientAction } from '@/lib/auditLogger'

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/

export function LoginDialog() {
  const router = useRouter()
  const { user, authUser, isLoading: authLoading, refreshProfile } = useAuth()
  const [supabase] = useState(() => createClient())

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [emailError, setEmailError] = useState(false)
  const [emailErrorMessage, setEmailErrorMessage] = useState<string | null>(null)

  // Redirect to dashboard if user is already authenticated
  useEffect(() => {
    if (!authLoading && (user || authUser)) {
      router.replace('/')
    }
  }, [user, authUser, authLoading, router])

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

    const targetEmail = 'martinknox.dev@gmail.com'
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
    setErrorMessage(null)

    const trimmedIdentifier = identifier.trim()
    if (!trimmedIdentifier) {
      setEmailError(true)
      setEmailErrorMessage('Enter your roll number or institutional email')
      setErrorMessage('Please enter your roll number or institutional email.')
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
      let emailToAuth = trimmedIdentifier

      // If user typed a roll number without '@', resolve to registered email
      if (!emailToAuth.includes('@')) {
        const { data: resolvedEmail, error: rpcError } = await supabase.rpc(
          'get_email_by_roll_no',
          { p_roll_no: emailToAuth }
        )

        if (resolvedEmail && !rpcError) {
          emailToAuth = resolvedEmail
        } else {
          // Fallback institutional email pattern
          emailToAuth = `${emailToAuth.toLowerCase()}@snsct.org`
        }
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailToAuth,
        password,
      })

      if (error) {
        setErrorMessage(
          error.message === 'Invalid login credentials'
            ? 'Invalid institutional email/roll number or password. Please verify your credentials and try again.'
            : error.message
        )
        setLoading(false)
        return
      }

      if (data?.user) {
        logClientAction(supabase, {
          actionType: 'auth.login',
          category: 'auth',
          description: `${data.user.user_metadata?.full_name || data.user.email} signed into campus portal`,
          metadata: {
            identifier: trimmedIdentifier,
            user_id: data.user.id,
            email: data.user.email,
          },
        })

        await refreshProfile()
        router.push('/')
        router.refresh()
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'An unexpected authentication error occurred.'
      setErrorMessage(msg)
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xl shadow-slate-200/40 dark:shadow-none p-6 sm:p-8 transition-all">
      {/* Header */}
      <div className="text-left">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Institutional Sign In
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Sign in with your student mail id
        </p>
      </div>

      {/* Subtle Divider */}
      <div className="border-b border-slate-100 dark:border-slate-800/80 my-5" />

      {/* Error Alert Banner */}
      {errorMessage && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 flex items-start gap-3 text-red-700 dark:text-red-400 text-sm animate-in fade-in duration-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="leading-snug">{errorMessage}</div>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSignIn} className="space-y-5">
        {/* Input 1: Roll Number / Institutional Email */}
        <div className="space-y-1.5">
          <Label
            htmlFor="identifier"
            className="text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            Roll Number / Institutional Email
          </Label>
          <Input
            id="identifier"
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value)
              if (emailError) {
                setEmailError(false)
                setEmailErrorMessage(null)
              }
            }}
            placeholder="eg., student@snsct.org"
            className={`h-11 px-3.5 text-sm rounded-lg transition-colors ${
              emailError
                ? 'border-red-500 focus-visible:ring-red-500 bg-red-50/20'
                : 'border-slate-300 dark:border-slate-700 focus-visible:ring-blue-600 focus-visible:border-blue-600'
            }`}
          />
          {emailError && (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium pt-0.5">
              {emailErrorMessage || 'Enter your roll number or institutional email'}
            </p>
          )}
        </div>

        {/* Input 2: Account Password */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label
              htmlFor="password"
              className="text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              Account Password
            </Label>
            <button
              type="button"
              onClick={handleForgotPassword}
              className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline transition-colors"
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
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="h-11 pl-3.5 pr-10 text-sm rounded-lg border-slate-300 dark:border-slate-700 focus-visible:ring-blue-600 focus-visible:border-blue-600"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1"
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
          disabled={loading}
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
      </form>
    </div>
  )
}
