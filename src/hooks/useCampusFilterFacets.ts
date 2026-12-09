'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { registerCacheReset } from '@/lib/cacheRegistry';
import { extractDistinctOptions, shouldShowFilter } from '@/lib/filterUtils';

export interface CampusClassFacet {
  id: string;
  department: string;
  batch_label: string;
  current_year: number;
  current_semester: number;
  section: string;
  status: string;
}

export function formatClassLabel(
  c: Pick<CampusClassFacet, 'current_year' | 'section' | 'department' | 'batch_label'>,
  compact = false
): string {
  if (compact) {
    return `Sec ${c.section} (${c.department})`;
  }
  return `Year ${c.current_year} • Sec ${c.section} (${c.department} · ${c.batch_label})`;
}

let cachedClassFacets: CampusClassFacet[] | null = null;
let inflightClassFacets: Promise<CampusClassFacet[]> | null = null;

export function clearCampusFilterFacetsCache() {
  cachedClassFacets = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('campus-classes-changed'));
  }
}

registerCacheReset(clearCampusFilterFacetsCache);

let classesRealtimeSubscribers = 0;
let classesRealtimeChannel: RealtimeChannel | null = null;
let classesRealtimeTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Maintains a shared reference-counted Realtime listener on public.classes
 * so cross-tab/cross-user class mutations keep section & class facets fresh.
 */
export function subscribeClassesRealtime(): () => void {
  if (typeof window === 'undefined') return () => {};
  classesRealtimeSubscribers += 1;

  if (classesRealtimeSubscribers === 1 && !classesRealtimeChannel) {
    const supabase = createClient();
    classesRealtimeChannel = supabase
      .channel('realtime:global_classes_sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'classes' },
        () => {
          if (classesRealtimeTimer) clearTimeout(classesRealtimeTimer);
          classesRealtimeTimer = setTimeout(() => {
            classesRealtimeTimer = null;
            clearCampusFilterFacetsCache();
          }, 350);
        }
      )
      .subscribe();
  }

  return () => {
    classesRealtimeSubscribers = Math.max(0, classesRealtimeSubscribers - 1);
    if (classesRealtimeSubscribers === 0 && classesRealtimeChannel) {
      if (classesRealtimeTimer) {
        clearTimeout(classesRealtimeTimer);
        classesRealtimeTimer = null;
      }
      const supabase = createClient();
      void supabase.removeChannel(classesRealtimeChannel);
      classesRealtimeChannel = null;
    }
  };
}

async function loadActiveClassFacets(force = false): Promise<CampusClassFacet[]> {
  if (!force && cachedClassFacets) return cachedClassFacets;
  if (!force && inflightClassFacets) return inflightClassFacets;

  inflightClassFacets = (async () => {
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('classes')
        .select('id, department, batch_label, current_year, current_semester, section, status')
        .eq('status', 'active')
        .order('current_year', { ascending: true })
        .order('section', { ascending: true });

      if (!error && data) {
        cachedClassFacets = data as CampusClassFacet[];
        return cachedClassFacets;
      }
    } catch {
      // Non-blocking fallback
    }
    return [];
  })().finally(() => {
    inflightClassFacets = null;
  });

  return inflightClassFacets;
}

export function useCampusFilterFacets() {
  const [classes, setClasses] = useState<CampusClassFacet[]>(() => cachedClassFacets || []);
  const [isLoading, setIsLoading] = useState(() => !cachedClassFacets);

  const refreshClasses = useCallback(async () => {
    const rows = await loadActiveClassFacets(true);
    setClasses(rows);
    setIsLoading(false);
    return rows;
  }, []);

  useEffect(() => {
    let active = true;
    loadActiveClassFacets().then((rows) => {
      if (active) {
        setClasses(rows);
        setIsLoading(false);
      }
    });

    const handleChange = () => {
      void loadActiveClassFacets(true).then((rows) => {
        if (active) {
          setClasses(rows);
          setIsLoading(false);
        }
      });
    };

    const unsubscribeRealtime = subscribeClassesRealtime();
    window.addEventListener('campus-classes-changed', handleChange);
    return () => {
      active = false;
      unsubscribeRealtime();
      window.removeEventListener('campus-classes-changed', handleChange);
    };
  }, []);

  const sections = useMemo(
    () => extractDistinctOptions(classes.map((c) => c.section), { uppercase: true }),
    [classes]
  );
  const years = useMemo(
    () => extractDistinctOptions(classes.map((c) => c.current_year), { numericSort: true }),
    [classes]
  );
  const batches = useMemo(
    () => extractDistinctOptions(classes.map((c) => c.batch_label)).reverse(),
    [classes]
  );
  const departments = useMemo(
    () => extractDistinctOptions(classes.map((c) => c.department)),
    [classes]
  );

  const classById = useMemo(() => {
    const map = new Map<string, CampusClassFacet>();
    for (const c of classes) {
      map.set(c.id, c);
    }
    return map;
  }, [classes]);

  return {
    classes,
    classById,
    sections,
    years,
    batches,
    departments,
    showSectionFilter: shouldShowFilter(sections),
    showYearFilter: shouldShowFilter(years),
    showBatchFilter: shouldShowFilter(batches),
    showDepartmentFilter: shouldShowFilter(departments),
    showClassFilter: shouldShowFilter(classes),
    refreshClasses,
    isLoading,
  };
}
