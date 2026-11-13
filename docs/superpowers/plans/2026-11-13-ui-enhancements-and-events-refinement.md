# Implementation Plan: UI Enhancements, Events Dialog Refinement, and Dynamic Filters

This plan details the implementation for comprehensive refinements across the Events page, Showcase/Vault page, Reports page, Notification panel, and cross-page dynamic category pills.

---

## Proposed Changes

### 1. Database & Type Definitions
- Add `tags text[] DEFAULT '{}'` column to `public.campus_events`.
- Migration file: `supabase/migrations/20261113080000_add_tags_to_campus_events.sql`.
- Update `src/types/database.types.ts` and `src/types/index.ts` to include `tags?: string[]` on `EventPass`.
- Update `src/hooks/useCampusData.ts` to map and persist `tags`.

---

### 2. Validation Updates (`src/lib/validations.ts`)
- Update `eventSchema`:
  - `description`: Required, `min(10, 'Event description must be at least 10 characters long.')`.
  - `tags`: Optional array of strings `z.array(z.string()).default([])`.
  - `startTime`: Refine to ensure it is not in the past (`>= Date.now() - 60000`).
  - `endTime`: When present and `hasEndTime === true`, ensure `endTime > startTime`.

---

### 3. Events Page Refinements (`src/components/views/EventsPageView.tsx`)
- **Organizing Club:**
  - President / Vice President: Dropdown locked/disabled to their assigned club.
  - Faculty / Developer: Can select any existing club or "Custom".
  - When "Custom" is selected: Render a text input to enter the custom club name.
- **Category:** Remove category select field from UI. Category is derived automatically from the selected club's `tag` (fallback to `'General'`).
- **Venue Location:**
  - Dropdown containing: `'M-202'`, `'M-207'`, `'M-208'`, `'Custom'`.
  - When `'Custom'` is selected: Render a text input to enter custom venue location.
- **Clean Prefill:** All fields start empty (no mock/irrelevant club names or dummy dates).
- **Interactive Tags Input:** Add tag chip component for event tags (enter/comma to add, 'x' to remove, suggested tags).
- **Read More Modal for Description:**
  - Truncate long descriptions on event cards with a "Read more" button.
  - Clicking opens a dialog displaying full event description, venue, timing, organizing club, tags, and registration action.
- **Dynamic Category Filter Pills:**
  - Render `'All'` plus only categories present in the current `events` list.

---

### 4. Showcase / Vault Page Refinements (`src/components/views/ShowcaseVaultView.tsx`)
- **Tech Stack Tag Input:** Replace comma-separated text input with the interactive Tag chip structure (enter/comma to add, remove chip, suggested tags).
- **Clean Prefill:** Prefill nothing on open. Title, team, description, tech stack, github, and demo URLs start empty.
- **Category Selection:**
  - Add placeholder "Select a category".
  - Add "Custom" option that reveals a text input for entering custom category.
- **Dynamic Category Filter Pills:**
  - Render `'All'` plus only categories present in current `items` (+ `'Pending'` if `canManage && pendingCount > 0`).

---

### 5. Reports Page & Report Issue Modal
- `src/components/views/ReportsManagementView.tsx`:
  - Remove `'Authorized: {student.fullName}'` pill.
  - Add Sonner toasts (`toast.success` / `toast.error`) for:
    - Status changes (`investigating`, `dismissed`, `pending`)
    - Resolving report with notes
    - Deleting single report
    - Purging all reports (developer bulk action)
- `src/components/modals/ReportIssueDialog.tsx`:
  - Add Sonner toast on submission success: `toast.success('Report submitted. Campus authorities have been notified.')`.

---

### 6. Notification Panel & Authority Notifications
- `src/components/notifications/NotificationPanel.tsx`:
  - If `unreadCount === 0`, render filter pill as `'Unread'` without badge/number.
  - If `unreadCount > 0`, render `'Unread (${unreadCount})'`.
- `src/components/dashboard/DashboardShell.tsx`:
  - Ensure users with authority status (`canAccessReports`) receive in-app notifications for pending reports with type `'report'`.

---

### 7. Cross-Page Dynamic Category Pills
- `src/components/feed/FeedControlBar.tsx`:
  - Render `'All Announcements'`, plus only category tabs that have at least one notice in `notices`.
- `src/components/views/OpportunitiesView.tsx`:
  - Render `'All Opportunities'`, plus only types that exist in `opportunities` (+ `'Pending'` if `canManage && pendingCount > 0`).

---

## Verification Pipeline
1. `pnpm run lint` (BypassSandbox: true)
2. `npx tsc --noEmit` (BypassSandbox: true)
3. `pnpm run build` (BypassSandbox: true)
4. Verify all modified UI flows.
