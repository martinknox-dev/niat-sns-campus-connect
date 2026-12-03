import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

export type StorageBucketName =
  | 'avatars'
  | 'club-logos'
  | 'learning-resources'
  | 'notice-posters'
  | 'campus-media';

export interface BucketConfig {
  maxSizeBytes: number;
  maxSizeLabel: string;
  acceptedMimePrefixes: string[];
  acceptAttr: string;
  friendlyTypes: string;
}

export const BUCKET_CONFIG: Record<StorageBucketName, BucketConfig> = {
  avatars: {
    maxSizeBytes: 5 * 1024 * 1024,
    maxSizeLabel: '5 MB',
    acceptedMimePrefixes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    acceptAttr: 'image/jpeg,image/png,image/webp,image/gif',
    friendlyTypes: 'JPG, PNG, WebP, or GIF',
  },
  'club-logos': {
    maxSizeBytes: 5 * 1024 * 1024,
    maxSizeLabel: '5 MB',
    acceptedMimePrefixes: ['image/jpeg', 'image/png', 'image/webp'],
    acceptAttr: 'image/jpeg,image/png,image/webp',
    friendlyTypes: 'PNG, JPG, or WebP',
  },
  'learning-resources': {
    maxSizeBytes: 25 * 1024 * 1024,
    maxSizeLabel: '25 MB',
    acceptedMimePrefixes: ['application/pdf'],
    acceptAttr: 'application/pdf,.pdf',
    friendlyTypes: 'PDF documents',
  },
  'notice-posters': {
    maxSizeBytes: 10 * 1024 * 1024,
    maxSizeLabel: '10 MB',
    acceptedMimePrefixes: ['image/jpeg', 'image/png', 'image/webp'],
    acceptAttr: 'image/jpeg,image/png,image/webp',
    friendlyTypes: 'JPG, PNG, or WebP',
  },
  'campus-media': {
    maxSizeBytes: 50 * 1024 * 1024,
    maxSizeLabel: '50 MB',
    acceptedMimePrefixes: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'video/mp4',
      'video/webm',
      'video/quicktime',
    ],
    acceptAttr: 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime',
    friendlyTypes: 'JPG, PNG, WebP, GIF, MP4, WebM, or MOV',
  },
};

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

function sanitizeFileName(fileName: string): string {
  const parts = fileName.split('.');
  const ext = parts.length > 1 ? `.${parts.pop()!.toLowerCase().replace(/[^a-z0-9]/g, '')}` : '';
  const base = parts
    .join('.')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'file';
  return `${base}${ext}`;
}

export function validateDriveFileSpec(params: {
  bucket: StorageBucketName;
  fileName: string;
  mimeType: string;
  fileSize: number;
}): string | null {
  const config = BUCKET_CONFIG[params.bucket];
  if (!config) return 'Invalid storage bucket selected.';

  if (params.fileSize <= 0 || params.fileSize > config.maxSizeBytes) {
    return `File "${params.fileName}" exceeds the ${config.maxSizeLabel} limit (${formatFileSize(params.fileSize)}) or is empty.`;
  }

  const mime = (params.mimeType || '').toLowerCase();
  const isPdfExtension =
    params.bucket === 'learning-resources' &&
    params.fileName.toLowerCase().endsWith('.pdf') &&
    (!mime || mime === 'application/pdf' || mime === 'application/octet-stream');
  const isAllowed =
    isPdfExtension ||
    config.acceptedMimePrefixes.some((allowed) => mime === allowed);

  if (!isAllowed) {
    return `Unsupported file type. Please upload ${config.friendlyTypes}.`;
  }

  return null;
}

export function validateFileForBucket(file: File, bucket: StorageBucketName): string | null {
  return validateDriveFileSpec({
    bucket,
    fileName: file.name,
    mimeType: file.type,
    fileSize: file.size,
  });
}

interface UploadResult {
  publicUrl: string;
  path: string;
}

interface DriveUploadResult {
  fileId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  viewUrl: string;
  previewUrl: string;
  thumbnailUrl: string;
}

const WEBP_SKIP_TYPES = new Set(['image/svg+xml', 'image/gif']);

/**
 * Compresses raster images to WebP in the browser before uploading to Supabase Storage.
 */
