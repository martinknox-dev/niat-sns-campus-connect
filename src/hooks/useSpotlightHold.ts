'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  SPOTLIGHT_PREFS_UPDATED_EVENT,
  computeSpotlightReadMs,
  getInFlightSpotlightState,
  getSpotlightUserPreferences,
  pickSpotlightItem,
  retireSpotlightItem,
  setInFlightSpotlightItem,
  type SpotlightItem,
} from '@/lib/loadingSpotlight';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface UseSpotlightHoldOptions {
  /** Whether the underlying async check / navigation is currently busy */
  active: boolean;
  /** When false, skips extending past `active === false` (e.g. warmed routes or error states) */
  allowHold?: boolean;
  /** Inherit active quote & elapsed timer cleanly across login -> shell route handoff */
  inheritInFlight?: boolean;
  /** Keep active quote stored in memory on close/unmount for immediate handoff */
  preserveInFlightOnClose?: boolean;
}

const FADE_OUT_MS = 300;

interface UseSpotlightHoldResult {
  isVisible: boolean;
  shouldRender: boolean;
  isUnderlyingBusy: boolean;
  canContinue: boolean;
  showQuote: boolean;
  hoverToPause: boolean;
  isPaused: boolean;
  durationMs: number;
  cycleKey: number;
  item: SpotlightItem | null;
  setHoverPaused: (hovered: boolean) => void;
  dismissNow: () => void;
}

