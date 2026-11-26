# Google Shared Drive Hybrid Storage & Functional Media Hub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate the Supabase `"Bucket not found"` error, route heavy uploads (`campus-media`, `learning-resources`) directly from the browser to the `.edu` Google Shared Drive via Service Account resumable uploads, compress small Supabase UI images to WebP, and make `MediaHubView` fully database-backed and functional.

**Architecture:** Next.js App Router API routes authenticate users via `@supabase/ssr`, sign Google Service Account RS256 JWTs using Node's built-in `crypto` (zero external Google SDK dependencies), and initiate CORS-enabled resumable upload sessions (`supportsAllDrives=true`) so browsers `PUT` files up to 50 MB straight to `googleapis.com`. Small UI assets (`avatars`, `club-logos`, `notice-posters`) compress to WebP in-browser and upload to Supabase Storage, while `public.campus_media`, `public.media_season_config`, and `increment_campus_media_views` provide real-time Supabase persistence.

**Tech Stack:** Next.js 14 App Router, TypeScript, Supabase (`@supabase/ssr`, PostgreSQL, Storage, Realtime), Zod v4, Tailwind CSS, shadcn/ui, `sonner`, `lucide-react`, Node.js `crypto` + Google Drive REST API v3.

## Global Constraints
- Follow `AGENTS.md` and `GEMINI.md`: reuse `toast` (`sonner`), `ConfirmDeleteDialog` (`@/components/modals/ConfirmDeleteDialog`), `logClientAction` (`@/lib/auditLogger`), and Zod schemas (`@/lib/validations`).
- Supabase RLS & Migrations: 1:1 git-to-live parity in `supabase/migrations/`, reference `public.profiles(id)` (never `auth.users`), wrap `auth.uid()` as `(SELECT auth.uid())`, include `public.is_developer()`, and set `SET search_path = public` + `REVOKE EXECUTE ... FROM PUBLIC, anon` on `SECURITY DEFINER` functions.
- Windows Build Commands: Always run `pnpm run lint`, `npx tsc --noEmit`, and `pnpm run build` with `BypassSandbox: true`.
- Never commit secrets from `.env.local`; document only variable names in `.env.example`.

---

### Task 1: Fix Live Supabase Buckets & Apply Schema Migration

**Files:**
- Inspect/Apply: `supabase/migrations/20261126133500_create_role_permissions.sql`
- Inspect/Apply: `supabase/migrations/20261126141500_create_storage_buckets_and_campus_media.sql`
- Create: `supabase/migrations/20261126150000_media_hub_drive_and_season.sql`
- Modify: `src/types/database.types.ts`

**Interfaces:**
- Produces SQL tables/columns:
  - `storage.buckets`: `'avatars'`, `'club-logos'`, `'learning-resources'`, `'notice-posters'`, `'campus-media'`
  - `public.campus_media`: existing columns + `storage_provider ('supabase' | 'google_drive')`, `drive_file_id (text | null)`, `mime_type (text | null)`, `file_size_bytes (bigint | null)`
  - `public.media_season_config`: `id (boolean pk)`, `is_open (boolean)`, `active_event_name (text)`, `season_tagline (text)`, `closing_date (date | null)`, `max_files_per_drop (integer)`, `updated_by (uuid | null)`, `updated_at (timestamptz)`
  - RPC: `public.increment_campus_media_views(p_media_id uuid) returns integer`
- Produces TS types in `src/types/database.types.ts`: `MediaSeasonConfigRow`, `MediaSeasonConfigInsert`, `MediaSeasonConfigUpdate`, updated `CampusMediaRow` & `Functions.increment_campus_media_views`.

- [ ] **Step 1: Apply the two pending local migrations via Supabase MCP (`apply_migration` or `execute_sql`)**

Verify `20261126133500_create_role_permissions` and `20261126141500_create_storage_buckets_and_campus_media` run cleanly against live project `eroqyalkhyhzcflvdusb` (and appear in `supabase_migrations.schema_migrations` if using `apply_migration`).

- [ ] **Step 2: Write `supabase/migrations/20261126150000_media_hub_drive_and_season.sql`**

