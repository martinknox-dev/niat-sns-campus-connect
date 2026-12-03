'use client'

import React, { useEffect } from 'react'
import { Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import {
  CampusStatusScreen,
  isSessionTerminationError,
} from '@/components/feedback/CampusStatusScreen'
import { applyThemeClass } from '@/lib/theme'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Unhandled Global App Error:', error)
    try {
      applyThemeClass()
    } catch {
      // Ignore theme storage errors in restricted contexts
    }
  }, [error])

  const terminated = isSessionTerminationError(error)

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-surface font-sans text-on-surface antialiased overflow-x-hidden">
        <CampusStatusScreen
          mode={terminated ? 'terminated' : 'error'}
          digest={error?.digest}
          onRetry={() => reset()}
        />
      </body>
    </html>
  )
}
