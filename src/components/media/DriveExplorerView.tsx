'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { CampusImage } from '@/components/shared/CampusImage';
import {
  Folder,
  FolderPlus,
  FileText,
  Image as ImageIcon,
  Film,
  MoreVertical,
  Pencil,
  FolderInput,
  Trash2,
  ExternalLink,
  ChevronRight,
  RefreshCw,
  HardDrive,
  Search,
  LayoutGrid,
  List as ListIcon,
  Flag,
  Loader2,
  ArrowUpLeft,
  Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { ConfirmDeleteDialog } from '@/components/modals/ConfirmDeleteDialog';
import { ReportIssueDialog } from '@/components/modals/ReportIssueDialog';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import { formatRelativeTime } from '@/lib/dateUtils';
import {
  formatFileSize,
  getDriveImageUrl,
  getDriveMediaStreamUrl,
  getDrivePreviewUrl,
} from '@/lib/storage';
import { cn, getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';

interface DriveBreadcrumb {
  id: string;
  name: string;
}

function DriveCardThumb({ fileId, alt }: { fileId: string; alt: string }) {
  return (
    <CampusImage
      src={getDriveImageUrl(fileId, 600)}
      fallbackSrc={getDriveMediaStreamUrl(fileId)}
      alt={alt}
      fill
      sizes="(max-width: 768px) 100vw, 25vw"
      unoptimized
      referrerPolicy="no-referrer"
      loaderVariant="gemini"
      className="object-cover"
      fallbackElement={
        <div className="absolute inset-0 flex items-center justify-center bg-surface-container text-on-surface-variant">
          <ImageIcon className="w-6 h-6 opacity-50" />
        </div>
      }
    />
  );
}

interface DriveExplorerItem {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  sizeBytes: number;
  modifiedTime: string;
  webViewLink: string;
  parents: string[];
}

interface DriveQuota {
  limitBytes: number | null;
  usageBytes: number;
  usageInDriveBytes: number;
  usageInTrashBytes: number;
  folderBytes: number;
  folderFileCount: number;
  accountEmail: string | null;
}

interface ExplorerResponse {
  rootFolderId: string;
  currentFolderId: string;
  breadcrumbs: DriveBreadcrumb[];
  folders: DriveExplorerItem[];
  files: DriveExplorerItem[];
  quota: DriveQuota;
}

export interface DriveExplorerViewProps {
  canManageDrive: boolean;
  onDataChanged?: () => void;
}

export function DriveExplorerView({
  canManageDrive,
  onDataChanged,
}: DriveExplorerViewProps) {
  const { user } = useAuth();
  const [supabase] = useState(() => createClient());

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [data, setData] = useState<ExplorerResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  // Create Folder Modal
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  // Rename Modal
  const [renamingItem, setRenamingItem] = useState<DriveExplorerItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  // Move Modal
  const [movingItem, setMovingItem] = useState<DriveExplorerItem | null>(null);
  const [moveBrowserFolderId, setMoveBrowserFolderId] = useState<string | null>(null);
  const [moveBrowserData, setMoveBrowserData] = useState<ExplorerResponse | null>(null);
  const [isLoadingMoveFolders, setIsLoadingMoveFolders] = useState(false);
  const [isMoving, setIsMoving] = useState(false);

  // Delete Modal
  const [deletingItem, setDeletingItem] = useState<DriveExplorerItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Preview Modal
  const [previewItem, setPreviewItem] = useState<DriveExplorerItem | null>(null);
  const [previewImgSrc, setPreviewImgSrc] = useState<string | null>(null);

  // Report Modal (Students & Users)
  const [reportingItem, setReportingItem] = useState<DriveExplorerItem | null>(null);

  const loadFolder = useCallback(async (folderId?: string | null) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const url = folderId
        ? `/api/drive/explorer?folderId=${encodeURIComponent(folderId)}`
        : '/api/drive/explorer';
      const res = await fetch(url, { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.error || 'Failed to load Drive folder.');
      }
      setData(body as ExplorerResponse);
      setCurrentFolderId((body as ExplorerResponse).currentFolderId);
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, 'Unable to load Google Drive explorer.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFolder(null);
  }, [loadFolder]);

  const loadMoveTargets = useCallback(async (folderId?: string | null) => {
    setIsLoadingMoveFolders(true);
    try {
      const url = folderId
        ? `/api/drive/explorer?folderId=${encodeURIComponent(folderId)}`
        : '/api/drive/explorer';
      const res = await fetch(url, { cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to list folders.');
      setMoveBrowserData(body as ExplorerResponse);
      setMoveBrowserFolderId((body as ExplorerResponse).currentFolderId);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Unable to browse destination folders.'));
    } finally {
      setIsLoadingMoveFolders(false);
    }
  }, []);

  const filteredFolders = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.folders;
    return data.folders.filter((f) => f.name.toLowerCase().includes(q));
  }, [data, searchQuery]);

  const filteredFiles = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.files;
    return data.files.filter((f) => f.name.toLowerCase().includes(q));
  }, [data, searchQuery]);

  const openPreview = (item: DriveExplorerItem) => {
    setPreviewItem(item);
    if (item.mimeType.startsWith('image/')) {
      setPreviewImgSrc(getDriveImageUrl(item.id, 1000));
    } else {
      setPreviewImgSrc(null);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setIsCreatingFolder(true);
    try {
      const res = await fetch('/api/drive/explorer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newFolderName.trim(),
          parentId: currentFolderId || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to create folder.');

      await logClientAction(supabase, {
        actionType: 'drive.folder_create',
        category: 'club',
        description: `Created Drive folder "${newFolderName.trim()}"`,
      });

      setNewFolderName('');
      setIsNewFolderOpen(false);
      toast.success(`Folder "${body.folder?.name || newFolderName.trim()}" created.`);
      await loadFolder(currentFolderId);
      onDataChanged?.();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to create folder.'));
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingItem || !renameValue.trim()) return;
    setIsRenaming(true);
    try {
      const res = await fetch(`/api/drive/item/${encodeURIComponent(renamingItem.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newName: renameValue.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to rename item.');

      await logClientAction(supabase, {
        actionType: 'drive.item_rename',
        category: 'post',
        description: `Renamed Drive ${renamingItem.isFolder ? 'folder' : 'file'} "${renamingItem.name}" to "${renameValue.trim()}"`,
      });

      setRenamingItem(null);
      toast.success('Renamed successfully.');
      await loadFolder(currentFolderId);
      onDataChanged?.();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Rename failed.'));
    } finally {
      setIsRenaming(false);
    }
  };

  const handleMoveToTarget = async (targetFolderId: string) => {
    if (!movingItem) return;
    setIsMoving(true);
    try {
      const res = await fetch(`/api/drive/item/${encodeURIComponent(movingItem.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetFolderId,
          removeParentId: movingItem.parents?.[0] || currentFolderId || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to move item.');

      await logClientAction(supabase, {
        actionType: 'drive.item_move',
        category: 'post',
        description: `Moved Drive ${movingItem.isFolder ? 'folder' : 'file'} "${movingItem.name}"`,
      });

      setMovingItem(null);
      toast.success(`Moved "${movingItem.name}".`);
      await loadFolder(currentFolderId);
      onDataChanged?.();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Move failed.'));
    } finally {
      setIsMoving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/drive/file/${encodeURIComponent(deletingItem.id)}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Failed to delete item.');

      await logClientAction(supabase, {
        actionType: 'drive.item_delete',
        category: 'post',
        description: `Deleted Drive ${deletingItem.isFolder ? 'folder' : 'file'} "${deletingItem.name}"`,
      });

      setDeletingItem(null);
      toast.success(`Deleted "${deletingItem.name}".`);
      await loadFolder(currentFolderId);
      onDataChanged?.();
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Delete failed.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const renderFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) {
      return <ImageIcon className="w-4 h-4 text-primary shrink-0" />;
    }
    if (mimeType.startsWith('video/')) {
      return <Film className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />;
  };

  const renderItemMenu = (item: DriveExplorerItem) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          aria-label={`Actions for ${item.name}`}
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem
          onClick={() => (item.isFolder ? loadFolder(item.id) : openPreview(item))}
        >
          <Eye className="w-3.5 h-3.5 mr-2" />
          <span>{item.isFolder ? 'Open folder' : 'Preview'}</span>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={item.webViewLink} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="w-3.5 h-3.5 mr-2" />
            <span>Open in Google Drive</span>
          </a>
        </DropdownMenuItem>

        {canManageDrive ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                setRenamingItem(item);
                setRenameValue(item.name);
              }}
            >
              <Pencil className="w-3.5 h-3.5 mr-2" />
              <span>Rename</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setMovingItem(item);
                loadMoveTargets(data?.rootFolderId || null);
              }}
            >
              <FolderInput className="w-3.5 h-3.5 mr-2" />
              <span>Move to folder</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => setDeletingItem(item)}
              className="text-rose-600 focus:text-rose-600"
            >
              <Trash2 className="w-3.5 h-3.5 mr-2" />
              <span>Delete</span>
            </DropdownMenuItem>
          </>
        ) : (
          !item.isFolder && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setReportingItem(item)}>
                <Flag className="w-3.5 h-3.5 mr-2" />
                <span>Report file</span>
              </DropdownMenuItem>
            </>
          )
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const quota = data?.quota;
  const folderBytes = quota?.folderBytes ?? 0;
  const quotaPct =
    quota?.limitBytes && quota.limitBytes > 0
      ? Math.min(100, Math.round((folderBytes / quota.limitBytes) * 100))
      : null;

  const currentFolderStats = useMemo(() => {
    if (!data) return null;
    let photos = 0;
    let videos = 0;
    for (const file of data.files) {
      if (file.mimeType.startsWith('image/')) {
        photos += 1;
      } else if (file.mimeType.startsWith('video/')) {
        videos += 1;
      }
    }
    return {
      photos,
      videos,
      total: data.folders.length + data.files.length,
    };
  }, [data]);

  return (
    <div className="space-y-4">
      {/* Storage Quota & Drive Overview Bar */}
      <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <HardDrive className="w-5 h-5 text-on-surface-variant shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-on-surface truncate">
              Campus Media Drive Storage
            </div>
            <div className="text-xs text-on-surface-variant truncate">
              {quota?.accountEmail
                ? `Connected account: ${quota.accountEmail}`
                : 'Live directory synced from Google Drive'}
            </div>
          </div>
        </div>

        <div className="w-full sm:w-72 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-medium text-on-surface">
              {quota ? formatFileSize(folderBytes) : 'Calculating...'}
            </span>
            {quota?.limitBytes ? (
              <span className="font-mono text-[11px] text-on-surface-variant">
                {formatFileSize(quota.limitBytes)} limit
              </span>
            ) : null}
          </div>
          {quotaPct !== null && (
            <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Explorer Workspace */}
      <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-xl overflow-hidden">
        {/* Toolbar & Breadcrumbs */}
        <div className="p-3.5 border-b border-outline-variant/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Breadcrumb Path */}
          <div className="flex items-center gap-1 flex-wrap text-xs min-w-0 flex-1">
            {(data?.breadcrumbs || []).map((crumb, idx, arr) => {
              const isLast = idx === arr.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  {idx > 0 && (
                    <ChevronRight className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
                  )}
                  <button
                    type="button"
                    disabled={isLast || isLoading}
                    onClick={() => loadFolder(crumb.id)}
                    className={cn(
                      'px-2 py-1 rounded-md transition-colors truncate max-w-[180px]',
                      isLast
                        ? 'font-semibold text-on-surface cursor-default'
                        : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                    )}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          {/* Current Folder Media & Total Counts */}
          {currentFolderStats && (
            <div className="flex items-center gap-3 text-xs text-on-surface-variant shrink-0">
              <span className="inline-flex items-center gap-1 font-mono">
                <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
                <span>{currentFolderStats.photos}</span>
                <span className="font-sans">
                  {currentFolderStats.photos === 1 ? 'Photo' : 'Photos'}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Film className="w-3.5 h-3.5 text-violet-500" />
                <span>{currentFolderStats.videos}</span>
                <span className="font-sans">
                  {currentFolderStats.videos === 1 ? 'Video' : 'Videos'}
                </span>
              </span>
              <span className="text-outline-variant">·</span>
              <span className="font-mono font-medium text-on-surface">
                {currentFolderStats.total} total
              </span>
            </div>
          )}

          {/* Search + Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter this folder..."
                className="h-8 pl-8 text-xs rounded-lg bg-surface-container/40 border-outline-variant/60"
              />
            </div>

            <div className="flex items-center border border-outline-variant/60 rounded-lg p-0.5 bg-surface-container/30">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={cn(
                  'p-1.5 rounded-md transition-colors',
                  viewMode === 'list'
                    ? 'bg-surface-container-lowest text-on-surface shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
                title="List view"
              >
                <ListIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={cn(
                  'p-1.5 rounded-md transition-colors',
                  viewMode === 'grid'
                    ? 'bg-surface-container-lowest text-on-surface shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                )}
                title="Grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoading}
              onClick={() => loadFolder(currentFolderId)}
              className="h-8 px-2.5 rounded-lg text-xs border-outline-variant/60"
              title="Refresh folder"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
            </Button>

            {canManageDrive && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setNewFolderName('');
                  setIsNewFolderOpen(true);
                }}
                className="h-8 px-3 rounded-lg text-xs bg-primary text-on-primary"
              >
                <FolderPlus className="w-3.5 h-3.5 mr-1.5" />
                <span>New folder</span>
              </Button>
            )}
          </div>
        </div>

        {/* Body */}
        {errorMsg ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-rose-600 dark:text-rose-400">{errorMsg}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadFolder(currentFolderId)}
              className="rounded-lg text-xs"
            >
              Retry
            </Button>
          </div>
        ) : isLoading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-on-surface-variant">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading Drive contents...</span>
          </div>
        ) : filteredFolders.length === 0 && filteredFiles.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Folder className="w-8 h-8 text-outline mx-auto" />
            <p className="text-sm font-medium text-on-surface">This folder is empty</p>
            <p className="text-xs text-on-surface-variant">
              {canManageDrive
                ? 'Upload media with an event name or create a folder to organize files.'
                : 'No files or event folders are in this directory yet.'}
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="p-4 space-y-5">
            {filteredFolders.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-on-surface-variant">Folders</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {filteredFolders.map((folder) => (
                    <div
                      key={folder.id}
                      onClick={() => loadFolder(folder.id)}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-outline-variant/60 bg-surface-container/25 hover:bg-surface-container/60 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Folder className="w-4 h-4 text-primary shrink-0" />
                        <span className="text-xs font-medium text-on-surface truncate">
                          {folder.name}
                        </span>
                      </div>
                      {renderItemMenu(folder)}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {filteredFiles.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-on-surface-variant">Files</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {filteredFiles.map((file) => {
                    const isImage = file.mimeType.startsWith('image/');
                    return (
                      <div
                        key={file.id}
                        onClick={() => openPreview(file)}
                        className="rounded-lg border border-outline-variant/60 bg-surface-container-lowest overflow-hidden hover:border-outline transition-colors cursor-pointer flex flex-col"
                      >
                        <div className="relative aspect-video bg-surface-container/50 flex items-center justify-center overflow-hidden">
                          {isImage ? (
                            <DriveCardThumb fileId={file.id} alt={file.name} />
                          ) : (
                            renderFileIcon(file.mimeType)
                          )}
                        </div>
                        <div className="p-2.5 flex items-center justify-between gap-2 border-t border-outline-variant/40">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-on-surface truncate">
                              {file.name}
                            </div>
                            <div className="text-[11px] text-on-surface-variant">
                              {formatFileSize(file.sizeBytes)}
                            </div>
                          </div>
                          {renderItemMenu(file)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant/50 text-[11px] font-medium text-on-surface-variant bg-surface-container/20">
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell">Size</th>
                  <th className="py-2.5 px-3 hidden md:table-cell">Modified</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40 text-xs">
                {filteredFolders.map((folder) => (
                  <tr
                    key={folder.id}
                    onClick={() => loadFolder(folder.id)}
                    className="hover:bg-surface-container/30 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <Folder className="w-4 h-4 text-primary shrink-0" />
                        <span className="font-medium text-on-surface truncate max-w-[260px] sm:max-w-md">
                          {folder.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-on-surface-variant hidden sm:table-cell">
                      Folder
                    </td>
                    <td className="py-2.5 px-3 text-on-surface-variant hidden md:table-cell">
                      {folder.modifiedTime ? formatRelativeTime(folder.modifiedTime) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right">{renderItemMenu(folder)}</td>
                  </tr>
                ))}

                {filteredFiles.map((file) => (
                  <tr
                    key={file.id}
                    onClick={() => openPreview(file)}
                    className="hover:bg-surface-container/30 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        {renderFileIcon(file.mimeType)}
                        <span className="font-medium text-on-surface truncate max-w-[260px] sm:max-w-md">
                          {file.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-on-surface-variant hidden sm:table-cell">
                      {formatFileSize(file.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-3 text-on-surface-variant hidden md:table-cell">
                      {file.modifiedTime ? formatRelativeTime(file.modifiedTime) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right">{renderItemMenu(file)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Folder Dialog */}
      <Dialog open={isNewFolderOpen} onOpenChange={setIsNewFolderOpen}>
        <DialogContent className="max-w-sm rounded-xl bg-surface-container-lowest border border-outline-variant/60">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">Create Event Folder</DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Creates a folder inside the current Drive directory.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateFolder} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Folder name</Label>
              <Input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. Hackathon Odyssey 2026"
                required
                className="rounded-lg text-xs"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsNewFolderOpen(false)}
                className="rounded-lg text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isCreatingFolder || !newFolderName.trim()}
                className="rounded-lg text-xs bg-primary text-on-primary"
              >
                {isCreatingFolder && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                <span>Create</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rename Dialog */}
      <Dialog open={Boolean(renamingItem)} onOpenChange={(open) => !open && setRenamingItem(null)}>
        <DialogContent className="max-w-sm rounded-xl bg-surface-container-lowest border border-outline-variant/60">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Rename {renamingItem?.isFolder ? 'Folder' : 'File'}
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Updates the name in Google Drive and syncs matching Media Hub records.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">New name</Label>
              <Input
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                required
                className="rounded-lg text-xs"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenamingItem(null)}
                className="rounded-lg text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isRenaming || !renameValue.trim()}
                className="rounded-lg text-xs bg-primary text-on-primary"
              >
                {isRenaming && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                <span>Save name</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Move to Folder Dialog */}
      <Dialog open={Boolean(movingItem)} onOpenChange={(open) => !open && setMovingItem(null)}>
        <DialogContent className="max-w-md rounded-xl bg-surface-container-lowest border border-outline-variant/60">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Move &ldquo;{movingItem?.name}&rdquo;
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Choose a destination folder inside Campus Connect Drive.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            {/* Breadcrumb inside Move picker */}
            <div className="flex items-center gap-1 flex-wrap text-xs bg-surface-container/40 px-2.5 py-1.5 rounded-lg">
              {(moveBrowserData?.breadcrumbs || []).map((b, idx, arr) => (
                <React.Fragment key={b.id}>
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-on-surface-variant" />}
                  <button
                    type="button"
                    onClick={() => loadMoveTargets(b.id)}
                    disabled={idx === arr.length - 1}
                    className={cn(
                      'hover:underline truncate max-w-[140px]',
                      idx === arr.length - 1 ? 'font-semibold text-on-surface' : 'text-on-surface-variant'
                    )}
                  >
                    {b.name}
                  </button>
                </React.Fragment>
              ))}
            </div>

            <div className="border border-outline-variant/60 rounded-lg max-h-56 overflow-y-auto divide-y divide-outline-variant/40">
              {isLoadingMoveFolders ? (
                <div className="p-6 flex items-center justify-center gap-2 text-xs text-on-surface-variant">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading folders...</span>
                </div>
              ) : (
                <>
                  {moveBrowserData && moveBrowserData.breadcrumbs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const parentCrumb =
                          moveBrowserData.breadcrumbs[moveBrowserData.breadcrumbs.length - 2];
                        if (parentCrumb) loadMoveTargets(parentCrumb.id);
                      }}
                      className="w-full px-3 py-2 text-left text-xs text-on-surface-variant hover:bg-surface-container/40 flex items-center gap-2"
                    >
                      <ArrowUpLeft className="w-3.5 h-3.5" />
                      <span>Up one level</span>
                    </button>
                  )}

                  {(moveBrowserData?.folders || [])
                    .filter((f) => f.id !== movingItem?.id)
                    .map((folder) => (
                      <div
                        key={folder.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-surface-container/40"
                      >
                        <button
                          type="button"
                          onClick={() => loadMoveTargets(folder.id)}
                          className="flex items-center gap-2 text-xs font-medium text-on-surface truncate flex-1 text-left"
                        >
                          <Folder className="w-4 h-4 text-primary shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isMoving || folder.id === currentFolderId}
                          onClick={() => handleMoveToTarget(folder.id)}
                          className="h-7 px-2.5 text-[11px] rounded-md"
                        >
                          Move here
                        </Button>
                      </div>
                    ))}

                  {(moveBrowserData?.folders || []).filter((f) => f.id !== movingItem?.id)
                    .length === 0 && (
                    <div className="p-4 text-center text-xs text-on-surface-variant">
                      No subfolders here.
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between sm:justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMovingItem(null)}
              className="rounded-lg text-xs"
            >
              Cancel
            </Button>
            {moveBrowserFolderId &&
              moveBrowserFolderId !== movingItem?.id &&
              moveBrowserFolderId !== currentFolderId && (
                <Button
                  type="button"
                  disabled={isMoving}
                  onClick={() => handleMoveToTarget(moveBrowserFolderId)}
                  className="rounded-lg text-xs bg-primary text-on-primary"
                >
                  {isMoving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                  <span>Move into current folder</span>
                </Button>
              )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* File Preview Dialog */}
      <Dialog open={Boolean(previewItem)} onOpenChange={(open) => !open && setPreviewItem(null)}>
        <DialogContent className="max-w-4xl rounded-xl bg-surface-container-lowest border border-outline-variant/60 p-4">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold truncate pr-6">
              {previewItem?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="relative w-full h-[68vh] rounded-lg overflow-hidden bg-black flex items-center justify-center">
            {previewItem?.mimeType.startsWith('image/') && previewImgSrc ? (
              <CampusImage
                src={previewImgSrc}
                fallbackSrc={getDriveMediaStreamUrl(previewItem.id)}
                alt={previewItem.name}
                fill
                sizes="90vw"
                unoptimized
                referrerPolicy="no-referrer"
                loaderVariant="gemini"
                onImageError={() => setPreviewImgSrc(null)}
                className="object-contain"
              />
            ) : previewItem ? (
              <iframe
                src={getDrivePreviewUrl(previewItem.id)}
                title={previewItem.name}
                allow="autoplay; fullscreen"
                allowFullScreen
                className="w-full h-full border-0"
              />
            ) : null}
          </div>
          <DialogFooter className="flex items-center justify-between sm:justify-between gap-2">
            <div className="text-xs text-on-surface-variant">
              {previewItem ? formatFileSize(previewItem.sizeBytes) : ''}
            </div>
            <div className="flex items-center gap-2">
              {!canManageDrive && previewItem && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const target = previewItem;
                    setPreviewItem(null);
                    setReportingItem(target);
                  }}
                  className="rounded-lg text-xs"
                >
                  <Flag className="w-3.5 h-3.5 mr-1.5" />
                  <span>Report</span>
                </Button>
              )}
              {previewItem && (
                <a
                  href={previewItem.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in Drive</span>
                </a>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Dialog */}
      <ConfirmDeleteDialog
        isOpen={Boolean(deletingItem)}
        onClose={() => !isDeleting && setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
        title={`Delete ${deletingItem?.isFolder ? 'Folder' : 'File'}?`}
        description={
          deletingItem ? (
            <span>
              This will permanently remove <strong>{deletingItem.name}</strong> from Google Drive
              {deletingItem.isFolder ? ' (and all contents inside it)' : ''}.
            </span>
          ) : null
        }
      />

      {/* Report Issue Dialog (for students / non-authorities) */}
      {reportingItem && (
        <ReportIssueDialog
          open={Boolean(reportingItem)}
          onOpenChange={(open) => !open && setReportingItem(null)}
          targetType="media"
          targetId={reportingItem.id}
          targetTitle={reportingItem.name}
          targetIssuer={user?.full_name || 'Drive Explorer'}
        />
      )}
    </div>
  );
}
