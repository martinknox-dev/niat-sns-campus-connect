# Class Management (Sub-Project 1: Core Architecture & Management View) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or inline execution). Steps use checkbox (`- [ ]`) syntax for tracking. Never run git commit unless explicitly directed by the user.

**Goal:** Establish Class as a first-class database entity and provide a dedicated Class Management view (`/classes`) with live student counts, annual batch promotions, faculty advisors, and multi-CR assignment for Developers, Faculty, and Student Council Leadership (Presidents/VPs).

**Architecture:** A normalized PostgreSQL cohort schema (`classes`, `class_representatives`, `profiles.class_id`) in Supabase with RLS policies, a high-performance aggregated RPC (`get_classes_overview`), protected App Router navigation under `/classes`, and a responsive, role-adaptive dashboard UI leveraging existing modals (`ConfirmDeleteDialog`) and audit logging (`logClientAction`).

**Tech Stack:** Next.js 14 App Router, TypeScript, Tailwind CSS, Supabase SSR/PostgreSQL, Radix UI/Shadcn primitives, Sonner, Zod.

## Global Constraints
- Strictly adhere to `@AGENTS.md` and `@GEMINI.md`.
- Foreign keys must ALWAYS reference `public.profiles(id)`, never `auth.users(id)`.
- RLS queries must wrap `auth.uid()` as `(SELECT auth.uid())` to cache `InitPlan` execution.
- Maintain 1:1 Git-to-Live migration parity: migration must be created in `supabase/migrations/` and applied to Supabase via MCP `execute_sql`.
- Strictly follow DRY: reuse `ConfirmDeleteDialog`, `toast` from `sonner`, `logClientAction`, `formatDateWithTime`, `cn`, and `getInitials`.
- Git hygiene: Do NOT commit any files until explicitly instructed by the user.
- Build & typecheck commands must run with `BypassSandbox: true`.

---

### Task 1: Supabase Database Migration & Types Synchronization

**Files:**
- Create: `supabase/migrations/20261115164500_create_classes_and_reps_schema.sql`
- Modify: `src/types/database.types.ts`

**Interfaces:**
- Produces: `classes`, `class_representatives` tables, `profiles.class_id` foreign key, `get_classes_overview()` RPC.

- [ ] **Step 1: Create the SQL migration file**
  Create `supabase/migrations/20261115164500_create_classes_and_reps_schema.sql`:
  - `public.classes` table with `id`, `department`, `batch_label`, `section`, `current_year`, `current_semester`, `status`, `faculty_advisor_id`, `created_at`, `updated_at`, and unique constraint on `(department, batch_label, section)`.
  - `public.class_representatives` table with `id`, `class_id`, `student_id`, `role_title`, `assigned_by`, `created_at`, and unique constraint on `(class_id, student_id)`.
  - Add `class_id UUID REFERENCES public.classes(id) ON DELETE RESTRICT` to `public.profiles` with index.
  - Seed initial classes: `NIAT AI & ML — Batch 2026–2030 — Section A` and `Section B` (Year 1, Sem 1).
  - Link existing student profiles (`system_role = 'student'`) according to their current `section`.
  - RLS policies:
    - `classes`: SELECT open to authenticated; INSERT/UPDATE/DELETE restricted to `public.is_developer() OR public.is_faculty()`.
    - `class_representatives`: SELECT open to authenticated; INSERT/UPDATE/DELETE allowed for `public.is_developer() OR public.is_faculty() OR public.is_general_president() OR EXISTS (SELECT 1 FROM public.club_memberships WHERE user_id = (SELECT auth.uid()) AND role IN ('president', 'vice_president'))`.
  - RPC `public.get_classes_overview()` returning aggregated class rows with live `student_count`, advisor name, and `class_reps` JSONB.

- [ ] **Step 2: Apply the migration to live Supabase database via MCP `execute_sql`**
  Run the complete migration SQL against project `eroqyalkhyhzcflvdusb`.

- [ ] **Step 3: Verify the migration in Supabase**
  Run verification query via MCP `execute_sql`:
  `SELECT * FROM public.get_classes_overview();`
  Confirm that Section A and Section B exist and existing students are linked.

- [ ] **Step 4: Update TypeScript types in `src/types/database.types.ts`**
  Add `classes` and `class_representatives` to `Database['public']['Tables']`, and add `Class`, `ClassRepresentative`, `ClassOverview` helper types.

- [ ] **Step 5: Verify TypeScript compilation**
  Run: `npx tsc --noEmit` (BypassSandbox: true)
  Expected: 0 errors.

---

### Task 2: Zod Validation Schemas

**Files:**
- Modify: `src/lib/validations.ts`

**Interfaces:**
- Produces: `classSchema`, `classUpdateSchema`, `classRepSchema`, `promoteClassSchema`.

