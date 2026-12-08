'use client';

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { dispatchCampusPushNotification } from '@/app/actions/notifications';
import { campusAdvisorySchema } from '@/lib/validations';
import { formatDateWithTime, toDateTimeLocalInput } from '@/lib/dateUtils';
import type { Database } from '@/types/database.types';
import { cn, getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';
import { CalendarClock, Loader2, Megaphone, Save, X } from 'lucide-react';

export type CampusAdvisoryRow = Database['public']['Tables']['campus_advisories']['Row'];

interface AdvisoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  advisory?: CampusAdvisoryRow | null;
  nextSortOrder?: number;
  onSaved: (saved: CampusAdvisoryRow) => void;
}

const HEADLINE_PRESETS = [
  'Campus Advisory',
  'Venue Update',
  'Registration Alert',
  'Important Notice',
];

const QUICK_ROUTE_LINKS = [
  { label: 'Events', href: '/events' },
  { label: 'Forms', href: '/forms' },
  { label: 'Resources', href: '/resources' },
  { label: 'Clubs', href: '/clubs' },
];

export function AdvisoryDialog({
  open,
  onOpenChange,
  advisory,
  nextSortOrder = 0,
  onSaved,
}: AdvisoryDialogProps) {
  const { user } = useAuth();
  const [supabase] = useState(() => createClient());

  const [headline, setHeadline] = useState('');
  const [message, setMessage] = useState('');
  const [actionText, setActionText] = useState('');
  const [actionHref, setActionHref] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [expiresAtLocal, setExpiresAtLocal] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const isEditing = Boolean(advisory?.id);

  useEffect(() => {
    if (!open) return;
    if (advisory) {
      setHeadline(advisory.headline || '');
      setMessage(advisory.message || '');
      setActionText(advisory.action_text || '');
      setActionHref(advisory.action_href || '');
      setIsActive(advisory.is_active);
      setExpiresAtLocal(toDateTimeLocalInput(advisory.expires_at));
    } else {
      setHeadline('');
      setMessage('');
      setActionText('');
      setActionHref('');
      setIsActive(true);
      setExpiresAtLocal('');
    }
  }, [advisory, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    let expiresAtIso: string | null = null;
    if (expiresAtLocal.trim()) {
      const parsedDate = new Date(expiresAtLocal);
      if (Number.isNaN(parsedDate.getTime())) {
        toast.error('Please select a valid expiry date and time.');
        return;
      }
      expiresAtIso = parsedDate.toISOString();
    }

    const parsed = campusAdvisorySchema.safeParse({
      headline,
      message,
      action_text: actionText.trim() || null,
      action_href: actionHref.trim() || null,
      is_active: isActive,
      expires_at: expiresAtIso,
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Please check advisory details.');
      return;
    }

    if (parsed.data.action_text && !parsed.data.action_href) {
      toast.error('Please enter a destination link when providing an action button label.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        headline: parsed.data.headline,
        message: parsed.data.message,
        action_text: parsed.data.action_text ?? null,
        action_href: parsed.data.action_href ?? null,
        is_active: parsed.data.is_active,
        expires_at: parsed.data.expires_at ?? null,
        updated_at: new Date().toISOString(),
      };

      const res =
        isEditing && advisory
          ? await supabase
              .from('campus_advisories')
              .update(payload)
              .eq('id', advisory.id)
              .select('*')
              .single()
          : await supabase
              .from('campus_advisories')
              .insert({
                ...payload,
                sort_order: nextSortOrder,
                created_by: user?.id || null,
              })
              .select('*')
              .single();

      if (res.error) throw res.error;

      await logClientAction(supabase, {
        actionType: isEditing ? 'advisory.update' : 'advisory.create',
        category: 'system',
        description: `${isEditing ? 'Updated' : 'Published'} Campus Advisory "${res.data.headline}"`,
        metadata: {
          advisory_id: res.data.id,
          is_active: res.data.is_active,
          expires_at: res.data.expires_at,
        },
      });

      if (!isEditing && res.data.is_active) {
        void dispatchCampusPushNotification({
          category: 'notices',
          title: `Advisory: ${res.data.headline}`,
          body: res.data.message.slice(0, 140),
          url: '/',
          tag: `advisory-${res.data.id}`,
        });
      }

      onSaved(res.data);
      toast.success(isEditing ? 'Campus advisory updated.' : 'Campus advisory added.');
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Unable to save campus advisory.'));
    } finally {
      setIsSaving(false);
    }
  };

  const formattedExpiryPreview = expiresAtLocal
    ? (() => {
        const d = new Date(expiresAtLocal);
        return Number.isNaN(d.getTime()) ? null : formatDateWithTime(d);
      })()
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] bg-surface-container-lowest border-outline-variant/80 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-on-surface">
            <Megaphone className="w-4 h-4 text-primary" />
            <span>{isEditing ? 'Edit Campus Advisory' : 'Add Campus Advisory'}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            Publish a pinned advisory banner at the top of Home / Circulars.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {/* Badge Label + Presets */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              Badge Label <span className="text-rose-500">*</span>
            </Label>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {HEADLINE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setHeadline(preset)}
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors',
                    headline.trim().toLowerCase() === preset.toLowerCase()
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container border-outline-variant/60 text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
            <Input
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g. Campus Advisory"
              required
              className="rounded-lg text-xs"
            />
          </div>

          {/* Message */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              Advisory Message <span className="text-rose-500">*</span>
            </Label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write a clear announcement or deadline update..."
              rows={3}
              required
              className="rounded-lg text-xs resize-none"
            />
          </div>

          {/* Action CTA (Optional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Action Link Text (Optional)
              </Label>
              <Input
                value={actionText}
                onChange={(e) => setActionText(e.target.value)}
                placeholder="e.g. View Venue Schedule"
                className="rounded-lg text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">
                Action Destination (Optional)
              </Label>
              <Input
                value={actionHref}
                onChange={(e) => setActionHref(e.target.value)}
                placeholder="/events, #schedule, or https://..."
                className="rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-on-surface-variant mr-1">Quick links:</span>
            {QUICK_ROUTE_LINKS.map((item) => (
              <button
                key={item.href}
                type="button"
                onClick={() => {
                  setActionHref(item.href);
                  if (!actionText.trim()) setActionText(`Open ${item.label}`);
                }}
                className="px-2 py-0.5 rounded-md bg-surface-container border border-outline-variant/50 text-on-surface-variant hover:text-on-surface transition-colors"
              >
                {item.href}
              </button>
            ))}
          </div>

          {/* Visibility Status & Expiry */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Banner Status</Label>
              <div className="inline-flex w-full p-1 rounded-lg bg-surface-container/60 border border-outline-variant/60 h-9">
                <button
                  type="button"
                  onClick={() => setIsActive(true)}
                  className={cn(
                    'flex-1 rounded-md text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  Active
                </button>
                <button
                  type="button"
                  onClick={() => setIsActive(false)}
                  className={cn(
                    'flex-1 rounded-md text-xs font-medium transition-colors',
                    !isActive
                      ? 'bg-on-surface text-surface shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  Paused
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-on-surface flex items-center gap-1">
                  <CalendarClock className="w-3.5 h-3.5 text-on-surface-variant" />
                  <span>Auto-Expire (Optional)</span>
                </Label>
                {expiresAtLocal && (
                  <button
                    type="button"
                    onClick={() => setExpiresAtLocal('')}
                    className="text-[11px] text-on-surface-variant hover:text-on-surface flex items-center gap-0.5"
                  >
                    <X className="w-3 h-3" />
                    Clear
                  </button>
                )}
              </div>
              <Input
                type="datetime-local"
                value={expiresAtLocal}
                onChange={(e) => setExpiresAtLocal(e.target.value)}
                className="rounded-lg text-xs h-9"
              />
            </div>
          </div>

          {formattedExpiryPreview && (
            <p className="text-[11px] text-primary font-medium">
              Automatically hides after {formattedExpiryPreview}
            </p>
          )}

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isSaving} className="gap-1.5">
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{isEditing ? 'Save Changes' : 'Add Advisory'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
