'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import {
  DEFAULT_MEDIA_ACCESS_CONFIG,
  MEDIA_AUDIENCE_GROUPS,
  MEDIA_FEATURE_COLUMNS,
  MediaAccessConfig,
  MediaAccessRule,
  MediaFeatureKey,
  normalizeMediaAccessConfig,
} from '@/lib/mediaAccess';
import type { Json } from '@/types/database.types';
import { toast } from 'sonner';
import {
  FolderOpen,
  Images,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  Shield,
  SlidersHorizontal,
  UploadCloud,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface MediaHubAccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: MediaAccessConfig;
  customRoles?: Array<{ roleKey: string; label: string; description?: string | null }>;
  onSaved: (nextConfig: MediaAccessConfig) => void;
}

const FEATURE_ICONS: Record<MediaFeatureKey, React.ComponentType<{ className?: string }>> = {
  gallery: Images,
  drive: FolderOpen,
  upload: UploadCloud,
  manage: SlidersHorizontal,
};

export function MediaHubAccessDialog({
  open,
  onOpenChange,
  config,
  customRoles = [],
  onSaved,
}: MediaHubAccessDialogProps) {
  const [supabase] = useState(() => createClient());
  const [draft, setDraft] = useState<MediaAccessConfig>(() =>
    normalizeMediaAccessConfig(config)
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setDraft(normalizeMediaAccessConfig(config));
    }
  }, [config, open]);

  const audienceRows = useMemo(() => {
    const base = MEDIA_AUDIENCE_GROUPS.map((g) => ({
      key: g.key as string,
      label: g.label,
      description: g.description,
      isCustom: false,
    }));

    const existingKeys = new Set(base.map((b) => b.key));
    const extras = customRoles
      .filter((r) => r.roleKey && !existingKeys.has(r.roleKey))
      .map((r) => ({
        key: r.roleKey,
        label: r.label,
        description: r.description || 'Custom campus role',
        isCustom: true,
      }));

    return [...base, ...extras];
  }, [customRoles]);

  const toggleFeature = (audienceKey: string, feature: MediaFeatureKey) => {
    setDraft((prev) => {
      const currentRule: MediaAccessRule = prev[audienceKey] ?? {
        gallery: false,
        drive: false,
        upload: false,
        manage: false,
      };
      return {
        ...prev,
        [audienceKey]: {
          ...currentRule,
          [feature]: !currentRule[feature],
        },
      };
    });
  };

  const applyPreset = (preset: 'default' | 'media_club_only' | 'gallery_only') => {
    const base = normalizeMediaAccessConfig(DEFAULT_MEDIA_ACCESS_CONFIG);

    if (preset === 'default') {
      setDraft(base);
      return;
    }

    if (preset === 'media_club_only') {
      const next: MediaAccessConfig = {
        ...base,
        media_club_vp: { gallery: true, drive: true, upload: true, manage: true },
        media_club_members: { gallery: true, drive: true, upload: true, manage: false },
        all_presidents: { gallery: false, drive: false, upload: false, manage: false },
        all_vice_presidents: { gallery: false, drive: false, upload: false, manage: false },
        class_reps: { gallery: false, drive: false, upload: false, manage: false },
        other_students: { gallery: false, drive: false, upload: false, manage: false },
      };
      for (const extra of customRoles) {
        next[extra.roleKey] = { gallery: false, drive: false, upload: false, manage: false };
      }
      setDraft(next);
      return;
    }

    // gallery_only: everyone can browse Gallery, only Media Club + Admins can browse Drive / Upload
    const next: MediaAccessConfig = {
      ...base,
      media_club_vp: { gallery: true, drive: true, upload: true, manage: true },
      media_club_members: { gallery: true, drive: true, upload: true, manage: false },
      all_presidents: { gallery: true, drive: false, upload: false, manage: false },
      all_vice_presidents: { gallery: true, drive: false, upload: false, manage: false },
      class_reps: { gallery: true, drive: false, upload: false, manage: false },
      other_students: { gallery: true, drive: false, upload: false, manage: false },
    };
    for (const extra of customRoles) {
      next[extra.roleKey] = { gallery: true, drive: false, upload: false, manage: false };
    }
    setDraft(next);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const normalizedPayload = normalizeMediaAccessConfig(draft);
      const { error } = await supabase.rpc('update_media_hub_access_config', {
        p_access_config: normalizedPayload as unknown as Json,
      });

      if (error) {
        throw error;
      }

      await logClientAction(supabase, {
        actionType: 'media.access_update',
        category: 'system',
        description: 'Updated Media Hub visibility & permissions.',
        metadata: { access_config: normalizedPayload },
      });

      onSaved(normalizedPayload);
      toast.success('Media Hub access settings saved.');
      onOpenChange(false);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update Media Hub access settings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-surface-container border-outline-variant/80 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-5 pb-4 pr-12 border-b border-outline-variant/60 bg-surface-container-low/60">
          <div className="space-y-1">
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-on-surface">
              <Shield className="w-4 h-4 text-primary" />
              Media Hub Access Control
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Choose which Media Hub tabs and management controls are visible to each campus
              group. Managed by Developer, Faculty & Media Club President.
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="px-6 py-4 space-y-4 max-h-[68vh] overflow-y-auto">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant/40">
            <span className="text-xs font-medium text-on-surface-variant">Quick Presets:</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => applyPreset('default')}
              >
                <RotateCcw className="w-3 h-3 mr-1" />
                Default Campus Access
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => applyPreset('gallery_only')}
              >
                Gallery View Only
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => applyPreset('media_club_only')}
              >
                Media Club Only
              </Button>
            </div>
          </div>

          {/* Permanent Full-Access Notice */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-primary/5 border border-primary/20">
            <div>
              <p className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                Developer, Faculty & Media Club President
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary/15 text-primary">
                  Unrestricted
                </span>
              </p>
              <p className="text-[11px] text-on-surface-variant">
                Always retain full access to Gallery, Drive Folders, Upload, and Settings and cannot be restricted.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-medium text-primary">
              <Lock className="w-3.5 h-3.5" />
              All Enabled
            </div>
          </div>

          {/* Audience x Feature Matrix */}
          <div className="rounded-xl border border-outline-variant/60 overflow-hidden bg-surface-container-low/40">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/60 bg-surface-container-high/50">
                    <th className="py-2.5 px-3.5 text-xs font-semibold text-on-surface">
                      Audience / Role
                    </th>
                    {MEDIA_FEATURE_COLUMNS.map((col) => {
                      const Icon = FEATURE_ICONS[col.key];
                      return (
                        <th
                          key={col.key}
                          className="py-2.5 px-3 text-center text-xs font-semibold text-on-surface min-w-[92px]"
                          title={col.description}
                        >
                          <div className="inline-flex items-center justify-center gap-1">
                            <Icon className="w-3.5 h-3.5 text-on-surface-variant" />
                            <span>{col.shortLabel}</span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {audienceRows.map((row) => {
                    const rule = draft[row.key] ?? {
                      gallery: false,
                      drive: false,
                      upload: false,
                      manage: false,
                    };

                    return (
                      <tr
                        key={row.key}
                        className="hover:bg-surface-container-high/30 transition-colors"
                      >
                        <td className="py-2.5 px-3.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-on-surface">
                              {row.label}
                            </span>
                            {row.isCustom && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-container-highest text-on-surface-variant">
                                Custom
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-on-surface-variant leading-snug mt-0.5">
                            {row.description}
                          </p>
                        </td>

                        {MEDIA_FEATURE_COLUMNS.map((col) => {
                          const enabled = Boolean(rule[col.key]);
                          return (
                            <td key={col.key} className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={enabled}
                                aria-label={`${row.label} ${col.label}`}
                                onClick={() => toggleFeature(row.key, col.key)}
                                className={cn(
                                  'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                                  enabled ? 'bg-primary' : 'bg-outline-variant/60'
                                )}
                              >
                                <span
                                  className={cn(
                                    'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-150',
                                    enabled ? 'translate-x-4' : 'translate-x-0'
                                  )}
                                />
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <DialogFooter className="px-6 py-3.5 border-t border-outline-variant/60 bg-surface-container-low/60 flex items-center justify-between sm:justify-between gap-2">
          <p className="text-[11px] text-on-surface-variant">
            Changes apply immediately across tabs, season settings, and Drive routes.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={isSaving}
              className="gap-1.5"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Save Access Rules
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