async function compressImageToWebP(
  file: File,
  maxDimension = 1600,
  quality = 0.84
): Promise<File> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !file.type.startsWith('image/') ||
    WEBP_SKIP_TYPES.has(file.type.toLowerCase()) ||
    file.size < 120 * 1024
  ) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image for compression.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', quality)
    );

    if (!blob || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadFileToBucket(params: {
  supabase: SupabaseClient<Database>;
  bucket: StorageBucketName;
  file: File;
  folder?: string;
  customFileName?: string;
  upsert?: boolean;
}): Promise<UploadResult> {
  const { supabase, bucket, file, folder, customFileName, upsert = false } = params;

  const validationError = validateFileForBucket(file, bucket);
  if (validationError) {
    throw new Error(validationError);
  }

  let processedFile = file;
  if (bucket === 'avatars' || bucket === 'club-logos' || bucket === 'notice-posters') {
    const maxDim = bucket === 'notice-posters' ? 1600 : 512;
    processedFile = await compressImageToWebP(file, maxDim, 0.84);
  }

  const safeName =
    customFileName || `${Date.now()}-${sanitizeFileName(processedFile.name)}`;
  const cleanFolder = folder ? folder.replace(/^\/+|\/+$/g, '') : '';
  const storagePath = cleanFolder ? `${cleanFolder}/${safeName}` : safeName;

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(storagePath, processedFile, {
      cacheControl: '3600',
      upsert,
      contentType: processedFile.type || undefined,
    });

  if (error) {
    throw new Error(error.message || `Failed to upload file to ${bucket}.`);
  }

  const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(data.path);

  return {
    publicUrl: urlData.publicUrl,
    path: data.path,
  };
}

export function extractDriveFileId(urlOrId: string | null | undefined): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{18,120}$/.test(trimmed)) {
    return trimmed;
  }

  const patterns = [
    /\/api\/drive\/file\/([a-zA-Z0-9_-]{10,120})/i,
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,120})/i,
    /drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*[?&]id=([a-zA-Z0-9_-]{10,120})/i,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,120})/i,
  ];

  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function getDriveImageUrl(fileId: string, width = 1000): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${width}`;
}

export function getDrivePreviewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}

export function getDriveMediaStreamUrl(fileId: string): string {
  return `/api/drive/file/${encodeURIComponent(fileId)}`;
}

export function buildDriveUrls(
  fileId: string,
  _bucket?: 'campus-media' | 'learning-resources'
): { viewUrl: string; previewUrl: string; thumbnailUrl: string } {
  const streamUrl = getDriveMediaStreamUrl(fileId);
  return {
    viewUrl: streamUrl,
    previewUrl: streamUrl,
    thumbnailUrl: streamUrl,
  };
}

/**
 * Uploads heavy PDFs and campus media directly from the browser to Google Drive.
 */
export async function uploadFileToDrive(params: {
  bucket: 'campus-media' | 'learning-resources';
  file: File;
  eventTitle?: string;
  onProgress?: (percent: number) => void;
}): Promise<DriveUploadResult> {
  const { bucket, file, eventTitle, onProgress } = params;

  const validationError = validateFileForBucket(file, bucket);
  if (validationError) {
    throw new Error(validationError);
  }

  const mimeType =
    file.type || (bucket === 'learning-resources' ? 'application/pdf' : 'application/octet-stream');

  onProgress?.(2);
  const sessionRes = await fetch('/api/drive/upload-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: sanitizeFileName(file.name),
      mimeType,
      fileSize: file.size,
      bucket,
      eventTitle: eventTitle?.trim() || undefined,
    }),
  });

  const sessionBody = await sessionRes.json().catch(() => ({}));
  if (!sessionRes.ok || !sessionBody?.uploadUrl) {
    throw new Error(
      sessionBody?.error || 'Failed to initiate Google Shared Drive upload session.'
    );
  }

  const uploadedId = await new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', sessionBody.uploadUrl);
    xhr.setRequestHeader('Content-Type', mimeType);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(95, Math.max(5, Math.round((evt.loaded / evt.total) * 90) + 5));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed?.id) {
            resolve(parsed.id as string);
            return;
          }
        } catch {
          // Fall through to error
        }
        reject(new Error('Google Drive upload completed without returning a file ID.'));
      } else {
        reject(
          new Error(`Google Drive upload failed (${xhr.status}): ${xhr.responseText || 'Network error'}`)
        );
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading directly to Google Drive.'));
    };

    xhr.send(file);
  });

  onProgress?.(97);
  const finalizeRes = await fetch('/api/drive/finalize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileId: uploadedId, bucket }),
  });

  const finalizeBody = await finalizeRes.json().catch(() => ({}));
  if (!finalizeRes.ok || !finalizeBody?.fileId) {
    throw new Error(
      finalizeBody?.error || 'Failed to finalize Shared Drive permissions.'
    );
  }

  onProgress?.(100);
  return finalizeBody as DriveUploadResult;
}

export async function deleteDriveFileStrict(urlOrId: string): Promise<void> {
  const fileId = extractDriveFileId(urlOrId);
  if (!fileId) return;

  const res = await fetch(`/api/drive/file/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error || 'Failed to delete file from Google Shared Drive.');
  }
}

export async function deleteDriveFileByUrlOrId(
  urlOrId: string | null | undefined
): Promise<void> {
  if (!urlOrId) return;
  try {
    await deleteDriveFileStrict(urlOrId);
  } catch {
    // Non-blocking cleanup best-effort
  }
}

/**
 * Extracts the storage object path from a Supabase Storage public URL for cleanup.
 */
function extractStoragePathFromUrl(
  publicUrl: string | null | undefined,
  bucket: StorageBucketName
): string | null {
  if (!publicUrl) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(publicUrl.slice(idx + marker.length).split('?')[0]);
}

export async function removeFileByPublicUrl(
  supabase: SupabaseClient<Database>,
  bucket: StorageBucketName,
  publicUrl: string | null | undefined
): Promise<void> {
  const path = extractStoragePathFromUrl(publicUrl, bucket);
  if (!path) return;
  try {
    await supabase.storage.from(bucket).remove([path]);
  } catch {
    // Non-blocking cleanup best-effort
  }
}
