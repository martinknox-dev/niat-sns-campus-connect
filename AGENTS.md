# AGENTS.md — Universal Engineering Standards
> Authoritative, tool-agnostic rulebook for `niat-sns-campus-connect`. Keep clean, strictly follow DRY, and enforce server-side security.

---

## 1. Tech Stack & Architecture
- **Framework & Rendering:** Next.js 14 App Router using the existing client-rendered portal shell (`CampusAppShell` / `DashboardShell`). Keep existing CSR page architecture intact—use `'use client'` on interactive views/hooks and reserve Server Components for static entry wrappers and API/Server Actions.
- **Feature-First Structure (`src/features/<domain>/`):** New multi-part features (such as notifications, reactions, and comments) MUST live under `src/features/<domain>/` (`types.ts`, `hooks/`, `components/`), keeping `src/components/views/*` (and `src/components/forms/FormsComplianceView.tsx`) as thin orchestrator wrappers.
- **Data Hooks vs. JSX:** Keep Supabase queries, RPC calls, and Realtime subscriptions inside dedicated domain hooks (`src/features/<domain>/hooks/*` or `src/hooks/*`)—never inline inside large JSX components.
- **Data & Auth:** Supabase PostgreSQL with strict RLS on all tables. Auth handled via `@supabase/ssr` with cookies.
- **UI & Styling:** Tailwind CSS, `cn` (`src/lib/utils.ts`), shadcn/ui primitives. Global notifications via `sonner` (`src/app/layout.tsx`).

---

## 2. Strict DRY Policy — Check Before Creating
- **Toasts:** ALWAYS use `toast.success()` / `toast.error()` from `sonner`. NEVER write custom toast DOM, timers, or banners.
- **Delete Modals:** ALWAYS reuse `ConfirmDeleteDialog` from `@/components/modals/ConfirmDeleteDialog`. NEVER build one-off confirmation dialogs or call `window.confirm`.
- **Shared Domain Primitives:** ALWAYS check and reuse `src/components/shared/*` (`PageHeaderCard`, `FilterToolbar`, `EmptyState`, `FormErrorAlert`, `TagChipInput`, `RoleBadge`, `SectionBadge`, `TargetTypeBadge`) before building new layout wrappers or badges.
- **UI & Media Primitives:** NEVER hand-code dialogs, dropdowns, forms, raw `<select>` elements, or native `<input type="checkbox">` toggles—use shadcn/ui controls (`Select`, `Checkbox`, `Switch`, installing missing primitives via `npx shadcn@latest add <component>`). NEVER use raw `<img>` tags; always use `next/image` (`<Image>`).
- **Date/Time:** ALWAYS import from `@/lib/dateUtils` (`toDateTimeLocalInput`, `formatTime12h`, `formatRelativeTime`, `formatDateWithTime`, `formatEventDateTime`, `computeUrgencyText`, `parseDateToPicker`, etc.).
- **Shared Utilities:** ALWAYS import `cn`, `getInitials`, `slugify`, `isValidUuid`, `downloadCsv`, and `getErrorMessage` from `@/lib/utils`.
- **Validations:** ALWAYS define and validate input with Zod schemas in `@/lib/validations`.
- **Safe External URLs:** ALWAYS sanitize external links through `safeExternalUrl()` (`@/lib/utils`) before rendering `<a href>` or `<Link href>` to block `javascript:` XSS.
- **IST / Local Date Inputs:** ALWAYS format `<input type="date">` values with `parseToDateInput()` (`@/lib/dateUtils`) using local calendar getters—never use `.toISOString().split('T')[0]`, which shifts dates back 1 day in UTC+5:30.
- **Dynamic Sections:** NEVER hardcode `'A' | 'B'` section unions or dropdown options; resolve active cohort sections dynamically via `useActiveSections()` (`@/hooks/useActiveSections`).
- **Deferred File Deletion:** In `SupabaseFileDropzone`, never delete persisted Drive or Storage files immediately on Clear/Remove—defer storage deletion until the parent form commits.

---