```sql
-- Migration: Add Google Shared Drive metadata to campus_media, global media_season_config, and view counter RPC
-- Timestamp: 2026-11-26 15:00:00

-- 1. Extend public.campus_media for Google Shared Drive tracking
ALTER TABLE public.campus_media
  ADD COLUMN IF NOT EXISTS storage_provider TEXT NOT NULL DEFAULT 'supabase'
    CHECK (storage_provider IN ('supabase', 'google_drive')),
  ADD COLUMN IF NOT EXISTS drive_file_id TEXT,
  ADD COLUMN IF NOT EXISTS mime_type TEXT,
  ADD COLUMN IF NOT EXISTS file_size_bytes BIGINT;

CREATE INDEX IF NOT EXISTS idx_campus_media_drive_file_id
  ON public.campus_media(drive_file_id)
  WHERE drive_file_id IS NOT NULL;

-- 2. Global single-row Media Season Configuration
CREATE TABLE IF NOT EXISTS public.media_season_config (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id = true),
  is_open BOOLEAN NOT NULL DEFAULT true,
  active_event_name TEXT NOT NULL DEFAULT 'Annual Cultural & Tech Gala 2026',
  season_tagline TEXT NOT NULL DEFAULT 'Drop your high-res photos and video moments to be featured in the official campus highlight reel!',
  closing_date DATE DEFAULT '2026-11-30',
  max_files_per_drop INTEGER NOT NULL DEFAULT 10 CHECK (max_files_per_drop BETWEEN 1 AND 50),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_media_season_config_updated_by
  ON public.media_season_config(updated_by);

INSERT INTO public.media_season_config (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.media_season_config ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'media_season_config' AND policyname = 'Public read media_season_config'
  ) THEN
    CREATE POLICY "Public read media_season_config"
      ON public.media_season_config
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'media_season_config' AND policyname = 'Authorities can update media_season_config'
  ) THEN
    CREATE POLICY "Authorities can update media_season_config"
      ON public.media_season_config
      FOR UPDATE
      USING (
        public.is_developer()
        OR EXISTS (
          SELECT 1
          FROM public.profiles p
          LEFT JOIN public.role_permissions rp
            ON rp.role_key = p.system_role::TEXT
          WHERE p.id = (SELECT auth.uid())
            AND (
              p.system_role = 'faculty'
              OR COALESCE((rp.permissions->>'action.media.season_toggle')::BOOLEAN, false) = true
            )
        )
      )
      WITH CHECK (
        public.is_developer()
        OR EXISTS (
          SELECT 1
          FROM public.profiles p
          LEFT JOIN public.role_permissions rp
            ON rp.role_key = p.system_role::TEXT
          WHERE p.id = (SELECT auth.uid())
            AND (
              p.system_role = 'faculty'
              OR COALESCE((rp.permissions->>'action.media.season_toggle')::BOOLEAN, false) = true
            )
        )
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'media_season_config'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.media_season_config;
  END IF;
END $$;

-- 3. Authenticated View Counter RPC
CREATE OR REPLACE FUNCTION public.increment_campus_media_views(p_media_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_views INTEGER;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  UPDATE public.campus_media
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = p_media_id
  RETURNING views_count INTO v_views;

  RETURN COALESCE(v_views, 0);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_campus_media_views(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_campus_media_views(UUID) TO authenticated;
```

- [ ] **Step 3: Apply `20261126150000_media_hub_drive_and_season.sql` to live Supabase & verify tables + buckets**

Run SQL verification via Supabase MCP:
`SELECT id FROM storage.buckets ORDER BY id;` -> expects 5 buckets (`avatars`, `campus-media`, `club-logos`, `learning-resources`, `notice-posters`).
`SELECT to_regclass('public.campus_media'), to_regclass('public.media_season_config'), to_regclass('public.role_permissions');` -> all non-null.

- [ ] **Step 4: Sync `src/types/database.types.ts`**

Add `drive_file_id`, `file_size_bytes`, `mime_type`, `storage_provider` to `campus_media` Row/Insert/Update; add `media_season_config` table definition & `MediaSeasonConfigRow`/`MediaSeasonConfigInsert`/`MediaSeasonConfigUpdate` aliases; add `increment_campus_media_views` under `Functions`.

- [ ] **Step 5: Commit Task 1**

```bash
git add supabase/migrations/20261126150000_media_hub_drive_and_season.sql src/types/database.types.ts
git commit -m "feat(db): provision storage buckets, media_season_config, and Drive metadata schema"
```

---

### Task 2: Google Shared Drive Server Engine & Validation Schemas

**Files:**
- Create: `src/lib/googleDrive.ts`
- Create: `.env.example`
- Modify: `src/lib/validations.ts`

