'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Eye, Search, Loader2, Users } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { formatRelativeTime } from '@/lib/dateUtils';
import {
  isValidPostUuid,
  useTrackPostViewOnVisible,
  type PostTargetType,
  type PostViewStat,
} from '@/hooks/usePostViews';
import { cn } from '@/lib/utils';

interface ViewerRecord {
  id: string;
  viewer_id: string;
  view_count: number;
  first_viewed_at: string;
  last_viewed_at: string;
  viewer: {
    id: string;
    full_name: string;
    roll_no: string | null;
    section: string | null;
    system_role: string;
    avatar_url: string | null;
    class_id?: string | null;
  } | null;
}

export interface PostViewersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: PostTargetType;
  targetId: string;
  targetTitle: string;
  initialTotalViews?: number;
}

export function PostViewersDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  targetTitle,
  initialTotalViews,
}: PostViewersDialogProps) {
  const { isStudent, isScopedClassRep, repClassIds } = useAuth();
  const [supabase] = useState(() => createClient());
  const [viewers, setViewers] = useState<ViewerRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || isStudent || !isValidPostUuid(targetId)) return;

    let cancelled = false;
    setIsLoading(true);
    setErrorMsg(null);

    supabase
      .from('post_views')
      .select(`
        id,
        viewer_id,
        view_count,
        first_viewed_at,
        last_viewed_at
      `)
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .order('last_viewed_at', { ascending: false })
      .then(async ({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setErrorMsg(error.message || 'Unable to load viewers.');
          setViewers([]);
          setIsLoading(false);
          return;
        }

        const rawList = data || [];
        const viewerIds = Array.from(new Set(rawList.map((r) => r.viewer_id).filter(Boolean)));
        type DirectoryProfile = NonNullable<ViewerRecord['viewer']>;
        const dirMap = new Map<string, DirectoryProfile>();

        if (viewerIds.length > 0) {
          const { data: dirData } = await supabase
            .from('public_profile_directory')
            .select('id, full_name, roll_no, section, system_role, avatar_url, class_id')
            .in('id', viewerIds);

          (dirData || []).forEach((p) => {
            if (p.id && p.full_name && p.system_role) {
              dirMap.set(p.id, {
                id: p.id,
                full_name: p.full_name,
                roll_no: p.roll_no,
                section: p.section,
                system_role: p.system_role,
                avatar_url: p.avatar_url,
                class_id: p.class_id ?? null,
              });
            }
          });
        }

        if (cancelled) return;
        const hydrated: ViewerRecord[] = rawList.map((row) => ({
          ...row,
          viewer: dirMap.get(row.viewer_id) ?? null,
        })) as ViewerRecord[];

        setViewers(
          isScopedClassRep
            ? hydrated.filter((row) => row.viewer?.class_id && repClassIds.includes(row.viewer.class_id))
            : hydrated
        );
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, isStudent, isScopedClassRep, repClassIds, supabase, targetId, targetType]);

  const filteredViewers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return viewers;
    return viewers.filter((entry) => {
      const name = entry.viewer?.full_name?.toLowerCase() || '';
      const roll = entry.viewer?.roll_no?.toLowerCase() || '';
      const role = entry.viewer?.system_role?.toLowerCase() || '';
      return name.includes(q) || roll.includes(q) || role.includes(q);
    });
  }, [viewers, searchQuery]);

  const computedTotalOpens = useMemo(() => {
    const sum = viewers.reduce((acc, v) => acc + (v.view_count || 1), 0);
    return Math.max(sum, initialTotalViews ?? 0);
  }, [viewers, initialTotalViews]);

  if (isStudent) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-on-surface flex items-center gap-2 pr-6">
            <Eye className="w-4 h-4 text-primary shrink-0" />
            <span className="truncate">Post Viewers</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant truncate">
            {targetTitle}
          </DialogDescription>
        </DialogHeader>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-xl bg-surface-container/40 border border-outline-variant/50">
            <div className="text-[11px] text-on-surface-variant">Unique Viewers</div>
            <div className="text-lg font-bold font-mono text-on-surface mt-0.5">
              {viewers.length}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-surface-container/40 border border-outline-variant/50">
            <div className="text-[11px] text-on-surface-variant">Total Views</div>
            <div className="text-lg font-bold font-mono text-on-surface mt-0.5">
              {computedTotalOpens}
            </div>
          </div>
        </div>

        {/* Search Input */}
        {viewers.length > 0 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search viewer by name, roll no, or role..."
              className="h-8 pl-8 text-xs rounded-lg bg-surface-container/30 border-outline-variant/60"
            />
          </div>
        )}

        {/* Viewers List */}
        <div className="max-h-72 overflow-y-auto divide-y divide-outline-variant/40 border border-outline-variant/50 rounded-xl">
          {isLoading ? (
            <div className="p-8 flex items-center justify-center gap-2 text-xs text-on-surface-variant">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading viewers...</span>
            </div>
          ) : errorMsg ? (
            <div className="p-6 text-center text-xs text-rose-600 dark:text-rose-400">
              {errorMsg}
            </div>
          ) : filteredViewers.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <Users className="w-7 h-7 text-outline mx-auto" />
              <p className="text-xs font-medium text-on-surface">
                {viewers.length === 0 ? 'No viewers recorded yet' : 'No matching viewers'}
              </p>
              <p className="text-[11px] text-on-surface-variant">
                {viewers.length === 0
                  ? 'Viewer names appear here as campus members open or read this post.'
                  : 'Try another name or roll number.'}
              </p>
            </div>
          ) : (
            filteredViewers.map((entry) => {
              const name = entry.viewer?.full_name || 'Campus Member';
              const roleLabel = entry.viewer?.system_role?.replace('_', ' ') || 'member';
              return (
                <div
                  key={entry.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      name={name}
                      avatarUrl={entry.viewer?.avatar_url}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-on-surface truncate">
                          {name}
                        </span>
                        <span className="text-[10px] capitalize px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant shrink-0">
                          {roleLabel}
                        </span>
                      </div>
                      <div className="text-[11px] text-on-surface-variant truncate">
                        {entry.viewer?.roll_no ? `${entry.viewer.roll_no}` : 'Campus Account'}
                        {entry.viewer?.section ? ` • Sec ${entry.viewer.section}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-on-surface-variant">
                      {formatRelativeTime(entry.last_viewed_at)}
                    </div>
                    {entry.view_count > 1 && (
                      <div className="text-[10px] font-mono text-primary">
                        {entry.view_count}× viewed
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface PostViewBadgeProps {
  targetType: PostTargetType;
  targetId: string;
  targetTitle: string;
  stat?: PostViewStat;
  fallbackCount?: number;
  className?: string;
  variant?: 'default' | 'dark';
  onOpenViewers?: () => void;
}

/**
 * Displays view count and opens the "Who Viewed" dialog. Strictly hidden for regular students.
 */
export function PostViewBadge({
  targetType,
  targetId,
  targetTitle,
  stat,
  fallbackCount = 0,
  className,
  variant = 'default',
  onOpenViewers,
}: PostViewBadgeProps) {
  const { user, isStudent } = useAuth();
  const [open, setOpen] = useState(false);

  if (!user?.id || isStudent || !isValidPostUuid(targetId)) {
    return null;
  }

  const displayCount = stat?.uniqueViewers ?? fallbackCount;
  const totalViews = stat?.totalViews ?? fallbackCount;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (onOpenViewers) {
            onOpenViewers();
          } else {
            setOpen(true);
          }
        }}
        title={`${displayCount} unique viewer(s) • ${totalViews} total view(s). Click to see who viewed.`}
        className={cn(
          'inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-md transition-colors cursor-pointer shrink-0',
          variant === 'dark'
            ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
            : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface',
          className
        )}
      >
        <Eye className="w-3 h-3 shrink-0" />
        <span>{displayCount}</span>
      </button>

      {!onOpenViewers && (
        <PostViewersDialog
          open={open}
          onOpenChange={setOpen}
          targetType={targetType}
          targetId={targetId}
          targetTitle={targetTitle}
          initialTotalViews={totalViews}
        />
      )}
    </>
  );
}

/**
 * Lightweight invisible observer wrapper so card-grid pages track views automatically when visible.
 */
export function PostVisibilityTracker({
  postId,
  recordView,
  children,
  className,
}: {
  postId: string;
  recordView: (id?: string | null) => Promise<void> | void;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useTrackPostViewOnVisible(ref, postId, recordView, isValidPostUuid(postId));

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
