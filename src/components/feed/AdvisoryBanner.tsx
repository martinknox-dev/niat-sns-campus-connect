'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  Pause,
  Pencil,
  Play,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import {
  AdvisoryDialog,
  type CampusAdvisoryRow,
} from '@/components/modals/AdvisoryDialog';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { formatDateWithTime } from '@/lib/dateUtils';
import { cn, getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';

function isAdvisoryLive(row: CampusAdvisoryRow, nowMs: number): boolean {
  if (!row.is_active) return false;
  if (row.expires_at) {
    const exp = new Date(row.expires_at).getTime();
    if (!Number.isNaN(exp) && nowMs >= exp) return false;
  }
  return true;
}

export function AdvisoryBanner() {
  const { isDeveloper, isFaculty, isGeneralPresident, hasPermission } = useAuth();
  const [supabase] = useState(() => createClient());

  const canManageAdvisories =
    isDeveloper ||
    isFaculty ||
    isGeneralPresident ||
    hasPermission('action.advisories.manage');

  const [advisories, setAdvisories] = useState<CampusAdvisoryRow[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [activeIndex, setActiveIndex] = useState(0);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // Modals state
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingAdvisory, setEditingAdvisory] = useState<CampusAdvisoryRow | null>(null);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [deletingAdvisory, setDeletingAdvisory] = useState<CampusAdvisoryRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchAdvisories = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('campus_advisories')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });

      if (!error && data) {
        setAdvisories(data);
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setIsLoaded(true);
    }
  }, [supabase]);

  useEffect(() => {
    fetchAdvisories();

    const channel = supabase
      .channel('realtime:campus_advisories')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_advisories' },
        () => fetchAdvisories()
      )
      .subscribe();

    const timer = window.setInterval(() => setNowTick(Date.now()), 30000);

    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(timer);
    };
  }, [fetchAdvisories, supabase]);

  const liveAdvisories = useMemo(
    () => advisories.filter((a) => isAdvisoryLive(a, nowTick)),
    [advisories, nowTick]
  );

  const visibleAdvisories = useMemo(
    () => liveAdvisories.filter((a) => !dismissedIds.has(a.id)),
    [liveAdvisories, dismissedIds]
  );

  useEffect(() => {
    if (activeIndex >= visibleAdvisories.length && visibleAdvisories.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, visibleAdvisories.length]);

  const currentAdvisory = visibleAdvisories[activeIndex] ?? null;

  const handleToggleActive = async (row: CampusAdvisoryRow) => {
    if (!canManageAdvisories) return;
    setBusyId(row.id);
    const nextActive = !row.is_active;
    try {
      const { data, error } = await supabase
        .from('campus_advisories')
        .update({
          is_active: nextActive,
          updated_at: new Date().toISOString(),
        })
        .eq('id', row.id)
        .select('*')
        .single();

      if (error) throw error;

      setAdvisories((prev) => prev.map((a) => (a.id === row.id ? data : a)));
      await logClientAction(supabase, {
        actionType: 'advisory.update',
        category: 'system',
        description: `${nextActive ? 'Activated' : 'Paused'} advisory "${row.headline}"`,
        metadata: { advisory_id: row.id, is_active: nextActive },
      });
      toast.success(nextActive ? 'Advisory activated.' : 'Advisory paused.');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to update advisory status.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveOrder = async (index: number, direction: 'up' | 'down') => {
    if (!canManageAdvisories) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= advisories.length) return;

    const itemA = advisories[index];
    const itemB = advisories[targetIdx];
    const nextList = [...advisories];
    nextList[index] = { ...itemB, sort_order: index };
    nextList[targetIdx] = { ...itemA, sort_order: targetIdx };
    setAdvisories(nextList);

    try {
      const results = await Promise.all([
        supabase
          .from('campus_advisories')
          .update({ sort_order: index, updated_at: new Date().toISOString() })
          .eq('id', itemB.id)
          .select('id'),
        supabase
          .from('campus_advisories')
          .update({ sort_order: targetIdx, updated_at: new Date().toISOString() })
          .eq('id', itemA.id)
          .select('id'),
      ]);
      const failed = results.some(
        (res) => res.error || !res.data || res.data.length === 0
      );
      if (failed) {
        throw new Error('Failed to persist advisory display order.');
      }
      toast.success('Advisory display order updated.');
    } catch {
      fetchAdvisories();
      toast.error('Failed to reorder advisories.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingAdvisory || !canManageAdvisories) return;
    setIsDeleting(true);
    const target = deletingAdvisory;
    try {
      const { error } = await supabase
        .from('campus_advisories')
        .delete()
        .eq('id', target.id);

      if (error) throw error;

      setAdvisories((prev) => prev.filter((a) => a.id !== target.id));
      await logClientAction(supabase, {
        actionType: 'advisory.delete',
        category: 'system',
        description: `Deleted Campus Advisory "${target.headline}"`,
        metadata: { advisory_id: target.id },
      });
      toast.success('Campus advisory deleted.');
      setDeletingAdvisory(null);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete advisory.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const nextSortOrder =
    advisories.length > 0
      ? Math.max(...advisories.map((a) => a.sort_order ?? 0)) + 1
      : 0;

  if (!isLoaded) {
    return null;
  }

  // When nothing is visible: hide completely for regular users; give managers an entry point to add/restore.
  if (!currentAdvisory && !canManageAdvisories) {
    return null;
  }

  return (
    <>
      {currentAdvisory ? (
        <div
          role="alert"
          className="w-full bg-surface-container-high rounded-2xl p-space-md shadow-sm transition-all duration-200 border border-outline-variant/30"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-space-md">
            <div className="flex items-start sm:items-center gap-space-sm min-w-0">
              <div className="w-8 h-8 rounded-full bg-surface-container-lowest flex items-center justify-center shrink-0 text-primary shadow-xs">
                <Megaphone className="w-4 h-4" />
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                <span className="font-mono text-label-code-sm bg-surface-container-lowest text-primary px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wider shrink-0">
                  {currentAdvisory.headline}
                </span>
                <p className="font-sans text-body-md text-on-surface">
                  {currentAdvisory.message}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto flex-wrap">
              {currentAdvisory.action_text && currentAdvisory.action_href && (
                /^https?:\/\//i.test(currentAdvisory.action_href) ? (
                  <a
                    href={currentAdvisory.action_href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-sans text-label-md text-secondary hover:text-primary flex items-center gap-1 font-semibold transition-colors mr-1"
                  >
                    <span>{currentAdvisory.action_text}</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                ) : (
                  <Link
                    href={currentAdvisory.action_href}
                    className="font-sans text-label-md text-secondary hover:text-primary flex items-center gap-1 font-semibold transition-colors mr-1"
                  >
                    <span>{currentAdvisory.action_text}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )
              )}

              {visibleAdvisories.length > 1 && (
                <div className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-surface-container border border-outline-variant/40 text-[11px] font-mono text-on-surface-variant">
                  <button
                    type="button"
                    aria-label="Previous advisory"
                    onClick={() =>
                      setActiveIndex(
                        (prev) =>
                          (prev - 1 + visibleAdvisories.length) % visibleAdvisories.length
                      )
                    }
                    className="p-0.5 rounded-full hover:text-on-surface transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-1">
                    {activeIndex + 1}/{visibleAdvisories.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next advisory"
                    onClick={() =>
                      setActiveIndex((prev) => (prev + 1) % visibleAdvisories.length)
                    }
                    className="p-0.5 rounded-full hover:text-on-surface transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {canManageAdvisories && (
                <div className="inline-flex items-center gap-1 border-r border-outline-variant/50 pr-2 mr-0.5">
                  <button
                    type="button"
                    aria-label="Edit advisory"
                    title="Edit this advisory"
                    onClick={() => {
                      setEditingAdvisory(currentAdvisory);
                      setIsEditDialogOpen(true);
                    }}
                    className="w-8 h-8 rounded-full bg-surface-container hover:bg-surface-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete advisory"
                    title="Delete this advisory"
                    onClick={() => setDeletingAdvisory(currentAdvisory)}
                    className="w-8 h-8 rounded-full bg-surface-container hover:bg-rose-500/15 flex items-center justify-center text-on-surface-variant hover:text-rose-500 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Add advisory"
                    title="Add new advisory"
                    onClick={() => {
                      setEditingAdvisory(null);
                      setIsEditDialogOpen(true);
                    }}
                    className="w-8 h-8 rounded-full bg-surface-container hover:bg-surface-variant flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Manage all advisories"
                    title={`Manage all advisories (${advisories.length})`}
                    onClick={() => setIsManageOpen(true)}
                    className="w-8 h-8 rounded-full bg-surface-container hover:bg-surface-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                aria-label="Dismiss notice"
                onClick={() =>
                  setDismissedIds((prev) => new Set(prev).add(currentAdvisory.id))
                }
                className="w-8 h-8 rounded-full bg-surface-container hover:bg-surface-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        canManageAdvisories && (
          <div className="w-full rounded-2xl px-4 py-2.5 border border-dashed border-outline-variant/60 bg-surface-container-low/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-on-surface-variant">
              <Megaphone className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>
                {liveAdvisories.length === 0
                  ? 'No active Campus Advisories visible right now.'
                  : 'Campus Advisory banner dismissed for this session.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {liveAdvisories.length > 0 && dismissedIds.size > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setDismissedIds(new Set())}
                  className="h-7 text-xs"
                >
                  Show Banner
                </Button>
              )}
              {advisories.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsManageOpen(true)}
                  className="h-7 text-xs gap-1.5"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Manage ({advisories.length})</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingAdvisory(null);
                  setIsEditDialogOpen(true);
                }}
                className="h-7 text-xs gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Advisory</span>
              </Button>
            </div>
          </div>
        )
      )}

      {/* Create / Edit Advisory Dialog */}
      {canManageAdvisories && (
        <AdvisoryDialog
          open={isEditDialogOpen}
          onOpenChange={setIsEditDialogOpen}
          advisory={editingAdvisory}
          nextSortOrder={nextSortOrder}
          onSaved={(saved) => {
            setAdvisories((prev) => {
              const exists = prev.some((a) => a.id === saved.id);
              if (exists) {
                return prev.map((a) => (a.id === saved.id ? saved : a));
              }
              return [...prev, saved];
            });
            setDismissedIds((prev) => {
              if (!prev.has(saved.id)) return prev;
              const next = new Set(prev);
              next.delete(saved.id);
              return next;
            });
          }}
        />
      )}

      {/* Manage All Advisories Dialog */}
      {canManageAdvisories && (
        <Dialog open={isManageOpen} onOpenChange={setIsManageOpen}>
          <DialogContent className="max-w-2xl bg-surface-container-lowest border-outline-variant/80 p-0 overflow-hidden">
            <DialogHeader className="px-6 pt-5 pb-4 border-b border-outline-variant/60 bg-surface-container-low/50">
              <div className="flex items-center justify-between gap-3 pr-8">
                <div>
                  <DialogTitle className="flex items-center gap-2 text-lg font-bold text-on-surface">
                    <Megaphone className="w-4 h-4 text-primary" />
                    <span>Manage Campus Advisories</span>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-on-surface-variant mt-0.5">
                    Add, edit, pause/resume, reorder, or delete advisories shown on Home / Circulars.
                  </DialogDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setEditingAdvisory(null);
                    setIsEditDialogOpen(true);
                  }}
                  className="h-8 text-xs gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </Button>
              </div>
            </DialogHeader>

            <div className="px-6 py-4 space-y-2.5 max-h-[65vh] overflow-y-auto">
              {advisories.length === 0 ? (
                <div className="py-10 text-center text-xs text-on-surface-variant space-y-2">
                  <Megaphone className="w-7 h-7 mx-auto text-outline" />
                  <p>No campus advisories configured yet.</p>
                </div>
              ) : (
                advisories.map((row, idx) => {
                  const isExpired = Boolean(
                    row.expires_at && new Date(row.expires_at).getTime() <= nowTick
                  );
                  const live = isAdvisoryLive(row, nowTick);

                  return (
                    <div
                      key={row.id}
                      className="rounded-xl border border-outline-variant/60 bg-surface-container/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] uppercase font-semibold px-2 py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant/60 text-primary">
                            {row.headline}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] font-medium px-2 py-0.5 rounded-full border',
                              live
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                                : isExpired
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25'
                                  : 'bg-surface-container text-on-surface-variant border-outline-variant/60'
                            )}
                          >
                            {live ? 'Active' : isExpired ? 'Expired' : 'Paused'}
                          </span>
                          {row.expires_at && (
                            <span className="text-[11px] text-on-surface-variant">
                              {isExpired ? 'Expired' : 'Expires'}{' '}
                              {formatDateWithTime(row.expires_at)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-on-surface leading-snug">
                          {row.message}
                        </p>
                        {row.action_text && row.action_href && (
                          <p className="text-[11px] text-primary font-mono truncate">
                            {row.action_text} → {row.action_href}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveOrder(idx, 'up')}
                          title="Move up"
                          aria-label="Move up"
                          className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container disabled:opacity-30 transition-colors"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === advisories.length - 1}
                          onClick={() => handleMoveOrder(idx, 'down')}
                          title="Move down"
                          aria-label="Move down"
                          className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container disabled:opacity-30 transition-colors"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === row.id}
                          onClick={() => handleToggleActive(row)}
                          title={row.is_active ? 'Pause advisory' : 'Activate advisory'}
                          aria-label={row.is_active ? 'Pause advisory' : 'Activate advisory'}
                          className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                        >
                          {row.is_active ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAdvisory(row);
                            setIsEditDialogOpen(true);
                          }}
                          title="Edit advisory"
                          aria-label="Edit advisory"
                          className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingAdvisory(row)}
                          title="Delete advisory"
                          aria-label="Delete advisory"
                          className="p-1.5 rounded-lg text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation */}
      <ConfirmDeleteDialog
        isOpen={Boolean(deletingAdvisory)}
        onClose={() => !isDeleting && setDeletingAdvisory(null)}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
        title="Delete Campus Advisory?"
        description={
          deletingAdvisory ? (
            <span>
              This will permanently remove <strong>{deletingAdvisory.headline}</strong> from the Home advisory banner.
            </span>
          ) : null
        }
      />
    </>
  );
}
