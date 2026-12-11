'use client';

import { createClient } from '@/lib/supabase/client';
import { registerCacheReset } from '@/lib/cacheRegistry';
import { LOADING_HIGHLIGHT_PRESET_CATEGORIES } from '@/lib/validations';

export interface SpotlightItem {
  id: string;
  category: string;
  content: string;
  authorSource?: string | null;
}

export interface SpotlightUserPreferences {
  enabled: boolean;
  hoverToPause: boolean;
  disabledCategories: string[];
}

const STORAGE_KEY = 'campus_loading_deck_v1';
const NEWS_SYNC_TS_KEY = 'campus_loading_news_ts_v1';
const NEWS_CACHE_KEY = 'campus_loading_news_items_v1';
const RECENT_IDS_KEY = 'campus_spotlight_recent_ids_v1';
const LAST_SHOWN_ID_KEY = 'campus_spotlight_last_id_v1';
const USER_PREFS_STORAGE_KEY = 'campus_spotlight_user_prefs_v1';
const NEWS_REFRESH_TTL_MS = 10 * 60 * 1000;

function stripControlChars(str: string): string {
  return str.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}

export const SPOTLIGHT_DECK_UPDATED_EVENT = 'campus-spotlight-deck-updated';
export const SPOTLIGHT_PREFS_UPDATED_EVENT = 'campus-spotlight-prefs-updated';
export const PAGE_BUSY_CHANGED_EVENT = 'campus-page-busy-changed';

let activePageBusyCount = 0;

export function isAnyPageBusy(): boolean {
  return activePageBusyCount > 0;
}

export function incrementPageBusy(): () => void {
  activePageBusyCount += 1;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PAGE_BUSY_CHANGED_EVENT));
  }
  let decremented = false;
  return () => {
    if (decremented) return;
    decremented = true;
    activePageBusyCount = Math.max(0, activePageBusyCount - 1);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(PAGE_BUSY_CHANGED_EVENT));
    }
  };
}

export const STARTER_SPOTLIGHT_ITEMS: SpotlightItem[] = [
  {
    id: 'starter-1',
    category: 'Tech Tip',
    content: 'Small pull requests get reviewed twice as fast.',
    authorSource: 'Engineering',
  },
  {
    id: 'starter-2',
    category: 'Tip',
    content: 'Save details once in Autofill for 1-click form fills.',
    authorSource: 'Campus Portal',
  },
  {
    id: 'starter-3',
    category: 'Quote',
    content: 'Make it work, make it right, make it fast.',
    authorSource: 'Kent Beck',
  },
  {
    id: 'starter-4',
    category: 'Advice',
    content: 'Read the error message first; half the fix is there.',
    authorSource: 'Dev Advice',
  },
  {
    id: 'starter-5',
    category: 'Tech Tip',
    content: 'Always verify affected row counts after database writes.',
    authorSource: 'SQL Tip',
  },
  {
    id: 'starter-6',
    category: 'Tip',
    content: 'Open your event pass early for instant QR check-in.',
    authorSource: 'Campus Portal',
  },
  {
    id: 'starter-7',
    category: 'Quote',
    content: 'Simplicity is prerequisite for reliability.',
    authorSource: 'Edsger W. Dijkstra',
  },
  {
    id: 'starter-8',
    category: 'Advice',
    content: 'Test edge cases early before shipping to teammates.',
    authorSource: 'Craft',
  },
];

let memoryDeck: SpotlightItem[] | null = null;
let inflightSyncPromise: Promise<SpotlightItem[]> | null = null;
const warmedRoutes = new Set<string>();

// Tracks only an active, currently visible spotlight so nested Suspense boundaries don't swap it mid-load,
// while clearing immediately when hidden so every new navigation/load gets a fresh random item.
let currentInFlightItem: SpotlightItem | null = null;
let currentInFlightStartedAt = 0;
let lastShownSpotlightId: string | null = null;

