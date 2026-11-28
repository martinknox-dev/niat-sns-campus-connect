'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Camera,
  UploadCloud,
  Grid,
  Play,
  Clock,
  Share2,
  Eye,
  Film,
  ChevronLeft,
  ChevronRight,
  X,
  FolderOpen,
  ToggleLeft,
  ToggleRight,
  ExternalLink,
  Trash2,
  Pencil,
  Save,
  Loader2,
  Flag,
  Search,
  Layers,
  Download,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { PostViewBadge } from '@/components/modals/PostViewersDialog';
import { DriveExplorerView } from '@/components/media/DriveExplorerView';
import { usePostViews } from '@/hooks/usePostViews';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { mediaSeasonUpdateSchema } from '@/lib/validations';
import {
  uploadFileToDrive,
  deleteDriveFileStrict,
  deleteDriveFileByUrlOrId,
  removeFileByPublicUrl,
  extractDriveFileId,
  getDriveImageUrl,
  getDriveMediaStreamUrl,
  getDrivePreviewUrl,
  validateFileForBucket,
} from '@/lib/storage';
import {
  MediaItem,
  MediaCategory,
  MediaType,
  MediaSeasonConfig,
  DEFAULT_SEASON_CONFIG,
  INITIAL_MOCK_MEDIA,
} from '@/lib/mockMediaData';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export type MediaHubTab = 'browse' | 'drive' | 'upload';

function isDirectVideoStreamUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
}

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export function MediaHubView() {
  const { user, isDeveloper, isStudent, hasPermission } = useAuth();
  const [supabase] = useState(() => createClient());
  const role = user?.system_role;
  const canManageMedia =
    !isStudent &&
    (isDeveloper ||
      role === 'faculty' ||
      role === 'president' ||
      role === 'vice_president' ||
      hasPermission('action.media.season_toggle'));

  const [activeTab, setActiveTab] = useState<MediaHubTab>('browse');

  // Browse state
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [isLoadingMedia, setIsLoadingMedia] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<MediaCategory>('All');
  const [selectedEventFolder, setSelectedEventFolder] = useState<string>('All');
  const [galleryGrouping, setGalleryGrouping] = useState<'grid' | 'by-event'>('grid');
  const [selectedType, setSelectedType] = useState<MediaType>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Lightbox Modal state
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxImgSrc, setLightboxImgSrc] = useState<string | null>(null);
  const [lightboxUseIframeFallback, setLightboxUseIframeFallback] = useState(false);
  const viewedIdsRef = useRef<Set<string>>(new Set());

  // Delete & Report state
  const [deletingItem, setDeletingItem] = useState<MediaItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [reportingItem, setReportingItem] = useState<MediaItem | null>(null);

  // Seasonal Config state (persisted in Supabase media_season_config)
  const [seasonConfig, setSeasonConfig] = useState<MediaSeasonConfig>(DEFAULT_SEASON_CONFIG);
  const [isEditingSeason, setIsEditingSeason] = useState(false);
  const [seasonDraftTitle, setSeasonDraftTitle] = useState(DEFAULT_SEASON_CONFIG.activeEventName);
  const [seasonDraftTagline, setSeasonDraftTagline] = useState(DEFAULT_SEASON_CONFIG.seasonTagline);
  const [isSavingSeason, setIsSavingSeason] = useState(false);

  // Upload staging state
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<
    Array<{ file: File; previewUrl: string; mediaType: 'image' | 'video' }>
  >([]);
  const [uploadEventTitle, setUploadEventTitle] = useState(DEFAULT_SEASON_CONFIG.activeEventName);
  const [uploadCategory, setUploadCategory] = useState<MediaCategory>('Culturals');
  const [uploadCaption, setUploadCaption] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const refreshSeasonConfig = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('media_season_config')
        .select('*')
        .eq('id', true)
        .maybeSingle();

      if (!error && data) {
        const next: MediaSeasonConfig = {
          isOpen: data.is_open,
          activeEventName: data.active_event_name,
          seasonTagline: data.season_tagline,
          closingDate: data.closing_date ?? undefined,
          maxFilesPerDrop: data.max_files_per_drop,
        };
        setSeasonConfig(next);
        setSeasonDraftTitle(next.activeEventName);
        setSeasonDraftTagline(next.seasonTagline);
        setUploadEventTitle((prev) =>
          prev === DEFAULT_SEASON_CONFIG.activeEventName ? next.activeEventName : prev
        );
      }
    } catch {
      // Keep default season config if unavailable
    }
  }, [supabase]);

  const refreshMedia = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('campus_media')
        .select(`
          id,
          title,
          event_title,
          album_category,
          media_type,
          file_url,
          storage_path,
          storage_provider,
          drive_file_id,
          aspect_ratio,
          tags,
          views_count,
          uploaded_by,
          created_at,
          uploader:profiles!uploaded_by (
            full_name,
            roll_no,
            avatar_url
          )
        `)
        .order('created_at', { ascending: false });

      if (error) {
        throw error;
      }

      const liveItems: MediaItem[] = (data || []).map((row: any) => {
        const resolvedDriveId =
          row.drive_file_id ||
          extractDriveFileId(row.storage_path) ||
          extractDriveFileId(row.file_url);
        const isDrive =
          row.storage_provider === 'google_drive' || Boolean(resolvedDriveId);

        const thumbUrl =
          isDrive && resolvedDriveId
            ? getDriveImageUrl(resolvedDriveId, 800)
            : row.file_url;

        return {
          id: row.id,
          driveFileId: resolvedDriveId || undefined,
          storagePath: row.storage_path || null,
          storageProvider: isDrive ? 'google_drive' : 'supabase',
          title: row.title,
          eventTitle: row.event_title,
          albumCategory: row.album_category,
          mediaType: row.media_type,
          thumbnailUrl: thumbUrl,
          fullResUrl: row.file_url,
          aspectRatio: row.aspect_ratio || 'landscape',
          uploadedBy: {
            name: row.uploader?.full_name || 'Campus Contributor',
            rollNo: row.uploader?.roll_no || undefined,
            avatarUrl: row.uploader?.avatar_url || undefined,
          },
          uploadedById: row.uploaded_by || null,
          uploadedAt: row.created_at,
          tags: Array.isArray(row.tags) ? row.tags : [],
          viewsCount: row.views_count || 0,
        };
      });

      setMediaItems(liveItems);
    } catch (err) {
      console.warn('Unable to query campus_media, showing fallback preview:', err);
      setMediaItems(INITIAL_MOCK_MEDIA);
    } finally {
      setIsLoadingMedia(false);
    }
  }, [supabase]);

  useEffect(() => {
    refreshSeasonConfig();
    refreshMedia();

    const mediaChannel = supabase
      .channel('realtime:campus_media')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_media' },
        () => refreshMedia()
      )
      .subscribe();

    const seasonChannel = supabase
      .channel('realtime:media_season_config')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'media_season_config' },
        () => refreshSeasonConfig()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(mediaChannel);
      supabase.removeChannel(seasonChannel);
    };
  }, [refreshMedia, refreshSeasonConfig, supabase]);

  const eventFolders = useMemo(() => {
    const names = Array.from(
      new Set(mediaItems.map((m) => m.eventTitle).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    return ['All', ...names];
  }, [mediaItems]);

  // Filtered Media Items
  const filteredMedia = useMemo(() => {
    return mediaItems.filter((item) => {
      if (selectedCategory !== 'All' && item.albumCategory !== selectedCategory) {
        return false;
      }
      if (selectedEventFolder !== 'All' && item.eventTitle !== selectedEventFolder) {
        return false;
      }
      if (selectedType !== 'all' && item.mediaType !== selectedType) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matches =
          item.title.toLowerCase().includes(q) ||
          item.eventTitle.toLowerCase().includes(q) ||
          item.uploadedBy.name.toLowerCase().includes(q) ||
          item.tags.some((t) => t.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [mediaItems, selectedCategory, selectedEventFolder, selectedType, searchTerm]);

  const groupedByEvent = useMemo(() => {
    const map = new Map<string, Array<{ item: MediaItem; flatIndex: number }>>();
    filteredMedia.forEach((item, flatIndex) => {
      const key = item.eventTitle || 'Campus Event';
      const bucket = map.get(key) || [];
      bucket.push({ item, flatIndex });
      map.set(key, bucket);
    });
    return Array.from(map.entries());
  }, [filteredMedia]);

  const activeLightboxItem = lightboxIndex !== null ? filteredMedia[lightboxIndex] : null;
  const activeLightboxDriveId = activeLightboxItem
    ? activeLightboxItem.driveFileId && !activeLightboxItem.driveFileId.startsWith('gdrive-')
      ? activeLightboxItem.driveFileId
      : extractDriveFileId(activeLightboxItem.fullResUrl)
    : null;

  // Initialize reliable lightbox image source on item change
  useEffect(() => {
    if (!activeLightboxItem) {
      setLightboxImgSrc(null);
      setLightboxUseIframeFallback(false);
      return;
    }

    setLightboxUseIframeFallback(false);
    if (activeLightboxItem.mediaType === 'image') {
      if (activeLightboxDriveId) {
        setLightboxImgSrc(getDriveImageUrl(activeLightboxDriveId, 1000));
      } else {
        setLightboxImgSrc(activeLightboxItem.fullResUrl);
      }
    } else {
      setLightboxImgSrc(null);
    }
  }, [activeLightboxItem, activeLightboxDriveId]);

  const mediaIds = useMemo(() => mediaItems.map((m) => m.id), [mediaItems]);
  const { statsById: mediaViewStats, recordView: recordMediaView } = usePostViews(
    'media',
    mediaIds
  );

  // Track views once per session
  useEffect(() => {
    if (!activeLightboxItem || !user?.id || !isUuid(activeLightboxItem.id)) return;
    if (viewedIdsRef.current.has(activeLightboxItem.id)) return;

    viewedIdsRef.current.add(activeLightboxItem.id);
    recordMediaView(activeLightboxItem.id);
  }, [activeLightboxItem, recordMediaView, user?.id]);

  const handleNextLightbox = useCallback(() => {
    if (lightboxIndex !== null && lightboxIndex < filteredMedia.length - 1) {
      setLightboxIndex(lightboxIndex + 1);
    }
  }, [lightboxIndex, filteredMedia.length]);

  const handlePrevLightbox = useCallback(() => {
    if (lightboxIndex !== null && lightboxIndex > 0) {
      setLightboxIndex(lightboxIndex - 1);
    }
  }, [lightboxIndex]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') handleNextLightbox();
      if (e.key === 'ArrowLeft') handlePrevLightbox();
      if (e.key === 'Escape') setLightboxIndex(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, handleNextLightbox, handlePrevLightbox]);

  // Drag and Drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const processFiles = (files: FileList | File[]) => {
    const list = Array.from(files);
    const remainingSlots = Math.max(0, seasonConfig.maxFilesPerDrop - selectedFiles.length);
    if (remainingSlots === 0) {
      toast.error(`Maximum ${seasonConfig.maxFilesPerDrop} files allowed per drop.`);
      return;
    }

    const valid: File[] = [];
    for (const f of list.slice(0, remainingSlots)) {
      const err = validateFileForBucket(f, 'campus-media');
      if (err) {
        toast.error(err);
      } else {
        valid.push(f);
      }
    }

    if (list.length > remainingSlots) {
      toast.warning(
        `Only added ${remainingSlots} file(s) due to the ${seasonConfig.maxFilesPerDrop}-file drop limit.`
      );
    }

    if (valid.length === 0) return;

    const newEntries = valid.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      mediaType: file.type.startsWith('video/') ? ('video' as const) : ('image' as const),
    }));

    setSelectedFiles((prev) => [...prev, ...newEntries]);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((prev) => {
      const target = prev[index];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, idx) => idx !== index);
    });
  };

  // Persist Season Open/Closed & Event Metadata to Supabase
  const saveSeasonConfig = async (next: {
    is_open: boolean;
    active_event_name: string;
    season_tagline: string;
  }) => {
    const parsed = mediaSeasonUpdateSchema.safeParse({
      ...next,
      closing_date: seasonConfig.closingDate ?? null,
    });

    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Invalid season settings.');
      return;
    }

    setIsSavingSeason(true);
    try {
      const { data, error } = await supabase
        .from('media_season_config')
        .update({
          is_open: parsed.data.is_open,
          active_event_name: parsed.data.active_event_name,
          season_tagline: parsed.data.season_tagline,
          updated_by: user?.id || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', true)
        .select('*')
        .single();

      if (error) throw error;

      setSeasonConfig({
        isOpen: data.is_open,
        activeEventName: data.active_event_name,
        seasonTagline: data.season_tagline,
        closingDate: data.closing_date ?? undefined,
        maxFilesPerDrop: data.max_files_per_drop,
      });
      setIsEditingSeason(false);

      await logClientAction(supabase, {
        actionType: 'media.season_update',
        category: 'system',
        description: `Media drop season set to ${data.is_open ? 'OPEN' : 'CLOSED'} for "${data.active_event_name}"`,
      });

      toast.success(
        `Media drop is now ${data.is_open ? 'open' : 'closed'}.`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update media season settings.');
    } finally {
      setIsSavingSeason(false);
    }
  };

  const handleToggleSeasonStatus = () => {
    saveSeasonConfig({
      is_open: !seasonConfig.isOpen,
      active_event_name: seasonConfig.activeEventName,
      season_tagline: seasonConfig.seasonTagline,
    });
  };

  const handleSaveSeasonDetails = (e: React.FormEvent) => {
    e.preventDefault();
    saveSeasonConfig({
      is_open: seasonConfig.isOpen,
      active_event_name: seasonDraftTitle,
      season_tagline: seasonDraftTagline,
    });
  };

  // Submit Uploaded Media to Google Drive Event Folder + campus_media table
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seasonConfig.isOpen) {
      toast.error('Media upload window is currently closed.');
      return;
    }
    if (selectedFiles.length === 0) {
      toast.error('Please select at least one photo or video.');
      return;
    }
    if (!user?.id) {
      toast.error('Please sign in to upload event media.');
      return;
    }

    const folderEventName = uploadEventTitle.trim() || 'Campus Event';
    setIsUploading(true);
    setUploadProgress(2);

    const categoryValue = uploadCategory === 'All' ? 'Culturals' : uploadCategory;
    const uploadedDriveIds: string[] = [];
    const uploadedRows: Array<{
      title: string;
      event_title: string;
      album_category: string;
      media_type: string;
      file_url: string;
      storage_path: string;
      storage_provider: string;
      drive_file_id: string;
      mime_type: string;
      file_size_bytes: number;
      tags: string[];
      uploaded_by: string;
    }> = [];

    try {
      const total = selectedFiles.length;
      for (let idx = 0; idx < total; idx++) {
        const entry = selectedFiles[idx];
        const driveResult = await uploadFileToDrive({
          bucket: 'campus-media',
          file: entry.file,
          eventTitle: folderEventName,
          onProgress: (filePct) => {
            const overall = Math.round(((idx + filePct / 100) / total) * 90);
            setUploadProgress(Math.max(2, Math.min(92, overall)));
          },
        });

        uploadedDriveIds.push(driveResult.fileId);

        uploadedRows.push({
          title: uploadCaption.trim() || `${folderEventName} #${idx + 1}`,
          event_title: folderEventName,
          album_category: categoryValue,
          media_type: entry.mediaType,
          file_url:
            entry.mediaType === 'image' ? driveResult.thumbnailUrl : driveResult.previewUrl,
          storage_path: driveResult.fileId,
          storage_provider: 'google_drive',
          drive_file_id: driveResult.fileId,
          mime_type: driveResult.mimeType,
          file_size_bytes: driveResult.sizeBytes,
          tags: [categoryValue, folderEventName],
          uploaded_by: user.id,
        });
      }

      const { error: dbError } = await supabase.from('campus_media').insert(uploadedRows);
      if (dbError) {
        await Promise.all(uploadedDriveIds.map((id) => deleteDriveFileByUrlOrId(id)));
        throw new Error(dbError.message || 'Failed to save media metadata to database.');
      }

      setUploadProgress(100);
      await logClientAction(supabase, {
        actionType: 'media.upload',
        category: 'post',
        description: `Uploaded ${uploadedRows.length} file(s) into event folder "${folderEventName}"`,
      });

      selectedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      setSelectedFiles([]);
      setUploadCaption('');
      await refreshMedia();
      toast.success(`Uploaded ${uploadedRows.length} file(s) to "${folderEventName}".`);
      setActiveTab('browse');
    } catch (err: any) {
      console.error('Media upload failed:', err);
      toast.error(err.message || 'Failed to upload event media.');
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleConfirmDeleteMedia = async () => {
    if (!deletingItem || !canManageMedia) return;
    setIsDeleting(true);

    try {
      const targetId = deletingItem.id;
      const driveId =
        deletingItem.driveFileId || extractDriveFileId(deletingItem.fullResUrl);

      if (deletingItem.storageProvider === 'google_drive' && driveId) {
        await deleteDriveFileStrict(driveId);
      } else if (deletingItem.storagePath) {
        await removeFileByPublicUrl(supabase, 'campus-media', deletingItem.fullResUrl);
      }

      const { error } = await supabase
        .from('campus_media')
        .delete()
        .eq('id', targetId);

      if (error) throw error;

      await logClientAction(supabase, {
        actionType: 'media.delete',
        category: 'post',
        description: `Deleted media "${deletingItem.title}" from ${deletingItem.eventTitle}`,
      });

      setMediaItems((prev) => prev.filter((item) => item.id !== targetId));
      if (activeLightboxItem?.id === targetId) {
        setLightboxIndex(null);
      }
      setDeletingItem(null);
      toast.success(`Deleted "${deletingItem.title}".`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete media item.');
    } finally {
      setIsDeleting(false);
    }
  };

  const copyShareLink = (item: MediaItem) => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(item.fullResUrl || window.location.href);
      toast.success(`Link copied for "${item.title}"`);
    }
  };

  const handleLightboxImgError = () => {
    if (!activeLightboxItem) return;
    if (activeLightboxDriveId) {
      const streamUrl = getDriveMediaStreamUrl(activeLightboxDriveId);
      if (lightboxImgSrc !== streamUrl) {
        setLightboxImgSrc(streamUrl);
        return;
      }
    }
    setLightboxUseIframeFallback(true);
  };

  const renderMediaCard = (item: MediaItem, flatIndex: number) => {
    const isVideo = item.mediaType === 'video';
    const realDriveId =
      item.driveFileId && !item.driveFileId.startsWith('gdrive-')
        ? item.driveFileId
        : extractDriveFileId(item.fullResUrl);

    return (
      <article
        key={item.id}
        className="group rounded-lg overflow-hidden bg-surface-container-lowest border border-outline-variant/60 hover:border-outline transition-colors flex flex-col"
      >
        <button
          type="button"
          onClick={() => setLightboxIndex(flatIndex)}
          className="relative aspect-[4/3] w-full bg-surface-container/30 overflow-hidden text-left focus:outline-none"
        >
          {isVideo && isDirectVideoStreamUrl(item.thumbnailUrl) ? (
            <video
              src={item.thumbnailUrl}
              muted
              playsInline
              preload="metadata"
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              src={item.thumbnailUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (realDriveId && !img.dataset.fallbackApplied) {
                  img.dataset.fallbackApplied = '1';
                  img.src = getDriveMediaStreamUrl(realDriveId);
                }
              }}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
            />
          )}

          {isVideo && (
            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 text-white text-[11px] font-medium flex items-center gap-1">
              <Play className="w-3 h-3 fill-current" />
              <span>{item.videoDuration || 'Video'}</span>
            </span>
          )}
        </button>

        <div className="px-3 py-2.5 flex items-start justify-between gap-2 border-t border-outline-variant/40">
          <div
            onClick={() => setLightboxIndex(flatIndex)}
            className="min-w-0 flex-1 cursor-pointer space-y-0.5"
          >
            <h3 className="text-[13px] font-medium text-on-surface truncate">
              {item.title}
            </h3>
            <div className="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
              <span className="truncate">{item.eventTitle}</span>
              <PostViewBadge
                targetType="media"
                targetId={item.id}
                targetTitle={item.title}
                stat={mediaViewStats[item.id]}
                fallbackCount={item.viewsCount}
              />
            </div>
          </div>

          <div className="shrink-0">
            {canManageMedia ? (
              <button
                type="button"
                onClick={() => setDeletingItem(item)}
                className="p-1.5 rounded-md text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                title="Delete media"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ) : (
              isUuid(item.id) && (
                <button
                  type="button"
                  onClick={() => setReportingItem(item)}
                  className="p-1.5 rounded-md text-on-surface-variant hover:text-amber-600 hover:bg-amber-500/10 transition-colors"
                  title="Report media"
                >
                  <Flag className="w-3.5 h-3.5" />
                </button>
              )
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-5">
      {/* Header & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-outline-variant/60 pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight font-sans text-on-surface">
            Campus Media
          </h1>
          <p className="text-sm text-on-surface-variant font-sans">
            Event photography, highlights, and shared Drive folders organized by event name.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-surface-container/60 border border-outline-variant/60 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('browse')}
            className={cn(
              'px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5',
              activeTab === 'browse'
                ? 'bg-surface-container-lowest text-on-surface shadow-2xs'
                : 'text-on-surface-variant hover:text-on-surface'
            )}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Gallery</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('drive')}
            className={cn(
              'px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5',
              activeTab === 'drive'
                ? 'bg-surface-container-lowest text-on-surface shadow-2xs'
                : 'text-on-surface-variant hover:text-on-surface'
            )}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Drive Folders</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={cn(
              'px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5',
              activeTab === 'upload'
                ? 'bg-surface-container-lowest text-on-surface shadow-2xs'
                : 'text-on-surface-variant hover:text-on-surface'
            )}
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>Upload</span>
          </button>
        </div>
      </div>

      {/* TAB 1: GALLERY */}
      {activeTab === 'browse' && (
        <div className="space-y-4">
          {/* Search, Event Folder Select, Grouping & Type Filter */}
          <div className="flex flex-col lg:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by title, event folder, or contributor..."
                className="h-9 pl-9 bg-surface-container-lowest rounded-lg text-xs border-outline-variant/70"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {eventFolders.length > 1 && (
                <select
                  value={selectedEventFolder}
                  onChange={(e) => setSelectedEventFolder(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-outline-variant/70 bg-surface-container-lowest text-xs text-on-surface max-w-[210px]"
                  aria-label="Filter by event folder"
                >
                  {eventFolders.map((evt) => (
                    <option key={evt} value={evt}>
                      {evt === 'All' ? 'All Event Folders' : evt}
                    </option>
                  ))}
                </select>
              )}

              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
                <button
                  type="button"
                  onClick={() => setGalleryGrouping('grid')}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium transition-colors flex items-center gap-1',
                    galleryGrouping === 'grid'
                      ? 'bg-surface-container text-on-surface'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                  title="Flat photo grid"
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGalleryGrouping('by-event')}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium transition-colors flex items-center gap-1',
                    galleryGrouping === 'by-event'
                      ? 'bg-surface-container text-on-surface'
                      : 'text-on-surface-variant hover:text-on-surface'
                  )}
                  title="Group by event folder"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>By Event</span>
                </button>
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container-lowest border border-outline-variant/60">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'image', label: 'Photos' },
                  { id: 'video', label: 'Videos' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedType(t.id as MediaType)}
                    className={cn(
                      'px-2.5 py-1 rounded-md text-xs font-medium transition-colors',
                      selectedType === t.id
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant hover:text-on-surface'
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Album Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {(
              [
                'All',
                'Culturals',
                'Hackathons',
                'Symposiums',
                'Sports',
                'Campus Life',
              ] as MediaCategory[]
            ).map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 border',
                    isSelected
                      ? 'bg-on-surface text-surface border-on-surface'
                      : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:text-on-surface'
                  )}
                >
                  {cat === 'All' ? 'All Albums' : cat}
                </button>
              );
            })}
          </div>

          {/* Gallery Grid or Event-Grouped Grid */}
          {isLoadingMedia ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-lg bg-surface-container/60 border border-outline-variant/40 aspect-[4/3] animate-pulse"
                />
              ))}
            </div>
          ) : filteredMedia.length === 0 ? (
            <div className="bg-surface-container-lowest p-12 rounded-xl border border-dashed border-outline-variant text-center space-y-3">
              <Camera className="w-9 h-9 text-outline mx-auto" />
              <div className="space-y-1">
                <h3 className="font-semibold text-sm text-on-surface">No media found</h3>
                <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                  Nothing matches your current filters yet. Upload event photos or videos to create the first album folder.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setActiveTab('upload')}
                className="rounded-lg text-xs bg-primary text-on-primary"
              >
                <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                <span>Upload Media</span>
              </Button>
            </div>
          ) : galleryGrouping === 'by-event' ? (
            <div className="space-y-6">
              {groupedByEvent.map(([eventName, entries]) => (
                <section key={eventName} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-outline-variant/50 pb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                      <h2 className="text-sm font-semibold text-on-surface truncate">
                        {eventName}
                      </h2>
                      <span className="text-xs text-on-surface-variant shrink-0">
                        ({entries.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('drive')}
                      className="text-xs text-primary hover:underline shrink-0"
                    >
                      Manage folder
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {entries.map(({ item, flatIndex }) => renderMediaCard(item, flatIndex))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredMedia.map((item, index) => renderMediaCard(item, index))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GOOGLE DRIVE EXPLORER REPLICA */}
      {activeTab === 'drive' && (
        <DriveExplorerView canManageDrive={canManageMedia} onDataChanged={refreshMedia} />
      )}

      {/* TAB 3: UPLOAD */}
      {activeTab === 'upload' && (
        <div className="space-y-5 max-w-3xl mx-auto">
          {/* Season Status Bar */}
          <div className="p-5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'text-[11px] font-medium px-2 py-0.5 rounded border',
                      seasonConfig.isOpen
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                        : 'bg-surface-container text-on-surface-variant border-outline-variant/60'
                    )}
                  >
                    {seasonConfig.isOpen ? 'Uploads Open' : 'Uploads Closed'}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    {seasonConfig.activeEventName}
                  </span>
                </div>
                <h2 className="text-base font-semibold text-on-surface">
                  {seasonConfig.isOpen
                    ? 'Submit Event Photos & Videos'
                    : 'Media Uploads Paused'}
                </h2>
                <p className="text-xs text-on-surface-variant max-w-lg">
                  {seasonConfig.isOpen
                    ? seasonConfig.seasonTagline
                    : 'Uploads will reopen for upcoming campus events.'}
                </p>
              </div>

              {canManageMedia && (
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSavingSeason}
                    onClick={() => setIsEditingSeason((prev) => !prev)}
                    className="rounded-lg text-xs border-outline-variant/70"
                  >
                    <Pencil className="w-3.5 h-3.5 mr-1.5" />
                    <span>Edit event</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSavingSeason}
                    onClick={handleToggleSeasonStatus}
                    variant={seasonConfig.isOpen ? 'default' : 'outline'}
                    className="rounded-lg text-xs"
                  >
                    {seasonConfig.isOpen ? (
                      <>
                        <ToggleRight className="w-4 h-4 mr-1.5" />
                        <span>Open</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft className="w-4 h-4 mr-1.5" />
                        <span>Closed</span>
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>

            {canManageMedia && isEditingSeason && (
              <form
                onSubmit={handleSaveSeasonDetails}
                className="pt-4 border-t border-outline-variant/50 grid grid-cols-1 gap-3"
              >
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Default Event Folder Name</Label>
                  <Input
                    value={seasonDraftTitle}
                    onChange={(e) => setSeasonDraftTitle(e.target.value)}
                    className="rounded-lg text-xs"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Upload Guidelines / Tagline</Label>
                  <Textarea
                    value={seasonDraftTagline}
                    onChange={(e) => setSeasonDraftTagline(e.target.value)}
                    rows={2}
                    className="rounded-lg text-xs resize-none"
                    required
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditingSeason(false)}
                    className="rounded-lg text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSavingSeason}
                    className="rounded-lg text-xs bg-primary text-on-primary"
                  >
                    {isSavingSeason ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                    ) : (
                      <Save className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    <span>Save changes</span>
                  </Button>
                </div>
              </form>
            )}
          </div>

          {!seasonConfig.isOpen ? (
            <div className="bg-surface-container-lowest p-8 rounded-xl border border-dashed border-outline-variant text-center space-y-3">
              <Clock className="w-8 h-8 text-outline mx-auto" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-on-surface">
                  Submissions are currently closed
                </h3>
                <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                  Browse archived albums or Drive folders while uploads are paused.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setActiveTab('browse')}
                className="rounded-lg text-xs bg-primary text-on-primary"
              >
                Browse Gallery
              </Button>
            </div>
          ) : (
            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                className={cn(
                  'p-8 rounded-xl border-2 border-dashed text-center transition-colors flex flex-col items-center justify-center space-y-2.5 cursor-pointer',
                  dragActive
                    ? 'border-primary bg-primary/5'
                    : 'border-outline-variant/80 bg-surface-container-lowest hover:border-primary/50'
                )}
                onClick={() => document.getElementById('media-file-input')?.click()}
              >
                <input
                  id="media-file-input"
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={(e) => e.target.files && processFiles(e.target.files)}
                  className="hidden"
                />
                <UploadCloud className="w-8 h-8 text-primary" />
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-on-surface">
                    Drop photos or videos here, or click to browse
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Saved directly into the event folder on Google Drive (JPG, PNG, WebP, GIF, MP4, WebM, MOV up to 50 MB)
                  </p>
                </div>
              </div>

              {selectedFiles.length > 0 && (
                <div className="space-y-2 bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/60">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-on-surface">
                      Queue ({selectedFiles.length} / {seasonConfig.maxFilesPerDrop})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        selectedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
                        setSelectedFiles([]);
                      }}
                      className="text-rose-600 hover:underline text-xs"
                    >
                      Clear all
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    {selectedFiles.map((f, idx) => (
                      <div
                        key={idx}
                        className="relative rounded-lg overflow-hidden aspect-video bg-surface-container border border-outline-variant/40"
                      >
                        {f.mediaType === 'image' ? (
                          <img
                            src={f.previewUrl}
                            alt="Preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-black flex items-center justify-center text-white">
                            <Film className="w-5 h-5 text-zinc-400" />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(idx)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 text-white hover:bg-rose-600 transition-colors"
                          title="Remove"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/60 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium">
                      Event Name <span className="text-on-surface-variant">(Drive folder name)</span>
                    </Label>
                    <Input
                      value={uploadEventTitle}
                      onChange={(e) => setUploadEventTitle(e.target.value)}
                      placeholder="e.g. Symphony Eve Culturals 2026"
                      required
                      className="rounded-lg text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-medium">Album Category</Label>
                    <select
                      value={uploadCategory}
                      onChange={(e) => setUploadCategory(e.target.value as MediaCategory)}
                      className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs text-on-surface"
                    >
                      <option value="Culturals">Culturals</option>
                      <option value="Hackathons">Hackathons</option>
                      <option value="Symposiums">Symposiums</option>
                      <option value="Sports">Sports</option>
                      <option value="Campus Life">Campus Life</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-medium">Caption (Optional)</Label>
                  <Textarea
                    value={uploadCaption}
                    onChange={(e) => setUploadCaption(e.target.value)}
                    placeholder="Brief description of the moment..."
                    rows={2}
                    className="rounded-lg text-xs resize-none"
                  />
                </div>

                {isUploading && (
                  <div className="w-full h-1.5 bg-surface-container rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}

                <div className="pt-1 flex items-center justify-between">
                  <span className="text-xs text-on-surface-variant">
                    Uploading as {user?.full_name || 'Campus User'}
                  </span>

                  <Button
                    type="submit"
                    disabled={isUploading || selectedFiles.length === 0}
                    className="rounded-lg text-xs bg-primary text-on-primary font-medium px-5"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                        <span>Uploading ({uploadProgress}%)</span>
                      </>
                    ) : (
                      `Upload ${selectedFiles.length} file(s)`
                    )}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Lightbox Modal */}
      {activeLightboxItem && (
        <Dialog
          open={Boolean(activeLightboxItem)}
          onOpenChange={(open) => !open && setLightboxIndex(null)}
        >
          <DialogContent className="max-w-5xl p-0 overflow-hidden bg-zinc-950 border-zinc-800 text-white rounded-xl shadow-2xl">
            <div className="flex flex-col">
              {/* Top Bar */}
              <div className="px-4 py-2.5 pr-12 bg-zinc-900/90 border-b border-zinc-800 flex items-center justify-between text-xs text-zinc-300">
                <span className="truncate">
                  {activeLightboxItem.eventTitle} • {activeLightboxItem.albumCategory}
                </span>
                <span className="font-mono text-[11px] text-zinc-400 shrink-0">
                  {(lightboxIndex ?? 0) + 1} / {filteredMedia.length}
                </span>
              </div>

              {/* Media Viewer */}
              <div className="relative w-full h-[60vh] flex items-center justify-center bg-black p-3">
                {activeLightboxItem.mediaType === 'video' ? (
                  activeLightboxDriveId ? (
                    <iframe
                      src={getDrivePreviewUrl(activeLightboxDriveId)}
                      title={activeLightboxItem.title}
                      allow="autoplay; fullscreen"
                      allowFullScreen
                      className="w-full h-full rounded-lg border-0 bg-black"
                    />
                  ) : isDirectVideoStreamUrl(activeLightboxItem.fullResUrl) ? (
                    <video
                      src={activeLightboxItem.fullResUrl}
                      controls
                      autoPlay
                      playsInline
                      className="max-h-full max-w-full rounded-lg"
                    />
                  ) : (
                    <img
                      src={activeLightboxItem.fullResUrl}
                      alt={activeLightboxItem.title}
                      className="max-h-full max-w-full object-contain rounded-lg"
                    />
                  )
                ) : lightboxUseIframeFallback && activeLightboxDriveId ? (
                  <iframe
                    src={getDrivePreviewUrl(activeLightboxDriveId)}
                    title={activeLightboxItem.title}
                    allow="autoplay"
                    className="w-full h-full rounded-lg border-0 bg-black"
                  />
                ) : (
                  <img
                    src={lightboxImgSrc || activeLightboxItem.thumbnailUrl}
                    alt={activeLightboxItem.title}
                    referrerPolicy="no-referrer"
                    onError={handleLightboxImgError}
                    className="max-h-full max-w-full object-contain rounded-lg select-none"
                  />
                )}

                {lightboxIndex !== null && lightboxIndex > 0 && (
                  <button
                    type="button"
                    onClick={handlePrevLightbox}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center transition-colors"
                    title="Previous"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                {lightboxIndex !== null && lightboxIndex < filteredMedia.length - 1 && (
                  <button
                    type="button"
                    onClick={handleNextLightbox}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center transition-colors"
                    title="Next"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>

              {/* Thumbnail Strip */}
              {filteredMedia.length > 1 && (
                <div className="px-4 py-2 bg-zinc-950 border-t border-zinc-800/80 flex items-center gap-2 overflow-x-auto scrollbar-none">
                  {filteredMedia.map((thumb, idx) => (
                    <button
                      key={thumb.id}
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className={cn(
                        'w-14 h-10 rounded overflow-hidden shrink-0 border-2 transition-opacity',
                        idx === lightboxIndex
                          ? 'border-primary opacity-100'
                          : 'border-transparent opacity-55 hover:opacity-90'
                      )}
                    >
                      <img
                        src={thumb.thumbnailUrl}
                        alt={thumb.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Footer Bar */}
              <div className="p-4 bg-zinc-900 border-t border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <h3 className="font-sans font-semibold text-sm text-white truncate">
                    {activeLightboxItem.title}
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-zinc-400 font-sans">
                    <span className="truncate">
                      Uploaded by {activeLightboxItem.uploadedBy.name}
                    </span>
                    <PostViewBadge
                      targetType="media"
                      targetId={activeLightboxItem.id}
                      targetTitle={activeLightboxItem.title}
                      stat={mediaViewStats[activeLightboxItem.id]}
                      fallbackCount={activeLightboxItem.viewsCount}
                      variant="dark"
                    />
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-2 shrink-0">
                  {canManageMedia ? (
                    <button
                      type="button"
                      onClick={() => setDeletingItem(activeLightboxItem)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-xs font-medium text-rose-300 hover:text-white flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  ) : (
                    isUuid(activeLightboxItem.id) && (
                      <button
                        type="button"
                        onClick={() => setReportingItem(activeLightboxItem)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-xs font-medium text-amber-300 flex items-center gap-1.5 transition-colors"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Report</span>
                      </button>
                    )
                  )}

                  {activeLightboxDriveId && (
                    <a
                      href={getDriveMediaStreamUrl(activeLightboxDriveId)}
                      download={activeLightboxItem.title}
                      className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => copyShareLink(activeLightboxItem)}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>

                  <a
                    href={
                      activeLightboxDriveId
                        ? `https://drive.google.com/file/d/${encodeURIComponent(activeLightboxDriveId)}/view`
                        : activeLightboxItem.fullResUrl
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Drive</span>
                  </a>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Authority-only Delete Confirmation */}
      <ConfirmDeleteDialog
        isOpen={Boolean(deletingItem)}
        onClose={() => !isDeleting && setDeletingItem(null)}
        onConfirm={handleConfirmDeleteMedia}
        isLoading={isDeleting}
        title="Delete Campus Media?"
        description={
          deletingItem ? (
            <span>
              This will permanently remove <strong>{deletingItem.title}</strong> from the Media Hub and Google Drive.
            </span>
          ) : null
        }
      />

      {/* Student / User Report Dialog */}
      {reportingItem && (
        <ReportIssueDialog
          open={Boolean(reportingItem)}
          onOpenChange={(open) => !open && setReportingItem(null)}
          targetType="media"
          targetId={reportingItem.id}
          targetTitle={reportingItem.title}
          targetIssuer={reportingItem.eventTitle}
        />
      )}
    </div>
  );
}
