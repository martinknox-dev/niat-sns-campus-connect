'use client';

import { useEffect, useState } from 'react';
import {
  PAGE_BUSY_CHANGED_EVENT,
  incrementPageBusy,
  isAnyPageBusy,
} from '@/lib/loadingSpotlight';

/**
 * Registers an active page skeleton or async view blocker while `isBusy` is true so
 * the Spotlight loader keeps covering until the page is ready instead of flashing a second skeleton.
 */
export function useTrackPageBusy(isBusy = true): void {
  useEffect(() => {
    if (!isBusy) return;
    return incrementPageBusy();
  }, [isBusy]);
}

/**
 * Subscribes to active page skeletons while `enabled` is true, with a safety timeout cap.
 */
export function useIsAnyPageBusy(enabled: boolean, maxWaitMs = 6000): boolean {
  const [busy, setBusy] = useState<boolean>(() => (enabled ? isAnyPageBusy() : false));

  useEffect(() => {
    if (!enabled) {
      setBusy(false);
      return;
    }

    let timedOut = false;
    const sync = () => {
      if (!timedOut) {
        setBusy(isAnyPageBusy());
      }
    };
    sync();

    const safetyTimer = setTimeout(() => {
      timedOut = true;
      setBusy(false);
    }, maxWaitMs);

    window.addEventListener(PAGE_BUSY_CHANGED_EVENT, sync);
    return () => {
      clearTimeout(safetyTimer);
      window.removeEventListener(PAGE_BUSY_CHANGED_EVENT, sync);
    };
  }, [enabled, maxWaitMs]);

  return busy;
}
