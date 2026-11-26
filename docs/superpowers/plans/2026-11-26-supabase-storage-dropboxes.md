# Unified Supabase Storage Dropboxes & Profile Picture Studio Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace external URL textboxes across the platform with Supabase Storage drag-and-drop file uploaders, implement a professional interactive circular Profile Picture Studio (`EditProfileDialog` + `AvatarCropDialog`), and back Media Hub uploads temporarily with Supabase Storage & `public.campus_media`.

**Architecture:**
1. PostgreSQL migration creates 5 public-read, RLS-secured Supabase Storage buckets (`avatars`, `club-logos`, `learning-resources`, `notice-posters`, `campus-media`) plus the `public.campus_media` table with realtime enabled.
2. `src/lib/storage.ts` provides unified upload/validation/delete helpers consumed by the reusable `SupabaseFileDropzone` component and the interactive Canvas-based `AvatarCropDialog`.
3. `EditProfileDialog` connects to `UserProfileMenu.tsx`, while `SupabaseFileDropzone` replaces URL inputs in Account Management, Club Management, Learning Resources (PDF), Notice Posters, and Media Hub.

**Tech Stack:** Next.js 14 App Router, TypeScript, HTML5 Canvas 2D, Supabase Storage & PostgreSQL RLS, Tailwind CSS, shadcn/ui, Lucide React, Sonner.

## Global Constraints
- Strictly follow `AGENTS.md` and `GEMINI.md` (DRY, Sonner toasts, `@/lib/utils`, accurate auditLogger action types).
- Run `pnpm run lint`, `npx tsc --noEmit`, and `pnpm run build` with `BypassSandbox: true`.
- Never push to remote unless explicitly requested by the user.
- Wrap `auth.uid()` as `(SELECT auth.uid())` in RLS policies; FK references `public.profiles(id)`.

---

### Task 1: Storage Buckets, `campus_media` Migration & Types

**Files:**
- Create: `supabase/migrations/20261126141500_create_storage_buckets_and_campus_media.sql`
- Modify: `src/types/database.types.ts`

- [ ] **Step 1: Write storage buckets & `campus_media` migration**
  Insert buckets (`avatars`, `club-logos`, `learning-resources`, `notice-posters`, `campus-media`) with size & MIME limits, `storage.objects` RLS policies, and `public.campus_media` table + RLS + Realtime publication.

- [ ] **Step 2: Update `src/types/database.types.ts`**
  Add `campus_media` Row/Insert/Update types and exports (`CampusMediaRow`, `CampusMediaInsert`, `CampusMediaUpdate`).

- [ ] **Step 3: Commit Task 1**

---

### Task 2: Storage Service & Reusable `SupabaseFileDropzone`

**Files:**
- Create: `src/lib/storage.ts`
- Create: `src/components/ui/supabase-file-dropzone.tsx`

- [ ] **Step 1: Implement `src/lib/storage.ts`**
  Export `StorageBucketName`, `BUCKET_CONFIG`, `validateFileForBucket`, `uploadFileToBucket`, `removeFileByPublicUrl`, and `formatFileSize`.

- [ ] **Step 2: Implement `src/components/ui/supabase-file-dropzone.tsx`**
  Reusable drag-and-drop box supporting `acceptMode="image" | "pdf" | "media"`, live previews (`avatar` circular / `logo` square / `poster` wide / `pdf` card), progress indicator, optional external URL fallback toggle, and optional custom `onFilePickedOverride` hook so image fields can route through the Avatar Crop Studio before upload.

- [ ] **Step 3: Commit Task 2**

---

### Task 3: Professional Interactive Profile Picture Studio & Edit Profile Dialog

**Files:**
- Create: `src/components/modals/AvatarCropDialog.tsx`
- Create: `src/components/modals/EditProfileDialog.tsx`
- Modify: `src/components/layout/UserProfileMenu.tsx`

- [ ] **Step 1: Implement `AvatarCropDialog.tsx`**
  HTML5 Canvas 2D circular cropper supporting mouse/touch drag-to-pan, smooth zoom slider (`1.0×`–`3.0×`), reset alignment, circular mask overlay, and `512×512` WebP/JPEG blob export.

- [ ] **Step 2: Implement `EditProfileDialog.tsx`**
  Full self-service profile modal featuring a circular avatar studio header (hover camera badge, Upload/Change photo -> opens `AvatarCropDialog`, Remove Photo fallback), editable display name / section preview, automatic stale-avatar deletion from `avatars` bucket, Supabase `profiles` + `auth.updateUser` update, `refreshProfile()`, and audit logging.

- [ ] **Step 3: Wire `UserProfileMenu.tsx`**
  Connect **"Edit Profile"** menu item to `EditProfileDialog`.

- [ ] **Step 4: Commit Task 3**

---

### Task 4: Upgrade Account Avatars, Club Logos, Resource PDFs, Notice Posters & Media Hub

**Files:**
- Modify: `src/components/dev/AccountManagementView.tsx`
- Modify: `src/components/dev/ClubManagementView.tsx`
- Modify: `src/components/views/ResourcesView.tsx`
- Modify: `src/components/feed/CreateNoticeDialog.tsx`
- Modify: `src/components/views/MediaHubView.tsx`

- [ ] **Step 1: Update `AccountManagementView.tsx`**
  Replace Create & Edit Account "Profile Image URL" textboxes with `SupabaseFileDropzone` (`avatars` bucket + circular preview + crop studio option).

- [ ] **Step 2: Update `ClubManagementView.tsx`**
  Replace Create & Edit Club "Logo URL" textboxes with `SupabaseFileDropzone` (`club-logos` bucket + emblem preview).

- [ ] **Step 3: Update `ResourcesView.tsx`**
  When `formType === 'pdf'`, display `SupabaseFileDropzone` (`learning-resources` bucket, auto-populates `url` cleanly with optional URL toggle).

- [ ] **Step 4: Update `CreateNoticeDialog.tsx`**
  Add optional Event/Circular Poster Image `SupabaseFileDropzone` (`notice-posters` bucket) saved into `session_specs.image_poster_url`.

- [ ] **Step 5: Update `MediaHubView.tsx`**
  Upgrade `Seasonal Drop` to upload files directly to Supabase Storage `campus-media` bucket and insert records into `public.campus_media`, and upgrade `Browse Gallery` to load real rows from `public.campus_media` (subscribed via Supabase Realtime) alongside curated fallback highlights.

- [ ] **Step 6: Commit Task 4**

---

### Task 5: Verification Pipeline

**Commands:**
- `pnpm run lint` (`BypassSandbox: true`)
- `npx tsc --noEmit` (`BypassSandbox: true`)
- `pnpm run build` (`BypassSandbox: true`)

- [ ] **Step 1: Run lint, type-check, and Next.js production build**
  Verify 0 errors across all modified files and remind user about running the SQL migration if Supabase MCP is disabled.