- [ ] **Step 1: Add validation schemas to `src/lib/validations.ts`**
  - `classSchema`: validates `department`, `batchLabel`, `section`, `currentYear` (1-4), `currentSemester` (1-8), `status` ('active' | 'graduated'), and optional `facultyAdvisorId`.
  - `classUpdateSchema`: partial update schema for class properties.
  - `classRepSchema`: validates `classId`, `studentId`, `roleTitle`.
  - `promoteClassSchema`: validates `classId`, `targetYear`, `targetSemester`, `status`.

- [ ] **Step 2: Verify typecheck**
  Run: `npx tsc --noEmit` (BypassSandbox: true)
  Expected: 0 errors.

---

### Task 3: App Router, Middleware & Sidebar Navigation

**Files:**
- Modify: `src/types/index.ts`
- Modify: `src/middleware.ts`
- Modify: `src/components/layout/SidebarNav.tsx`
- Modify: `src/components/dashboard/CampusAppShell.tsx`
- Modify: `src/components/dashboard/DashboardShell.tsx`
- Create: `src/app/classes/page.tsx`

**Interfaces:**
- Consumes: `DashboardView` type, auth roles (`isDeveloper`, `isFaculty`, `isPresident`, `isVicePresident`).
- Produces: `/classes` route guarded by middleware and campus shell.

- [ ] **Step 1: Update `src/types/index.ts`**
  Add `'classes'` to `DashboardView` union.

- [ ] **Step 2: Update `src/middleware.ts`**
  - Add `const isClassesRoute = pathname.startsWith('/classes')`.
  - In route guards, verify if user has `developer`, `faculty`, `president`, or `vice_president` system role, or a club leadership role (`president` or `vice_president`). If not, redirect with unauthorized notice.

- [ ] **Step 3: Update `src/components/layout/SidebarNav.tsx`**
  - Add `GraduationCap` icon import from `lucide-react`.
  - Check `canAccessClasses = isDeveloper || isFaculty || isPresident || isVicePresident`.
  - Render "Class Management" navigation button when `canAccessClasses` is true.

- [ ] **Step 4: Update `src/components/dashboard/CampusAppShell.tsx`**
  - Add `requireClassesAccess?: boolean` prop.
  - Guard against unauthorized access when viewing classes.

- [ ] **Step 5: Update `src/components/dashboard/DashboardShell.tsx`**
  - Map `classes: '/classes'` in `VIEW_TO_ROUTE` and `ROUTE_TO_VIEW`.
  - Dynamically import `ClassesManagementView` via `next/dynamic`.
  - Render `ClassesManagementView` when `currentView === 'classes'`.

- [ ] **Step 6: Create `src/app/classes/page.tsx`**
  - Server Component rendering `CampusAppShell` with `initialView="classes"` and `requireClassesAccess`.

- [ ] **Step 7: Verify typecheck**
  Run: `npx tsc --noEmit` (BypassSandbox: true)
  Expected: 0 errors.

---

### Task 4: Class Management View & Modals

**Files:**
- Create: `src/components/views/ClassesManagementView.tsx`

**Interfaces:**
- Consumes: `get_classes_overview` RPC, `ConfirmDeleteDialog`, `logClientAction`, `useAuth`, `classSchema`.
- Produces: Complete Class Management dashboard.

- [ ] **Step 1: Build `ClassesManagementView.tsx`**
  - State management: `classes` list, `searchTerm`, `statusFilter` (`'all' | 'active' | 'graduated'`), `batchFilter` (`'all'` or specific batch).
  - Data loading:
    - Call RPC `get_classes_overview` to fetch all class cards with student counts and CRs.
    - Fetch faculty members (`profiles WHERE system_role = 'faculty'`) for advisor assignment.
  - Class Cards Grid:
    - Display Department, Batch, Year, Semester, Section pill.
    - Student enrollment counter with icon.
    - Faculty Advisor badge / avatar.
    - Class Reps badge list with role tags.
  - Role-adaptive buttons:
    - **Developer & Faculty:** "Add Class", "Edit Class", "Promote Year/Sem", "Delete Class" (blocked with toast if enrollment > 0).
    - **Developer, Faculty, President, Vice President:** "Manage Class Reps".
  - Modals:
    - **Add/Edit Class Modal:** Form with Department, Batch, Section, Year, Semester, Status, and Faculty Advisor select.
    - **Promote Class Modal:** 1-click presets for advancing Semester (+1 Sem) or Year (+1 Year) with graduation detection.
    - **Manage CRs Modal:** View existing CRs with remove button; searchable student picker from enrolled students in that class; role title input.
    - **Delete Confirmation:** Integrated with `ConfirmDeleteDialog`.
  - Audit logging: Call `logClientAction` on `class.create`, `class.update`, `class.delete`, `class.promote`, `class.assign_cr`, `class.remove_cr`.
  - Sonner toasts on all successes and errors.

- [ ] **Step 2: Verification Pipeline**
  Run the 3 verification commands:
  1. `npx tsc --noEmit` (BypassSandbox: true)
  2. `pnpm run lint` (BypassSandbox: true)
  3. `pnpm run build` (BypassSandbox: true)
  Expected: All 3 pass with 0 errors.
