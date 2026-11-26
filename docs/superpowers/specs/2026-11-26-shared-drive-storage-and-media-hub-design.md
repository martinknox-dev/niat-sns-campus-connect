# Design Specification: Google Shared Drive Hybrid Storage, Supabase Bucket Fix & Functional Media Hub

**Date:** 2026-11-26  
**Status:** Approved Design — Ready for Spec Review  
**Scope:** Hybrid object storage (`.edu` Google Shared Drive for heavy media/PDFs + Supabase Storage for compressed UI images), live Supabase schema/bucket parity fix, and full end-to-end functionality for Campus Media Hub.

---

## 1. Problem Statement & Root Cause

1. **Supabase `"Bucket not found"` Error:**
   - Migrations `20261126133500_create_role_permissions.sql` and `20261126141500_create_storage_buckets_and_campus_media.sql` exist in `supabase/migrations/` but were never executed on the live Supabase database (`schema_migrations` stops at `20261120142000`).
   - As a result, `storage.buckets` is empty and `public.campus_media` / `public.role_permissions` do not exist on live Supabase.
2. **Storage Quota & Egress Constraints:**
   - Supabase Free Tier provides 1 GB storage and 5 GB monthly egress, which 25 MB PDFs (`learning-resources`) and 50 MB event photos/videos (`campus-media`) quickly exhaust.
3. **Media Hub Functional Gaps (`src/components/views/MediaHubView.tsx`):**
   - Season open/closed state is persisted only in browser `localStorage` (`mockMediaData.ts`).
   - Upload failures silently fall back to `localStorage`; there is no delete action for uploaded items, view counts are not persisted, and Google Drive video/image URLs need dedicated rendering (`<iframe>` `/preview` for Drive videos/PDFs, Drive thumbnail URLs for images).

---

## 2. Target Architecture (Hybrid Storage Split)

| Bucket / Domain | Storage Provider | Max Size & Compression | Rendering |
| :--- | :--- | :--- | :--- |
| `avatars` | **Supabase Storage** | 5 MB; client-side WebP compression (max 512px via cropper / canvas) | Direct Supabase Public CDN URL |
| `club-logos` | **Supabase Storage** | 5 MB; client-side WebP compression (skip `image/svg+xml`) | Direct Supabase Public CDN URL |
| `notice-posters` | **Supabase Storage** | 10 MB; client-side WebP compression (max 1600px) | Direct Supabase Public CDN URL |
| `learning-resources` (PDFs) | **`.edu` Google Shared Drive** | 25 MB (`application/pdf`); direct browser resumable upload | Drive `/preview` iframe modal or external Drive link |
| `campus-media` (Photos & Videos) | **`.edu` Google Shared Drive** | 50 MB (images & `mp4`/`webm`/`mov`); direct browser resumable upload | Images: `drive.google.com/thumbnail?id=<id>&sz=w1200`; Videos: Drive `/preview` iframe (`https://drive.google.com/file/d/<id>/preview`) |

---

## 3. Database & Live Supabase Parity (`supabase/migrations/`)

### 3.1 Apply Pending Migrations to Live Database
Execute the two existing unapplied migrations on live Supabase (`eroqyalkhyhzcflvdusb`) and record them cleanly:
1. `20261126133500_create_role_permissions.sql`
2. `20261126141500_create_storage_buckets_and_campus_media.sql`

### 3.2 New Migration (`<timestamp>_media_hub_drive_and_season.sql`)
1. **Alter `public.campus_media`:**
   - Add `storage_provider TEXT NOT NULL DEFAULT 'supabase' CHECK (storage_provider IN ('supabase', 'google_drive'))`
   - Add `drive_file_id TEXT`
   - Add `mime_type TEXT`
   - Add `file_size_bytes BIGINT`
   - Add index `idx_campus_media_drive_file_id` on `drive_file_id` (where `drive_file_id IS NOT NULL`).