export function countSpotlightWords(text: string): number {
  const cleaned = text.trim();
  return cleaned ? cleaned.split(/\s+/).length : 0;
}

export function computeSpotlightReadMs(text: string): number {
  const words = countSpotlightWords(text);
  // Consistent 1.5s–2.0s hold scaled proportionally by sentence length
  const ratio = Math.min(1, Math.max(0, (words - 3) / 13));
  return Math.round(1500 + ratio * 500);
}

export function formatSpotlightHoldSeconds(text: string): string {
  const seconds = computeSpotlightReadMs(text) / 1000;
  return `${seconds.toFixed(1)}s`;
}

export function getCachedSpotlightDeck(): SpotlightItem[] {
  if (memoryDeck && memoryDeck.length > 0) {
    return memoryDeck;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(
            (item): item is SpotlightItem =>
              Boolean(
                item &&
                  typeof item === 'object' &&
                  typeof item.id === 'string' &&
                  item.id.length <= 100 &&
                  typeof item.category === 'string' &&
                  item.category.trim().length > 0 &&
                  item.category.trim().length <= 32 &&
                  typeof item.content === 'string' &&
                  item.content.trim().length > 0 &&
                  item.content.trim().length <= 160 &&
                  (item.authorSource === undefined ||
                    item.authorSource === null ||
                    (typeof item.authorSource === 'string' && item.authorSource.length <= 80))
              )
          );
          if (valid.length > 0) {
            memoryDeck = valid;
            return valid;
          }
        }
      }
    } catch {
      // Ignore malformed localStorage payload
    }
  }
  return STARTER_SPOTLIGHT_ITEMS;
}

function normalizeCategoryKey(category: string): string {
  return category.trim().toLowerCase();
}

export function getSpotlightUserPreferences(): SpotlightUserPreferences {
  if (typeof window === 'undefined') {
    return { enabled: true, hoverToPause: true, disabledCategories: [] };
  }
  try {
    const raw = window.localStorage.getItem(USER_PREFS_STORAGE_KEY);
    if (!raw) {
      return { enabled: true, hoverToPause: true, disabledCategories: [] };
    }
    const parsed = JSON.parse(raw) as Partial<SpotlightUserPreferences>;
    return {
      enabled: parsed.enabled !== false,
      hoverToPause: parsed.hoverToPause !== false,
      disabledCategories: Array.isArray(parsed.disabledCategories)
        ? parsed.disabledCategories
            .filter((c): c is string => typeof c === 'string')
            .map(normalizeCategoryKey)
            .filter(Boolean)
            .slice(0, 50)
        : [],
    };
  } catch {
    return { enabled: true, hoverToPause: true, disabledCategories: [] };
  }
}

export function saveSpotlightUserPreferences(prefs: SpotlightUserPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: SpotlightUserPreferences = {
      enabled: Boolean(prefs.enabled),
      hoverToPause: Boolean(prefs.hoverToPause),
      disabledCategories: Array.from(
        new Set(prefs.disabledCategories.map(normalizeCategoryKey).filter(Boolean))
      ),
    };
    window.localStorage.setItem(
      USER_PREFS_STORAGE_KEY,
      JSON.stringify({
        ...normalized,
        disabledCategories: normalized.disabledCategories.slice(0, 50),
      })
    );
    if (normalized.enabled) {
      delete document.documentElement.dataset.spotlightOff;
    } else {
      document.documentElement.dataset.spotlightOff = '1';
    }
    window.dispatchEvent(new Event(SPOTLIGHT_PREFS_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function getAvailableSpotlightCategories(): string[] {
  const byKey = new Map<string, string>();
  const addCat = (cat: string) => {
    const trimmed = cat.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!byKey.has(key)) {
      byKey.set(key, trimmed);
    }
  };

  for (const preset of LOADING_HIGHLIGHT_PRESET_CATEGORIES) {
    addCat(preset);
  }
  for (const item of getCachedSpotlightDeck()) {
    addCat(item.category);
  }
  return Array.from(byKey.values());
}

function readRecentIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function readLastShownId(): string | null {
  if (lastShownSpotlightId) return lastShownSpotlightId;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LAST_SHOWN_ID_KEY);
  } catch {
    return null;
  }
}

