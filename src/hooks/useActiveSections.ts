'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { registerCacheReset } from '@/lib/cacheRegistry';
import { subscribeClassesRealtime } from '@/hooks/useCampusFilterFacets';
import { extractDistinctOptions } from '@/lib/filterUtils';

const DEFAULT_SECTIONS = ['A', 'B'] as const;

let cachedSections: string[] | null = null;
let inflightPromise: Promise<string[]> | null = null;

export function clearActiveSectionsCache() {
  cachedSections = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('campus-sections-changed'));
  }
}

registerCacheReset(clearActiveSectionsCache);

async function fetchActiveClassSections(force = false): Promise<string[]> {
  if (!force && cachedSections && cachedSections.length > 0) {
    return cachedSections;
  }
  if (!force && inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('classes')
        .select('section, status')
        .eq('status', 'active')
        .order('section', { ascending: true });

      if (!error && data && data.length > 0) {
        const unique = extractDistinctOptions(
          data.map((row) => row.section),
          { uppercase: true }
        );
        if (unique.length > 0) {
          cachedSections = unique;
          return unique;
        }
      }
    } catch {
      // Fallback safely to ['A', 'B']
    }
    return [...DEFAULT_SECTIONS];
  })().finally(() => {
    inflightPromise = null;
  });

  return inflightPromise;
}

export function useActiveSections(): string[] {
  const [sections, setSections] = useState<string[]>(() =>
    cachedSections && cachedSections.length > 0
      ? cachedSections
      : [...DEFAULT_SECTIONS]
  );

  useEffect(() => {
    let active = true;
    fetchActiveClassSections().then((resolved) => {
      if (active) {
        setSections(resolved);
      }
    });

    const handleReload = () => {
      cachedSections = null;
      void fetchActiveClassSections(true).then((resolved) => {
        if (active) {
          setSections(resolved);
        }
      });
    };

    const unsubscribeRealtime = subscribeClassesRealtime();
    window.addEventListener('campus-sections-changed', handleReload);
    window.addEventListener('campus-classes-changed', handleReload);
    return () => {
      active = false;
      unsubscribeRealtime();
      window.removeEventListener('campus-sections-changed', handleReload);
      window.removeEventListener('campus-classes-changed', handleReload);
    };
  }, []);

  return sections;
}