2. **Create `public.media_season_config` (single-row global config replacing `localStorage`):**
   - Columns: `id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id = true)`, `is_open BOOLEAN NOT NULL DEFAULT true`, `active_event_name TEXT NOT NULL`, `season_tagline TEXT NOT NULL`, `closing_date DATE`, `max_files_per_drop INTEGER NOT NULL DEFAULT 10`, `updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
   - Seed initial single row (`id = true`).
   - Enable RLS:
     - `SELECT`: `USING (true)` (all campus users can see whether Media Drop is open).
     - `UPDATE` / `INSERT`: allowed for `public.is_developer()`, `faculty`, or users whose role has `action.media.season_toggle` enabled in `public.role_permissions`.
   - Add `public.media_season_config` to `supabase_realtime` publication.
3. **Create `public.increment_campus_media_views(p_media_id UUID)` RPC:**
   - `SECURITY DEFINER`, `SET search_path = public`.
   - Increments `views_count = COALESCE(views_count, 0) + 1` on `public.campus_media` where `id = p_media_id`.
   - `REVOKE EXECUTE FROM PUBLIC, anon;` and `GRANT EXECUTE TO authenticated;`.
4. **Update `src/types/database.types.ts`:**
   - Add `campus_media` new columns, `media_season_config` table types, and `increment_campus_media_views` function signature.

---

## 4. Google Shared Drive Backend (`src/lib/googleDrive.ts` & `/api/drive/*`)

### 4.1 Environment Variables
Documented in `.env.example` and read strictly server-side:
- `GOOGLE_SERVICE_ACCOUNT_EMAIL`: Service Account email (`...@...iam.gserviceaccount.com`)
- `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`: PEM private key (supporting escaped `\n`)
- `GOOGLE_DRIVE_SHARED_FOLDER_ID`: Target Shared Drive root or parent folder ID inside the `.edu` Shared Drive

### 4.2 Zero-Dependency JWT & Drive Client (`src/lib/googleDrive.ts`)
- Uses Node.js built-in `crypto` (`createSign('RSA-SHA256')`) to sign Google OAuth2 Service Account JWTs for scope `https://www.googleapis.com/auth/drive` and exchanges them at `https://oauth2.googleapis.com/token` (module-level in-memory cache with 5-minute safety margin before expiry).
- Validates env vars upfront and throws explicit configuration errors if missing (never leaks keys to client).
- Resolves/creates category subfolders (`campus-media`, `learning-resources`) inside `GOOGLE_DRIVE_SHARED_FOLDER_ID` using `supportsAllDrives=true&includeItemsFromAllDrives=true` (or falls back directly to `GOOGLE_DRIVE_SHARED_FOLDER_ID`).
- Exposes canonical URL helpers:
  - `getDriveImageUrl(fileId)` -> `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`
  - `getDrivePreviewUrl(fileId)` -> `https://drive.google.com/file/d/${fileId}/preview`
  - `getDriveViewUrl(fileId)` -> `https://drive.google.com/file/d/${fileId}/view`

### 4.3 Authenticated Next.js API Routes
All routes authenticate via `createClient()` from `@/lib/supabase/server` (`supabase.auth.getUser()`) and reject unauthenticated requests with `401`.

1. **`POST /api/drive/upload-session`**
   - Validates JSON body with Zod (`fileName`, `mimeType`, `fileSize`, `bucket: 'campus-media' | 'learning-resources'`).
   - Enforces `BUCKET_CONFIG` size & MIME limits (`25 MB` PDF for `learning-resources`, `50 MB` image/video for `campus-media`).
   - Attaches `appProperties: { uploadedBy: user.id, bucket }` to the Drive file metadata so ownership is verifiable even before a DB row is inserted (e.g. dropzone clear/replace).
   - Forwards request `Origin` header when calling `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true` so browser `PUT` requests satisfy CORS.
   - Returns `{ uploadUrl }`.
2. **`POST /api/drive/finalize`**
   - Validates `{ fileId, bucket }` with Zod.
   - Verifies the file exists inside the Shared Drive (`GET .../files/{fileId}?supportsAllDrives=true&fields=id,name,mimeType,size,parents,appProperties`).
   - Ensures `"Anyone with the link"` reader permission (`POST .../files/{fileId}/permissions?supportsAllDrives=true` with `{ role: 'reader', type: 'anyone' }`).
   - Returns `{ fileId, viewUrl, previewUrl, thumbnailUrl }`.
3. **`DELETE /api/drive/file/[fileId]`**
   - Authorization check: verifies requester is `developer`, `faculty`, the Drive uploader (`appProperties.uploadedBy === user.id`), or the owner of a matching `campus_media` (`uploaded_by = user.id` & `drive_file_id = fileId`) or `learning_resources` (`created_by = user.id` & URL contains `fileId`) record; returns `403` otherwise.
   - Deletes the file via `DELETE https://www.googleapis.com/drive/v3/files/{fileId}?supportsAllDrives=true` (treats `404` as already deleted).

---

## 5. Client Storage, WebP Compression & Component Updates

### 5.1 Client-Side Image Compression & Drive XHR Upload (`src/lib/storage.ts`)
- Add `compressImageToWebP(file: File, maxDimension?: number, quality?: number): Promise<File>`:
  - Runs on `avatars`, `club-logos`, and `notice-posters` (skips `image/svg+xml`, `image/gif`, or files already small `< 120 KB`).
  - Scales down proportionally to `maxDimension` (e.g., `512` for avatars/logos, `1600` for posters) and encodes as `image/webp` (only keeping compressed output if smaller than original).
- Add `uploadFileToDrive({ bucket, file, onProgress })`:
  - Validates file against `BUCKET_CONFIG[bucket]`.
  - Calls `POST /api/drive/upload-session` -> uploads file directly to `uploadUrl` via `XMLHttpRequest` `PUT` (reporting `0-95%` byte-level progress via `xhr.upload.onprogress`) -> parses `{ id }` from Google Drive response -> calls `POST /api/drive/finalize` -> returns `{ fileId, viewUrl, previewUrl, thumbnailUrl }`.
- Add `extractDriveFileId(urlOrId)` helper so cleanup & rendering recognize both raw `fileId` and Drive `/file/d/<id>/...` or `thumbnail?id=<id>` URLs.

### 5.2 Dropzone Routing (`src/components/ui/supabase-file-dropzone.tsx`)
- Keep `avatars`, `club-logos`, `notice-posters` uploading to Supabase Storage (with automatic WebP compression).
- Route `bucket === 'learning-resources'` through `uploadFileToDrive` (storing `previewUrl` in `value`, showing real upload progress %, and invoking `DELETE /api/drive/file/${fileId}` on clear/replace).

### 5.3 Resources Preview (`src/components/views/ResourcesView.tsx`)
- For `pdf` (and `drive`) items whose URL is a Google Drive file URL, allow opening an inline `/preview` `<iframe>` modal (matching the existing YouTube inline player modal pattern) in addition to the external link button.

### 5.4 Functional Campus Media Hub (`src/components/views/MediaHubView.tsx`)
1. **Upload Flow:**
   - Replace `uploadFileToBucket(..., bucket: 'campus-media')` with `uploadFileToDrive({ bucket: 'campus-media', file, onProgress })`.
   - Show accurate multi-file + byte-level progress (`0–100%`) and update header badge to `Google Shared Drive`.
   - Insert rows into `public.campus_media` with `storage_provider: 'google_drive'`, `drive_file_id`, `storage_path: fileId`, `file_url` (`thumbnailUrl` for images, `previewUrl` for videos), `mime_type`, `file_size_bytes`.
   - Remove silent `localStorage` write fallback on DB insert errors—surface real errors via `toast.error` and clean up orphaned Drive files if DB insert fails.
2. **Gallery & Playback:**
   - Load live rows from `public.campus_media` via Supabase + Realtime subscription.
   - Use `getDriveImageUrl(driveFileId)` for Drive images and render Drive videos in the lightbox via `<iframe src={getDrivePreviewUrl(driveFileId)} allow="autoplay; fullscreen" />` (retaining direct `<video>` fallback for non-Drive `.mp4`/`.webm`/`.mov` URLs).
   - Card storage pill reflects actual `storage_provider` (`Drive` vs `Cloud`).
   - Persist view count increment via `supabase.rpc('increment_campus_media_views', { p_media_id })` when opening an item in the lightbox.
3. **Global Season Config:**
   - Load and subscribe to `public.media_season_config`.
   - Authorized admins (`isDeveloper || hasPermission('action.media.season_toggle')`) can toggle `is_open` and edit `active_event_name` / `season_tagline`, persisted in Supabase and logged via `logClientAction(..., { actionType: 'media.season_update' })`.
4. **Media Deletion:**
   - Owners (`uploaded_by === user.id`), `faculty`, and `developer` see a delete button on cards/lightbox.
   - Uses shared `ConfirmDeleteDialog` (`@/components/modals/ConfirmDeleteDialog`) -> deletes Shared Drive file via `DELETE /api/drive/file/${fileId}` (or Supabase object for legacy `'supabase'` items) -> deletes `public.campus_media` row -> logs `media.delete` via `logClientAction`.

---

## 6. Verification Plan

1. Verify live Supabase migrations (`storage.buckets` has all 5 buckets; `public.campus_media`, `public.role_permissions`, `public.media_season_config` exist with RLS enabled).
2. Run `pnpm run lint`, `npx tsc --noEmit`, and `pnpm run build` (with `BypassSandbox: true` on Windows per `AGENTS.md`).
3. Verify `.env.example` documents the 3 Google Shared Drive env vars cleanly without committing real secrets.
