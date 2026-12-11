'use client';

import React, { useEffect, useState } from 'react';
import Image, { type ImageProps } from 'next/image';
import { cn } from '@/lib/utils';

export type GeminiLoaderVariant = 'gemini' | 'subtle';

interface GeminiImagePlaceholderProps {
  variant?: GeminiLoaderVariant;
  className?: string;
}

/**
 * Soothing multi-tone iridescent gradient + soft light sweep placeholder for loading images.
 */
export function GeminiImagePlaceholder({
  variant = 'gemini',
  className,
}: GeminiImagePlaceholderProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'absolute inset-0 overflow-hidden bg-surface-container/75 pointer-events-none',
        className
      )}
    >
      <div
        className={cn(
          'absolute inset-0 gemini-image-aura',
          variant === 'subtle' && 'opacity-70'
        )}
      />
      <div
        className={cn(
          'absolute inset-y-0 w-1/2 gemini-image-sheen',
          variant === 'subtle' && 'opacity-60'
        )}
      />
    </div>
  );
}

export interface CampusImageProps extends Omit<ImageProps, 'src' | 'onLoad' | 'onError'> {
  src: string;
  fallbackSrc?: string | null;
  loaderVariant?: GeminiLoaderVariant;
  fallbackElement?: React.ReactNode;
  containerClassName?: string;
  onImageLoaded?: () => void;
  onImageError?: () => void;
}

/**
 * Shared image component with soothing iridescent loading skeleton, smooth reveal,
 * automatic src reset handling, and optional fallback URL/UI recovery.
 */
export function CampusImage({
  src,
  fallbackSrc,
  loaderVariant = 'gemini',
  fallbackElement,
  containerClassName,
  className,
  alt,
  fill,
  onImageLoaded,
  onImageError,
  ...rest
}: CampusImageProps) {
  const [useFallback, setUseFallback] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    setUseFallback(false);
    setIsLoaded(false);
    setHasFailed(false);
  }, [src, fallbackSrc]);

  const resolvedSrc = useFallback && fallbackSrc ? fallbackSrc : src;

  if (hasFailed) {
    return (
      <>
        {fallbackElement ?? (
          <div
            aria-label={alt}
            className={cn(
              'bg-surface-container text-on-surface-variant flex items-center justify-center',
              fill ? 'absolute inset-0' : 'w-full h-full',
              containerClassName
            )}
          />
        )}
      </>
    );
  }

  return (
    <div
      className={cn(
        fill ? 'absolute inset-0' : 'relative inline-block overflow-hidden',
        containerClassName
      )}
    >
      {!isLoaded && <GeminiImagePlaceholder variant={loaderVariant} />}
      <Image
        {...rest}
        src={resolvedSrc}
        alt={alt}
        fill={fill}
        onLoad={() => {
          setIsLoaded(true);
          onImageLoaded?.();
        }}
        onError={() => {
          if (fallbackSrc && !useFallback) {
            setIsLoaded(false);
            setUseFallback(true);
          } else {
            setHasFailed(true);
            onImageError?.();
          }
        }}
        className={cn(
          'transition-all duration-300 ease-out',
          isLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.015]',
          className
        )}
      />
    </div>
  );
}