**Interfaces:**
- Produces in `src/lib/validations.ts`:
  - `driveUploadSessionSchema` (`fileName`, `mimeType`, `fileSize`, `bucket: 'campus-media' | 'learning-resources'`)
  - `driveFinalizeSchema` (`fileId`, `bucket: 'campus-media' | 'learning-resources'`)
  - `mediaSeasonUpdateSchema` (`is_open`, `active_event_name`, `season_tagline`, `closing_date`)
- Produces in `src/lib/googleDrive.ts`:
  - `isDriveConfigured(): boolean`
  - `initiateDriveResumableUpload(params: { fileName: string; mimeType: string; fileSize: number; bucket: 'campus-media' | 'learning-resources'; origin: string | null; uploadedBy: string }): Promise<{ uploadUrl: string }>`
  - `finalizeDriveUpload(params: { fileId: string }): Promise<{ fileId: string; name: string; mimeType: string; sizeBytes: number; viewUrl: string; previewUrl: string; thumbnailUrl: string }>`
  - `getDriveFileMetadata(fileId: string): Promise<{ id: string; name: string; mimeType: string; appProperties?: Record<string, string> } | null>`
  - `deleteDriveFile(fileId: string): Promise<void>`
  - `getDriveUrls(fileId: string): { viewUrl: string; previewUrl: string; thumbnailUrl: string }`

- [ ] **Step 1: Add Zod schemas to `src/lib/validations.ts`**

Append:
```ts
export const driveBucketEnum = z.enum(['campus-media', 'learning-resources'])

export const driveUploadSessionSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, 'File name is required.')
    .max(200, 'File name is too long.'),
  mimeType: z
    .string()
    .trim()
    .min(3, 'MIME type is required.')
    .max(120, 'Invalid MIME type.'),
  fileSize: z
    .number()
    .int('File size must be a whole byte count.')
    .positive('File cannot be empty.'),
  bucket: driveBucketEnum,
})

export const driveFinalizeSchema = z.object({
  fileId: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{10,120}$/, 'Invalid Google Drive file ID.'),
  bucket: driveBucketEnum,
})

export const mediaSeasonUpdateSchema = z.object({
  is_open: z.boolean(),
  active_event_name: z
    .string()
    .trim()
    .min(3, 'Event name must be at least 3 characters.')
    .max(150, 'Event name is too long.'),
  season_tagline: z
    .string()
    .trim()
    .min(5, 'Tagline must be at least 5 characters.')
    .max(300, 'Tagline is too long.'),
  closing_date: z.string().trim().optional().nullable(),
})
```

- [ ] **Step 2: Write `src/lib/googleDrive.ts`**

Implement RS256 Service Account JWT signing via Node `crypto` (`createSign('RSA-SHA256')`), cached token exchange at `https://oauth2.googleapis.com/token`, subfolder resolution (`campus-media` / `learning-resources` inside `GOOGLE_DRIVE_SHARED_FOLDER_ID` with `supportsAllDrives=true&includeItemsFromAllDrives=true`), resumable session creation forwarding `Origin` + setting `appProperties: { uploadedBy, bucket }`, `finalizeDriveUpload` (fetches metadata + creates `type: 'anyone', role: 'reader'` permission), `getDriveFileMetadata`, and `deleteDriveFile`.

- [ ] **Step 3: Create `.env.example`**

Document all required Supabase, Firebase, and Google Shared Drive keys (`GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_DRIVE_SHARED_FOLDER_ID`) with placeholder values only (no real secrets).

- [ ] **Step 4: Commit Task 2**

```bash
git add src/lib/googleDrive.ts src/lib/validations.ts .env.example
git commit -m "feat(drive): add zero-dependency Google Shared Drive JWT client and Zod schemas"
```

---

### Task 3: Authenticated Drive Upload & Cleanup API Routes

**Files:**
- Create: `src/app/api/drive/upload-session/route.ts`
- Create: `src/app/api/drive/finalize/route.ts`
- Create: `src/app/api/drive/file/[fileId]/route.ts`

**Interfaces:**
- Consumes: `createClient` (`@/lib/supabase/server`), `BUCKET_CONFIG` (`@/lib/storage`), `driveUploadSessionSchema`, `driveFinalizeSchema` (`@/lib/validations`), `initiateDriveResumableUpload`, `finalizeDriveUpload`, `getDriveFileMetadata`, `deleteDriveFile` (`@/lib/googleDrive`).
- Produces HTTP endpoints:
  - `POST /api/drive/upload-session` -> `{ uploadUrl: string }`
  - `POST /api/drive/finalize` -> `{ fileId, name, mimeType, sizeBytes, viewUrl, previewUrl, thumbnailUrl }`
  - `DELETE /api/drive/file/[fileId]` -> `{ deleted: true, fileId }`

