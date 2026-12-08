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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SupabaseFileDropzone } from '@/components/ui/supabase-file-dropzone';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { dispatchCampusPushNotification } from '@/app/actions/notifications';
import { mediaEventSchema } from '@/lib/validations';
import { formatDateWithTime, toDateTimeLocalInput } from '@/lib/dateUtils';
import type { MediaCategory, MediaUploadEvent } from '@/features/media-hub/types';
import { toast } from 'sonner';
import { CalendarClock, FolderPlus, Loader2, Save, X } from 'lucide-react';
import { cn, getErrorMessage } from '@/lib/utils';

interface MediaEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event?: MediaUploadEvent | null;
  onSaved: (saved: MediaUploadEvent) => void;
}

type AlbumCategory = Exclude<MediaCategory, 'All'>;

export function MediaEventDialog({
  open,
  onOpenChange,
  event,
  onSaved,
}: MediaEventDialogProps) {
  const { user } = useAuth();
  const [supabase] = useState(() => createClient());

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [albumCategory, setAlbumCategory] = useState<AlbumCategory | ''>('');
  const [isOpenStatus, setIsOpenStatus] = useState(true);
  const [closesAtLocal, setClosesAtLocal] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const isEditing = Boolean(event?.id);

  useEffect(() => {
    if (!open) return;
    if (event) {
      setTitle(event.title);
      setDescription(event.description || '');
      setBannerUrl(event.bannerUrl || '');
      setAlbumCategory(event.albumCategory || '');
      setIsOpenStatus(event.isOpen);
      setClosesAtLocal(toDateTimeLocalInput(event.closesAt));
    } else {
      setTitle('');
      setDescription('');
      setBannerUrl('');
      setAlbumCategory('');
      setIsOpenStatus(true);
      setClosesAtLocal('');
    }
  }, [event, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!albumCategory) {
      toast.error('Please select an album category.');
      return;
    }

    let closesAtIso: string | null = null;
    if (closesAtLocal.trim()) {
      const parsedDate = new Date(closesAtLocal);
      if (Number.isNaN(parsedDate.getTime())) {
        toast.error('Please pick a valid close date and time.');
        return;
      }
      closesAtIso = parsedDate.toISOString();
    }

    const parsed = mediaEventSchema.safeParse({
      title,
      description,
      banner_url: bannerUrl.trim() || null,
      album_category: albumCategory,
      is_open: isOpenStatus,
      closes_at: closesAtIso,
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Invalid event details.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        title: parsed.data.title,
        description: parsed.data.description,
        banner_url: parsed.data.banner_url ?? null,
        album_category: parsed.data.album_category,
        is_open: parsed.data.is_open,
        closes_at: parsed.data.closes_at ?? null,
        updated_at: new Date().toISOString(),
      };

      const result = isEditing && event
        ? await supabase
            .from('media_events')
            .update(payload)
            .eq('id', event.id)
            .select('*')
            .single()
        : await supabase
            .from('media_events')
            .insert({
              ...payload,
              created_by: user?.id || null,
            })
            .select('*')
            .single();

      if (result.error) {
        throw result.error;
      }

      const row = result.data;
      const saved: MediaUploadEvent = {
        id: row.id,
        title: row.title,
        description: row.description || '',
        bannerUrl: row.banner_url || null,
        albumCategory: (row.album_category as AlbumCategory) || 'Culturals',
        isOpen: row.is_open,
        closesAt: row.closes_at || null,
        createdBy: row.created_by || null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };

      if (!isEditing && saved.isOpen) {
        void dispatchCampusPushNotification({
          category: 'resources',
          title: `Media Drop Open: ${saved.title}`,
          body: `Share or browse photos in ${saved.albumCategory}.`,
          url: '/media',
          tag: `media-event-${saved.id}`,
        });
      }

      if (!isEditing) {
        try {
          const folderRes = await fetch('/api/drive/event-folder', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ eventTitle: saved.title }),
          });
          if (!folderRes.ok) {
            const detail = await folderRes.json().catch(() => null);
            toast.warning(
              detail?.error ||
                'Event saved, but Drive folder will be created on first upload.'
            );
          }
        } catch {
          toast.warning(
            'Event saved, but Drive folder will be created on first upload.'
          );
        }
      }

      await logClientAction(supabase, {
        actionType: isEditing ? 'media.event_update' : 'media.event_create',
        category: 'system',
        description: `${isEditing ? 'Updated' : 'Created'} Media Hub upload event "${saved.title}"`,
        metadata: {
          event_id: saved.id,
          is_open: saved.isOpen,
          closes_at: saved.closesAt,
        },
      });

      onSaved(saved);
      toast.success(isEditing ? 'Upload event updated.' : 'Upload event added.');
      onOpenChange(false);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Unable to save upload event.'));
    } finally {
      setIsSaving(false);
    }
  };

  const formattedClosePreview = closesAtLocal
    ? (() => {
        const d = new Date(closesAtLocal);
        return Number.isNaN(d.getTime()) ? null : formatDateWithTime(d);
      })()
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] bg-surface-container-lowest border-outline-variant/80 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-on-surface">
            <FolderPlus className="w-4 h-4 text-primary" />
            <span>{isEditing ? 'Edit Upload Event' : 'Add Upload Event'}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            Create an upload folder for students to submit event photos and videos.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <SupabaseFileDropzone
            bucket="notice-posters"
            folder="media-events"
            value={bannerUrl}
            onChange={setBannerUrl}
            acceptMode="image"
            previewShape="banner"
            label="Event Banner (Optional)"
            hint="JPG, PNG, or WebP cover image shown on the event card • Max 10 MB"
          />

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              Event Name <span className="text-rose-500">*</span>
            </Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Symphony Eve Culturals 2026"
              required
              className="rounded-lg text-xs"
            />
            <p className="text-[11px] text-on-surface-variant">
              Used as the Drive event folder name when students upload files.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-on-surface">
              Event Description
            </Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what moments or photos students should upload..."
              rows={3}
              className="rounded-lg text-xs resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Album Category</Label>
              <Select
                value={albumCategory || undefined}
                onValueChange={(value) => setAlbumCategory(value as AlbumCategory)}
              >
                <SelectTrigger className="w-full h-9 rounded-lg border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                  <SelectValue placeholder="Select category..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Culturals">Culturals</SelectItem>
                  <SelectItem value="Hackathons">Hackathons</SelectItem>
                  <SelectItem value="Symposiums">Symposiums</SelectItem>
                  <SelectItem value="Sports">Sports</SelectItem>
                  <SelectItem value="Campus Life">Campus Life</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-on-surface">Submission Status</Label>
              <div className="inline-flex w-full p-1 rounded-lg bg-surface-container/60 border border-outline-variant/60 h-9">
                <button
                  type="button"
                  onClick={() => setIsOpenStatus(true)}
                  className={cn(
                    'flex-1 rounded-md text-xs font-medium transition-colors',
                    isOpenStatus
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpenStatus(false)}
                  className={cn(
                    'flex-1 rounded-md text-xs font-medium transition-colors',
                    !isOpenStatus
                      ? 'bg-on-surface text-surface shadow-2xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  Closed
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-on-surface flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5 text-on-surface-variant" />
                <span>Close Time (Optional)</span>
              </Label>
              {closesAtLocal && (
                <button
                  type="button"
                  onClick={() => setClosesAtLocal('')}
                  className="text-[11px] text-on-surface-variant hover:text-on-surface flex items-center gap-0.5"
                >
                  <X className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>
            <Input
              type="datetime-local"
              value={closesAtLocal}
              onChange={(e) => setClosesAtLocal(e.target.value)}
              className="rounded-lg text-xs"
            />
            {formattedClosePreview ? (
              <p className="text-[11px] text-primary font-medium">
                Automatically closes on {formattedClosePreview}
              </p>
            ) : (
              <p className="text-[11px] text-on-surface-variant">
                Leave blank to keep open until manually closed.
              </p>
            )}
          </div>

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
              <span>{isEditing ? 'Save Changes' : 'Create Event'}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
