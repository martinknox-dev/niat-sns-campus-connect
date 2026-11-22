# Design Specification: Campus Resources & Unified Media Hub

**Date:** 2026-11-22  
**Status:** Approved  
**Author:** Antigravity Agent & MysticKoder  

---

## 1. Overview & Objectives

This specification defines two major new interactive modules for `niat-sns-campus-connect`:
1. **Student Resources Page (`/resources`)**: A peer learning exchange platform allowing students and faculty to share and discover high-impact learning materials (YouTube video tutorials, lecture PDFs, research articles, and shared notes) categorized by subject, domain, and semester.
2. **Unified Media Hub (`/media`)**: A centralized campus media portal featuring:
   - **Browse Gallery Tab**: A rich visual showcase of event photography and videography, filtered by event albums (e.g. Hackathons, Symposiums, Culturals) with high-definition lightbox modals. Structured to be a drop-in replacement for the future Google Drive API integration.
   - **Seasonal Media Drop Tab**: A seasonal drag-and-drop uploader where students can contribute photos and video clips during active festival/event windows, with a configurable open/closed season status banner and authority controls.

---

## 2. Architecture & Data Model

### 2.1 Database Schema (Supabase PostgreSQL)

#### Table: `public.learning_resources`
```sql
CREATE TABLE public.learning_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('youtube', 'pdf', 'article', 'drive')),
  url TEXT NOT NULL,
  subject_tag TEXT NOT NULL,
  semester_target TEXT DEFAULT 'ALL',
  upvotes_count INTEGER DEFAULT 0,
  upvoted_by UUID[] DEFAULT ARRAY[]::UUID[],
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for lightning-fast filtering and sorting
CREATE INDEX idx_learning_resources_subject ON public.learning_resources(subject_tag);
CREATE INDEX idx_learning_resources_type ON public.learning_resources(resource_type);
CREATE INDEX idx_learning_resources_created_at ON public.learning_resources(created_at DESC);
```

#### Row Level Security (RLS)
- **SELECT**: Accessible by all authenticated users and `anon` (`FOR SELECT USING (true)`).
- **INSERT**: Authenticated users can insert their own resources (`auth.uid() = created_by OR public.is_developer()`).
- **UPDATE**: Authors or Developers can update their own resources (`auth.uid() = created_by OR public.is_developer()`).
- **DELETE**: Authors, Faculty, or Developers can delete resources (`auth.uid() = created_by OR public.is_developer() OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND system_role = 'faculty')`).

#### RPC: `toggle_resource_upvote`
An atomic Postgres function that increments/decrements `upvotes_count` and toggles `auth.uid()` in `upvoted_by` array atomically to avoid race conditions.

---

### 2.2 Media Data Model (Modular Mock Layer for Google Drive API)

Located at `src/lib/mockMediaData.ts`:
```ts
export interface MediaItem {
  id: string;
  driveFileId?: string;
  title: string;
  eventTitle: string;
  albumCategory: 'Culturals' | 'Hackathons' | 'Symposiums' | 'Sports' | 'Campus Life';
  mediaType: 'image' | 'video';
  thumbnailUrl: string;
  fullResUrl: string;
  aspectRatio: 'landscape' | 'portrait' | 'square';
  uploadedBy: {
    name: string;
    rollNo?: string;
    avatarUrl?: string;
  };
  uploadedAt: string;
  tags: string[];
  viewsCount: number;
}

export interface MediaSeasonConfig {
  isOpen: boolean;
  activeEventName: string;
  seasonTagline: string;
  closingDate?: string;
  maxFilesPerDrop: number;
}
```

---

## 3. UI/UX Specifications

### 3.1 Resources Page (`src/components/views/ResourcesView.tsx`)
1. **Header & Quick Actions**:
   - Title: "Learning & Resource Vault"
   - Description: "Curated peer-to-peer study guides, video explanations, and lecture archives."
   - "Share Resource" primary button.
2. **Filters & Search**:
   - Live search input matching titles, descriptions, and tags.
   - Resource type pills: All, YouTube Videos (with red badge), PDF Notes (with blue badge), Articles/Docs.
   - Subject tags: e.g., All Topics, AI / ML, Web Development, Data Structures, Core Engineering, Cloud & DevOps, Mathematics.
   - Sort dropdown: Newest First, Most Helpful (upvotes), Title A–Z.
3. **Resource Cards**:
   - For YouTube: Automatic thumbnail extraction (`img.youtube.com/vi/<id>/hqdefault.jpg`), click-to-play modal embed with iframe.
   - For PDF: Document preview icon, direct file opening link, and download trigger.
   - Interactive upvote button with immediate optimistic UI feedback and toast confirmation.
   - Contributor pill showing author full name.
4. **"Share Resource" Modal Dialog**:
   - Form fields: Title, Resource Type (YouTube, PDF, Article, Drive), URL (validated with Zod / regex), Subject Tag, Semester Target, and Description.

### 3.2 Media Hub (`src/components/views/MediaHubView.tsx`)
1. **Unified Hub Tab Navigation**:
   - Tab 1: **Browse Gallery** (Grid icon)
   - Tab 2: **Seasonal Dropzone** (UploadCloud / Sparkles icon with "Active" dot when open)
2. **Browse Gallery View**:
   - Event Album filters (e.g. *All*, *Culturals*, *Hackathons*, *Symposiums*, *Sports*).
   - Media Type toggle (All, Photos Only, Videos Only).
   - Responsive Masonry Grid of event moments with hover overlays (photographer credit, event tag, view count).
   - High-definition Fullscreen Lightbox with keyboard navigation (Esc to close, Left/Right arrow keys to navigate), copy share link, and Drive source info.
3. **Seasonal Media Uploader Tab**:
   - **Seasonal Status Banner**:
     - *If Open*: Vibrant festive gradient card highlighting the active event (e.g. "College Cultural Fest 2026 • Media Drop Open"), countdown/deadline date, and guidelines (max 25MB, supported formats: JPG, PNG, MP4, MOV).
     - *If Closed*: Clean intermission banner explaining media drops will reopen during the next calendar event, with a shortcut button to browse past highlights.
   - **Dropzone Area**:
     - Drag-and-drop surface with file picker.
     - Live preview queue with thumbnails, file sizes, and remove buttons.
     - Event tag selector and caption input.
     - Mock upload progress indicator with Sonner toast confirmation on submission.
   - **Developer / Authority Switch**:
     - Toggle season open/closed state directly from the UI for testing and administration.

---

## 4. App Router & Navigation Updates

1. **New App Routes**:
   - `src/app/resources/page.tsx`
   - `src/app/media/page.tsx`
2. **Types Update**:
   - Add `'resources'` and `'media'` to `DashboardView` in `src/types/index.ts`.
3. **Sidebar Updates** (`src/components/layout/SidebarNav.tsx`):
   - Add `Resources` entry with `BookOpen` icon.
   - Add `Media Hub` entry with `Image` / `Camera` icon.
   - Configure route prefetching for both in `DashboardShell.tsx`.

---

## 5. Verification Plan

1. Verify TypeScript types: `npx tsc --noEmit` (BypassSandbox: true)
2. Verify linting: `pnpm run lint` (BypassSandbox: true)
3. Verify Next.js static build: `pnpm run build` (BypassSandbox: true)
4. Verify Supabase DDL execution and RLS integrity via Supabase MCP tool.