function recordShownId(id: string): void {
  lastShownSpotlightId = id;
  if (typeof window === 'undefined') return;
  try {
    const existing = readRecentIds().filter((item) => item !== id);
    existing.push(id);
    window.localStorage.setItem(RECENT_IDS_KEY, JSON.stringify(existing.slice(-24)));
    window.localStorage.setItem(LAST_SHOWN_ID_KEY, id);
  } catch {
    // Ignore storage errors
  }
}

export function normalizeSpotlightItem(item?: Partial<SpotlightItem> | null): SpotlightItem {
  if (item && typeof item.content === 'string') {
    const cleanedContent = stripControlChars(item.content).slice(0, 160);
    if (cleanedContent.length > 0) {
      const cleanedCategory =
        typeof item.category === 'string'
          ? stripControlChars(item.category).slice(0, 32)
          : '';
      const cleanedSource =
        typeof item.authorSource === 'string'
          ? stripControlChars(item.authorSource).slice(0, 80)
          : '';

      return {
        id: typeof item.id === 'string' && item.id ? item.id : 'fallback-spotlight',
        category: cleanedCategory || 'Campus Note',
        content: cleanedContent,
        authorSource: cleanedSource || null,
      };
    }
  }
  return STARTER_SPOTLIGHT_ITEMS[0];
}

