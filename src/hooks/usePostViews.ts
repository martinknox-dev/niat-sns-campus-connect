'use client';

import { useState, useEffect, useCallback, useMemo, type RefObject } from 'react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';

export type PostTargetType =
  | 'notice'
  | 'event'
  | 'form'
  | 'opportunity'
  | 'showcase'
  | 'team'
  | 'resource'
  | 'media';

export interface PostViewStat {
  uniqueViewers: number;
  totalViews: number;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidPostUuid(id?: string | null): id is string {
  return Boolean(id && UUID_REGEX.test(id));
}

// Session-level deduplication so scrolling or toggling doesn't spam view increments
const recordedSessionViews = new Set<string>();

export function usePostViews(targetType: PostTargetType, postIds: string[]) {
  const { user, isStudent } = useAuth();
  const [supabase] = useState(() => createClient());
  const [statsById, setStatsById] = useState<Record<string, PostViewStat>>({});

  const canSeeViewAnalytics = Boolean(user?.id && !isStudent);

  const validIdsKey = useMemo(() => {
    const unique = Array.from(new Set(postIds.filter((id) => isValidPostUuid(id)))).sort();
    return unique.join(',');
  }, [postIds]);

  const fetchCounts = useCallback(async () => {
    if (!canSeeViewAnalytics || !validIdsKey) {
      setStatsById({});
      return;
    }

    const ids = validIdsKey.split(',');
    const { data, error } = await supabase.rpc('get_post_view_counts', {
      p_target_type: targetType,
      p_target_ids: ids,
    });

    if (!error && Array.isArray(data)) {
      const next: Record<string, PostViewStat> = {};
      for (const row of data) {
        next[row.target_id] = {
          uniqueViewers: row.unique_viewers ?? 0,
          totalViews: row.total_views ?? 0,
        };
      }
      setStatsById(next);
    }
  }, [canSeeViewAnalytics, supabase, targetType, validIdsKey]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  const recordView = useCallback(
    async (postId?: string | null) => {
      if (!user?.id || !isValidPostUuid(postId)) return;

      const sessionKey = `${user.id}:${targetType}:${postId}`;
      if (recordedSessionViews.has(sessionKey)) return;
      recordedSessionViews.add(sessionKey);

      const { data, error } = await supabase.rpc('record_post_view', {
        p_target_type: targetType,
        p_target_id: postId,
      });

      if (!error && data && typeof data === 'object' && !Array.isArray(data)) {
        const parsed = data as { unique_viewers?: number | null; total_views?: number | null };
        if (
          canSeeViewAnalytics &&
          typeof parsed.unique_viewers === 'number' &&
          typeof parsed.total_views === 'number'
        ) {
          setStatsById((prev) => ({
            ...prev,
            [postId]: {
              uniqueViewers: parsed.unique_viewers!,
              totalViews: parsed.total_views!,
            },
          }));
        }
      }
    },
    [canSeeViewAnalytics, supabase, targetType, user?.id]
  );

  return {
    canSeeViewAnalytics,
    statsById,
    recordView,
    refreshCounts: fetchCounts,
  };
}

/**
 * Automatically records a post view once when its card stays visible in viewport for 600ms.
 */
export function useTrackPostViewOnVisible(
  ref: RefObject<HTMLElement | null>,
  postId: string | null | undefined,
  recordView: (id?: string | null) => Promise<void> | void,
  enabled = true
) {
  useEffect(() => {
    if (!enabled || !isValidPostUuid(postId) || !ref.current) return;
    const el = ref.current;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          if (!timer) {
            timer = setTimeout(() => {
              recordView(postId);
            }, 600);
          }
        } else if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: 0.45 }
    );

    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [enabled, postId, recordView, ref]);
}