- [ ] **Step 1: Create `src/app/api/drive/upload-session/route.ts`**

Authenticate with `supabase.auth.getUser()`, parse JSON with `driveUploadSessionSchema`, enforce `BUCKET_CONFIG[bucket].maxSizeBytes` and allowed MIME types (allowing `.pdf` fallback for `application/octet-stream` only if filename ends in `.pdf` for `learning-resources`), forward `request.headers.get('origin')`, call `initiateDriveResumableUpload`, and return `NextResponse.json({ uploadUrl })`. Return `503` with clear message if Drive env vars are not configured.

- [ ] **Step 2: Create `src/app/api/drive/finalize/route.ts`**

Authenticate with `supabase.auth.getUser()`, parse JSON with `driveFinalizeSchema`, verify via `getDriveFileMetadata(fileId)` that `appProperties.uploadedBy === user.id` (or user is `developer`/`faculty`), call `finalizeDriveUpload({ fileId })`, and return the canonical URLs + metadata.

- [ ] **Step 3: Create `src/app/api/drive/file/[fileId]/route.ts`**

Authenticate with `supabase.auth.getUser()`, validate `fileId` format (`/^[a-zA-Z0-9_-]{10,120}$/`), check authorization:
1. Fetch caller `system_role` from `public.profiles`. If `'developer'` or `'faculty'`, allow.
2. Otherwise check `getDriveFileMetadata(fileId)` -> if `appProperties?.uploadedBy === user.id`, allow.
3. Otherwise check DB (`campus_media` where `drive_file_id = fileId` and `uploaded_by = user.id`, or `learning_resources` where `created_by = user.id` and `url` ilike `%${fileId}%`). If none match, return `403`.
Call `deleteDriveFile(fileId)` and return `NextResponse.json({ deleted: true, fileId })`.

- [ ] **Step 4: Type-check routes (`npx tsc --noEmit` with `BypassSandbox: true`)**

Expected: 0 TypeScript errors.

- [ ] **Step 5: Commit Task 3**

```bash
git add src/app/api/drive/
git commit -m "feat(api): add authenticated Google Shared Drive upload-session, finalize, and delete routes"
```

---

### Task 4: Client-Side WebP Compression & Browser Resumable Drive Uploader

**Files:**
- Modify: `src/lib/storage.ts`

**Interfaces:**
- Consumes: `/api/drive/upload-session`, `/api/drive/finalize`, `/api/drive/file/[fileId]`.
- Produces in `src/lib/storage.ts`:
  - `compressImageToWebP(file: File, maxDimension?: number, quality?: number): Promise<File>`
  - `uploadFileToBucket(...)` (automatically compresses eligible images for `'avatars'`, `'club-logos'`, `'notice-posters'` before Supabase upload)
  - `extractDriveFileId(urlOrId: string | null | undefined): string | null`
  - `getDriveImageUrl(fileId: string, width?: number): string`
  - `getDrivePreviewUrl(fileId: string): string`
  - `uploadFileToDrive(params: { bucket: 'campus-media' | 'learning-resources'; file: File; onProgress?: (percent: number) => void }): Promise<DriveUploadResult>`
  - `deleteDriveFileByUrlOrId(urlOrId: string | null | undefined): Promise<void>`

- [ ] **Step 1: Add WebP compression & Drive XHR resumable upload helpers to `src/lib/storage.ts`**

- Implement `compressImageToWebP` using `HTMLImageElement` + `document.createElement('canvas')` + `canvas.toBlob(..., 'image/webp', quality)` — skipping `image/svg+xml`, `image/gif`, non-images, or files `< 120 KB`, and returning the original file if compressed size >= original size.
- Hook `compressImageToWebP` inside `uploadFileToBucket` (`maxDimension = 512` for `avatars`/`club-logos`, `1600` for `notice-posters`).
- Implement `uploadFileToDrive` calling `/api/drive/upload-session`, uploading via `XMLHttpRequest` `PUT` with `xhr.upload.onprogress` emitting `0..95%`, parsing `{ id }` from Drive JSON response, calling `/api/drive/finalize`, emitting `100%`, and returning `{ fileId, viewUrl, previewUrl, thumbnailUrl, mimeType, sizeBytes }`.
- Implement `extractDriveFileId`, `getDriveImageUrl`, `getDrivePreviewUrl`, and best-effort `deleteDriveFileByUrlOrId`.

