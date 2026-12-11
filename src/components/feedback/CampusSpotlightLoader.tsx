'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  SPOTLIGHT_PREFS_UPDATED_EVENT,
  computeSpotlightReadMs,
  getSpotlightUserPreferences,
  normalizeSpotlightItem,
  pickSpotlightItem,
  type SpotlightItem,
} from '@/lib/loadingSpotlight';
import { cn } from '@/lib/utils';

export interface CampusSpotlightLoaderProps {
  mode?: 'fullscreen' | 'content' | 'overlay';
  item?: SpotlightItem | null;
  showQuote?: boolean;
  statusText?: string;
  canContinue?: boolean;
  isPaused?: boolean;
  hoverToPause?: boolean;
  durationMs?: number;
  cycleKey?: number;
  onHoverChange?: (hovered: boolean) => void;
  onContinue?: () => void;
  className?: string;
}

function formatSpotlightText(item: SpotlightItem): string {
  const isQuote = /^quotes?$/i.test(item.category.trim());
  if (!isQuote) return item.content;
  const cleaned = item.content.replace(/^["“”'‘’]+|["“”'‘’]+$/g, '').trim();
  return `“${cleaned || item.content}”`;
}

function ObsidianLyricText({
  text,
  isPaused,
  className,
}: {
  text: string;
  isPaused: boolean;
  className: string;
}) {
  const paragraphRef = useRef<HTMLParagraphElement | null>(null);

  // Split into words while keeping single spaces outside word spans so line wrapping never splits mid-word.
  const wordTokens = useMemo(() => {
    const words = text.split(/\s+/).filter(Boolean);
    let runningCharIndex = 0;
    return words.map((word) => {
      const chars = Array.from(word).map((ch) => ({
        ch,
        waveIndex: runningCharIndex++ % 36,
      }));
      runningCharIndex += 1;
      return chars;
    });
  }, [text]);

  // Smoothly decelerate the lyric wave on hover via playbackRate (no CSS animation phase jump),
  // while the page load hold & progress bar remain paused.
  useEffect(() => {
    const el = paragraphRef.current;
    if (!el || typeof el.getAnimations !== 'function') return;
    const rate = isPaused ? 0.35 : 1;
    for (const anim of el.getAnimations({ subtree: true })) {
      anim.playbackRate = rate;
    }
  }, [isPaused, text]);

  return (
    <p
      ref={paragraphRef}
      suppressHydrationWarning
      className={cn(
        'font-sans font-semibold tracking-tight text-on-surface text-balance',
        className
      )}
    >
      {wordTokens.map((chars, wordIdx) => (
        <React.Fragment key={wordIdx}>
          <span className="inline-block whitespace-nowrap">
            {chars.map(({ ch, waveIndex }, charIdx) => (
              <span
                key={charIdx}
                className="spotlight-lyric-char"
                style={{ '--char-index': waveIndex } as React.CSSProperties}
              >
                {ch}
              </span>
            ))}
          </span>
          {wordIdx < wordTokens.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </p>
  );
}

export function CampusSpotlightLoader({
  mode = 'content',
  item,
  showQuote,
  statusText = '',
  canContinue = false,
  isPaused = false,
  hoverToPause,
  durationMs,
  cycleKey = 0,
  onHoverChange,
  onContinue,
  className,
}: CampusSpotlightLoaderProps) {
  const [quotesEnabled, setQuotesEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? getSpotlightUserPreferences().enabled : true
  );
  const [hoverPausePref, setHoverPausePref] = useState<boolean>(() =>
    typeof window !== 'undefined' ? getSpotlightUserPreferences().hoverToPause : true
  );
  const [fallbackItem, setFallbackItem] = useState<SpotlightItem | null>(null);
  const [localPaused, setLocalPaused] = useState(false);

  useEffect(() => {
    const syncPrefs = () => {
      const prefs = getSpotlightUserPreferences();
      setQuotesEnabled(prefs.enabled);
      setHoverPausePref(prefs.hoverToPause);
      if (!prefs.enabled || !prefs.hoverToPause) {
        setLocalPaused(false);
      }
    };
    syncPrefs();
    window.addEventListener(SPOTLIGHT_PREFS_UPDATED_EVENT, syncPrefs);
    window.addEventListener('storage', syncPrefs);
    return () => {
      window.removeEventListener(SPOTLIGHT_PREFS_UPDATED_EVENT, syncPrefs);
      window.removeEventListener('storage', syncPrefs);
    };
  }, []);

  const rawItem = item !== undefined ? item : fallbackItem;
  const shouldShowQuote = Boolean((showQuote ?? quotesEnabled) && rawItem);
  const allowHoverPause = (hoverToPause ?? hoverPausePref) && shouldShowQuote;
  const effectivePaused = allowHoverPause && (onHoverChange ? isPaused : localPaused);

  useEffect(() => {
    if (!(showQuote ?? quotesEnabled) || item !== undefined) return;
    setFallbackItem(pickSpotlightItem());
  }, [showQuote, quotesEnabled, item]);

  const handleMouseEnter = () => {
    if (!allowHoverPause) return;
    if (onHoverChange) onHoverChange(true);
    else setLocalPaused(true);
  };

  const handleMouseLeave = () => {
    if (!allowHoverPause) return;
    if (onHoverChange) onHoverChange(false);
    else setLocalPaused(false);
  };

  const displayItem = normalizeSpotlightItem(rawItem);
  const displayQuote = formatSpotlightText(displayItem);
  const resolvedDurationMs = durationMs ?? computeSpotlightReadMs(displayItem.content);
  const safeStatus = (canContinue ? 'Ready' : statusText).trim();
  const isLongSentence = displayQuote.length > 72;

  const wrapperClass =
    mode === 'fullscreen'
      ? 'min-h-dvh w-full bg-surface text-on-surface flex items-center justify-center'
      : mode === 'overlay'
        ? 'w-full flex flex-col justify-center text-left'
        : 'min-h-[calc(100dvh-4rem)] h-full w-full flex items-center justify-center';

  const canvasClass =
    mode === 'overlay'
      ? 'w-full max-w-md space-y-5'
      : 'w-full max-w-5xl mx-auto px-6 sm:px-12 lg:px-16 py-12 sm:py-16 space-y-6 sm:space-y-8';

  const quoteSizeClass =
    mode === 'overlay'
      ? isLongSentence
        ? 'text-lg sm:text-xl leading-snug'
        : 'text-xl sm:text-2xl leading-snug'
      : isLongSentence
        ? 'text-xl sm:text-3xl lg:text-[2.15rem] leading-[1.28]'
        : 'text-2xl sm:text-4xl lg:text-[2.75rem] leading-[1.18]';

  // Sleek minimal ColorOS-glow progress bar (when quotes disabled or inside route Suspense boundaries)
  if (!shouldShowQuote) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(wrapperClass, className)}
      >
        <div
          className={cn(
            mode === 'overlay' ? 'w-full max-w-md' : 'w-full max-w-md mx-auto px-6',
            'space-y-2.5'
          )}
        >
          {safeStatus && (
            <p className="text-xs font-medium text-on-surface-variant text-center tracking-wide">
              {safeStatus}
            </p>
          )}
          <div className="h-[3px] w-full rounded-full bg-surface-container-high/80 overflow-hidden">
            <div className="h-full rounded-full spotlight-glow-bar animate-spotlight-progress" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(wrapperClass, className)}
    >
      <div className={canvasClass}>
        {/* Generous stable hit target prevents pointer oscillation along quote edges */}
        <div
          data-spotlight-quote="true"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          className="-mx-3 -my-2 px-3 py-2 rounded-2xl space-y-5 sm:space-y-6 select-none"
        >
          {displayItem.category && (
            <div>
              <span
                suppressHydrationWarning
                className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-mono font-semibold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20"
              >
                {displayItem.category}
              </span>
            </div>
          )}

          <div className="space-y-3 sm:space-y-4">
            <ObsidianLyricText
              text={displayQuote}
              isPaused={effectivePaused}
              className={quoteSizeClass}
            />

            {displayItem.authorSource && (
              <p
                suppressHydrationWarning
                className="text-xs sm:text-sm font-mono text-on-surface-variant"
              >
                — {displayItem.authorSource}
              </p>
            )}
          </div>
        </div>

        {/* ColorOS Glow Progress Bar — hides smoothly on hover without shifting layout height */}
        <div
          className={cn(
            'space-y-2.5 pt-2 transition-opacity duration-200',
            mode === 'overlay' ? 'w-full' : 'max-w-md',
            effectivePaused ? 'opacity-0 pointer-events-none' : 'opacity-100'
          )}
        >
          {safeStatus && (
            <p className="text-xs font-medium text-on-surface-variant tracking-wide">
              {safeStatus}
            </p>
          )}

          <div className="h-[3.5px] w-full rounded-full bg-surface-container-high/75 overflow-visible relative">
            {resolvedDurationMs > 0 ? (
              <div
                key={`${displayItem.id}-${cycleKey}`}
                data-paused={effectivePaused ? 'true' : 'false'}
                style={{ '--spotlight-duration': `${resolvedDurationMs}ms` } as React.CSSProperties}
                className="h-full w-full rounded-full spotlight-glow-bar spotlight-countdown-bar"
              />
            ) : (
              <div className="h-full rounded-full spotlight-glow-bar animate-spotlight-progress" />
            )}
          </div>

          <div
            className={cn(
              'pt-1 min-h-9 flex items-center justify-start transition-opacity duration-150',
              canContinue && onContinue && !effectivePaused
                ? 'opacity-100'
                : 'opacity-0 pointer-events-none'
            )}
          >
            {onContinue && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                tabIndex={canContinue && !effectivePaused ? 0 : -1}
                onClick={onContinue}
                className="h-8 px-3 text-xs font-semibold text-primary hover:bg-primary/10 gap-1.5 -ml-3"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
