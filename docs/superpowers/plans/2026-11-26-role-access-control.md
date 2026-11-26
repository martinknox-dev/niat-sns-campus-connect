# Dynamic Role Access Control Matrix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a dynamic Role Access Control Matrix (`/access-control`) allowing Faculty and Developers to configure Page/Route access and Action Capabilities for each role, enforced end-to-end across Supabase RLS/RPC, Next.js Middleware, AuthContext Realtime, SidebarNav, and Feature Views — ensuring Faculty cannot modify Developer or Faculty permissions, while Developer can configure all roles (including Faculty) and never locks out Developer.

**Architecture:**
1. PostgreSQL `public.role_permissions` table stores JSONB permission maps keyed by role (`student`, `core_lead`, `vice_president`, `president`, `faculty`, `developer`) protected by strict RLS policies and a `SECURITY DEFINER` RPC `update_role_permissions`.
2. `src/lib/permissions.ts` defines the canonical permission catalog, defaults matching existing campus access, multi-role resolution (`system_role` + `club_memberships`), and hierarchy helpers.
3. `AuthContext` subscribes to Supabase Realtime on `public.role_permissions` so changes apply instantaneously across active sessions, while `src/middleware.ts` enforces page permissions server-side.

**Tech Stack:** Next.js 14 App Router, TypeScript, Supabase PostgreSQL (RLS + Realtime + RPC), Tailwind CSS, shadcn/ui, Lucide React, Sonner.

## Global Constraints
- Strictly follow `AGENTS.md` and `GEMINI.md` (DRY, no custom toast DOM, `ConfirmDeleteDialog`, `@/lib/utils`, Zod/auditLogger).
- Run `pnpm run lint`, `npx tsc --noEmit`, and `pnpm run build` with `BypassSandbox: true`.
- Never push to remote unless explicitly instructed by the user.
- Wrap `auth.uid()` as `(SELECT auth.uid())` in RLS policies; include `SET search_path = public;` and revoke `PUBLIC, anon` on `SECURITY DEFINER` RPCs.

---

### Task 1: Database Schema, Seed Defaults & RPC

**Files:**
- Create: `supabase/migrations/20261126133500_create_role_permissions.sql`
- Modify: `src/types/database.types.ts`

**Interfaces:**
- Produces: `public.role_permissions` table, RLS policies, and `public.update_role_permissions(p_role_key TEXT, p_permissions JSONB)` RPC.
- Updates `Database` type definitions in `src/types/database.types.ts`.

- [ ] **Step 1: Write migration SQL file**
  Create `supabase/migrations/20261126133500_create_role_permissions.sql` with:
  - `role_permissions` table (`role_key TEXT PRIMARY KEY`, `label`, `description`, `permissions JSONB`, `updated_by REFERENCES profiles(id)`, `updated_at`).
  - Seed initial permissions for `student`, `core_lead`, `vice_president`, `president`, `faculty`, and `developer`.
  - RLS SELECT policy for `authenticated` + `anon` (needed if unauthenticated view or SSR checks occur).
  - RLS UPDATE/INSERT policies blocking `'developer'` mutations, restricting `'faculty'` mutations to `public.is_developer()`, and restricting lower-role mutations to `developer` or `faculty`.
  - `update_role_permissions(p_role_key TEXT, p_permissions JSONB)` `SECURITY DEFINER` RPC enforcing the exact same hierarchy and logging metadata.

- [ ] **Step 2: Apply SQL migration on live Supabase**
  Execute migration via Supabase MCP `execute_sql` on project `eroqyalkhyhzcflvdusb` and verify rows.

- [ ] **Step 3: Update TypeScript database types**
  Add `role_permissions` Row/Insert/Update types and `update_role_permissions` function signature to `src/types/database.types.ts`.

- [ ] **Step 4: Commit Task 1**
  Commit migration and updated types locally.

---

### Task 2: Permissions Catalog & Resolution Library