export function useSpotlightHold({
  active,
  allowHold = true,
  inheritInFlight = false,
  preserveInFlightOnClose = false,
}: UseSpotlightHoldOptions): UseSpotlightHoldResult {
  const [quotesEnabled, setQuotesEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? getSpotlightUserPreferences().enabled : true
  );
  const [hoverToPauseEnabled, setHoverToPauseEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' ? getSpotlightUserPreferences().hoverToPause : true
  );
  // Start null during SSR so static HTML never hardcodes/leaks a disabled quote before hydration.
  const [item, setItem] = useState<SpotlightItem | null>(null);
  const [durationMs, setDurationMs] = useState<number>(0);
  const [cycleKey, setCycleKey] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const cycleOpenRef = useRef(false);
  const lastItemIdRef = useRef<string | null>(null);
  const remainingMsRef = useRef<number>(0);
  const tickStartedAtRef = useRef<number>(0);
  const dismissedCycleRef = useRef(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(false);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const scheduleRemainingTimer = useCallback(
    (ms: number) => {
      clearHoldTimer();
      if (ms <= 0) {
        setIsHolding(false);
        return;
      }
      setIsHolding(true);
      tickStartedAtRef.current = Date.now();
      holdTimerRef.current = setTimeout(() => {
        holdTimerRef.current = null;
        remainingMsRef.current = 0;
        if (mountedRef.current) {
          setIsHolding(false);
        }
      }, ms);
    },
    [clearHoldTimer]
  );

  const dismissNow = useCallback(() => {
    dismissedCycleRef.current = true;
    cycleOpenRef.current = false;
    remainingMsRef.current = 0;
    clearHoldTimer();
    setIsPaused(false);
    setIsHolding(false);
    retireSpotlightItem();
  }, [clearHoldTimer]);

  const setHoverPaused = useCallback(
    (hovered: boolean) => {
      if (!quotesEnabled || !hoverToPauseEnabled || !allowHold || dismissedCycleRef.current) {
        return;
      }
      if (hovered) {
        if (holdTimerRef.current) {
          const elapsed = Date.now() - tickStartedAtRef.current;
          remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
          clearHoldTimer();
        }
        setIsPaused(true);
      } else {
        setIsPaused(false);
        if (remainingMsRef.current > 0) {
          scheduleRemainingTimer(remainingMsRef.current);
        } else {
          setIsHolding(false);
        }
      }
    },
    [quotesEnabled, hoverToPauseEnabled, allowHold, clearHoldTimer, scheduleRemainingTimer]
  );

  const preserveInFlightRef = useRef(preserveInFlightOnClose);
  preserveInFlightRef.current = preserveInFlightOnClose;
  const inheritInFlightRef = useRef(inheritInFlight);
  inheritInFlightRef.current = inheritInFlight;

  useEffect(() => {
    mountedRef.current = true;

    const syncPrefs = () => {
      const prefs = getSpotlightUserPreferences();
      setQuotesEnabled(prefs.enabled);
      setHoverToPauseEnabled(prefs.hoverToPause);
      if (!prefs.enabled || !prefs.hoverToPause) {
        setIsPaused(false);
      }
    };
    syncPrefs();
    window.addEventListener(SPOTLIGHT_PREFS_UPDATED_EVENT, syncPrefs);
    window.addEventListener('storage', syncPrefs);

    return () => {
      mountedRef.current = false;
      window.removeEventListener(SPOTLIGHT_PREFS_UPDATED_EVENT, syncPrefs);
      window.removeEventListener('storage', syncPrefs);
      clearHoldTimer();
      if (!preserveInFlightRef.current) {
        retireSpotlightItem();
      }
    };
  }, [clearHoldTimer]);

  useIsomorphicLayoutEffect(() => {
    // Only pick a new quote & start a cycle when transitioning from a fully closed spotlight.
    // Re-toggling `active` while already visible (or paused on hover) must keep the same quote steady.
    if (active && !cycleOpenRef.current) {
      cycleOpenRef.current = true;
      dismissedCycleRef.current = false;
      setIsPaused(false);

      const prefs = getSpotlightUserPreferences();
      const isEnabled = prefs.enabled;
      const inFlight = inheritInFlightRef.current && isEnabled ? getInFlightSpotlightState() : null;
      const disabledSet = new Set(prefs.disabledCategories);

      if (inFlight && !disabledSet.has(inFlight.item.category.trim().toLowerCase())) {
        const totalDuration = computeSpotlightReadMs(inFlight.item.content);
        const elapsed = Math.max(0, Date.now() - inFlight.startedAtMs);
        const remaining = Math.max(0, totalDuration - elapsed);

        lastItemIdRef.current = inFlight.item.id;
        setItem(inFlight.item);
        setDurationMs(remaining);
        setCycleKey((k) => k + 1);
        remainingMsRef.current = remaining;
        tickStartedAtRef.current = Date.now();
        return;
      }

      const next = isEnabled ? pickSpotlightItem(lastItemIdRef.current) : null;
      const nextDuration = next ? computeSpotlightReadMs(next.content) : 0;
      const now = Date.now();
      if (next) {
        lastItemIdRef.current = next.id;
      }
      setItem(next);
      setDurationMs(nextDuration);
      setCycleKey((k) => k + 1);
      setInFlightSpotlightItem(next, now);

      remainingMsRef.current = nextDuration;
      tickStartedAtRef.current = now;
    }
  }, [active, quotesEnabled]);

  useEffect(() => {
    if (!quotesEnabled || dismissedCycleRef.current) {
      clearHoldTimer();
      remainingMsRef.current = 0;
      setIsHolding(false);
      setIsPaused(false);
      return;
    }

    if (!allowHold) {
      clearHoldTimer();
      setIsHolding(false);
      setIsPaused(false);
      return;
    }

    if (!isPaused && !holdTimerRef.current && remainingMsRef.current > 0) {
      const preAllowElapsed = active ? Math.max(0, Date.now() - tickStartedAtRef.current) : 0;
      const remaining = Math.max(0, remainingMsRef.current - preAllowElapsed);
      remainingMsRef.current = remaining;
      if (remaining > 0) {
        scheduleRemainingTimer(remaining);
      } else {
        setIsHolding(false);
      }
    } else if (!isPaused && remainingMsRef.current <= 0 && !active) {
      setIsHolding(false);
    }
  }, [active, allowHold, quotesEnabled, isPaused, clearHoldTimer, scheduleRemainingTimer]);

  const hasVisibleQuote = quotesEnabled && Boolean(item);
  const effectiveHold = allowHold && hasVisibleQuote && (isHolding || (hoverToPauseEnabled && isPaused));
  const isVisible = active || effectiveHold;
  const [shouldRender, setShouldRender] = useState(isVisible);

  useEffect(() => {
    if (isVisible) {
      setShouldRender(true);
      return;
    }
    const timer = setTimeout(() => {
      setShouldRender(false);
    }, FADE_OUT_MS);
    return () => clearTimeout(timer);
  }, [isVisible]);

  useEffect(() => {
    if (!isVisible) {
      cycleOpenRef.current = false;
      if (!preserveInFlightRef.current) {
        retireSpotlightItem();
      }
    }
  }, [isVisible]);

  return {
    isVisible,
    shouldRender,
    isUnderlyingBusy: active,
    canContinue: !active && effectiveHold && !isPaused,
    showQuote: hasVisibleQuote,
    hoverToPause: hoverToPauseEnabled,
    isPaused: hoverToPauseEnabled && isPaused,
    durationMs,
    cycleKey,
    item,
    setHoverPaused,
    dismissNow,
  };
}
