# Design Specification: Dynamic Role Access Control Matrix

**Date:** 2026-11-26  
**Status:** Approved  
**Author:** Antigravity Agent & MysticKoder  

---

## 1. Overview & Objectives

This specification defines a dynamic **Role Access Control Matrix** (`/access-control`) for `niat-sns-campus-connect`. It empowers **Developers** and **Faculty** to configure both **page/route access** and **action capabilities** per role, while enforcing a strict authority hierarchy:

- **Developer (`developer`)**:
  - Permanently retains full system access (protected against self-lockout).
  - Can view and modify permissions for **Student**, **Core Lead**, **Vice President**, **President**, and **Faculty**.
- **Faculty (`faculty`)**:
  - Can view and modify permissions for **Student**, **Core Lead**, **Vice President**, and **President**.
  - **Cannot** modify permissions for **Developer** or **Faculty** (enforced in UI, PostgreSQL RLS, and SECURITY DEFINER RPC).
- **Protected Infrastructure Boundaries**:
  - `/dev/*` routes remain strictly restricted to `developer`.
  - `/access-control` remains restricted to `developer` and `faculty`.

---

## 2. Architecture & Data Model

### 2.1 Database Schema (`public.role_permissions`)

```sql
CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_key TEXT PRIMARY KEY CHECK (role_key IN ('student', 'core_lead', 'vice_president', 'president', 'faculty', 'developer')),
  label TEXT NOT NULL,
  description TEXT,
  permissions JSONB NOT NULL DEFAULT '{}'::JSONB,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_updated_by ON public.role_permissions(updated_by);
```

- **Permissions JSONB Format**: Key-value map `{ "<permission_key>": boolean }`, e.g.:
  ```json
  {
    "page.feed": true,
    "page.events": true,
    "action.events.manage": false
  }
  ```
- **Initial Seed**: Seeded with defaults matching current system behavior so existing users experience zero disruption upon deployment.

### 2.2 Row-Level Security (RLS) & RPC (`update_role_permissions`)

- **SELECT**: All authenticated users (`auth.uid() IS NOT NULL`) and server middleware can read `role_permissions`.
- **UPDATE / INSERT / DELETE**: Strictly controlled via RLS and a `SECURITY DEFINER` RPC `public.update_role_permissions(p_role_key TEXT, p_permissions JSONB)` with `SET search_path = public;`:
  - Rejects any attempt to modify `role_key = 'developer'`.
  - Allows updates to `'faculty'` **only** if caller has `system_role = 'developer'`.
  - Allows updates to `'student'`, `'core_lead'`, `'vice_president'`, `'president'` if caller has `system_role IN ('developer', 'faculty')`.
  - Revokes `EXECUTE` from `PUBLIC, anon`; grants `EXECUTE` to `authenticated`.

---

## 3. Permission Catalog & Resolution (`src/lib/permissions.ts`)

Single source of truth defining:
1. **Pages & Navigation (`page.*`)**:
   - `page.feed` (`/`)
   - `page.events` (`/events`)
   - `page.resources` (`/resources`)
   - `page.media` (`/media`)
   - `page.forms` (`/forms`)
   - `page.opportunities` (`/opportunities`)
   - `page.clubs` (`/clubs`)
   - `page.vault` (`/vault`)
   - `page.teams` (`/teams`)
   - `page.reports` (`/reports`)
   - `page.classes` (`/classes`)
   - `page.reviews` (`/reviews`)
2. **Action Capabilities (`action.*`)**:
   - `action.notices.publish`
   - `action.events.manage`
   - `action.forms.manage`
   - `action.opportunities.manage`
   - `action.clubs.manage`
   - `action.vault.manage`
   - `action.resources.moderate`
   - `action.media.season_toggle`
   - `action.reports.manage`
   - `action.reviews.moderate`
   - `action.classes.manage`

### Role Resolution Logic
- A user's `system_role` (`student`, `vice_president`, `president`, `faculty`, `developer`) and their `club_memberships` (`member`, `core_lead`, `vice_president`, `president`) are combined into effective role keys:
  - Always includes their `system_role`.
  - If `club_memberships` contains `president`, `vice_president`, or `core_lead`, includes those role keys as well.
  - Permission is granted (`true`) if **any** of the user's active roles has that permission enabled in the matrix (or if `system_role === 'developer'`).

---

## 4. Full-Stack Integration & Enforcement

1. **AuthContext (`src/context/AuthContext.tsx`)**:
   - Loads `role_permissions` alongside profile and memberships, falling back to `DEFAULT_ROLE_PERMISSIONS` if offline or unseeded.
   - Subscribes to Supabase Realtime on `public.role_permissions` so permission toggles propagate immediately across open sessions.
   - Exposes `rolePermissionsMatrix`, `effectiveRoles`, `hasPermission(key)`, and `canAccessView(view)`.
2. **Middleware (`src/middleware.ts`)**:
   - Keeps `/dev/*` strictly hardcoded to `developer` and `/access-control` restricted to `developer` & `faculty`.
   - For configurable app routes (`/forms`, `/opportunities`, `/clubs`, `/vault`, `/teams`, `/resources`, `/media`, `/reports`, `/classes`, `/reviews`), checks user's `system_role` + `club_memberships` against `public.role_permissions` (with safe fallback to `DEFAULT_ROLE_PERMISSIONS` if row missing), redirecting unauthorized users to `/?error=unauthorized&msg=...`.
3. **Sidebar & DashboardShell (`SidebarNav.tsx`, `DashboardShell.tsx`)**:
   - Dynamically hides/shows navigation items based on `hasPermission('page.<view>')`.
   - Adds **Access Control** navigation entry (`/access-control`) with `KeyRound` / `ShieldCheck` icon for Developer & Faculty.
4. **Feature Views**:
   - Wire action capability checks (`action.*`) inside `EventsPageView`, `OpportunitiesView`, `FormsComplianceView`, `ShowcaseVaultView`, `ResourcesView`, `MediaHubView`, `ReportsManagementView`, `ClassesManagementView`, `ReviewSubmissionsView`, `ClubsDirectoryView`, and `FeedContainer` / notice publishing so UI buttons accurately match server rules.

---

## 5. Access Control UI (`src/components/views/AccessControlView.tsx`)

- **Header**: Role summary pill showing caller's privilege level (*Developer Full Control* vs *Faculty Authority Control*).
- **Filter Bar**: Search permission name/description + Category tabs (*All*, *Pages & Navigation*, *Action Capabilities*).
- **Responsive Matrix Grid / Role Cards**:
  - Columns for `Student`, `Core Lead`, `Vice President`, `President`, `Faculty`, and locked `Developer` reference.
  - Interactive toggle switches for editable cells, lock icons & tooltips for non-editable cells (`Developer` always locked; `Faculty` locked when viewer is `Faculty`).
  - Pending changes indicator bar with **Save Changes**, **Discard**, and **Reset Role Defaults** actions.
  - Logs every update via `logClientAction(..., { actionType: 'permissions.update', category: 'system', ... })`.

---

## 6. Verification Plan

1. Verify SQL migration and RLS policies against live Supabase via MCP `execute_sql`.
2. Verify TypeScript check (`npx tsc --noEmit` with `BypassSandbox: true`).
3. Verify lint check (`pnpm run lint` with `BypassSandbox: true`).
4. Verify Next.js production build (`pnpm run build` with `BypassSandbox: true`).
