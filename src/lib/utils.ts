import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getInitials(name?: string | null, fallback: string = 'CU'): string {
  if (!name || !name.trim()) return fallback;
  const clean = name.replace(/[-_]+/g, ' ').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) {
    return words[0].slice(0, Math.min(3, words[0].length)).toUpperCase();
  }
  return words
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join('');
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(id?: string | null): id is string {
  return Boolean(id && UUID_REGEX.test(id));
}

export function getErrorMessage(
  error: unknown,
  fallback = 'An unexpected error occurred.'
): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim()) {
    return error;
  }
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) {
      return msg;
    }
  }
  return fallback;
}

export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;

  if (trimmed.startsWith('/api/drive/')) {
    if (trimmed.startsWith('//') || trimmed.includes('..')) return null;
    if (/^\/api\/drive\/[a-zA-Z0-9_\-/?=&.%+]+$/.test(trimmed)) {
      return trimmed;
    }
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatEventSlotsInfo(
  registeredCount: number,
  slotsCapacity?: number | null
): { isWaitlist: boolean; slotsInfo: string } {
  if (slotsCapacity === null || slotsCapacity === undefined) {
    return { isWaitlist: false, slotsInfo: 'Open Entry' };
  }
  const safeCount = Math.max(0, registeredCount || 0);
  const isWaitlist = safeCount >= slotsCapacity;
  return {
    isWaitlist,
    slotsInfo: isWaitlist ? 'Waitlist' : `${safeCount}/${slotsCapacity} slots`,
  };
}

export function formatFallbackInstitutionalEmail(rollNo?: string | null): string {
  const cleanRoll = rollNo?.trim();
  return cleanRoll ? `${cleanRoll.toLowerCase()}@snsct.edu.in` : 'student@snsct.edu.in';
}

/**
 * Evaluates whether a notice or compliance form targets the given student profile,
 * checking specific target_class_ids first and falling back to target_section.
 */
export function matchesTargetAudience(params: {
  targetSection?: string | null;
  targetClassIds?: string[] | null;
  userSection?: string | null;
  userClassId?: string | null;
}): boolean {
  const { targetSection, targetClassIds, userSection, userClassId } = params;
  if (Array.isArray(targetClassIds) && targetClassIds.length > 0) {
    return Boolean(userClassId && targetClassIds.includes(userClassId));
  }
  const normalizedTarget = (targetSection || 'ALL').trim().toUpperCase();
  if (normalizedTarget === 'ALL') return true;
  if (!userSection) return false;
  return normalizedTarget === userSection.trim().toUpperCase();
}

export function slugify(text: string, separator: '-' | '_' = '-'): string {
  const escaped = separator === '_' ? '_' : '-';
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, separator)
    .replace(new RegExp(`^${escaped}+|${escaped}+$`, 'g'), '');
}

/**
 * Escapes CSV cells per RFC 4180 and triggers a browser file download cleanly.
 */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  if (typeof window === 'undefined') return;
  const escapeCell = (val: string | number | null | undefined) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
