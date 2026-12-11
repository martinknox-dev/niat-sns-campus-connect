'use client';

import React, { useState, useRef } from 'react';
import { CampusImage } from '@/components/shared/CampusImage';
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  X,
  Link2,
  Loader2,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';
import {
  BUCKET_CONFIG,
  type StorageBucketName,
  uploadFileToBucket,
  uploadFileToDrive,
  removeFileByPublicUrl,
  deleteDriveFileByUrlOrId,
  validateFileForBucket,
} from '@/lib/storage';
import { cn, getErrorMessage, safeExternalUrl } from '@/lib/utils';
import { toast } from 'sonner';

export interface SupabaseFileDropzoneProps {
  bucket: StorageBucketName;
  folder?: string;
  value: string;
  onChange: (url: string) => void;
  acceptMode?: 'image' | 'pdf' | 'media';
  previewShape?: 'circle' | 'square' | 'banner' | 'document';
  label?: string;
  hint?: string;
  allowExternalUrl?: boolean;
  /** Optional hook allowing parent modals (e.g. avatar crop studio) to transform the chosen File before upload */
  onFilePickedOverride?: (file: File, completeUpload: (processedFile: File) => Promise<void>) => void;
  /** Optional callback invoked when an already-persisted file URL is cleared or replaced (deferred deletion) */
  onPendingDelete?: (url: string) => void;
}

