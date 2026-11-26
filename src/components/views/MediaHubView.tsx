'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Camera,
  UploadCloud,
  Grid,
  Play,
  Image as ImageIcon,
  Sparkles,
  Clock,
  Calendar,
  User,
  Download,
  Share2,
  CheckCircle2,
  AlertCircle,
  Eye,
  Film,
  ChevronLeft,
  ChevronRight,
  X,
  HardDrive,
  FileCheck,
  Check,
  ToggleLeft,
  ToggleRight,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { uploadFileToBucket, validateFileForBucket } from '@/lib/storage';
import {
  MediaItem,
  MediaCategory,
  MediaType,
  MediaSeasonConfig,
  getMockMediaItems,
  saveMockUploadedMedia,
  getSeasonConfig,
  updateSeasonConfig,
} from '@/lib/mockMediaData';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export type MediaHubTab = 'browse' | 'upload';

function isDirectVideoStreamUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url);
}

export function MediaHubView() {
  const { user, isDeveloper, hasPermission } = useAuth();
  const [supabase] = useState(() => createClient());
  const canManageSeason = isDeveloper || hasPermission('action.media.season_toggle');

  const [activeTab, setActiveTab] = useState<MediaHubTab>('browse');

  // Browse state
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<MediaCategory>('All');
  const [selectedType, setSelectedType] = useState<MediaType>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Lightbox Modal state
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Seasonal Upload state
  const [seasonConfig, setSeasonConfig] = useState<MediaSeasonConfig>(() => getSeasonConfig());
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<
    Array<{ file: File; previewUrl: string; mediaType: 'image' | 'video' }>
  >([]);
  const [uploadEventTitle, setUploadEventTitle] = useState('Symphony Eve Culturals 2026');
  const [uploadCategory, setUploadCategory] = useState<MediaCategory>('Culturals');
  const [uploadCaption, setUploadCaption] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // Load live Supabase campus_media + fallback mock highlights
  const refreshMedia = useCallback(async () => {
    setSeasonConfig(getSeasonConfig());
    const fallbackItems = getMockMediaItems();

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
          aspect_ratio,
          tags,
          views_count,
          created_at,
          uploader:profiles!uploaded_by (
            full_name,
            roll_no,
            avatar_url
          )
        `)
        .order('created_at', { ascending: false });

      if (!error && data && data.length > 0) {
        const liveItems: MediaItem[] = data.map((row: any) => ({
          id: row.id,
          driveFileId: row.storage_path || undefined,
          title: row.title,
          eventTitle: row.event_title,
          albumCategory: row.album_category,
          mediaType: row.media_type,
          thumbnailUrl: row.file_url,
          fullResUrl: row.file_url,
          aspectRatio: row.aspect_ratio || 'landscape',
          uploadedBy: {
            name: row.uploader?.full_name || 'Campus Contributor',
            rollNo: row.uploader?.roll_no || undefined,
            avatarUrl: row.uploader?.avatar_url || undefined,
          },
          uploadedAt: row.created_at,
          tags: Array.isArray(row.tags) ? row.tags : [],
          viewsCount: row.views_count || 1,
        }));
        setMediaItems([...liveItems, ...fallbackItems]);
        return;
      }
    } catch {
      // Safe fallback to curated gallery if campus_media table isn't migrated yet
    }

    setMediaItems(fallbackItems);
  }, [supabase]);

  useEffect(() => {
    refreshMedia();

    const channel = supabase
      .channel('realtime:campus_media')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'campus_media' },
        () => refreshMedia()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refreshMedia, supabase]);

  // Filtered Media Items
  const filteredMedia = useMemo(() => {
    return mediaItems.filter((item) => {
      if (selectedCategory !== 'All' && item.albumCategory !== selectedCategory) {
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
  }, [mediaItems, selectedCategory, selectedType, searchTerm]);

  // Lightbox navigation handlers
  const activeLightboxItem = lightboxIndex !== null ? filteredMedia[lightboxIndex] : null;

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

  // Keyboard navigation for lightbox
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
    toast.info(`Added ${valid.length} file(s) to upload staging queue.`);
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
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Toggle Season Open/Closed Status
  const handleToggleSeasonStatus = () => {
    const newStatus = !seasonConfig.isOpen;
    const updated = updateSeasonConfig({ isOpen: newStatus });
    setSeasonConfig(updated);
    toast.success(`Media drop season is now ${newStatus ? 'OPEN' : 'CLOSED'}.`);
  };

  // Submit Uploaded Media to Supabase Storage + campus_media table
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFiles.length === 0) {
      toast.error('Please drop or select at least one media file.');
      return;
    }

    if (!user?.id) {
      toast.error('Please sign in to upload event media.');
      return;
    }

    setIsUploading(true);
    setUploadProgress(5);

    const categoryValue = uploadCategory === 'All' ? 'Culturals' : uploadCategory;
    const folderSlug = categoryValue.toLowerCase().replace(/\s+/g, '-');
    const uploadedRows: Array<{
      title: string;
      event_title: string;
      album_category: string;
      media_type: string;
      file_url: string;
      storage_path: string;
      tags: string[];
      uploaded_by: string;
    }> = [];

    try {
      for (let idx = 0; idx < selectedFiles.length; idx++) {
        const entry = selectedFiles[idx];
        const { publicUrl, path } = await uploadFileToBucket({
          supabase,
          bucket: 'campus-media',
          file: entry.file,
          folder: `${folderSlug}/${user.id}`,
        });

        uploadedRows.push({
          title: uploadCaption.trim() || `${uploadEventTitle} Moment #${idx + 1}`,
          event_title: uploadEventTitle.trim() || 'Campus Event',
          album_category: categoryValue,
          media_type: entry.mediaType,
          file_url: publicUrl,
          storage_path: path,
          tags: [categoryValue, 'CampusEvent', 'SupabaseUpload'],
          uploaded_by: user.id,
        });

        setUploadProgress(Math.round(((idx + 1) / selectedFiles.length) * 85));
      }

      const { error: dbError } = await supabase.from('campus_media').insert(uploadedRows);
      if (dbError) {
        // Fallback local gallery persistence if SQL migration hasn't been executed yet
        console.warn('campus_media table insert skipped (using local storage fallback):', dbError.message);
        saveMockUploadedMedia(
          uploadedRows.map((row) => ({
            title: row.title,
            eventTitle: row.event_title,
            albumCategory: row.album_category as any,
            mediaType: row.media_type as 'image' | 'video',
            thumbnailUrl: row.file_url,
            fullResUrl: row.file_url,
            aspectRatio: 'landscape' as const,
            uploadedBy: {
              name: user?.full_name || 'Student Contributor',
              rollNo: user?.roll_no || undefined,
              avatarUrl: user?.avatar_url || undefined,
            },
            tags: row.tags,
          }))
        );
      }

      setUploadProgress(100);
      await logClientAction(supabase, {
        actionType: 'media.upload',
        category: 'post',
        description: `Uploaded ${uploadedRows.length} media file(s) to "${uploadEventTitle}"`,
      });

      setSelectedFiles([]);
      setUploadCaption('');
      await refreshMedia();
      toast.success(
        `Successfully uploaded ${uploadedRows.length} media file(s) to ${uploadEventTitle}!`
      );
      setActiveTab('browse');
    } catch (err: any) {
      console.error('Media upload failed:', err);
      toast.error(err.message || 'Failed to upload event media.');
    } finally {
      setIsUploading(false);
    }
  };

  const copyShareLink = (item: MediaItem) => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      toast.success(`Link copied for "${item.title}"`);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-margin-md md:px-margin-lg py-space-lg space-y-6">
      {/* 1. Top Header & Google Drive Indicator */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold font-sans text-on-surface">
                Campus Media Hub
              </h2>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold border border-emerald-500/20 flex items-center gap-1">
                <HardDrive className="w-3 h-3" />
                <span>Supabase Storage</span>
              </span>
            </div>
            <p className="text-sm text-on-surface-variant font-sans">
              High-resolution event albums, cultural archives, and seasonal media submissions
            </p>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center p-1 rounded-xl bg-surface-container/70 border border-outline-variant/60">
          <button
            type="button"
            onClick={() => setActiveTab('browse')}
            className={cn(
              'px-4 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5',
              activeTab === 'browse'
                ? 'bg-surface-container-lowest text-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            )}
          >
            <Grid className="w-4 h-4" />
            <span>Browse Gallery</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={cn(
              'px-4 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 relative',
              activeTab === 'upload'
                ? 'bg-surface-container-lowest text-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            )}
          >
            <UploadCloud className="w-4 h-4" />
            <span>Seasonal Drop</span>
            {seasonConfig.isOpen && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            )}
          </button>
        </div>
      </div>

      {/* 2. TAB CONTENT: BROWSE GALLERY */}
      {activeTab === 'browse' && (
        <div className="space-y-4">
          {/* Filters & Search */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search event memories by festival, title, tag, or photographer..."
                className="bg-surface-container-lowest rounded-xl text-xs border-outline-variant"
              />
            </div>

            {/* Media Type Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-container-lowest border border-outline-variant/60 shrink-0">
              {[
                { id: 'all', label: 'All', icon: Layers },
                { id: 'image', label: 'Photos', icon: ImageIcon },
                { id: 'video', label: 'Videos', icon: Film },
              ].map((t) => {
                const Icon = t.icon;
                const isSelected = selectedType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedType(t.id as MediaType)}
                    className={cn(
                      'px-3 py-1 rounded-lg text-xs font-medium transition-all flex items-center gap-1',
                      isSelected
                        ? 'bg-primary text-on-primary font-semibold shadow-2xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Album Pills */}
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
              const count =
                cat === 'All'
                  ? mediaItems.length
                  : mediaItems.filter((m) => m.albumCategory === cat).length;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    'px-3.5 py-1.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 shrink-0',
                    isSelected
                      ? 'bg-primary text-on-primary font-semibold shadow-xs'
                      : 'bg-surface-container-lowest border border-outline-variant/60 text-on-surface-variant hover:border-outline-variant hover:text-on-surface'
                  )}
                >
                  <span>{cat === 'All' ? 'All Albums' : cat}</span>
                  <span
                    className={cn(
                      'font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium',
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-surface-container text-on-surface-variant'
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Media Grid */}
          {filteredMedia.length === 0 ? (
            <div className="bg-surface-container-lowest p-12 rounded-2xl border border-dashed border-outline-variant text-center space-y-3">
              <Camera className="w-10 h-10 text-outline mx-auto" />
              <h3 className="font-semibold text-sm text-primary">No media moments found</h3>
              <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                No photos or videos match your selected album filter. Check back or contribute moments via the Seasonal Drop!
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className="px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Drop Event Media</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredMedia.map((item, index) => {
                const isVideo = item.mediaType === 'video';

                return (
                  <div
                    key={item.id}
                    onClick={() => setLightboxIndex(index)}
                    className="group relative rounded-2xl overflow-hidden bg-surface-container border border-outline-variant/60 shadow-2xs hover:shadow-md transition-all cursor-pointer aspect-4/3"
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
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}

                    {/* Gradient overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-80 group-hover:opacity-90 transition-opacity" />

                    {/* Media Type Badge */}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      {isVideo ? (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-600/90 text-white flex items-center gap-1 shadow-xs">
                          <Play className="w-3 h-3 fill-current" />
                          <span>{item.videoDuration || 'Video'}</span>
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-white flex items-center gap-1 shadow-xs">
                          <ImageIcon className="w-3 h-3" />
                          <span>Photo</span>
                        </span>
                      )}
                    </div>

                    {/* Storage Source Tag */}
                    <div className="absolute top-2.5 right-2.5">
                      <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-black/50 backdrop-blur-md text-emerald-400 font-semibold border border-emerald-500/30 flex items-center gap-1">
                        <HardDrive className="w-2.5 h-2.5" />
                        <span>{item.driveFileId?.startsWith('gdrive-') ? 'Drive' : 'Cloud'}</span>
                      </span>
                    </div>

                    {/* Card Bottom Meta */}
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 space-y-1 text-white">
                      <div className="font-sans font-bold text-xs truncate">
                        {item.title}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-300 font-sans">
                        <span className="truncate max-w-[65%]">{item.eventTitle}</span>
                        <span className="flex items-center gap-1 text-[10px] font-mono">
                          <Eye className="w-3 h-3" />
                          <span>{item.viewsCount}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. TAB CONTENT: SEASONAL MEDIA DROP */}
      {activeTab === 'upload' && (
        <div className="space-y-6 max-w-3xl mx-auto">
          {/* Seasonal Status Banner */}
          <div
            className={cn(
              'p-6 rounded-2xl border shadow-xs relative overflow-hidden transition-all',
              seasonConfig.isOpen
                ? 'bg-gradient-to-br from-primary/10 via-surface-container-lowest to-secondary/10 border-primary/30'
                : 'bg-surface-container-lowest border-outline-variant/60'
            )}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full flex items-center gap-1',
                      seasonConfig.isOpen
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300'
                        : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                    )}
                  >
                    <span
                      className={cn(
                        'w-2 h-2 rounded-full',
                        seasonConfig.isOpen ? 'bg-emerald-500 animate-ping' : 'bg-zinc-400'
                      )}
                    />
                    <span>{seasonConfig.isOpen ? 'Media Drop Active' : 'Off-Season'}</span>
                  </span>
                  <span className="font-sans text-xs text-on-surface-variant">
                    {seasonConfig.activeEventName}
                  </span>
                </div>

                <h3 className="text-lg font-bold font-sans text-on-surface">
                  {seasonConfig.isOpen
                    ? 'Upload Event Snaps & Video Highlights'
                    : 'Media Drop is Closed for this Window'}
                </h3>
                <p className="text-xs text-on-surface-variant font-sans max-w-lg leading-relaxed">
                  {seasonConfig.isOpen
                    ? seasonConfig.seasonTagline
                    : 'Event moments are archived in the gallery. Uploads will reopen during upcoming campus hackathons and fests.'}
                </p>
              </div>

              {/* Authority Season Toggle */}
              {canManageSeason && (
                <div className="shrink-0 p-3 rounded-xl bg-surface-container/60 border border-outline-variant/40 space-y-1 text-right">
                  <span className="text-[10px] font-mono text-on-surface-variant uppercase font-semibold">
                    Admin Season Control
                  </span>
                  <div>
                    <button
                      type="button"
                      onClick={handleToggleSeasonStatus}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all',
                        seasonConfig.isOpen
                          ? 'bg-emerald-600 text-white'
                          : 'bg-zinc-700 text-zinc-200'
                      )}
                    >
                      {seasonConfig.isOpen ? (
                        <>
                          <ToggleRight className="w-4 h-4" />
                          <span>Season: OPEN</span>
                        </>
                      ) : (
                        <>
                          <ToggleLeft className="w-4 h-4" />
                          <span>Season: CLOSED</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* If Closed: Intermission Card */}
          {!seasonConfig.isOpen ? (
            <div className="bg-surface-container-lowest p-8 rounded-2xl border border-dashed border-outline-variant text-center space-y-4">
              <Clock className="w-10 h-10 text-outline mx-auto" />
              <div className="space-y-1">
                <h4 className="text-base font-bold font-sans text-on-surface">
                  Submissions are currently in intermission
                </h4>
                <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                  Only open event windows accept media contributions to prevent storage overload. You can browse all previous event galleries in the meantime.
                </p>
              </div>
              <Button
                type="button"
                onClick={() => setActiveTab('browse')}
                className="rounded-xl text-xs bg-primary text-on-primary font-semibold"
              >
                Browse Past Highlights
              </Button>
            </div>
          ) : (
            /* If Open: Interactive Uploader Form */
            <form onSubmit={handleUploadSubmit} className="space-y-4">
              {/* Drag & Drop Surface */}
              <div
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
                className={cn(
                  'p-8 rounded-2xl border-2 border-dashed text-center transition-all flex flex-col items-center justify-center space-y-3 cursor-pointer',
                  dragActive
                    ? 'border-primary bg-primary/5 scale-[1.01]'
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

                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shadow-inner">
                  <UploadCloud className="w-6 h-6" />
                </div>

                <div className="space-y-1">
                  <div className="text-sm font-bold text-on-surface font-sans">
                    Drag and drop photos or videos here
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    or click to browse from device (JPG, PNG, MP4, MOV up to 25MB each)
                  </p>
                </div>
              </div>

              {/* Selected Files Preview Queue */}
              {selectedFiles.length > 0 && (
                <div className="space-y-2 bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/60">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-on-surface">
                      Selected Files ({selectedFiles.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedFiles([])}
                      className="text-rose-600 hover:underline text-[11px]"
                    >
                      Clear Queue
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    {selectedFiles.map((f, idx) => (
                      <div
                        key={idx}
                        className="relative group rounded-xl overflow-hidden aspect-video bg-surface-container border border-outline-variant/40 shadow-2xs"
                      >
                        {f.mediaType === 'image' ? (
                          <img
                            src={f.previewUrl}
                            alt="Preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-black flex items-center justify-center text-white">
                            <Film className="w-6 h-6 text-zinc-400" />
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemoveFile(idx)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white hover:bg-rose-600 transition-colors"
                          title="Remove file"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Meta Inputs: Event Tag, Category, Caption */}
              <div className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/60 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Event / Fest Name</Label>
                    <Input
                      value={uploadEventTitle}
                      onChange={(e) => setUploadEventTitle(e.target.value)}
                      placeholder="e.g. Symphony Eve Culturals 2026"
                      required
                      className="rounded-xl text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">Event Album Category</Label>
                    <select
                      value={uploadCategory}
                      onChange={(e) => setUploadCategory(e.target.value as any)}
                      className="w-full h-10 px-3 rounded-xl border border-outline-variant bg-surface-container-lowest text-xs text-on-surface"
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
                  <Label className="text-xs font-semibold">
                    Moment Caption / Story <span className="text-[10px] text-on-surface-variant font-normal">(Optional)</span>
                  </Label>
                  <Textarea
                    value={uploadCaption}
                    onChange={(e) => setUploadCaption(e.target.value)}
                    placeholder="e.g. Final round team pitch & certificate distribution ceremony..."
                    rows={2}
                    className="rounded-xl text-xs resize-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <div className="text-[11px] text-on-surface-variant flex items-center gap-1 font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Attributed to: {user?.full_name || 'Anonymous Student'}</span>
                  </div>

                  <Button
                    type="submit"
                    disabled={isUploading || selectedFiles.length === 0}
                    className="rounded-xl text-xs bg-primary text-on-primary font-semibold px-5"
                  >
                    {isUploading ? (
                      <>
                        <UploadCloud className="w-3.5 h-3.5 animate-bounce mr-1.5" />
                        <span>Uploading ({uploadProgress}%)...</span>
                      </>
                    ) : (
                      `Submit ${selectedFiles.length} File(s)`
                    )}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* 4. Fullscreen Lightbox Modal */}
      {activeLightboxItem && (
        <Dialog
          open={Boolean(activeLightboxItem)}
          onOpenChange={(open) => !open && setLightboxIndex(null)}
        >
          <DialogContent className="max-w-4xl p-0 overflow-hidden bg-black/95 border-zinc-800 text-white rounded-2xl shadow-2xl">
            <div className="relative flex flex-col max-h-[90vh]">
              {/* Lightbox Media Container */}
              <div className="relative flex-1 flex items-center justify-center min-h-[400px] max-h-[70vh] bg-black p-2">
                {activeLightboxItem.mediaType === 'video' ? (
                  isDirectVideoStreamUrl(activeLightboxItem.fullResUrl) ? (
                    <video
                      src={activeLightboxItem.fullResUrl}
                      controls
                      autoPlay
                      playsInline
                      className="max-h-[65vh] max-w-full rounded-lg"
                    />
                  ) : (
                    <div className="relative w-full h-full flex items-center justify-center">
                      <img
                        src={activeLightboxItem.fullResUrl}
                        alt={activeLightboxItem.title}
                        className="max-h-[65vh] max-w-full object-contain rounded-lg"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                        <div className="w-16 h-16 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xl">
                          <Play className="w-8 h-8 ml-1 fill-current" />
                        </div>
                      </div>
                    </div>
                  )
                ) : (
                  <img
                    src={activeLightboxItem.fullResUrl}
                    alt={activeLightboxItem.title}
                    className="max-h-[65vh] max-w-full object-contain rounded-lg select-none"
                  />
                )}

                {/* Left Arrow */}
                {lightboxIndex !== null && lightboxIndex > 0 && (
                  <button
                    type="button"
                    onClick={handlePrevLightbox}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all"
                    title="Previous (Left Arrow)"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                )}

                {/* Right Arrow */}
                {lightboxIndex !== null && lightboxIndex < filteredMedia.length - 1 && (
                  <button
                    type="button"
                    onClick={handleNextLightbox}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all"
                    title="Next (Right Arrow)"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>
                )}
              </div>

              {/* Bottom Info Bar */}
              <div className="p-4 bg-zinc-900 border-t border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="font-sans font-bold text-sm text-white">
                      {activeLightboxItem.title}
                    </h3>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                      {activeLightboxItem.albumCategory}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 font-sans">
                    {activeLightboxItem.eventTitle} • Photographed by{' '}
                    <span className="text-white font-medium">
                      {activeLightboxItem.uploadedBy.name}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyShareLink(activeLightboxItem)}
                    className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>

                  <a
                    href={activeLightboxItem.fullResUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-primary hover:bg-primary-container text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View Full Size</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setLightboxIndex(null)}
                    className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
