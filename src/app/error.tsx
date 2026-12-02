'use client'

import React, { useEffect } from 'react'
import {
  CampusStatusScreen,
  isSessionTerminationError,
} from '@/components/feedback/CampusStatusScreen'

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
    <CampusStatusScreen
      mode={isSessionTerminationError(error) ? 'terminated' : 'error'}
      digest={error?.digest}
      onRetry={() => reset()}
    />
  )
}
