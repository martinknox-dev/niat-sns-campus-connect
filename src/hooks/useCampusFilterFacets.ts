'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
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

let cachedClassFacets: CampusClassFacet[] | null = null;
let inflightClassFacets: Promise<CampusClassFacet[]> | null = null;

export function clearCampusFilterFacetsCache() {
  cachedClassFacets = null;
}

async function loadActiveClassFacets(): Promise<CampusClassFacet[]> {
  if (cachedClassFacets) return cachedClassFacets;
  if (inflightClassFacets) return inflightClassFacets;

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

  useEffect(() => {
    let active = true;
    loadActiveClassFacets().then((rows) => {
      if (active) {
        setClasses(rows);
        setIsLoading(false);
      }
    });
    return () => {
      active = false;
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
    isLoading,
  };
}
