/**
 * Shared dynamic filter helpers.
 * Core rule: Only show a filter facet when there are > 1 distinct options.
 */

export function extractDistinctOptions(
  values: Array<string | number | null | undefined>,
  options?: { uppercase?: boolean; numericSort?: boolean }
): string[] {
  const seen = new Set<string>();
  for (const raw of values) {
    if (raw === null || raw === undefined) continue;
    const str = String(raw).trim();
    if (!str) continue;
    seen.add(options?.uppercase ? str.toUpperCase() : str);
  }
  const arr = Array.from(seen);
  if (options?.numericSort) {
    return arr.sort((a, b) => Number(a) - Number(b));
  }
  return arr.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}

export function shouldShowFilter(options: readonly unknown[] | number): boolean {
  if (typeof options === 'number') {
    return options > 1;
  }
  return options.length > 1;
}

export interface FacetOption {
  value: string;
  label: string;
  count?: number;
}

export function buildFacetOptions(
  values: Array<string | null | undefined>,
  labelFormatter?: (val: string) => string
): FacetOption[] {
  const counts = new Map<string, number>();
  for (const raw of values) {
    if (!raw) continue;
    const clean = raw.trim();
    if (!clean) continue;
    counts.set(clean, (counts.get(clean) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
    .map(([value, count]) => ({
      value,
      label: labelFormatter ? labelFormatter(value) : value,
      count,
    }));
}
