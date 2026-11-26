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
    acceptedMimePrefixes: ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'],
    acceptAttr: 'image/jpeg,image/png,image/webp,image/svg+xml',
    friendlyTypes: 'PNG, JPG, WebP, or SVG',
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

export function sanitizeFileName(fileName: string): string {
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

export function validateFileForBucket(file: File, bucket: StorageBucketName): string | null {
  const config = BUCKET_CONFIG[bucket];
  if (!config) return 'Invalid storage bucket selected.';

  if (file.size > config.maxSizeBytes) {
    return `File "${file.name}" exceeds the ${config.maxSizeLabel} limit (${formatFileSize(file.size)}).`;
  }

  const mime = (file.type || '').toLowerCase();
  const isPdfExtension = bucket === 'learning-resources' && file.name.toLowerCase().endsWith('.pdf');
  const isAllowed =
    isPdfExtension ||
    config.acceptedMimePrefixes.some((allowed) => mime === allowed);

  if (!isAllowed) {
    return `Unsupported file type. Please upload ${config.friendlyTypes}.`;
  }

  return null;
}

export interface UploadResult {
  publicUrl: string;
  path: string;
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

  const safeName = customFileName || `${Date.now()}-${sanitizeFileName(file.name)}`;
  const cleanFolder = folder ? folder.replace(/^\/+|\/+$/g, '') : '';
  const storagePath = cleanFolder ? `${cleanFolder}/${safeName}` : safeName;

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(storagePath, file, {
      cacheControl: '3600',
      upsert,
      contentType: file.type || undefined,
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

/**
 * Extracts the storage object path from a Supabase Storage public URL for cleanup.
 */
export function extractStoragePathFromUrl(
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
