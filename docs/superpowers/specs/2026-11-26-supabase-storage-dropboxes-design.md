# Design Specification: Unified Supabase Storage Dropboxes & Profile Picture Studio

**Date:** 2026-11-26  
**Status:** Approved  
**Author:** Antigravity Agent & MysticKoder  

---

## 1. Overview & Objectives

Replace manual external URL textboxes across the campus application with intuitive, theme-consistent drag-and-drop file uploaders (**Supabase Storage**) — with a dedicated, professional **Interactive Profile Picture Studio** (`AvatarCropDialog` + `EditProfileDialog`) and temporary real Supabase Storage support for **Campus Media Hub** until Google Drive API integration is introduced.

---

## 2. Supabase Storage & Schema (`supabase/migrations/20261126141500_create_storage_buckets_and_campus_media.sql`)

### 2.1 Storage Buckets
1. `avatars` — Public read, 5 MB max, `image/jpeg`, `image/png`, `image/webp`, `image/gif`.
2. `club-logos` — Public read, 5 MB max, `image/jpeg`, `image/png`, `image/webp`, `image/svg+xml`.
3. `learning-resources` — Public read, 25 MB max, `application/pdf`.
4. `notice-posters` — Public read, 10 MB max, `image/jpeg`, `image/png`, `image/webp`.
5. `campus-media` — Public read, 50 MB max, `image/*` & `video/mp4`, `video/webm`, `video/quicktime`.

### 2.2 Storage Object RLS (`storage.objects`)
- **SELECT**: Public read across all 5 campus asset buckets.
- **INSERT**: Authenticated users (`(SELECT auth.uid()) IS NOT NULL`), with `avatars` scoped to user's `${auth.uid()}/...` path or `public.is_developer()`.
- **UPDATE / DELETE**: File owner (`owner = (SELECT auth.uid())`), folder owner for `avatars`, or `public.is_developer()`.

### 2.3 Campus Media Table (`public.campus_media`)
```sql
CREATE TABLE IF NOT EXISTS public.campus_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  event_title TEXT NOT NULL,
  album_category TEXT NOT NULL CHECK (album_category IN ('Culturals', 'Hackathons', 'Symposiums', 'Sports', 'Campus Life')),
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  file_url TEXT NOT NULL,
  storage_path TEXT,
  aspect_ratio TEXT DEFAULT 'landscape',
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  views_count INTEGER DEFAULT 1,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```
- Strict RLS with public SELECT, authenticated INSERT (`created_by`/`uploaded_by = (SELECT auth.uid()) OR public.is_developer()`), and owner/faculty/developer DELETE.
- Published to `supabase_realtime`.

---

## 3. Shared Storage & UI Architecture

### 3.1 Storage Service (`src/lib/storage.ts`)
- `uploadFileToBucket({ bucket, file, folder, upsert })`: Sanitizes filename, enforces max file size & allowed MIME types client-side before upload, uploads via `supabase.storage.from(bucket).upload(...)`, and returns `{ publicUrl, path }`.
- `removeFileByPublicUrl(bucket, publicUrl)`: Extracts storage path cleanly for orphan cleanup when replacing or removing an image/file.

### 3.2 Reusable Dropbox (`src/components/ui/supabase-file-dropzone.tsx`)
- Single DRY component shared across modules supporting `acceptMode: 'image' | 'pdf' | 'media'`.
- Drag-and-drop visual target + click-to-browse + optional **Crop Studio** trigger for images.
- Live previews: rendered image thumbnail (square/circular/wide variants), PDF badge card with document icon & filename, and clear/replace controls.
- Subtle **"Or paste external URL"** inline toggle so power users retain URL fallback where helpful.

### 3.3 Professional Profile Picture Studio (`AvatarCropDialog` & `EditProfileDialog`)
- **`AvatarCropDialog.tsx`**: HTML5 2D Canvas circular viewport cropper:
  - Interactive pointer/touch drag-to-pan and smooth zoom slider (`1.0×` – `3.0×`).
  - Live circular mask preview + crisp dark overlay backdrop.
  - Auto-exports normalized `512×512` JPEG/WebP blob.
- **`EditProfileDialog.tsx`**: Wired into **"Edit Profile"** in `UserProfileMenu.tsx`:
  - Prominent circular profile photo stage with hover camera overlay, **Change / Upload Photo** (opens dropzone + `AvatarCropDialog`), **Remove Photo** (monogram fallback), and auto-cleanup of superseded avatar files.
  - Displays Roll No, Section, Email, and Role badges cleanly, persists `profiles.avatar_url` + `supabase.auth.updateUser({ data: { avatar_url } })`, updates `AuthContext` immediately, and logs via `logClientAction`.

---

## 4. Target Integrations

1. **Self-Service Profile**: `src/components/layout/UserProfileMenu.tsx` → opens `EditProfileDialog`.
2. **Account Management**: `src/components/dev/AccountManagementView.tsx` → replaces Profile Image URL textboxes in Create & Edit dialogs with `SupabaseFileDropzone` (`avatars` bucket, circular preview + crop support).
3. **Club Management**: `src/components/dev/ClubManagementView.tsx` → replaces Logo URL textboxes in Create & Edit dialogs with `SupabaseFileDropzone` (`club-logos` bucket).
4. **Learning Resources**: `src/components/views/ResourcesView.tsx` → when `formType === 'pdf'`, uses `SupabaseFileDropzone` (`learning-resources` bucket, auto-populates `url`, keeps optional URL toggle).
5. **Create Notice / Circulars**: `src/components/feed/CreateNoticeDialog.tsx` → adds optional Poster Image `SupabaseFileDropzone` (`notice-posters` bucket) saved to `session_specs.image_poster_url`.
6. **Campus Media Hub**: `src/components/views/MediaHubView.tsx` → uploads real files to `campus-media` bucket + inserts rows into `public.campus_media` (while Browse Gallery loads real DB rows + initial mock showcase items so gallery is never empty, structured cleanly for future Google Drive swap).

---

## 5. Verification Plan

1. Verify TypeScript compilation (`npx tsc --noEmit` with `BypassSandbox: true`).
2. Verify ESLint (`pnpm run lint` with `BypassSandbox: true`).
3. Verify Next.js production build (`pnpm run build` with `BypassSandbox: true`).
