'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const DEFAULT_SECTIONS = ['A', 'B'] as const;

let cachedSections: string[] | null = null;
let inflightPromise: Promise<string[]> | null = null;

async function fetchActiveClassSections(): Promise<string[]> {
  if (cachedSections && cachedSections.length > 0) {
    return cachedSections;
  }
  if (inflightPromise) {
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
        const unique = Array.from(
          new Set(
            data
              .map((row) => (row.section || '').trim().toUpperCase())
              .filter(Boolean)
          )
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
    return () => {
      active = false;
    };
  }, []);

  return sections;
}
