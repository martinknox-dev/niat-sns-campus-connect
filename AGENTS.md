# AGENTS.md — Universal Engineering Standards
> Authoritative, tool-agnostic rulebook for `niat-sns-campus-connect`. Keep clean, strictly follow DRY, and enforce server-side security.

---

## 1. Tech Stack & Architecture
- **Framework:** Next.js 14 App Router. Pages & layouts are React Server Components (RSC) by default. Use `'use client'` only on leaf interactive nodes.
- **Data & Auth:** Supabase PostgreSQL with strict RLS on all tables. Auth handled via `@supabase/ssr` with cookies.
- **UI & Styling:** Tailwind CSS, `cn` (`src/lib/utils.ts`), shadcn/ui primitives. Global notifications via `sonner` (`src/app/layout.tsx`).

---

## 2. Strict DRY Policy — Check Before Creating
- **Toasts:** ALWAYS use `toast.success()` / `toast.error()` from `sonner`. NEVER write custom toast DOM, timers, or banners.
- **Delete Modals:** ALWAYS reuse `ConfirmDeleteDialog` from `@/components/modals/ConfirmDeleteDialog`. NEVER build one-off confirmation dialogs.
- **UI Primitives:** NEVER hand-code dialogs, dropdowns, forms, or selects. Install via `npx shadcn@latest add <component>`.
- **Date/Time:** ALWAYS import from `@/lib/dateUtils` (`formatDateWithTime`, `formatRelativeTime`, `formatEventDateTime`, `computeUrgencyText`, `parseDateToPicker`, etc.).
- **String Helpers:** ALWAYS import `cn`, `getInitials`, and `slugify` from `@/lib/utils`.
- **Validations:** ALWAYS define and validate input with Zod schemas in `@/lib/validations`.

---

## 3. Security, Multi-Tenant RBAC & Observability
- **Never Trust UI Checks:** Privileged actions must be enforced across Supabase RLS, Server Actions, and `src/middleware.ts` (`/dev/*` for developer, `/reports` for staff/leads).
- **Multi-Tenant Club Isolation:** Club leaders must ONLY mutate their own club's records (`c.name = table.club_name AND cm.user_id = (SELECT auth.uid())`). Never allow cross-club mutations.
- **Developer Bypass:** Every RLS policy must include `public.is_developer()` for full admin visibility/override.
- **Audit Logging:** Log sensitive mutations using `logClientAction` (`@/lib/auditLogger`) with accurate domain action types (e.g., `'opportunity.create'`). NEVER copy-paste `'account.update'`.
- **PII & Keys:** Never expose user resolution or roll-number RPCs to `anon`. Resolve credentials in Server Actions (`src/app/actions/auth.ts`). Never hardcode database UUIDs or personal emails.

---

## 4. Supabase Database & Migration Standards
- **1:1 Git-to-Live Parity:** NEVER modify live database without immediately creating a timestamped migration in `supabase/migrations/`.
- **Foreign Keys:** ALWAYS reference `public.profiles(id)`, NEVER `auth.users(id)`. Index every foreign key and tenant column.
- **RLS Query Optimization:** Wrap `auth.uid()` as `(SELECT auth.uid())` to cache `InitPlan` execution.
- **Function Security:** `SECURITY DEFINER` functions MUST include `SET search_path = public;` and revoke execute from `PUBLIC, anon`.
- **Role Elevation Defense:** Protect `profiles.system_role` via trigger (`protect_profile_system_role`) and column-level `REVOKE UPDATE`.
- **High Concurrency:** Use normalized join tables (`showcase_stars`, `opportunity_likes`, `team_post_members`) instead of JSONB/array mutations.

---

## 5. Next.js App Router & Performance
- **Layout & Bundles:** Keep persistent chrome in `layout.tsx`. Use `next/dynamic` for heavy dashboard tabs. Provide `loading.tsx` and `error.tsx` on major routes.
- **State Immutability:** NEVER mutate props or state directly (`item.status = 'closed'`). Use immutable updates and notify parents via callbacks.
- **Batch Operations:** Execute bulk deletes in a single query (`.in('id', ids)`). NEVER run sequential deletion loops.

---

## 6. Build & Terminal Directives (Windows)
- Run Next.js build, lint, and compile commands (`pnpm run build`, `pnpm run lint`, `npx tsc --noEmit`) with **`BypassSandbox: true`** (Windows sandbox token blocks `.next/cache` and `tsconfig.tsbuildinfo`).
- Run package installs (`pnpm install`, `pnpm add`, `pnpm remove`) with **`BypassSandbox: true`**.
