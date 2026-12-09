'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { dispatchCampusPushNotification } from '@/app/actions/notifications';
import { usePostViews } from '@/hooks/usePostViews';
import {
  DEFAULT_MEDIA_ACCESS_CONFIG,
  evaluateUserMediaAccess,
  isMediaClubIdentity,
  normalizeMediaAccessConfig,
  type MediaAccessConfig,
} from '@/lib/mediaAccess';
import type {
  MediaCategory,
  MediaClubMeta,
  MediaHubTab,
  MediaItem,
  MediaType,
  MediaUploadEvent,
  SelectedUploadFile,
} from '../types';
import { isMediaUploadEventOpen } from '../types';
import {
  deleteDriveFileByUrlOrId,
  deleteDriveFileStrict,
  extractDriveFileId,
  getDriveImageUrl,
  getDriveMediaStreamUrl,
  removeFileByPublicUrl,
  uploadFileToDrive,
  validateFileForBucket,
} from '@/lib/storage';
import { getErrorMessage, isValidUuid } from '@/lib/utils';
import { extractDistinctOptions } from '@/lib/filterUtils';
import { toast } from 'sonner';

export function useMediaHub() {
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
  const [mediaClubMeta, setMediaClubMeta] = useState<MediaClubMeta | null>(null);
  const [isAccessDialogOpen, setIsAccessDialogOpen] = useState(false);

  const isMediaClubPresident = useMemo(() => {
    if (!user?.id || !mediaClubMeta) return false;
    return (
      mediaClubMeta.president_id === user.id ||
      memberships.some((m) => m.club_id === mediaClubMeta.id && m.role === 'president')
    );
  }, [user?.id, mediaClubMeta, memberships]);

  const isMediaClubVP = useMemo(() => {
    if (!user?.id || !mediaClubMeta) return false;
    return (
      mediaClubMeta.vice_president_id === user.id ||
      memberships.some((m) => m.club_id === mediaClubMeta.id && m.role === 'vice_president')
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
      (m) => (!mediaClubMeta || m.club_id !== mediaClubMeta.id) && m.role === 'president'
    );
  }, [isPresident, user?.system_role, memberships, mediaClubMeta]);

  const isAnyVicePresident = useMemo(() => {
    if (isMediaClubVP) return false;
    if (isVicePresident || user?.system_role === 'vice_president') return true;
    return memberships.some(
      (m) => (!mediaClubMeta || m.club_id !== mediaClubMeta.id) && m.role === 'vice_president'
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
  const [mediaLoadError, setMediaLoadError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<MediaCategory>('All');
  const [selectedEventFolder, setSelectedEventFolder] = useState<string>('All');
  const [galleryGrouping, setGalleryGrouping] = useState<'grid' | 'by-event'>('grid');
  const [selectedType, setSelectedType] = useState<MediaType>('all');
  const [uploaderFilter, setUploaderFilter] = useState<string>('all');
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

  // Multi-event Upload Hub state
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
  const [selectedFiles, setSelectedFiles] = useState<SelectedUploadFile[]>([]);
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
      // Ignore if media_events table is temporarily unavailable
    } finally {
      setIsLoadingEvents(false);
    }
  }, [supabase]);

  const refreshSeasonConfig = useCallback(async () => {
    try {
      const [clubsRes, seasonRes] = await Promise.all([
        supabase.from('clubs').select('id, name, slug, president_id, vice_president_id'),
        supabase.from('media_season_config').select('access_config').eq('id', true).maybeSingle(),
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
    setMediaLoadError(null);
    try {
      const { data, error } = await supabase
        .from('campus_media')
        .select(
          `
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
          created_at
        `
        )
        .order('created_at', { ascending: false });

      if (error) throw error;

      const uploaderIds = Array.from(
        new Set((data || []).map((row) => row.uploaded_by).filter((id): id is string => Boolean(id)))
      );
      const uploaderMap = new Map<
        string,
        { full_name: string | null; roll_no: string | null; avatar_url: string | null }
      >();
      if (uploaderIds.length > 0) {
        const { data: dirProfiles } = await supabase
          .from('public_profile_directory')
          .select('id, full_name, roll_no, avatar_url')
          .in('id', uploaderIds);

        (dirProfiles || []).forEach((p) => {
          if (p.id) {
            uploaderMap.set(p.id, {
              full_name: p.full_name,
              roll_no: p.roll_no,
              avatar_url: p.avatar_url,
            });
          }
        });
      }

      const validCategories = new Set<MediaItem['albumCategory']>([
        'Culturals',
        'Hackathons',
        'Symposiums',
        'Sports',
        'Campus Life',
      ]);

      const liveItems: MediaItem[] = (data || []).map((row) => {
        const resolvedDriveId =
          row.drive_file_id ||
          extractDriveFileId(row.storage_path || undefined) ||
          extractDriveFileId(row.file_url);
        const isDrive = row.storage_provider === 'google_drive' || Boolean(resolvedDriveId);

        const thumbUrl =
          isDrive && resolvedDriveId ? getDriveImageUrl(resolvedDriveId, 800) : row.file_url;

        const uploader = row.uploaded_by ? uploaderMap.get(row.uploaded_by) : undefined;
        const albumCategory: MediaItem['albumCategory'] = validCategories.has(
          row.album_category as MediaItem['albumCategory']
        )
          ? (row.album_category as MediaItem['albumCategory'])
          : 'Campus Life';
        const mediaType: MediaItem['mediaType'] =
          row.media_type === 'video' ? 'video' : 'image';
        const aspectRatio: MediaItem['aspectRatio'] =
          row.aspect_ratio === 'portrait' || row.aspect_ratio === 'square'
            ? row.aspect_ratio
            : 'landscape';

        return {
          id: row.id,
          driveFileId: resolvedDriveId || undefined,
          storagePath: row.storage_path || null,
          storageProvider: isDrive ? 'google_drive' : 'supabase',
          title: row.title,
          eventTitle: row.event_title,
          albumCategory,
          mediaType,
          thumbnailUrl: thumbUrl,
          fullResUrl: row.file_url,
          aspectRatio,
          uploadedBy: {
            name: uploader?.full_name || 'Campus Contributor',
            rollNo: uploader?.roll_no || undefined,
            avatarUrl: uploader?.avatar_url || undefined,
          },
          uploadedById: row.uploaded_by || null,
          uploadedAt: row.created_at,
          tags: Array.isArray(row.tags) ? row.tags : [],
          viewsCount: row.views_count || 0,
        };
      });

      setMediaItems(liveItems);
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to load campus media from the database.');
      console.error('Unable to query campus_media:', err);
      setMediaItems([]);
      setMediaLoadError(msg);
    } finally {
      setIsLoadingMedia(false);
    }
  }, [supabase]);

  useEffect(() => {
    refreshSeasonConfig();
    refreshMediaEvents();
    refreshMedia();

    let mediaTimer: ReturnType<typeof setTimeout> | null = null;
    let seasonTimer: ReturnType<typeof setTimeout> | null = null;
    let eventsTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleMediaRefresh = () => {
      if (mediaTimer) clearTimeout(mediaTimer);
      mediaTimer = setTimeout(() => refreshMedia(), 300);
    };
    const scheduleSeasonRefresh = () => {
      if (seasonTimer) clearTimeout(seasonTimer);
      seasonTimer = setTimeout(() => refreshSeasonConfig(), 300);
    };
    const scheduleEventsRefresh = () => {
      if (eventsTimer) clearTimeout(eventsTimer);
      eventsTimer = setTimeout(() => refreshMediaEvents(), 300);
    };

    const mediaChannel = supabase
      .channel('realtime:campus_media')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'campus_media' }, scheduleMediaRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, scheduleMediaRefresh)
      .subscribe();

    const seasonChannel = supabase
      .channel('realtime:media_season_config')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'media_season_config' },
        scheduleSeasonRefresh
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clubs' }, scheduleSeasonRefresh)
      .subscribe();

    const eventsChannel = supabase
      .channel('realtime:media_events')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'media_events' }, scheduleEventsRefresh)
      .subscribe();

    const timer = window.setInterval(() => setNowTick(Date.now()), 30000);

    return () => {
      if (mediaTimer) clearTimeout(mediaTimer);
      if (seasonTimer) clearTimeout(seasonTimer);
      if (eventsTimer) clearTimeout(eventsTimer);
      supabase.removeChannel(mediaChannel);
      supabase.removeChannel(seasonChannel);
      supabase.removeChannel(eventsChannel);
      window.clearInterval(timer);
    };
  }, [refreshMedia, refreshMediaEvents, refreshSeasonConfig, supabase]);

  const eventFolders = useMemo(() => {
    const names = new Set(mediaItems.map((m) => m.eventTitle).filter(Boolean));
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

  const availableCategories = useMemo(
    () => extractDistinctOptions(mediaItems.map((m) => m.albumCategory)),
    [mediaItems]
  );

  const availableMediaTypes = useMemo(
    () => extractDistinctOptions(mediaItems.map((m) => m.mediaType)),
    [mediaItems]
  );

  const uploaderOptions = useMemo(
    () =>
      extractDistinctOptions(mediaItems.map((m) => m.uploadedBy?.name)).map((name) => ({
        value: name,
        label: name,
      })),
    [mediaItems]
  );

  const filteredMedia = useMemo(() => {
    return mediaItems.filter((item) => {
      if (selectedCategory !== 'All' && item.albumCategory !== selectedCategory) return false;
      if (selectedEventFolder !== 'All' && item.eventTitle !== selectedEventFolder) return false;
      if (selectedType !== 'all' && item.mediaType !== selectedType) return false;
      if (uploaderFilter !== 'all' && item.uploadedBy?.name !== uploaderFilter) return false;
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
  }, [mediaItems, selectedCategory, selectedEventFolder, selectedType, uploaderFilter, searchTerm]);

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
  const { statsById: mediaViewStats, recordView: recordMediaView } = usePostViews('media', mediaIds);

  useEffect(() => {
    if (!activeLightboxItem || !user?.id || !isValidUuid(activeLightboxItem.id)) return;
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

  const handleClearSelectedFiles = () => {
    selectedFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
    setSelectedFiles([]);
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
          closes_at:
            nextOpen && evt.closesAt && new Date(evt.closesAt).getTime() <= Date.now()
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
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Unable to update event status.'));
    } finally {
      setTogglingEventId(null);
    }
  };

  const handleConfirmDeleteMediaEvent = async () => {
    if (!deletingMediaEvent || !canManageMedia) return;
    setIsDeletingMediaEvent(true);
    const target = deletingMediaEvent;
    try {
      const { error } = await supabase.from('media_events').delete().eq('id', target.id);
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
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Unable to delete upload event.'));
    } finally {
      setIsDeletingMediaEvent(false);
    }
  };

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

      void dispatchCampusPushNotification({
        category: 'resources',
        title: `New Campus Media: ${folderEventName}`,
        body: `${uploadedRows.length} file(s) uploaded to Media Hub.`,
        url: '/media',
        tag: `media-${Date.now()}`,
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
    } catch (err: unknown) {
      console.error('Media upload failed:', err);
      toast.error(getErrorMessage(err, 'Failed to upload event media.'));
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
      const driveId = deletingItem.driveFileId || extractDriveFileId(deletingItem.fullResUrl);

      const { error } = await supabase.from('campus_media').delete().eq('id', targetId);
      if (error) throw error;

      if (deletingItem.storageProvider === 'google_drive' && driveId) {
        await deleteDriveFileStrict(driveId);
      } else if (deletingItem.storagePath) {
        await removeFileByPublicUrl(supabase, 'campus-media', deletingItem.fullResUrl);
      }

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
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to delete media item.'));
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

  return {
    mediaAccessConfig,
    setMediaAccessConfig,
    isAccessDialogOpen,
    setIsAccessDialogOpen,
    canViewGallery,
    canViewDrive,
    canUploadMedia,
    canManageMedia,
    canControlMediaAccess,
    customRolesForDialog,
    activeTab,
    setActiveTab,
    permittedTabs,
    isLoadingMedia,
    mediaLoadError,
    selectedCategory,
    setSelectedCategory,
    selectedEventFolder,
    setSelectedEventFolder,
    galleryGrouping,
    setGalleryGrouping,
    selectedType,
    setSelectedType,
    uploaderFilter,
    setUploaderFilter,
    uploaderOptions,
    availableCategories,
    availableMediaTypes,
    searchTerm,
    setSearchTerm,
    eventFolders,
    mediaCountByEventTitle,
    filteredMedia,
    groupedByEvent,
    mediaViewStats,
    lightboxIndex,
    setLightboxIndex,
    lightboxImgSrc,
    lightboxUseIframeFallback,
    activeLightboxItem,
    activeLightboxDriveId,
    handleNextLightbox,
    handlePrevLightbox,
    handleLightboxImgError,
    copyShareLink,
    deletingItem,
    setDeletingItem,
    isDeleting,
    reportingItem,
    setReportingItem,
    setMediaEvents,
    isLoadingEvents,
    uploadEventFilterTab,
    setUploadEventFilterTab,
    uploadEventSearch,
    setUploadEventSearch,
    openMediaEvents,
    closedMediaEvents,
    visibleUploadEvents,
    selectedUploadEventId,
    setSelectedUploadEventId,
    selectedUploadEvent,
    isEventDialogOpen,
    setIsEventDialogOpen,
    editingMediaEvent,
    setEditingMediaEvent,
    deletingMediaEvent,
    setDeletingMediaEvent,
    isDeletingMediaEvent,
    togglingEventId,
    dragActive,
    selectedFiles,
    uploadCaption,
    setUploadCaption,
    isUploading,
    uploadProgress,
    refreshMedia,
    handleDrag,
    processFiles,
    handleDrop,
    handleRemoveFile,
    handleClearSelectedFiles,
    handleSelectUploadEvent,
    handleBrowseEventGallery,
    handleToggleUploadEventStatus,
    handleConfirmDeleteMediaEvent,
    handleUploadSubmit,
    handleConfirmDeleteMedia,
  };
}
