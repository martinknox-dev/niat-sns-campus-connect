# Campus Resources & Unified Media Hub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and integrate the Student Resources page (`/resources`) for sharing PDF notes and YouTube video guides with upvoting, alongside the Unified Media Hub (`/media`) featuring an event media gallery (Google Drive API-ready mock engine) and a seasonal event media uploader with active season banners.

**Architecture:** 
1. The Resources module uses Supabase PostgreSQL (`learning_resources` table) with strict RLS, real-time fetching, and an atomic `toggle_resource_upvote` RPC.
2. The Media Hub contains a modular mock layer (`src/lib/mockMediaData.ts`) structured to seamlessly swap in Google Drive API later, offering an event album gallery with a fullscreen lightbox and a seasonal drag-and-drop upload zone with open/closed season controls.
3. Both modules integrate cleanly into Next.js 14 App Router, `DashboardShell`, and `SidebarNav`.

**Tech Stack:** Next.js 14 App Router (RSC + Leaf Client Components), Tailwind CSS, shadcn/ui primitives, Lucide React, Supabase PostgreSQL with RLS, Sonner notifications.

## Global Constraints
- Strictly adhere to `AGENTS.md` and `GEMINI.md`.
- Run compilation, linting, and build commands with `BypassSandbox: true`.
- Never execute `git push` unless explicitly asked by the user.
- Wrap `auth.uid()` as `(SELECT auth.uid())` in RLS policies.
- Ensure all components are responsive and themed across light/dark modes.

---

### Task 1: Database Schema & Migration for Learning Resources

**Files:**
- Create: `supabase/migrations/20261122143500_create_learning_resources.sql`
- Modify: `src/types/database.types.ts`

**Interfaces:**
- Produces: `learning_resources` table with RLS and `toggle_resource_upvote(p_resource_id UUID)` RPC in Supabase.
- TypeScript definitions for `LearningResourceRow`, `LearningResourceInsert`, and `LearningResourceUpdate`.

- [ ] **Step 1: Create SQL migration file**
  Create `supabase/migrations/20261122143500_create_learning_resources.sql` defining:
  - `learning_resources` table (`id`, `title`, `description`, `resource_type`, `url`, `subject_tag`, `semester_target`, `upvotes_count`, `upvoted_by`, `created_by`, `created_at`, `updated_at`).
  - Check constraints for `resource_type IN ('youtube', 'pdf', 'article', 'drive')`.
  - Indexes on `subject_tag`, `resource_type`, and `created_at`.
  - RLS policies for SELECT (public/auth), INSERT (auth/developer), UPDATE (owner/developer), and DELETE (owner/faculty/developer).
  - Security definer function `toggle_resource_upvote(p_resource_id UUID)` with `SET search_path = public;`.

- [ ] **Step 2: Apply migration to live Supabase database**
  Execute the SQL on Supabase project `eroqyalkhyhzcflvdusb` via Supabase MCP `execute_sql`.

- [ ] **Step 3: Update TypeScript definitions**
  Update `src/types/database.types.ts` to include `learning_resources` Row, Insert, and Update types.

- [ ] **Step 4: Commit schema changes**
  Commit Task 1 changes locally.

---

### Task 2: Modular Mock Media Engine (Google Drive Ready)

**Files:**
- Create: `src/lib/mockMediaData.ts`

**Interfaces:**
- Produces:
  - `MediaItem` interface: `id`, `driveFileId?`, `title`, `eventTitle`, `albumCategory`, `mediaType`, `thumbnailUrl`, `fullResUrl`, `aspectRatio`, `uploadedBy`, `uploadedAt`, `tags`, `viewsCount`.
  - `MediaSeasonConfig` interface: `isOpen`, `activeEventName`, `seasonTagline`, `closingDate?`, `maxFilesPerDrop`.
  - `INITIAL_MOCK_MEDIA`: Comprehensive mock dataset covering Culturals, Hackathons, Tech Symposiums, and Sports.
  - Helper functions: `getMediaItems(category?, type?)`, `getSeasonConfig()`, `setSeasonConfig(updated)`.

- [ ] **Step 1: Implement `src/lib/mockMediaData.ts`**
  Write typed mock media records with realistic high-resolution Unsplash photos and sample video poster links, category filtering, and season configuration helpers with localStorage persistence.

- [ ] **Step 2: Commit Task 2 changes**
  Commit Task 2 changes locally.

---

### Task 3: Resources View Component (`src/components/views/ResourcesView.tsx`)

**Files:**
- Create: `src/components/views/ResourcesView.tsx`