export function pickSpotlightItem(excludeId?: string | null): SpotlightItem | null {
  const prefs = getSpotlightUserPreferences();
  if (!prefs.enabled) return null;

  const fullDeck = getCachedSpotlightDeck();
  if (fullDeck.length === 0) return null;

  const disabledSet = new Set(prefs.disabledCategories);
  const deck =
    disabledSet.size > 0
      ? fullDeck.filter((item) => !disabledSet.has(normalizeCategoryKey(item.category)))
      : fullDeck;

  if (deck.length === 0) return null;

  if (deck.length === 1) {
    const only = normalizeSpotlightItem(deck[0]);
    recordShownId(only.id);
    return only;
  }

  const avoidId = excludeId || readLastShownId();
  const recentSet = new Set(readRecentIds());

  // Prefer unseen items that also differ from the immediately preceding quote
  const freshPool = deck.filter((item) => item.id !== avoidId && !recentSet.has(item.id));
  const fallbackPool = avoidId ? deck.filter((item) => item.id !== avoidId) : deck;
  const source = freshPool.length > 0 ? freshPool : fallbackPool.length > 0 ? fallbackPool : deck;

  if (freshPool.length === 0 && typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(RECENT_IDS_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  const index = Math.floor(Math.random() * source.length);
  const picked = normalizeSpotlightItem(source[index]);
  recordShownId(picked.id);
  return picked;
}

export function getInFlightSpotlightItem(): SpotlightItem | null {
  return currentInFlightItem;
}

export function getInFlightSpotlightState(): { item: SpotlightItem; startedAtMs: number } | null {
  if (!currentInFlightItem) return null;
  return {
    item: currentInFlightItem,
    startedAtMs: currentInFlightStartedAt || Date.now(),
  };
}

export function setInFlightSpotlightItem(item: SpotlightItem | null, startedAtMs?: number): void {
  currentInFlightItem = item ? normalizeSpotlightItem(item) : null;
  currentInFlightStartedAt = currentInFlightItem ? startedAtMs ?? Date.now() : 0;
}

export function acquireSpotlightItem(excludeId?: string | null): SpotlightItem | null {
  if (currentInFlightItem) {
    return currentInFlightItem;
  }
  const next = pickSpotlightItem(excludeId);
  currentInFlightItem = next;
  currentInFlightStartedAt = next ? Date.now() : 0;
  return next;
}

export function retireSpotlightItem(): void {
  currentInFlightItem = null;
  currentInFlightStartedAt = 0;
}

function readCachedNews(): { items: SpotlightItem[]; isFresh: boolean } {
  if (typeof window === 'undefined') {
    return { items: [], isFresh: false };
  }
  try {
    const rawTs = window.localStorage.getItem(NEWS_SYNC_TS_KEY);
    const lastTs = rawTs ? Number(rawTs) : 0;
    const isFresh = Number.isFinite(lastTs) && Date.now() - lastTs < NEWS_REFRESH_TTL_MS;
    const rawItems = window.localStorage.getItem(NEWS_CACHE_KEY);
    const parsed = rawItems ? JSON.parse(rawItems) : [];
    const items = Array.isArray(parsed) ? (parsed as SpotlightItem[]) : [];
    return { items, isFresh };
  } catch {
    return { items: [], isFresh: false };
  }
}

export async function syncSpotlightDeck(forceNewsRefresh = false): Promise<SpotlightItem[]> {
  if (!forceNewsRefresh && inflightSyncPromise) {
    return inflightSyncPromise;
  }

  const runSync = async (): Promise<SpotlightItem[]> => {
    try {
      const supabase = createClient();

      const [{ data: dbRows, error: dbErr }, { data: configRow }] = await Promise.all([
        supabase
          .from('loading_highlights')
          .select('id, category, content, author_source')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('loading_feed_config')
          .select('enable_world_news')
          .eq('id', true)
          .maybeSingle(),
      ]);

      const dbItems: SpotlightItem[] =
        !dbErr && dbRows
          ? dbRows.map((row) => ({
              id: row.id,
              category: row.category,
              content: row.content,
              authorSource: row.author_source,
            }))
          : [];

      const worldNewsEnabled = configRow?.enable_world_news ?? true;
      let newsItems: SpotlightItem[] = [];

      if (worldNewsEnabled) {
        const cachedNews = readCachedNews();
        if (!forceNewsRefresh && cachedNews.isFresh && cachedNews.items.length > 0) {
          newsItems = cachedNews.items;
        } else {
          try {
            const res = await fetch('/api/loading-news', { cache: 'no-store' });
            if (res.ok) {
              const payload = (await res.json()) as {
                enabled?: boolean;
                items?: SpotlightItem[];
              };
              newsItems = Array.isArray(payload.items) ? payload.items : [];
              if (typeof window !== 'undefined') {
                window.localStorage.setItem(NEWS_CACHE_KEY, JSON.stringify(newsItems));
                window.localStorage.setItem(NEWS_SYNC_TS_KEY, String(Date.now()));
              }
            }
          } catch {
            newsItems = cachedNews.items;
          }
        }
      } else if (typeof window !== 'undefined') {
        window.localStorage.removeItem(NEWS_CACHE_KEY);
      }

      const combined = [...dbItems, ...newsItems];
      const nextDeck = combined.length > 0 ? combined : STARTER_SPOTLIGHT_ITEMS;

      memoryDeck = nextDeck;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextDeck));
          window.dispatchEvent(new Event(SPOTLIGHT_DECK_UPDATED_EVENT));
        } catch {
          // Ignore storage quota errors
        }
      }

      return nextDeck;
    } catch {
      return getCachedSpotlightDeck();
    } finally {
      inflightSyncPromise = null;
    }
  };

  inflightSyncPromise = runSync();
  return inflightSyncPromise;
}

export function isRouteWarmed(route: string): boolean {
  return warmedRoutes.has(route);
}

export function markRouteWarmed(route: string): void {
  if (route) {
    warmedRoutes.add(route);
  }
}

export function resetWarmedRoutes(): void {
  warmedRoutes.clear();
  currentInFlightItem = null;
  currentInFlightStartedAt = 0;
  lastShownSpotlightId = null;
}

registerCacheReset(resetWarmedRoutes);
