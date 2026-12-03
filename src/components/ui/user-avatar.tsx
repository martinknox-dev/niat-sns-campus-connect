'use client'

import React, { useState } from 'react'
import Image from 'next/image'
import { getInitials } from '@/lib/utils'

export { getInitials }

interface UserAvatarProps {
  name: string
  avatarUrl?: string | null
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

const AVATAR_SIZE_PIXELS = {
  xs: 24,
  sm: 28,
  md: 32,
  lg: 40,
  xl: 48,
} as const

export function UserAvatar({
  name,
  avatarUrl,
  size = 'md',
  className = '',
}: UserAvatarProps) {
  const [imageError, setImageError] = useState(false)

  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-7 h-7 text-[11px]',
    md: 'w-8 h-8 text-xs',
    lg: 'w-10 h-10 text-sm',
    xl: 'w-12 h-12 text-base',
  }[size]

  const pixelSize = AVATAR_SIZE_PIXELS[size]

  if (avatarUrl && !imageError) {
    return (
      <Image
        src={avatarUrl}
        alt={name || 'Avatar'}
        width={pixelSize}
        height={pixelSize}
        unoptimized
        onError={() => setImageError(true)}
        className={`${sizeClasses} rounded-full object-cover ring-2 ring-primary/20 shrink-0 ${className}`}
      />
    )
  }

  return (
    <div
      className={`${sizeClasses} rounded-full bg-primary/10 text-primary font-semibold flex items-center justify-center font-sans ring-2 ring-primary/20 shrink-0 select-none ${className}`}
      title={name}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  )
}
