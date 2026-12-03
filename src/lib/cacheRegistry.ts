const cacheResetCallbacks = new Set<() => void>();

/**
 * Registers a module-level memory cache reset handler to run on sign-out.
 * Keeps cache invalidation decoupled without introducing circular imports.
 */
export function registerCacheReset(resetFn: () => void): void {
  cacheResetCallbacks.add(resetFn);
}

export function clearAllMemoryCaches(): void {
  cacheResetCallbacks.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore cache reset failures
    }
  });
}