export function SupabaseFileDropzone({
  bucket,
  folder,
  value,
  onChange,
  acceptMode = 'image',
  previewShape = 'square',
  label,
  hint,
  allowExternalUrl = true,
  onFilePickedOverride,
  onPendingDelete,
}: SupabaseFileDropzoneProps) {
  const [supabase] = useState(() => createClient());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sessionUploadsRef = useRef<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [useExternalUrl, setUseExternalUrl] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const bucketConfig = BUCKET_CONFIG[bucket];

  const performUpload = async (fileToUpload: File) => {
    setIsUploading(true);
    setUploadProgress(0);
    try {
      if (bucket === 'learning-resources') {
        const result = await uploadFileToDrive({
          bucket: 'learning-resources',
          file: fileToUpload,
          onProgress: setUploadProgress,
        });

        sessionUploadsRef.current.add(result.previewUrl);

        if (value && value !== result.previewUrl) {
          if (sessionUploadsRef.current.has(value)) {
            sessionUploadsRef.current.delete(value);
            deleteDriveFileByUrlOrId(value);
            removeFileByPublicUrl(supabase, bucket, value);
          } else {
            onPendingDelete?.(value);
          }
        }

        setUploadedFileName(fileToUpload.name);
        onChange(result.previewUrl);
        toast.success('PDF uploaded to campus Shared Drive!');
      } else {
        const { publicUrl } = await uploadFileToBucket({
          supabase,
          bucket,
          file: fileToUpload,
          folder,
        });

        sessionUploadsRef.current.add(publicUrl);

        // Best-effort cleanup only for unsaved uploads from this session; defer persisted files until parent commits
        if (value && value !== publicUrl) {
          if (sessionUploadsRef.current.has(value)) {
            sessionUploadsRef.current.delete(value);
            removeFileByPublicUrl(supabase, bucket, value);
          } else {
            onPendingDelete?.(value);
          }
        }

        setUploadedFileName(fileToUpload.name);
        onChange(publicUrl);
        toast.success('File uploaded to campus storage!');
      }
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Upload failed.'));
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleSelectedFile = async (file: File) => {
    const errMsg = validateFileForBucket(file, bucket);
    if (errMsg) {
      toast.error(errMsg);
      return;
    }

    if (onFilePickedOverride) {
      onFilePickedOverride(file, performUpload);
      return;
    }

    await performUpload(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleSelectedFile(file);
    }
  };

  const handleClear = () => {
    if (value) {
      if (sessionUploadsRef.current.has(value)) {
        sessionUploadsRef.current.delete(value);
        if (bucket === 'learning-resources') {
          deleteDriveFileByUrlOrId(value);
        }
        removeFileByPublicUrl(supabase, bucket, value);
      } else {
        // Do not delete pre-existing persisted files immediately; parent form may still cancel.
        onPendingDelete?.(value);
      }
    }
    setUploadedFileName(null);
    onChange('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const safePreviewUrl = safeExternalUrl(value);
  const displayName =
    uploadedFileName ||
    (value ? decodeURIComponent(value.split('/').pop()?.split('?')[0] || 'Uploaded file') : '');

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        {label ? (
          <span className="text-xs font-semibold text-on-surface">{label}</span>
        ) : (
          <span />
        )}
        {allowExternalUrl && (
          <button
            type="button"
            onClick={() => setUseExternalUrl((prev) => !prev)}
            className="text-[11px] font-mono text-primary hover:underline flex items-center gap-1"
          >
            <Link2 className="w-3 h-3" />
            <span>{useExternalUrl ? 'Upload File Instead' : 'Or use external URL'}</span>
          </button>
        )}
      </div>

      {useExternalUrl ? (
        <div className="flex items-center gap-2">
          <Input
            value={value}
            onChange={(e) => {
              setUploadedFileName(null);
              onChange(e.target.value);
            }}
            placeholder={
              acceptMode === 'pdf'
                ? 'https://.../document.pdf'
                : 'https://.../image.png'
            }
            className="rounded-xl border-outline-variant text-xs flex-1"
          />
          {value && (
            <button
              type="button"
              onClick={handleClear}
              className="p-2 rounded-xl border border-outline-variant/60 text-on-surface-variant hover:text-rose-600 transition-colors"
              title="Clear URL"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : value ? (
        /* Active Uploaded File / Preview Card */
        <div className="p-3 rounded-2xl bg-surface-container/40 border border-outline-variant/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {acceptMode === 'pdf' || previewShape === 'document' ? (
              <div className="w-11 h-11 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/20">
                <FileText className="w-5 h-5" />
              </div>
            ) : (
              <div
                className={cn(
                  'relative bg-surface-container border border-outline-variant/60 overflow-hidden shrink-0 flex items-center justify-center',
                  previewShape === 'circle'
                    ? 'w-12 h-12 rounded-full'
                    : previewShape === 'banner'
                      ? 'w-20 h-12 rounded-xl'
                      : 'w-12 h-12 rounded-xl'
                )}
              >
                {safePreviewUrl ? (
                  <CampusImage
                    src={safePreviewUrl}
                    alt="Uploaded preview"
                    fill
                    sizes="80px"
                    unoptimized
                    loaderVariant="subtle"
                    className="object-cover"
                    fallbackElement={<ImageIcon className="w-5 h-5 text-on-surface-variant" />}
                  />
                ) : (
                  <ImageIcon className="w-5 h-5 text-on-surface-variant" />
                )}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-xs font-semibold text-on-surface truncate">
                  {displayName}
                </span>
              </div>
              {safePreviewUrl && (
                <a
                  href={safePreviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] font-mono text-primary hover:underline inline-flex items-center gap-1 mt-0.5"
                >
                  <span>Open file preview</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest hover:bg-surface-container text-[11px] font-medium text-on-surface flex items-center gap-1 transition-colors"
              title="Replace file"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Replace</span>
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={handleClear}
              className="p-1.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest hover:bg-rose-50 dark:hover:bg-rose-950/40 text-on-surface-variant hover:text-rose-600 transition-colors"
              title="Remove file"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        /* Drag & Drop Target */
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDrop={handleDrop}
          onClick={() => !isUploading && fileInputRef.current?.click()}
          className={cn(
            'p-4 rounded-2xl border-2 border-dashed transition-all cursor-pointer flex items-center gap-3.5',
            isDragging
              ? 'border-primary bg-primary/5 scale-[1.01]'
              : 'border-outline-variant/70 bg-surface-container-lowest hover:border-primary/50 hover:bg-surface-container/30',
            isUploading && 'pointer-events-none opacity-75'
          )}
        >
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            {isUploading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : acceptMode === 'pdf' ? (
              <FileText className="w-5 h-5" />
            ) : acceptMode === 'image' ? (
              <ImageIcon className="w-5 h-5" />
            ) : (
              <UploadCloud className="w-5 h-5" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-on-surface">
              {isUploading
                ? bucket === 'learning-resources'
                  ? `Uploading to Shared Drive (${uploadProgress}%)...`
                  : 'Uploading to campus storage...'
                : 'Drag & drop file here, or click to browse'}
            </p>
            <p className="text-[11px] text-on-surface-variant mt-0.5 truncate">
              {hint || `${bucketConfig.friendlyTypes} • Max ${bucketConfig.maxSizeLabel}`}
            </p>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={bucketConfig.acceptAttr}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleSelectedFile(file);
        }}
        className="hidden"
      />
    </div>
  );
}