**Interfaces:**
- Produces: `ResourcesView` React client component.
- Features:
  - YouTube video thumbnail parser (`https://img.youtube.com/vi/<id>/hqdefault.jpg`) and inline embed modal player.
  - PDF document preview card with direct link and download options.
  - Category / Subject filter pills (*AI / ML*, *Web Dev*, *DSA*, *Core*, *Cloud*, *Design*).
  - Resource type pills (*All*, *YouTube Videos*, *PDF Documents*, *Articles*).
  - Search input (matching title, description, subject, contributor).
  - Optimistic helpfulness upvoting calling `supabase.rpc('toggle_resource_upvote')`.
  - "Share Resource" dialog with input validation and submission toast.

- [ ] **Step 1: Implement `ResourcesView.tsx`**
  Build the component following the existing design system tokens (`bg-surface-container`, `border-outline-variant`, sonner toasts).

- [ ] **Step 2: Verify component compiles clean**
  Run `npx tsc --noEmit` with `BypassSandbox: true`.

- [ ] **Step 3: Commit Task 3 changes**
  Commit Task 3 changes locally.

---

### Task 4: Media Hub View Component (`src/components/views/MediaHubView.tsx`)

**Files:**
- Create: `src/components/views/MediaHubView.tsx`

**Interfaces:**
- Produces: `MediaHubView` React client component.
- Features:
  - Two primary tabs: **Browse Gallery** and **Seasonal Media Drop**.
  - **Browse Gallery Tab**:
    - Album category pills (*All Albums*, *Culturals*, *Hackathons*, *Symposiums*, *Sports*).
    - Media type filter (*All*, *Photos*, *Videos*).
    - Masonry grid layout with photo/video badges and hover overlays.
    - Fullscreen Lightbox modal with image viewer, video preview, keyboard controls (Esc, Arrows), and Drive source indicator.
  - **Seasonal Dropzone Tab**:
    - Active season banner (*Open* vs *Off-Season* status).
    - Drag-and-drop file uploader with instant image/video thumbnail preview queue.
    - Event picker, caption, and photographer credit fields.
    - Mock upload progress animation and submission toast.
    - Developer / Faculty season toggle control (*Open/Close Media Drop*).

- [ ] **Step 1: Implement `MediaHubView.tsx`**
  Build the component with responsive tabs, lightbox modal, and seasonal dropzone.

- [ ] **Step 2: Verify component compiles clean**
  Run `npx tsc --noEmit` with `BypassSandbox: true`.

- [ ] **Step 3: Commit Task 4 changes**
  Commit Task 4 changes locally.

---

### Task 5: App Router Integration & Navigation Setup

**Files:**
- Create: `src/app/resources/page.tsx`
- Create: `src/app/media/page.tsx`
- Modify: `src/types/index.ts`
- Modify: `src/components/dashboard/DashboardShell.tsx`
- Modify: `src/components/layout/SidebarNav.tsx`

**Interfaces:**
- Produces:
  - Working `/resources` and `/media` App Router pages.
  - Updated `DashboardView` union with `'resources' | 'media'`.
  - Prefetched routes in `DashboardShell.tsx`.
  - Sidebar navigation items with BookOpen and Image/Camera icons in `SidebarNav.tsx`.

- [ ] **Step 1: Update `src/types/index.ts`**
  Add `'resources' | 'media'` to `DashboardView`.

- [ ] **Step 2: Create App Router pages**
  - Create `src/app/resources/page.tsx` rendering `DashboardShell` with `defaultView="resources"`.
  - Create `src/app/media/page.tsx` rendering `DashboardShell` with `defaultView="media"`.

- [ ] **Step 3: Update `DashboardShell.tsx`**
  - Dynamically import `ResourcesView` and `MediaHubView`.
  - Update `VIEW_TO_ROUTE` and `ROUTE_TO_VIEW` mappings.
  - Add routes to idle prefetching.

- [ ] **Step 4: Update `SidebarNav.tsx`**
  - Add `Resources` entry with `BookOpen` icon.
  - Add `Media Hub` entry with `Camera` icon.
  - Add seen tracking and active highlight state.

- [ ] **Step 5: Commit Task 5 changes**
  Commit Task 5 changes locally.

---

### Task 6: Verification Pipeline & Final Build

**Commands:**
- `pnpm run lint` (BypassSandbox: true)
- `npx tsc --noEmit` (BypassSandbox: true)
- `pnpm run build` (BypassSandbox: true)

- [ ] **Step 1: Run verification suite**
  Execute lint, type check, and production build to ensure 0 errors and zero regressions.

- [ ] **Step 2: Commit & present to user**
  Present a concise report of files created and actions completed.