## 3. Security, Multi-Tenant RBAC & Observability
- **Never Trust UI Checks:** Never rely on UI-only role checks; enforce ownership and role boundaries in Supabase RLS policies, `SECURITY DEFINER` RPCs, Server Actions, and `src/middleware.ts` (`/dev/*` for developer, `/reports` for staff/leads), and validate all mutations with Zod schemas (`@/lib/validations`).
- **Profile Lookups & PII Isolation:** Query `public_profile_directory` (NEVER `profiles`) for cross-user name, avatar, roll number, or section lookups.
- **Multi-Tenant Club Isolation:** Scope club mutations by immutable `club_id` (`UUID`) via `is_club_admin(club_id, (SELECT auth.uid()))`—never rely on mutable `club_name` strings or global `is_authorized_staff()` checks.
- **Developer Bypass:** Every RLS policy must include `public.is_developer()` for full admin visibility/override.
- **Audit Logging:** Log sensitive mutations using `logClientAction` (`@/lib/auditLogger`) with accurate domain action types (e.g., `'opportunity.create'`). NEVER copy-paste `'account.update'`.
- **PII & Keys:** Never expose user resolution or roll-number RPCs to `anon`. Resolve credentials in Server Actions (`src/app/actions/auth.ts`). Never hardcode database UUIDs or personal emails.
- **Verify Affected Rows on Writes:** PostgREST returns `{ error: null, data: [] }` when RLS silently blocks a mutation. ALWAYS chain `.select('id')` on client `.update()` and `.delete()` calls and verify `data.length > 0` before showing `toast.success()` or updating local state.
- **Atomic RPCs for Contested Actions:** Never enforce seat limits, squad capacity, role tier changes, or QR pass check-ins via client read-then-write queries—use `SECURITY DEFINER` RPCs with `FOR UPDATE` row locks.
- **Google Drive & Storage Hygiene:** Verify bucket folder lineage (`isDriveItemInBucket`), check file size and magic bytes before finalizing uploads, delete DB rows *before* deleting Drive/Storage files, and never grant `type: 'anyone'` public access to private files.
- **Audit Log Protection:** Never allow direct client `INSERT` on `system_audit_logs`; emit audit entries exclusively via `log_audit_event()` RPC or database triggers.

---

## 4. Supabase Database & Migration Standards
- **1:1 Git-to-Live Parity:** NEVER modify live database without immediately creating a timestamped migration in `supabase/migrations/`.
- **Foreign Keys:** ALWAYS reference `public.profiles(id)`, NEVER `auth.users(id)`. Index every foreign key and tenant column.
- **RLS Query Optimization:** Wrap `auth.uid()` as `(SELECT auth.uid())` to cache `InitPlan` execution.
- **Function Security:** `SECURITY DEFINER` functions MUST include `SET search_path = public;` and revoke execute from `PUBLIC, anon`.
- **Role Elevation Defense:** Protect `profiles.system_role` via trigger (`protect_profile_system_role`) and column-level `REVOKE UPDATE`.
- **High Concurrency:** Use normalized join tables (`showcase_stars`, `opportunity_likes`, `team_post_members`) instead of JSONB/array mutations.
- **Type Synchronization:** ALWAYS regenerate/sync `src/types/database.types.ts` immediately after applying any migration, and derive domain types in `src/types/index.ts` from `Tables<...>` and `Enums<...>` rather than duplicating interfaces.
- **Authenticated Policy Scope:** Target RLS policies `TO authenticated` (never `TO public`) unless anonymous access is explicitly required.

---

## 5. Next.js App Router & Performance
- **Layout & Bundles:** Keep persistent chrome in `layout.tsx`. Use `next/dynamic` for heavy dashboard tabs. Provide `loading.tsx` and `error.tsx` on major routes.
- **State Immutability:** NEVER mutate props or state directly (`item.status = 'closed'`). Use immutable updates and notify parents via callbacks.
- **Batch Operations:** Execute bulk deletes in a single query (`.in('id', ids)`). NEVER run sequential deletion loops.
- **Middleware Efficiency:** Keep `src/middleware.ts` limited to the single `get_route_guard_context()` RPC—never add extra per-navigation table queries to middleware.
- **Debounced Realtime & Directory Lookups:** Debounce Realtime subscription refreshes (~350ms) and scope queries with `.eq()` / `.in()` / `.limit()`—never trigger full-table refetches on every row change.

---

## 6. Build & Terminal Directives (Windows)
- Run Next.js build, lint, and compile commands (`pnpm run build`, `pnpm run lint`, `npx tsc --noEmit`) with **`BypassSandbox: true`** (Windows sandbox token blocks `.next/cache` and `tsconfig.tsbuildinfo`).
- Run package installs (`pnpm install`, `pnpm add`, `pnpm remove`) with **`BypassSandbox: true`**.
