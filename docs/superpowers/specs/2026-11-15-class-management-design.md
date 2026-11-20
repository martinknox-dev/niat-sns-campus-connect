# Specification: Class as a First-Class Entity (Sub-Project 1: Core Architecture & Management)

**Date:** 2026-11-15  
**Domain:** Academic & Roster Governance  
**Scope:** Database Schema, Supabase RLS, Migration, and Class Management View (`/classes`)

---

## 1. Problem Statement & Architectural Shift
Previously, student sections were hardcoded as a static enum text tag (`'A' | 'B'`) directly on individual student profiles (`profiles.section`). This architecture creates massive operational debt at the end of each academic year:
- When a new batch joins and current students advance to 2nd year, individual rows must be manually updated.
- No central entity exists to hold batch identity, academic year/semester, assigned faculty class advisors, or class representatives (CRs).
- Permissions cannot be cleanly delegated to Class Representatives without granting global administrative rights.

### The Solution: Cohort Model ("Batch" vs. "Academic Progress")
We elevate **Class** to a first-class database entity:
- **Permanent Cohort Identity:** `batch_label` (e.g., `2026–2030`), `department` (`NIAT AI & ML`), and `section` (`A`, `B`, `C`, etc.).
- **Mutable Academic State:** `current_year` (1–4) and `current_semester` (1–8) are stored on the **Class** record itself. Promoting a class advances all linked students instantly.
- **Lifecycle:** Classes can be transitioned from `active` to `graduated` (preserving project showcase histories and badges while archiving active rosters).

---

## 2. Multi-Role RBAC Matrix
The feature is accessible to multiple roles with strictly gated boundaries:

| Capability | Developer | Faculty | President / VP (Admins) | Student (CR) |
|---|:---:|:---:|:---:|:---:|
| View Classes & Rosters | ✅ | ✅ | ✅ | Scoped (Phase 3) |
| Create & Edit Classes | ✅ | ✅ | ❌ | ❌ |
| Delete Class (Empty Roster Only) | ✅ | ✅ | ❌ | ❌ |
| Promote Year / Semester | ✅ | ✅ | ❌ | ❌ |
| Assign Faculty Advisor | ✅ | ✅ | ❌ | ❌ |
| Assign / Remove Class Reps (CRs) | ✅ | ✅ | ✅ | ❌ |
| Manage Class Roster (Phase 3) | ✅ | ✅ | ❌ | ✅ (Contact info only) |

---

## 3. Database Architecture & Supabase Migration

### 3.1 `public.classes` Table
```sql
CREATE TABLE public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department TEXT NOT NULL DEFAULT 'NIAT AI & ML',
  batch_label TEXT NOT NULL,
  section TEXT NOT NULL,
  current_year INTEGER NOT NULL DEFAULT 1 CHECK (current_year BETWEEN 1 AND 4),
  current_semester INTEGER NOT NULL DEFAULT 1 CHECK (current_semester BETWEEN 1 AND 8),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'graduated')),
  faculty_advisor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_department_batch_section UNIQUE (department, batch_label, section)
);

CREATE INDEX idx_classes_batch_section ON public.classes(batch_label, section);
CREATE INDEX idx_classes_status ON public.classes(status);
CREATE INDEX idx_classes_advisor ON public.classes(faculty_advisor_id);
```

### 3.2 `public.class_representatives` Table
Supports multiple Class Reps per section (e.g., Boy CR, Girl CR, Co-CRs):
```sql
CREATE TABLE public.class_representatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_title TEXT NOT NULL DEFAULT 'Class Representative',
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_class_student UNIQUE (class_id, student_id)
);

CREATE INDEX idx_class_reps_class ON public.class_representatives(class_id);
CREATE INDEX idx_class_reps_student ON public.class_representatives(student_id);
```

### 3.3 `public.profiles` Association & Deletion Lock
```sql
ALTER TABLE public.profiles
ADD COLUMN class_id UUID REFERENCES public.classes(id) ON DELETE RESTRICT;

CREATE INDEX idx_profiles_class_id ON public.profiles(class_id);
```
*Note: `ON DELETE RESTRICT` guarantees that no class can be deleted if active student profiles are linked to it.*

### 3.4 Automated 1st-Year Cohort Migration Logic
The migration will:
1. Seed the two initial 1st-year classes:
   - `department = 'NIAT AI & ML'`, `batch_label = '2026–2030'`, `section = 'A'`, `current_year = 1`, `current_semester = 1`
   - `department = 'NIAT AI & ML'`, `batch_label = '2026–2030'`, `section = 'B'`, `current_year = 1`, `current_semester = 1`
2. Automatically link existing student profiles (`system_role = 'student'`):
   - Where `profiles.section = 'A'` -> link to `Section A`
   - Where `profiles.section = 'B'` -> link to `Section B`

### 3.5 Row Level Security (RLS)
- **`public.classes`**:
  - `SELECT`: `true` for authenticated users.
  - `INSERT` / `UPDATE` / `DELETE`: `public.is_developer() OR public.is_faculty()`
- **`public.class_representatives`**:
  - `SELECT`: `true` for authenticated users.
  - `INSERT` / `UPDATE` / `DELETE`: `public.is_developer() OR public.is_faculty() OR public.is_general_president() OR EXISTS (SELECT 1 FROM public.club_memberships WHERE user_id = (SELECT auth.uid()) AND role IN ('president', 'vice_president'))`

### 3.6 RPC: `get_classes_overview()`
Aggregates classes with enrolled student count, faculty advisor details, and JSONB array of class representatives in a single query.

---

## 4. Reusable Code & UI Components

### 4.1 UI Primitives & Modals
- **Modals:** Reuse `@/components/modals/ConfirmDeleteDialog` for delete class & remove CR confirmations.
- **Form Controls:** Shadcn primitives (`Dialog`, `Button`, `Input`, `Label`, `Select`, `Badge`, `UserAvatar`).
- **Toasts:** Sonner (`toast.success`, `toast.error`).
- **Audit Logger:** `logClientAction(supabase, ...)` with action types:
  - `class.create`, `class.update`, `class.delete`, `class.promote`, `class.assign_cr`, `class.remove_cr`.
- **Validation Schemas:** `classSchema` and `classRepSchema` in `@/lib/validations`.

---

## 5. Frontend & Navigation Architecture

1. **Route:** `/classes` (`src/app/classes/page.tsx`).
2. **Middleware:** Guard `/classes` in `src/middleware.ts` for `developer`, `faculty`, `president`, and `vice_president`.
3. **Sidebar:** Add "Class Management" in `SidebarNav.tsx` with `GraduationCap` icon.
4. **App Shell:** Code-split `ClassesManagementView` via `next/dynamic` in `DashboardShell.tsx`.

---

## 6. Implementation Phasing
- **Sub-Project 1 (Current):** Database Schema, RLS, 1st-Year Migration, `/classes` Management View (Create, Edit, Delete, Promote, Assign Advisors, Assign CRs).
- **Sub-Project 2:** Account Management Integration (Role-reactive student modal with class selector, "Unassigned" student queue, bulk class assignment).
- **Sub-Project 3:** CR "My Class" Workspace (Scoped profile contact editor, custom Google Sheets/Excel TSV export studio).
- **Sub-Project 4:** Downstream Feed & Form Integrations (Multi-level announcement audience targeting, automated Form prefillers).
