'use client';

import { useEffect, useRef } from 'react';

export interface UseHashHighlightOptions {
  prefix: string;
  enabled?: boolean;
  delayMs?: number;
  highlightDurationMs?: number;
  onBeforeHighlight?: (elementId: string) => void;
  deps?: ReadonlyArray<unknown>;
}

export function useHashHighlight({
  prefix,
  enabled = true,
  delayMs = 250,
  highlightDurationMs = 1800,
  onBeforeHighlight,
  deps = [],
}: UseHashHighlightOptions) {
  const onBeforeRef = useRef(onBeforeHighlight);
  onBeforeRef.current = onBeforeHighlight;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    let clearTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerHighlight = () => {
      const hash = window.location.hash;
      if (!hash || !hash.startsWith(prefix)) return;

      const elementId = hash.slice(1);
      onBeforeRef.current?.(elementId);

      if (scrollTimer) clearTimeout(scrollTimer);
      if (clearTimer) clearTimeout(clearTimer);

      scrollTimer = setTimeout(() => {
        const el = document.getElementById(elementId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('animate-double-blink');
          clearTimer = setTimeout(() => {
            el.classList.remove('animate-double-blink');
          }, highlightDurationMs);
        }
      }, delayMs);
    };

    triggerHighlight();
    window.addEventListener('hashchange', triggerHighlight);
    return () => {
      window.removeEventListener('hashchange', triggerHighlight);
      if (scrollTimer) clearTimeout(scrollTimer);
      if (clearTimer) clearTimeout(clearTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefix, enabled, delayMs, highlightDurationMs, ...deps]);
}
