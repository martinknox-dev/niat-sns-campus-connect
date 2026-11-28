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
  Plus,
  ArrowLeft,
  Images,
  CalendarClock,
  Loader2,
  Flag,
  Search,
  Layers,
  Download,
  Settings,
  Lock,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { MediaHubAccessDialog } from '@/components/modals/MediaHubAccessDialog';
import { MediaEventDialog } from '@/components/modals/MediaEventDialog';
import { PostViewBadge } from '@/components/modals/PostViewersDialog';
import { DriveExplorerView } from '@/components/media/DriveExplorerView';
import {
  DEFAULT_MEDIA_ACCESS_CONFIG,
  evaluateUserMediaAccess,
  isMediaClubIdentity,
  MediaAccessConfig,
  normalizeMediaAccessConfig,
} from '@/lib/mediaAccess';
import { usePostViews } from '@/hooks/usePostViews';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { computeUrgencyText, formatDateWithTime } from '@/lib/dateUtils';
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
  MediaUploadEvent,
  isMediaUploadEventOpen,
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
  const {
    user,
    memberships,
    isDeveloper,
    isFaculty,
    isClassRep,
    customRoles,
    roleCatalog,
    isPresident,
    isVicePresident,
  } = useAuth();
  const [supabase] = useState(() => createClient());
  const [mediaAccessConfig, setMediaAccessConfig] = useState<MediaAccessConfig>(
    DEFAULT_MEDIA_ACCESS_CONFIG
  );
  const [mediaClubMeta, setMediaClubMeta] = useState<{
    id: string;
    president_id: string | null;
    vice_president_id: string | null;
  } | null>(null);
  const [isAccessDialogOpen, setIsAccessDialogOpen] = useState(false);

  const isMediaClubPresident = useMemo(() => {
    if (!user?.id || !mediaClubMeta) return false;
    return (
      mediaClubMeta.president_id === user.id ||
      memberships.some(
        (m) => m.club_id === mediaClubMeta.id && m.role === 'president'
      )
    );
  }, [user?.id, mediaClubMeta, memberships]);

  const isMediaClubVP = useMemo(() => {
    if (!user?.id || !mediaClubMeta) return false;
    return (
      mediaClubMeta.vice_president_id === user.id ||
      memberships.some(
        (m) => m.club_id === mediaClubMeta.id && m.role === 'vice_president'
      )
    );
  }, [user?.id, mediaClubMeta, memberships]);

  const isMediaClubMember = useMemo(() => {
    if (!mediaClubMeta) return false;
    return memberships.some(
      (m) =>
        m.club_id === mediaClubMeta.id &&
        m.role !== 'president' &&
        m.role !== 'vice_president'
    );
  }, [mediaClubMeta, memberships]);

  const isAnyPresident = useMemo(() => {
    if (isPresident || user?.system_role === 'president') return true;
    return memberships.some(
      (m) =>
        (!mediaClubMeta || m.club_id !== mediaClubMeta.id) &&
        m.role === 'president'
    );
  }, [isPresident, user?.system_role, memberships, mediaClubMeta]);

  const isAnyVicePresident = useMemo(() => {
    if (isMediaClubVP) return false;
    if (isVicePresident || user?.system_role === 'vice_president') return true;
    return memberships.some(
      (m) =>
        (!mediaClubMeta || m.club_id !== mediaClubMeta.id) &&
        m.role === 'vice_president'
    );
  }, [isMediaClubVP, isVicePresident, user?.system_role, memberships, mediaClubMeta]);

  const effectiveMediaAccess = useMemo(
    () =>
      evaluateUserMediaAccess(mediaAccessConfig, {
        isMediaClubPresident,
        systemRole: user?.system_role,
        isMediaClubVP,
        isMediaClubMember,
        isAnyPresident,
        isAnyVicePresident,
        isClassRep,
        customRoles,
      }),
    [
      mediaAccessConfig,
      isMediaClubPresident,
      user?.system_role,
      isMediaClubVP,
      isMediaClubMember,
      isAnyPresident,
      isAnyVicePresident,
      isClassRep,
      customRoles,
    ]
  );

  const canViewGallery = effectiveMediaAccess.gallery;
  const canViewDrive = effectiveMediaAccess.drive;
  const canUploadMedia = effectiveMediaAccess.upload;
  const canManageMedia = effectiveMediaAccess.manage;
  const canControlMediaAccess = isMediaClubPresident || isDeveloper || isFaculty;

  const customRolesForDialog = useMemo(
    () =>
      roleCatalog
        .filter((r) => !r.isSystem)
        .map((r) => ({
          roleKey: r.key,
          label: r.label,
          description: r.description,
        })),
    [roleCatalog]
  );

  const [activeTab, setActiveTab] = useState<MediaHubTab>('browse');

  const permittedTabs = useMemo<MediaHubTab[]>(() => {
    const tabs: MediaHubTab[] = [];
    if (canViewGallery) tabs.push('browse');
    if (canViewDrive) tabs.push('drive');
    if (canUploadMedia) tabs.push('upload');
    return tabs;
  }, [canViewGallery, canViewDrive, canUploadMedia]);

  useEffect(() => {
    if (permittedTabs.length > 0 && !permittedTabs.includes(activeTab)) {
      setActiveTab(permittedTabs[0]);
    }
  }, [permittedTabs, activeTab]);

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

  // Multi-event Upload Hub state (persisted in Supabase media_events)
  const [mediaEvents, setMediaEvents] = useState<MediaUploadEvent[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const [uploadEventFilterTab, setUploadEventFilterTab] = useState<'open' | 'closed'>('open');
  const [uploadEventSearch, setUploadEventSearch] = useState('');
  const [selectedUploadEventId, setSelectedUploadEventId] = useState<string | null>(null);
  const [isEventDialogOpen, setIsEventDialogOpen] = useState(false);
  const [editingMediaEvent, setEditingMediaEvent] = useState<MediaUploadEvent | null>(null);
  const [deletingMediaEvent, setDeletingMediaEvent] = useState<MediaUploadEvent | null>(null);
  const [isDeletingMediaEvent, setIsDeletingMediaEvent] = useState(false);
  const [togglingEventId, setTogglingEventId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  // Upload staging state
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<
    Array<{ file: File; previewUrl: string; mediaType: 'image' | 'video' }>
  >([]);
  const [uploadCaption, setUploadCaption] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const refreshMediaEvents = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('media_events')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        setMediaEvents(
          data.map((row) => ({
            id: row.id,
            title: row.title,
            description: row.description || '',
            bannerUrl: row.banner_url || null,
            albumCategory:
              (row.album_category as Exclude<MediaCategory, 'All'>) || 'Culturals',
            isOpen: row.is_open,
            closesAt: row.closes_at || null,
            createdBy: row.created_by || null,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          }))
        );
      }
    } catch {
      // Keep existing events if query fails
    } finally {
      setIsLoadingEvents(false);
    }
  }, [supabase]);

  const refreshSeasonConfig = useCallback(async () => {
    try {
      const [seasonRes, clubsRes] = await Promise.all([
        supabase
          .from('media_season_config')
          .select('*')
          .eq('id', true)
          .maybeSingle(),
        supabase
          .from('clubs')
          .select('id, name, slug, president_id, vice_president_id'),
      ]);

      if (!clubsRes.error && clubsRes.data) {
        const mediaClub = clubsRes.data.find((c) => isMediaClubIdentity(c));
        if (mediaClub) {
          setMediaClubMeta({
            id: mediaClub.id,
            president_id: mediaClub.president_id,
            vice_president_id: mediaClub.vice_president_id,
          });
        }
      }

      if (!seasonRes.error && seasonRes.data) {
        setMediaAccessConfig(normalizeMediaAccessConfig(seasonRes.data.access_config));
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
    refreshMediaEvents();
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

    const eventsChannel = supabase
      .channel('realtime:media_events')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'media_events' },
        () => refreshMediaEvents()
      )
      .subscribe();

    const timer = window.setInterval(() => setNowTick(Date.now()), 30000);

    return () => {
      supabase.removeChannel(mediaChannel);
      supabase.removeChannel(seasonChannel);
      supabase.removeChannel(eventsChannel);
      window.clearInterval(timer);
    };
  }, [refreshMedia, refreshMediaEvents, refreshSeasonConfig, supabase]);

  const eventFolders = useMemo(() => {
    const names = new Set(
      mediaItems.map((m) => m.eventTitle).filter(Boolean)
    );
    if (selectedEventFolder !== 'All') {
      names.add(selectedEventFolder);
    }
    return ['All', ...Array.from(names).sort((a, b) => a.localeCompare(b))];
  }, [mediaItems, selectedEventFolder]);

  const mediaCountByEventTitle = useMemo(() => {
    const map = new Map<string, number>();
    mediaItems.forEach((m) => {
      const key = (m.eventTitle || '').trim().toLowerCase();
      if (key) {
        map.set(key, (map.get(key) || 0) + 1);
      }
    });
    return map;
  }, [mediaItems]);

  const openMediaEvents = useMemo(
    () =>
      mediaEvents.filter((evt) => {
        if (!evt.isOpen) return false;
        if (evt.closesAt) {
          const closeMs = new Date(evt.closesAt).getTime();
          if (!Number.isNaN(closeMs) && nowTick >= closeMs) return false;
        }
        return true;
      }),
    [mediaEvents, nowTick]
  );

  const closedMediaEvents = useMemo(
    () =>
      mediaEvents.filter((evt) => {
        if (!evt.isOpen) return true;
        if (evt.closesAt) {
          const closeMs = new Date(evt.closesAt).getTime();
          if (!Number.isNaN(closeMs) && nowTick >= closeMs) return true;
        }
        return false;
      }),
    [mediaEvents, nowTick]
  );

  const visibleUploadEvents = useMemo(() => {
    const list = uploadEventFilterTab === 'open' ? openMediaEvents : closedMediaEvents;
    const q = uploadEventSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (evt) =>
        evt.title.toLowerCase().includes(q) ||
        evt.description.toLowerCase().includes(q) ||
        evt.albumCategory.toLowerCase().includes(q)
    );
  }, [uploadEventFilterTab, openMediaEvents, closedMediaEvents, uploadEventSearch]);

  const selectedUploadEvent = useMemo(
    () => mediaEvents.find((evt) => evt.id === selectedUploadEventId) || null,
    [mediaEvents, selectedUploadEventId]
  );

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
    const valid: File[] = [];

    for (const f of list) {
      const err = validateFileForBucket(f, 'campus-media');
      if (err) {
        toast.error(err);
      } else {
        valid.push(f);
      }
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

  const handleSelectUploadEvent = (evt: MediaUploadEvent) => {
    if (selectedUploadEventId !== evt.id) {
      selectedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      setSelectedFiles([]);
      setUploadCaption('');
    }
    setSelectedUploadEventId(evt.id);
  };

  const handleBrowseEventGallery = (eventTitle: string) => {
    if (!canViewGallery) return;
    setSelectedEventFolder(eventTitle);
    setSelectedCategory('All');
    setSearchTerm('');
    setActiveTab('browse');
  };

  const handleToggleUploadEventStatus = async (evt: MediaUploadEvent) => {
    if (!canManageMedia) return;
    setTogglingEventId(evt.id);
    const nextOpen = !isMediaUploadEventOpen(evt);
    try {
      const { data, error } = await supabase
        .from('media_events')
        .update({
          is_open: nextOpen,
          closes_at: nextOpen && evt.closesAt && new Date(evt.closesAt).getTime() <= Date.now()
            ? null
            : evt.closesAt,
          updated_at: new Date().toISOString(),
        })
        .eq('id', evt.id)
        .select('*')
        .single();

      if (error) throw error;

      setMediaEvents((prev) =>
        prev.map((item) =>
          item.id === evt.id
            ? {
                ...item,
                isOpen: data.is_open,
                closesAt: data.closes_at || null,
                updatedAt: data.updated_at,
              }
            : item
        )
      );

      await logClientAction(supabase, {
        actionType: 'media.event_update',
        category: 'system',
        description: `Set upload event "${evt.title}" to ${nextOpen ? 'OPEN' : 'CLOSED'}`,
      });

      toast.success(`"${evt.title}" is now ${nextOpen ? 'open' : 'closed'}.`);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update event status.');
    } finally {
      setTogglingEventId(null);
    }
  };

  const handleConfirmDeleteMediaEvent = async () => {
    if (!deletingMediaEvent || !canManageMedia) return;
    setIsDeletingMediaEvent(true);
    const target = deletingMediaEvent;
    try {
      // Strictly remove only from media_events; keep all uploaded Drive media & campus_media records intact.
      const { error } = await supabase
        .from('media_events')
        .delete()
        .eq('id', target.id);

      if (error) throw error;

      setMediaEvents((prev) => prev.filter((item) => item.id !== target.id));
      if (selectedUploadEventId === target.id) {
        setSelectedUploadEventId(null);
      }

      await logClientAction(supabase, {
        actionType: 'media.event_delete',
        category: 'system',
        description: `Removed upload event "${target.title}" (Drive & Gallery media preserved)`,
        metadata: { event_id: target.id, event_title: target.title },
      });

      toast.success(`Removed event "${target.title}". Uploaded media remains in Drive.`);
      setDeletingMediaEvent(null);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to delete upload event.');
    } finally {
      setIsDeletingMediaEvent(false);
    }
  };

  // Submit Uploaded Media to Google Drive Event Folder + campus_media table
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUploadEvent) {
      toast.error('Please select an open event first.');
      return;
    }
    if (!isMediaUploadEventOpen(selectedUploadEvent)) {
      toast.error(`Submissions for "${selectedUploadEvent.title}" are closed.`);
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

    const folderEventName = selectedUploadEvent.title.trim() || 'Campus Event';
    setIsUploading(true);
    setUploadProgress(2);

    const categoryValue = selectedUploadEvent.albumCategory || 'Culturals';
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
      if (canViewGallery) {
        setSelectedEventFolder(folderEventName);
        setSelectedCategory('All');
        setSearchTerm('');
        setActiveTab('browse');
      }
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

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {canControlMediaAccess && (
            <button
              type="button"
              onClick={() => setIsAccessDialogOpen(true)}
              title="Media Hub Access Settings"
              aria-label="Media Hub Access Settings"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container/60 border border-outline-variant/60 text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}

          {permittedTabs.length > 0 && (
            <div className="inline-flex items-center p-1 rounded-lg bg-surface-container/60 border border-outline-variant/60">
              {canViewGallery && (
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
              )}

              {canViewDrive && (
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
              )}

              {canUploadMedia && (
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
              )}
            </div>
          )}
        </div>
      </div>

      {permittedTabs.length === 0 && (
        <div className="bg-surface-container-lowest p-12 rounded-xl border border-dashed border-outline-variant text-center space-y-2.5">
          <Lock className="w-9 h-9 text-outline mx-auto" />
          <h3 className="font-semibold text-sm text-on-surface">
            Media Hub Access Restricted
          </h3>
          <p className="text-xs text-on-surface-variant max-w-md mx-auto">
            The Media Club President has restricted Gallery, Drive Folders, and Upload visibility for your current role.
          </p>
        </div>
      )}

      {/* TAB 1: GALLERY */}
      {activeTab === 'browse' && canViewGallery && (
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
              {canUploadMedia && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setActiveTab('upload')}
                  className="rounded-lg text-xs bg-primary text-on-primary"
                >
                  <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                  <span>Upload Media</span>
                </Button>
              )}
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
                    {canViewDrive && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('drive')}
                        className="text-xs text-primary hover:underline shrink-0"
                      >
                        Manage folder
                      </button>
                    )}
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
      {activeTab === 'drive' && canViewDrive && (
        <DriveExplorerView canManageDrive={canManageMedia} onDataChanged={refreshMedia} />
      )}

      {/* TAB 3: UPLOAD */}
      {activeTab === 'upload' && canUploadMedia && (
        <div className="space-y-5">
          {!selectedUploadEvent ? (
            <>
              {/* Forms & Compliance-style Open / Closed Tabs + Manager Add Event */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-outline-variant/50 pb-3">
                <div className="flex items-center gap-2 overflow-x-auto py-0.5">
                  <button
                    type="button"
                    onClick={() => setUploadEventFilterTab('open')}
                    className={cn(
                      'px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2',
                      uploadEventFilterTab === 'open'
                        ? 'bg-primary text-on-primary shadow-2xs'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                    )}
                  >
                    <span>Open Events</span>
                    <span
                      className={cn(
                        'text-[11px] px-2 py-0.5 rounded-full font-mono font-medium',
                        uploadEventFilterTab === 'open'
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-container text-on-surface-variant'
                      )}
                    >
                      {openMediaEvents.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUploadEventFilterTab('closed')}
                    className={cn(
                      'px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-2',
                      uploadEventFilterTab === 'closed'
                        ? 'bg-primary text-on-primary shadow-2xs'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                    )}
                  >
                    <span>Closed Events</span>
                    <span
                      className={cn(
                        'text-[11px] px-2 py-0.5 rounded-full font-mono font-medium',
                        uploadEventFilterTab === 'closed'
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-container text-on-surface-variant'
                      )}
                    >
                      {closedMediaEvents.length}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                    <Input
                      value={uploadEventSearch}
                      onChange={(e) => setUploadEventSearch(e.target.value)}
                      placeholder="Search events..."
                      className="h-9 pl-8 rounded-full text-xs bg-surface-container-lowest border-outline-variant/60"
                    />
                  </div>

                  {canManageMedia && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setEditingMediaEvent(null);
                        setIsEventDialogOpen(true);
                      }}
                      className="h-9 rounded-xl text-xs font-semibold shrink-0 gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Event</span>
                    </Button>
                  )}
                </div>
              </div>

              {/* Event Cards Grid */}
              {isLoadingEvents ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-surface-container/60 border border-outline-variant/40 h-64 animate-pulse"
                    />
                  ))}
                </div>
              ) : visibleUploadEvents.length === 0 ? (
                <div className="bg-surface-container-lowest p-10 rounded-xl border border-dashed border-outline-variant text-center space-y-3">
                  <Clock className="w-8 h-8 text-outline mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-on-surface">
                      {uploadEventFilterTab === 'open'
                        ? 'No open upload events right now'
                        : 'No closed events yet'}
                    </h3>
                    <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                      {uploadEventFilterTab === 'open'
                        ? closedMediaEvents.length > 0
                          ? 'Check Closed Events to browse past albums in Gallery, or wait for an upcoming event.'
                          : 'Upcoming event dropboxes will appear here when created.'
                        : 'Events that close or reach their deadline will show here for Gallery browsing.'}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    {uploadEventFilterTab === 'open' && closedMediaEvents.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setUploadEventFilterTab('closed')}
                        className="rounded-lg text-xs"
                      >
                        View Closed Events ({closedMediaEvents.length})
                      </Button>
                    )}
                    {canManageMedia && uploadEventFilterTab === 'open' && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setEditingMediaEvent(null);
                          setIsEventDialogOpen(true);
                        }}
                        className="rounded-lg text-xs gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Event</span>
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {visibleUploadEvents.map((evt) => {
                    const isOpenNow = isMediaUploadEventOpen(evt);
                    const count =
                      mediaCountByEventTitle.get(evt.title.trim().toLowerCase()) || 0;

                    return (
                      <article
                        key={evt.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectUploadEvent(evt)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectUploadEvent(evt);
                          }
                        }}
                        className="group cursor-pointer rounded-xl bg-surface-container-lowest border border-outline-variant/60 hover:border-primary/50 hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          {/* Event Banner */}
                          <div className="relative h-36 bg-surface-container/60 border-b border-outline-variant/40 overflow-hidden">
                            {evt.bannerUrl ? (
                              <img
                                src={evt.bannerUrl}
                                alt={evt.title}
                                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-surface-container to-surface-container-high text-on-surface-variant/40">
                                <Camera className="w-8 h-8" />
                              </div>
                            )}

                            {/* Status & Category Pills */}
                            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                              <span
                                className={cn(
                                  'text-[11px] font-medium px-2 py-0.5 rounded-full backdrop-blur-sm border',
                                  isOpenNow
                                    ? 'bg-emerald-600/90 text-white border-emerald-400/40'
                                    : 'bg-zinc-900/80 text-zinc-100 border-zinc-700/60'
                                )}
                              >
                                {isOpenNow ? 'Open' : 'Closed'}
                              </span>

                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-black/65 text-white backdrop-blur-sm">
                                {evt.albumCategory}
                              </span>
                            </div>
                          </div>

                          {/* Card Body */}
                          <div className="p-4 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold text-on-surface line-clamp-1 group-hover:text-primary transition-colors">
                                {evt.title}
                              </h3>
                              {canManageMedia && (
                                <div
                                  className="flex items-center gap-0.5 shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    disabled={togglingEventId === evt.id}
                                    onClick={() => handleToggleUploadEventStatus(evt)}
                                    className="p-1 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                                    title={isOpenNow ? 'Close uploads' : 'Reopen uploads'}
                                    aria-label={isOpenNow ? 'Close uploads' : 'Reopen uploads'}
                                  >
                                    {isOpenNow ? (
                                      <ToggleRight className="w-4 h-4 text-emerald-600" />
                                    ) : (
                                      <ToggleLeft className="w-4 h-4" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMediaEvent(evt);
                                      setIsEventDialogOpen(true);
                                    }}
                                    className="p-1 rounded-md text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
                                    title="Edit event"
                                    aria-label="Edit event"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingMediaEvent(evt)}
                                    className="p-1 rounded-md text-on-surface-variant hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                                    title="Delete event"
                                    aria-label="Delete event"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {evt.description ? (
                              <p className="text-xs text-on-surface-variant line-clamp-2 min-h-[2rem]">
                                {evt.description}
                              </p>
                            ) : (
                              <p className="text-xs text-on-surface-variant/70 italic min-h-[2rem]">
                                {isOpenNow
                                  ? 'Tap to upload photos & videos for this event.'
                                  : 'Submissions have closed for this event.'}
                              </p>
                            )}

                            {evt.closesAt && (
                              <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant pt-0.5">
                                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">
                                  {isOpenNow
                                    ? `${computeUrgencyText(evt.closesAt)} · ${formatDateWithTime(evt.closesAt)}`
                                    : `Closed · ${formatDateWithTime(evt.closesAt)}`}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Card Footer */}
                        <div className="px-4 py-2.5 border-t border-outline-variant/40 bg-surface-container-low/40 flex items-center justify-between gap-2 text-xs">
                          <span className="text-[11px] text-on-surface-variant font-mono">
                            {count} {count === 1 ? 'item' : 'items'}
                          </span>

                          {isOpenNow ? (
                            <span className="inline-flex items-center gap-1 font-medium text-primary">
                              <UploadCloud className="w-3.5 h-3.5" />
                              Upload Media
                            </span>
                          ) : canViewGallery ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleBrowseEventGallery(evt.title);
                              }}
                              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            >
                              <Images className="w-3.5 h-3.5" />
                              Browse Gallery
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-on-surface-variant">
                              <Lock className="w-3.5 h-3.5" />
                              Closed
                            </span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* Selected Event View (Dropbox when Open, Closed Notice + Browse Gallery when Closed) */
            <div className="space-y-5 max-w-3xl mx-auto">
              <div className="flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedUploadEventId(null)}
                  className="gap-1.5 text-xs -ml-2"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Upload Events</span>
                </Button>

                {canManageMedia && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={togglingEventId === selectedUploadEvent.id}
                      onClick={() => handleToggleUploadEventStatus(selectedUploadEvent)}
                      className="rounded-lg text-xs h-8 gap-1.5"
                    >
                      {isMediaUploadEventOpen(selectedUploadEvent) ? (
                        <>
                          <ToggleRight className="w-4 h-4 text-emerald-600" />
                          <span>Close Event</span>
                        </>
                      ) : (
                        <>
                          <ToggleLeft className="w-4 h-4" />
                          <span>Reopen Event</span>
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingMediaEvent(selectedUploadEvent);
                        setIsEventDialogOpen(true);
                      }}
                      className="rounded-lg text-xs h-8 px-2.5"
                      title="Edit event"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDeletingMediaEvent(selectedUploadEvent)}
                      className="rounded-lg text-xs h-8 px-2.5 text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                      title="Delete event"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </div>

              {/* Event Banner & Details Header */}
              <div className="rounded-xl bg-surface-container-lowest border border-outline-variant/60 overflow-hidden">
                {selectedUploadEvent.bannerUrl && (
                  <div className="h-44 sm:h-52 w-full bg-surface-container border-b border-outline-variant/50 overflow-hidden">
                    <img
                      src={selectedUploadEvent.bannerUrl}
                      alt={selectedUploadEvent.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-5 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'text-[11px] font-medium px-2 py-0.5 rounded border',
                        isMediaUploadEventOpen(selectedUploadEvent)
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                          : 'bg-surface-container text-on-surface-variant border-outline-variant/60'
                      )}
                    >
                      {isMediaUploadEventOpen(selectedUploadEvent)
                        ? 'Uploads Open'
                        : 'Uploads Closed'}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-surface-container text-on-surface-variant">
                      {selectedUploadEvent.albumCategory}
                    </span>
                    {selectedUploadEvent.closesAt && (
                      <span className="text-[11px] text-on-surface-variant flex items-center gap-1">
                        <CalendarClock className="w-3 h-3" />
                        {isMediaUploadEventOpen(selectedUploadEvent)
                          ? `Closes ${formatDateWithTime(selectedUploadEvent.closesAt)}`
                          : `Closed ${formatDateWithTime(selectedUploadEvent.closesAt)}`}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-on-surface">
                    {selectedUploadEvent.title}
                  </h2>
                  {selectedUploadEvent.description && (
                    <p className="text-xs text-on-surface-variant">
                      {selectedUploadEvent.description}
                    </p>
                  )}
                </div>
              </div>

              {!isMediaUploadEventOpen(selectedUploadEvent) ? (
                <div className="bg-surface-container-lowest p-8 rounded-xl border border-dashed border-outline-variant text-center space-y-3">
                  <Clock className="w-8 h-8 text-outline mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-on-surface">
                      Submissions for &ldquo;{selectedUploadEvent.title}&rdquo; are closed
                    </h3>
                    <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                      {canViewGallery
                        ? 'You can still explore uploaded photos and videos from this event in the Gallery.'
                        : 'Uploads are no longer accepted for this event.'}
                    </p>
                  </div>
                  {canViewGallery && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleBrowseEventGallery(selectedUploadEvent.title)}
                      className="rounded-lg text-xs bg-primary text-on-primary gap-1.5"
                    >
                      <Images className="w-3.5 h-3.5" />
                      <span>Browse Gallery</span>
                    </Button>
                  )}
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
                        Saved directly into &ldquo;{selectedUploadEvent.title}&rdquo; on Google Drive (JPG, PNG, WebP, GIF, MP4, WebM, MOV up to 50 MB)
                      </p>
                    </div>
                  </div>

                  {selectedFiles.length > 0 && (
                    <div className="space-y-2 bg-surface-container-lowest p-4 rounded-xl border border-outline-variant/60">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-on-surface">
                          Queue ({selectedFiles.length} {selectedFiles.length === 1 ? 'file' : 'files'})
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

                    <div className="pt-1 flex justify-end">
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

      {/* Authority-only Event Delete Confirmation (keeps Google Drive media intact) */}
      <ConfirmDeleteDialog
        isOpen={Boolean(deletingMediaEvent)}
        onClose={() => !isDeletingMediaEvent && setDeletingMediaEvent(null)}
        onConfirm={handleConfirmDeleteMediaEvent}
        isLoading={isDeletingMediaEvent}
        title="Delete Upload Event?"
        description={
          deletingMediaEvent ? (
            <span>
              This removes <strong>{deletingMediaEvent.title}</strong> from the Upload page. Existing photos and videos in the Gallery and Google Drive will NOT be deleted.
            </span>
          ) : null
        }
      />

      {/* Upload Event Create / Edit Dialog */}
      {canManageMedia && (
        <MediaEventDialog
          open={isEventDialogOpen}
          onOpenChange={setIsEventDialogOpen}
          event={editingMediaEvent}
          onSaved={(saved) => {
            setMediaEvents((prev) => {
              const exists = prev.some((item) => item.id === saved.id);
              if (exists) {
                return prev.map((item) => (item.id === saved.id ? saved : item));
              }
              return [saved, ...prev];
            });
          }}
        />
      )}

      {/* Developer, Faculty & Media Club President Access Control Dialog */}
      {canControlMediaAccess && (
        <MediaHubAccessDialog
          open={isAccessDialogOpen}
          onOpenChange={setIsAccessDialogOpen}
          config={mediaAccessConfig}
          customRoles={customRolesForDialog}
          onSaved={(nextConfig) => setMediaAccessConfig(nextConfig)}
        />
      )}
    </div>
  );
}