- [ ] **Step 2: Verify `npx tsc --noEmit` (`BypassSandbox: true`)**

Expected: 0 TypeScript errors.

- [ ] **Step 3: Commit Task 4**

```bash
git add src/lib/storage.ts
git commit -m "feat(storage): add browser WebP compression and XHR resumable Google Drive uploader"
```

---

### Task 5: Hybrid Routing in `SupabaseFileDropzone` & Inline Drive Preview in `ResourcesView`

**Files:**
- Modify: `src/components/ui/supabase-file-dropzone.tsx`
- Modify: `src/components/views/ResourcesView.tsx`

**Interfaces:**
- Consumes from `src/lib/storage.ts`: `uploadFileToDrive`, `deleteDriveFileByUrlOrId`, `extractDriveFileId`, `getDrivePreviewUrl`.
- Behavior:
  - `SupabaseFileDropzone` with `bucket="learning-resources"` uploads PDFs to `.edu` Shared Drive with progress %, sets `value` to `previewUrl`, and calls `deleteDriveFileByUrlOrId` on clear/replace.
  - `ResourcesView` detects Drive URLs (`extractDriveFileId(item.url)`) and opens an inline `/preview` `<iframe>` modal (matching the existing YouTube modal) alongside external link open.

- [ ] **Step 1: Update `src/components/ui/supabase-file-dropzone.tsx`**

- Track `uploadProgress` (`number`) state during Drive uploads.
- Inside `performUpload`, if `bucket === 'learning-resources'`:
  - Call `uploadFileToDrive({ bucket: 'learning-resources', file: fileToUpload, onProgress: setUploadProgress })`.
  - Best-effort cleanup of previous `value` via `deleteDriveFileByUrlOrId(value)` if different.
  - Call `onChange(result.previewUrl)` and `toast.success('PDF uploaded to campus Shared Drive!')`.
- Inside `handleClear`, call `deleteDriveFileByUrlOrId(value)` when `bucket === 'learning-resources'`, else `removeFileByPublicUrl`.

- [ ] **Step 2: Update `src/components/views/ResourcesView.tsx`**

- Add `activePdfPreview: { id: string; title: string; previewUrl: string } | null` state.
- When `item.resource_type === 'pdf' || item.resource_type === 'drive'` and `extractDriveFileId(item.url)` returns an ID (or URL ends in `/preview`), show a `"Preview"` button alongside the external link icon that opens an inline Dialog with `<iframe src={activePdfPreview.previewUrl} className="w-full h-[72vh] rounded-xl border-0" allow="autoplay" />`.

- [ ] **Step 3: Verify `npx tsc --noEmit` (`BypassSandbox: true`)**

Expected: 0 TypeScript errors.

- [ ] **Step 4: Commit Task 5**

```bash
git add src/components/ui/supabase-file-dropzone.tsx src/components/views/ResourcesView.tsx
git commit -m "feat(resources): route PDF dropboxes to Shared Drive and add inline Drive PDF preview"
```

---

### Task 6: Make `MediaHubView` Fully Functional (Shared Drive, DB Season Config, Delete & View Count)

**Files:**
- Modify: `src/components/views/MediaHubView.tsx`
- Modify: `src/lib/mockMediaData.ts`

**Interfaces:**
- Consumes:
  - `uploadFileToDrive`, `deleteDriveFileByUrlOrId`, `removeFileByPublicUrl`, `extractDriveFileId`, `getDriveImageUrl`, `getDrivePreviewUrl`, `validateFileForBucket` (`@/lib/storage`)
  - `ConfirmDeleteDialog` (`@/components/modals/ConfirmDeleteDialog`)
  - `logClientAction` (`@/lib/auditLogger`)
  - `mediaSeasonUpdateSchema` (`@/lib/validations`)
  - Supabase tables/RPC: `public.campus_media`, `public.media_season_config`, `increment_campus_media_views`.

- [ ] **Step 1: Clean up `src/lib/mockMediaData.ts`**

Keep `MediaItem`, `MediaCategory`, `MediaType`, `MediaSeasonConfig`, `DEFAULT_SEASON_CONFIG`, and `INITIAL_MOCK_MEDIA` (used only as read-only fallback if `campus_media` query errors), and extend `MediaItem` with `storageProvider?: 'supabase' | 'google_drive'` and `uploadedById?: string | null`. Remove dead `localStorage` persistence helpers (`saveMockUploadedMedia`, `getSeasonConfig`, `updateSeasonConfig`).

