'use client'

import React, { useEffect, useState } from 'react'
import Image from 'next/image'
import { GeminiImagePlaceholder } from '@/components/shared/CampusImage'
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
  const [imageLoaded, setImageLoaded] = useState(false)

  useEffect(() => {
    setImageError(false)
    setImageLoaded(false)
  }, [avatarUrl])

  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-7 h-7 text-[11px]',
    md: 'w-8 h-8 text-xs',
    lg: 'w-10 h-10 text-sm',
    xl: 'w-12 h-12 text-base',
  }[size]

  const pixelSize = AVATAR_SIZE_PIXELS[size]
  const showImage = Boolean(avatarUrl && !imageError)

  return (
    <div
      className={`relative ${sizeClasses} rounded-full bg-primary/10 text-primary font-semibold flex items-center justify-center font-sans ring-2 ring-primary/20 shrink-0 select-none overflow-hidden ${className}`}
      title={name}
      aria-label={name}
    >
      {showImage && !imageLoaded && <GeminiImagePlaceholder variant="subtle" />}
      <span className="relative z-10" aria-hidden={showImage && imageLoaded}>
        {getInitials(name)}
      </span>
      {showImage && avatarUrl && (
        <Image
          src={avatarUrl}
          alt={name || 'Avatar'}
          width={pixelSize}
          height={pixelSize}
          unoptimized
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageError(true)}
          className={`absolute inset-0 z-20 w-full h-full object-cover transition-opacity duration-300 ${
            imageLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  )
}
