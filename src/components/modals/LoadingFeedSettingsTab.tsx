'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Globe,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { logClientAction } from '@/lib/auditLogger';
import {
  LOADING_HIGHLIGHT_PRESET_CATEGORIES,
  LOADING_NEWS_TOPICS,
  loadingFeedConfigSchema,
  loadingHighlightSchema,
} from '@/lib/validations';
import {
  countSpotlightWords,
  formatSpotlightHoldSeconds,
  syncSpotlightDeck,
} from '@/lib/loadingSpotlight';
import { getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { FormErrorAlert } from '@/components/shared/FormErrorAlert';
import { toast } from 'sonner';

interface HighlightRow {
  id: string;
  category: string;
  content: string;
  author_source: string | null;
  is_active: boolean;
  created_at: string;
}

type NewsTopic = (typeof LOADING_NEWS_TOPICS)[number];

const TOPIC_LABELS: Record<NewsTopic, string> = {
  tech: 'Tech & Startups',
  sports: 'Sports',
  world: 'World Headlines',
  science: 'Science & Space',
};

const PRESET_SET = new Set<string>(LOADING_HIGHLIGHT_PRESET_CATEGORIES);

export function LoadingFeedSettingsTab() {
  const [supabase] = useState(() => createClient());
  const { user, authUser } = useAuth();
  const actorId = user?.id || authUser?.id || null;

  const [highlights, setHighlights] = useState<HighlightRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Single Add / Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [categoryMode, setCategoryMode] = useState<string>('Tech Tip');
  const [customCategory, setCustomCategory] = useState('');
  const [content, setContent] = useState('');
  const [authorSource, setAuthorSource] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [isSavingItem, setIsSavingItem] = useState(false);

  // Bulk import state
  const [showBulkPanel, setShowBulkPanel] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [isBulkSaving, setIsBulkSaving] = useState(false);

  // News config state
  const [enableWorldNews, setEnableWorldNews] = useState(true);
  const [newsTopics, setNewsTopics] = useState<NewsTopic[]>(['tech', 'sports']);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // Filter & delete state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [deletingItem, setDeletingItem] = useState<HighlightRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [{ data: rows, error: rowsErr }, { data: configRow }] = await Promise.all([
        supabase
          .from('loading_highlights')
          .select('id, category, content, author_source, is_active, created_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('loading_feed_config')
          .select('enable_world_news, news_topics')
          .eq('id', true)
          .maybeSingle(),
      ]);

      if (rowsErr) throw rowsErr;
      setHighlights(rows || []);

      if (configRow) {
        setEnableWorldNews(configRow.enable_world_news);
        const validTopics = (configRow.news_topics || []).filter((t): t is NewsTopic =>
          (LOADING_NEWS_TOPICS as readonly string[]).includes(t)
        );
        setNewsTopics(validTopics.length > 0 ? validTopics : ['tech', 'sports']);
      }
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, 'Failed to load spotlight deck.'));
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetForm = () => {
    setEditingId(null);
    setCategoryMode('Tech Tip');
    setCustomCategory('');
    setContent('');
    setAuthorSource('');
    setIsActive(true);
    setErrorMsg(null);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = loadingHighlightSchema.safeParse({
      categoryMode,
      customCategory,
      content,
      authorSource,
      isActive,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Check your spotlight entry fields.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    const v = parsed.data;
    const resolvedCategory =
      v.categoryMode === 'Custom' ? v.customCategory.trim() : v.categoryMode.trim();

    setIsSavingItem(true);
    try {
      if (editingId) {
        const { data: updatedRows, error } = await supabase
          .from('loading_highlights')
          .update({
            category: resolvedCategory,
            content: v.content,
            author_source: v.authorSource || null,
            is_active: v.isActive,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingId)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('Could not update entry or permission was denied.');
        }

        await logClientAction(supabase, {
          actionType: 'loading_highlight.update',
          category: 'system',
          description: `Updated loading spotlight (${resolvedCategory})`,
          metadata: { highlight_id: editingId, category: resolvedCategory },
        });
        toast.success('Spotlight item updated!');
      } else {
        const { data: insertedRows, error } = await supabase
          .from('loading_highlights')
          .insert({
            category: resolvedCategory,
            content: v.content,
            author_source: v.authorSource || null,
            is_active: v.isActive,
            created_by: actorId,
          })
          .select('id');

        if (error || !insertedRows || insertedRows.length === 0) {
          throw error || new Error('Could not save spotlight item.');
        }

        await logClientAction(supabase, {
          actionType: 'loading_highlight.create',
          category: 'system',
          description: `Added loading spotlight (${resolvedCategory})`,
          metadata: { highlight_id: insertedRows[0].id, category: resolvedCategory },
        });
        toast.success('Spotlight item added!');
      }

      resetForm();
      await loadData();
      void syncSpotlightDeck(true);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Failed to save spotlight item.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleBulkImport = async () => {
    setErrorMsg(null);
    const defaultCategory =
      categoryMode === 'Custom'
        ? customCategory.trim() || 'Tip'
        : categoryMode.trim() || 'Tip';

    const rawLines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length === 0) {
      toast.error('Paste at least one line to import.');
      return;
    }

    if (rawLines.length > 100) {
      toast.error('Please import at most 100 items at a time.');
      return;
    }

    const rowsToInsert: Array<{
      category: string;
      content: string;
      author_source: string | null;
      is_active: boolean;
      created_by: string | null;
    }> = [];

    for (const line of rawLines) {
      const parts = line.split('|').map((p) => p.trim());
      const cat = parts.length >= 2 && parts[0] ? parts[0].slice(0, 32) : defaultCategory;
      const body = parts.length >= 2 ? parts[1] : parts[0];
      const src = parts.length >= 3 && parts[2] ? parts[2].slice(0, 80) : '';

      const validated = loadingHighlightSchema.safeParse({
        categoryMode: 'Custom',
        customCategory: cat,
        content: body,
        authorSource: src,
        isActive: true,
      });

      if (!validated.success) {
        const reason = validated.error.issues[0]?.message || 'Check your spotlight entry fields.';
        const msg = `Line "${line.slice(0, 40)}...": ${reason}`;
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      rowsToInsert.push({
        category: validated.data.customCategory.trim(),
        content: validated.data.content.trim(),
        author_source: validated.data.authorSource?.trim() || null,
        is_active: true,
        created_by: actorId,
      });
    }

    setIsBulkSaving(true);
    try {
      const { data: inserted, error } = await supabase
        .from('loading_highlights')
        .insert(rowsToInsert)
        .select('id');

      if (error || !inserted || inserted.length === 0) {
        throw error || new Error('Bulk upload failed.');
      }

      await logClientAction(supabase, {
        actionType: 'loading_highlight.bulk_create',
        category: 'system',
        description: `Bulk uploaded ${inserted.length} loading spotlight entries`,
        metadata: { count: inserted.length },
      });

      toast.success(`Imported ${inserted.length} spotlight item(s)!`);
      setBulkText('');
      setShowBulkPanel(false);
      await loadData();
      void syncSpotlightDeck(true);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Bulk import failed.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsBulkSaving(false);
    }
  };

  const handleToggleItemActive = async (row: HighlightRow, nextActive: boolean) => {
    try {
      const { data: updatedRows, error } = await supabase
        .from('loading_highlights')
        .update({ is_active: nextActive, updated_at: new Date().toISOString() })
        .eq('id', row.id)
        .select('id');

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error('Could not update item status.');
      }

      setHighlights((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, is_active: nextActive } : item))
      );
      await logClientAction(supabase, {
        actionType: 'loading_highlight.toggle',
        category: 'system',
        description: `${nextActive ? 'Enabled' : 'Paused'} loading spotlight (${row.category})`,
        metadata: { highlight_id: row.id, is_active: nextActive },
      });
      toast.success(nextActive ? 'Spotlight item enabled.' : 'Spotlight item paused.');
      void syncSpotlightDeck(true);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to toggle spotlight item.'));
    }
  };

  const handleStartEdit = (row: HighlightRow) => {
    setEditingId(row.id);
    if (PRESET_SET.has(row.category)) {
      setCategoryMode(row.category);
      setCustomCategory('');
    } else {
      setCategoryMode('Custom');
      setCustomCategory(row.category);
    }
    setContent(row.content);
    setAuthorSource(row.author_source || '');
    setIsActive(row.is_active);
    setErrorMsg(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setIsDeleting(true);
    try {
      const { data: deletedRows, error } = await supabase
        .from('loading_highlights')
        .delete()
        .eq('id', deletingItem.id)
        .select('id');

      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error('Entry could not be deleted or permission was denied.');
      }

      await logClientAction(supabase, {
        actionType: 'loading_highlight.delete',
        category: 'system',
        description: `Deleted loading spotlight (${deletingItem.category})`,
        metadata: { highlight_id: deletingItem.id },
      });

      if (editingId === deletingItem.id) {
        resetForm();
      }
      setHighlights((prev) => prev.filter((item) => item.id !== deletingItem.id));
      setDeletingItem(null);
      toast.success('Spotlight item removed.');
      void syncSpotlightDeck(true);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to remove spotlight item.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const saveWorldNewsConfig = async (
    nextEnabled: boolean,
    nextTopics: NewsTopic[],
    prevEnabled: boolean,
    prevTopics: NewsTopic[]
  ) => {
    const parsed = loadingFeedConfigSchema.safeParse({
      enableWorldNews: nextEnabled,
      newsTopics: nextTopics,
    });
    if (!parsed.success) {
      setEnableWorldNews(prevEnabled);
      setNewsTopics(prevTopics);
      return;
    }

    setIsSavingConfig(true);
    try {
      const { data: savedRows, error } = await supabase
        .from('loading_feed_config')
        .upsert(
          {
            id: true,
            enable_world_news: parsed.data.enableWorldNews,
            news_topics: parsed.data.newsTopics,
            updated_by: actorId,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .select('id');

      if (error || !savedRows || savedRows.length === 0) {
        throw error || new Error('Could not update world news configuration.');
      }

      await logClientAction(supabase, {
        actionType: 'loading_feed_config.update',
        category: 'system',
        description: `Updated loading spotlight world news (${parsed.data.enableWorldNews ? 'On' : 'Off'})`,
        metadata: {
          enable_world_news: parsed.data.enableWorldNews,
          news_topics: parsed.data.newsTopics,
        },
      });
      toast.success('World news settings updated.');
      void syncSpotlightDeck(true);
    } catch (err: unknown) {
      setEnableWorldNews(prevEnabled);
      setNewsTopics(prevTopics);
      toast.error(getErrorMessage(err, 'Failed to save news config.'));
    } finally {
      setIsSavingConfig(false);
    }
  };

  const availableCategories = useMemo(
    () => Array.from(new Set(highlights.map((h) => h.category))).sort((a, b) => a.localeCompare(b)),
    [highlights]
  );

  const filteredHighlights = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return highlights.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.content.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.author_source || '').toLowerCase().includes(q)
      );
    });
  }, [highlights, searchQuery, categoryFilter]);

  const wordCount = countSpotlightWords(content);

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-sans text-base font-bold text-on-surface flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" />
          <span>Loading Spotlight Deck</span>
        </h3>
        <p className="text-xs text-on-surface-variant mt-0.5">
          Manage the quotes, tips, custom labels, and world news shown during startup, sign-in, and first page loads.
        </p>
      </div>

      <FormErrorAlert message={errorMsg} onDismiss={() => setErrorMsg(null)} />

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSaveItem}
        className="p-4 rounded-2xl bg-surface-container-low/60 border border-surface-container space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-on-surface">
            {editingId ? 'Edit Spotlight Item' : 'Add New Spotlight Item'}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowBulkPanel((v) => !v)}
            className="h-7 px-2.5 text-xs rounded-lg gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{showBulkPanel ? 'Hide Bulk Paste' : 'Bulk Upload'}</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">Category Pill</Label>
            <Select value={categoryMode} onValueChange={setCategoryMode}>
              <SelectTrigger className="h-9 rounded-xl border-outline-variant bg-surface-container-lowest text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {LOADING_HIGHLIGHT_PRESET_CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
                <SelectItem value="Custom">Custom...</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {categoryMode === 'Custom' ? (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Custom Label <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="e.g. Fun Fact, Career, AI News"
                maxLength={32}
                required
                className="h-9 rounded-xl border-outline-variant bg-surface-container-lowest text-xs"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Source / Attribution</Label>
              <Input
                value={authorSource}
                onChange={(e) => setAuthorSource(e.target.value)}
                placeholder="e.g. Kent Beck, Campus Portal"
                maxLength={80}
                className="h-9 rounded-xl border-outline-variant bg-surface-container-lowest text-xs"
              />
            </div>
          )}
        </div>

        {categoryMode === 'Custom' && (
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">Source / Attribution</Label>
            <Input
              value={authorSource}
              onChange={(e) => setAuthorSource(e.target.value)}
              placeholder="e.g. Kent Beck, Campus Portal"
              maxLength={80}
              className="h-9 rounded-xl border-outline-variant bg-surface-container-lowest text-xs"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs font-semibold text-on-surface">
              Message <span className="text-rose-500">*</span>
            </Label>
            <span className="font-mono text-[11px] text-on-surface-variant">
              {wordCount} {wordCount === 1 ? 'word' : 'words'} · ~{formatSpotlightHoldSeconds(content)} read hold
            </span>
          </div>
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write a crisp 1-sentence tip, quote, or advice..."
            maxLength={140}
            rows={2}
            required
            className="rounded-xl border-outline-variant bg-surface-container-lowest text-xs resize-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-xs text-on-surface cursor-pointer">
            <Switch checked={isActive} onCheckedChange={setIsActive} />
            <span>Active in loading rotation</span>
          </label>
          <div className="flex items-center gap-2">
            {editingId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetForm}
                className="h-8 rounded-xl text-xs"
              >
                Cancel Edit
              </Button>
            )}
            <Button
              type="submit"
              size="sm"
              disabled={isSavingItem}
              className="h-8 rounded-xl text-xs gap-1.5"
            >
              {isSavingItem ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{editingId ? 'Save Changes' : 'Add to Deck'}</span>
            </Button>
          </div>
        </div>
      </form>

      {/* Bulk Upload Panel */}
      {showBulkPanel && (
        <div className="p-4 rounded-2xl bg-surface-container-low/60 border border-outline-variant/50 space-y-3">
          <div className="space-y-1">
            <Label className="text-xs font-semibold text-on-surface">Bulk Import Lines</Label>
            <p className="text-[11px] text-on-surface-variant">
              Enter one item per line as <code className="font-mono">Category | Message | Source</code>, or plain lines to use your selected category above.
            </p>
          </div>
          <Textarea
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={'Tech Tip | Name variables by intent, not type. | Clean Code\nFun Fact | HTTP 418 is an official April Fools status code. | RFC 2324'}
            rows={4}
            className="rounded-xl border-outline-variant bg-surface-container-lowest font-mono text-xs"
          />
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={isBulkSaving || !bulkText.trim()}
              onClick={handleBulkImport}
              className="h-8 rounded-xl text-xs gap-1.5"
            >
              {isBulkSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>Import Lines</span>
            </Button>
          </div>
        </div>
      )}

      {/* Optional Real-World News Settings */}
      <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-primary" />
              <span>Real-World News Headlines (Optional)</span>
            </p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              Mix cached public tech, sports, science, and world headlines into the deck automatically.
            </p>
          </div>
          <Switch
            checked={enableWorldNews}
            disabled={isSavingConfig}
            onCheckedChange={(checked) => {
              const prevEnabled = enableWorldNews;
              setEnableWorldNews(checked);
              void saveWorldNewsConfig(checked, newsTopics, prevEnabled, newsTopics);
            }}
          />
        </div>

        {enableWorldNews && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {LOADING_NEWS_TOPICS.map((topic) => {
              const checked = newsTopics.includes(topic);
              return (
                <label
                  key={topic}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs text-on-surface cursor-pointer"
                >
                  <Checkbox
                    checked={checked}
                    disabled={isSavingConfig}
                    onCheckedChange={(next) => {
                      const prevTopics = newsTopics;
                      const updated = next
                        ? Array.from(new Set([...newsTopics, topic]))
                        : newsTopics.filter((t) => t !== topic);
                      setNewsTopics(updated);
                      void saveWorldNewsConfig(enableWorldNews, updated, enableWorldNews, prevTopics);
                    }}
                  />
                  <span>{TOPIC_LABELS[topic]}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Existing Items List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter spotlight items..."
              className="h-8 pl-8 rounded-xl border-outline-variant text-xs"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-40 h-8 rounded-xl border-outline-variant text-xs">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all">All Categories</SelectItem>
              {availableCategories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="py-8 flex items-center justify-center text-xs text-on-surface-variant gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span>Loading spotlight deck...</span>
          </div>
        ) : filteredHighlights.length === 0 ? (
          <div className="p-6 rounded-2xl bg-surface-container-low border border-surface-container text-center text-xs text-on-surface-variant">
            No spotlight entries match the current filter.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {filteredHighlights.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-surface-container-lowest border border-surface-container flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold uppercase tracking-wide bg-primary/10 text-primary">
                      {item.category}
                    </span>
                    <span className="font-mono text-[10px] text-on-surface-variant">
                      {formatSpotlightHoldSeconds(item.content)}
                    </span>
                    {!item.is_active && (
                      <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                        Paused
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-on-surface leading-relaxed">{item.content}</p>
                  {item.author_source && (
                    <p className="text-[11px] font-mono text-on-surface-variant">
                      — {item.author_source}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Switch
                    checked={item.is_active}
                    onCheckedChange={(checked) => void handleToggleItemActive(item, checked)}
                    aria-label={`Toggle ${item.category}`}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleStartEdit(item)}
                    className="h-7 w-7 p-0 text-on-surface-variant hover:text-primary"
                    aria-label="Edit item"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeletingItem(item)}
                    className="h-7 w-7 p-0 text-on-surface-variant hover:text-rose-600"
                    aria-label="Delete item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDeleteDialog
        isOpen={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Spotlight Item?"
        description={
          deletingItem
            ? `Remove this "${deletingItem.category}" item from the loading spotlight rotation?`
            : undefined
        }
        confirmLabel="Delete Item"
        isLoading={isDeleting}
      />
    </div>
  );
}