- [ ] **Step 2: Upgrade `src/components/views/MediaHubView.tsx`**

Implement:
1. **Real Shared Drive Upload (`handleUploadSubmit`):**
   - Upload each file via `uploadFileToDrive({ bucket: 'campus-media', file: entry.file, onProgress })`, computing overall percentage across all selected files.
   - Insert rows into `public.campus_media` with `storage_provider: 'google_drive'`, `drive_file_id: result.fileId`, `storage_path: result.fileId`, `file_url: entry.mediaType === 'image' ? result.thumbnailUrl : result.previewUrl`, `mime_type: result.mimeType`, `file_size_bytes: result.sizeBytes`, `uploaded_by: user.id`.
   - If the DB insert fails, clean up the newly uploaded Drive files via `deleteDriveFileByUrlOrId` and display `toast.error(...)` (no silent `localStorage` fallback).
   - Update header badge from `"Supabase Storage"` to `"Google Shared Drive"` and dropzone size hint to `"up to 50MB each"`.
2. **Drive Image & Video Playback:**
   - Card thumbnails: for Drive items, render `<img src={getDriveImageUrl(item.driveFileId, 800)} ... />` with `Play` badge overlay for videos.
   - Lightbox:
     - If `item.mediaType === 'video'` and `driveFileId` exists (or `isDrivePreviewUrl`), render `<iframe src={getDrivePreviewUrl(driveFileId)} allow="autoplay; fullscreen" allowFullScreen className="w-full h-[65vh] max-w-4xl rounded-lg border-0 bg-black" />`.
     - Else if direct video stream URL (`.mp4`/`.webm`/`.mov`), render `<video src={...} controls autoPlay playsInline />`.
     - For images, render `getDriveImageUrl(driveFileId, 1600)` when Drive-backed, else `item.fullResUrl`.
   - Accurate card storage pill (`Drive` when `storageProvider === 'google_drive'`, `Cloud` otherwise).
3. **DB-Backed Season Config & Admin Editor:**
   - Load `public.media_season_config` (`id = true`) on mount and subscribe via `supabase.channel('realtime:media_season_config')`.
   - Allow `canManageSeason` users (`isDeveloper || hasPermission('action.media.season_toggle') || user?.system_role === 'faculty'`) to toggle `is_open` and optionally edit `active_event_name` / `season_tagline` inline, validating with `mediaSeasonUpdateSchema` and saving to `public.media_season_config` + logging `media.season_update` via `logClientAction`.
4. **View Count Persistence & Delete with `ConfirmDeleteDialog`:**
   - When opening a live item in the lightbox (UUID `id`), call `supabase.rpc('increment_campus_media_views', { p_media_id: item.id })` once per session view and update local state immutably.
   - Show Delete button on cards/lightbox when `isDeveloper || user?.system_role === 'faculty' || item.uploadedById === user?.id`.
   - Open shared `ConfirmDeleteDialog` (`isOpen`, `onClose`, `onConfirm`, `isLoading`) -> delete remote file (`deleteDriveFileByUrlOrId` for `'google_drive'` or `removeFileByPublicUrl` for `'supabase'`) -> delete `public.campus_media` row -> log `media.delete` via `logClientAction` -> close lightbox & refresh immutably.

- [ ] **Step 3: Verify `npx tsc --noEmit` (`BypassSandbox: true`)**

Expected: 0 TypeScript errors.

- [ ] **Step 4: Commit Task 6**

```bash
git add src/lib/mockMediaData.ts src/components/views/MediaHubView.tsx
git commit -m "feat(media-hub): integrate Shared Drive uploads, iframe playback, DB season config, and deletion"
```

---

### Task 7: Full Verification Pipeline (`lint`, `tsc`, `build`, Live Supabase Parity)

- [ ] **Step 1: Verify live Supabase parity**

Run SQL via Supabase MCP confirming:
- `storage.buckets` has all 5 buckets (`avatars`, `club-logos`, `learning-resources`, `notice-posters`, `campus-media`).
- `public.campus_media`, `public.media_season_config`, and `public.role_permissions` exist with RLS enabled.

- [ ] **Step 2: Run full Next.js verification pipeline (`BypassSandbox: true`)**

Run:
1. `pnpm run lint`
2. `npx tsc --noEmit`
3. `pnpm run build`
Expected: All 3 commands exit with code `0` and zero errors.