**Files:**
- Create: `src/lib/permissions.ts`

**Interfaces:**
- Produces:
  - `ConfigurableRoleKey`: `'student' | 'core_lead' | 'vice_president' | 'president' | 'faculty' | 'developer'`
  - `PermissionKey`: union of all 12 `page.*` and 11 `action.*` keys
  - `RolePermissionsMap`: `Partial<Record<PermissionKey, boolean>>`
  - `RolePermissionsMatrix`: `Record<ConfigurableRoleKey, RolePermissionsMap>`
  - `PERMISSION_CATALOG`, `ROLE_METADATA`, `DEFAULT_ROLE_PERMISSIONS`
  - `VIEW_PERMISSION_MAP`: maps `DashboardView` to `PermissionKey | 'dev-only' | 'authority-matrix'`
  - `ROUTE_PERMISSION_MAP`: maps pathname prefix to `PermissionKey`
  - `resolveEffectiveRoles(systemRole, clubRoles)`
  - `hasEffectivePermission(effectiveRoles, matrix, permission)`
  - `canEditRolePermissions(callerSystemRole, targetRoleKey)`

- [ ] **Step 1: Implement `src/lib/permissions.ts`**
  Ensure clean helper functions usable in both client (`AuthContext`, views) and server/edge (`src/middleware.ts`).

- [ ] **Step 2: Verify TypeScript compilation**
  Run `npx tsc --noEmit` with `BypassSandbox: true`.

- [ ] **Step 3: Commit Task 2**
  Commit `src/lib/permissions.ts`.

---

### Task 3: AuthContext Integration & Supabase Realtime Sync

**Files:**
- Modify: `src/context/AuthContext.tsx`

**Interfaces:**
- Produces on `AuthContextType`:
  - `rolePermissionsMatrix: RolePermissionsMatrix`
  - `effectiveRoles: ConfigurableRoleKey[]`
  - `hasPermission: (key: PermissionKey) => boolean`
  - `canAccessView: (view: DashboardView) => boolean`
  - `refreshRolePermissions: () => Promise<void>`
  - Preserves backward compatibility for `canAccessReports`, `isDeveloper`, `isFaculty`, etc., while deriving dynamic checks accurately.

- [ ] **Step 1: Update `AuthContext.tsx`**
  Fetch `public.role_permissions`, merge over `DEFAULT_ROLE_PERMISSIONS`, subscribe to `postgres_changes` on `role_permissions`, compute `effectiveRoles`, expose `hasPermission` & `canAccessView`.

- [ ] **Step 2: Verify TypeScript compilation**
  Run `npx tsc --noEmit` with `BypassSandbox: true`.

- [ ] **Step 3: Commit Task 3**
  Commit `src/context/AuthContext.tsx`.

---

### Task 4: Server-Side Route Guard Enforcement in Middleware

**Files:**
- Modify: `src/middleware.ts`

**Interfaces:**
- Protects `/dev/*` strictly for `developer`.
- Protects `/access-control` strictly for `developer` & `faculty`.
- Protects configurable routes (`/forms`, `/opportunities`, `/clubs`, `/vault`, `/teams`, `/resources`, `/media`, `/reports`, `/classes`, `/reviews`) using `public.role_permissions` joined with user `system_role` and `club_memberships`.

- [ ] **Step 1: Update `src/middleware.ts`**
  Import `ROUTE_PERMISSION_MAP`, `DEFAULT_ROLE_PERMISSIONS`, `resolveEffectiveRoles`, and `hasEffectivePermission` from `@/lib/permissions`. Query `role_permissions` for protected routes and validate access.

- [ ] **Step 2: Verify TypeScript compilation**
  Run `npx tsc --noEmit` with `BypassSandbox: true`.

- [ ] **Step 3: Commit Task 4**
  Commit `src/middleware.ts`.

---

### Task 5: Access Control Matrix View, Page Route & Navigation Setup

**Files:**
- Create: `src/components/views/AccessControlView.tsx`
- Create: `src/app/access-control/page.tsx`
- Modify: `src/types/index.ts`
- Modify: `src/components/dashboard/DashboardShell.tsx`
- Modify: `src/components/layout/SidebarNav.tsx`

**Interfaces:**
- Adds `'access-control'` to `DashboardView`.
- Registers `/access-control` route in `DashboardShell` and `SidebarNav` (visible only when `isDeveloper || isFaculty`).
- Implements responsive Access Control Matrix UI with:
  - Caller authority banner explaining what the signed-in Faculty or Developer can edit.
  - Role columns: `Student`, `Core Lead`, `Vice President`, `President`, `Faculty`, `Developer (Locked)`.
  - Category tabs (`All Permissions`, `Pages & Navigation`, `Action Capabilities`) + search bar.
  - Lock badges on `Developer` (always locked) and `Faculty` (when caller is `Faculty`).
  - Save Changes bar with pending diff count, Discard, Reset to Defaults per editable role, audit logging via `logClientAction(..., { actionType: 'permissions.update', category: 'system', ... })`, and Sonner notifications.

- [ ] **Step 1: Update `src/types/index.ts`**
  Add `'access-control'` to `DashboardView`.

- [ ] **Step 2: Implement `src/components/views/AccessControlView.tsx`**
  Build responsive matrix UI with interactive switches, lock tooltips, search/filtering, and RPC calls.

- [ ] **Step 3: Create `src/app/access-control/page.tsx`**
  Dynamic-import wrapper matching existing App Router pages.

- [ ] **Step 4: Update `DashboardShell.tsx` and `SidebarNav.tsx`**
  - Register `AccessControlView`, `'access-control': '/access-control'`, and sidebar visibility.
  - Update `SidebarNav.tsx` so all configurable sidebar items obey `canAccessView(view)`.

- [ ] **Step 5: Verify TypeScript compilation**
  Run `npx tsc --noEmit` with `BypassSandbox: true`.

- [ ] **Step 6: Commit Task 5**
  Commit Access Control UI and navigation wiring.

---

### Task 6: Wire Dynamic Action Capabilities Across Feature Views

**Files:**
- Modify: `src/components/feed/FeedContainer.tsx` & `src/components/feed/CreateNoticeDialog.tsx`
- Modify: `src/components/views/EventsPageView.tsx`
- Modify: `src/components/forms/FormsComplianceView.tsx`
- Modify: `src/components/views/OpportunitiesView.tsx`
- Modify: `src/components/views/ShowcaseVaultView.tsx`
- Modify: `src/components/views/ResourcesView.tsx`
- Modify: `src/components/views/MediaHubView.tsx`
- Modify: `src/components/views/ClassesManagementView.tsx`
- Modify: `src/components/views/ReportsManagementView.tsx`
- Modify: `src/components/views/ReviewSubmissionsView.tsx`

- [ ] **Step 1: Wire `hasPermission('action.*')` into each view's capability booleans**
  Preserve per-item ownership / club-specific checks (e.g., `canManageClub(clubId)` or `item.created_by === user.id`) alongside the dynamic `hasPermission('action.*')` toggle.

- [ ] **Step 2: Verify TypeScript compilation**
  Run `npx tsc --noEmit` with `BypassSandbox: true`.

- [ ] **Step 3: Commit Task 6**
  Commit dynamic action checks across feature views.

---

### Task 7: Verification Pipeline & Final Build

**Commands:**
- `pnpm run lint` (`BypassSandbox: true`)
- `npx tsc --noEmit` (`BypassSandbox: true`)
- `pnpm run build` (`BypassSandbox: true`)

- [ ] **Step 1: Run full verification suite**
  Ensure 0 lint errors, 0 TypeScript errors, and clean Next.js production build.

- [ ] **Step 2: Confirm clean git status and summarize to user**
  Do NOT push unless requested by user.
