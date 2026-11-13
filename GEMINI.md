# GEMINI.md — Gemini Agent Directives & Operational Playbook
> Ground Truth: This project strictly adheres to **[@AGENTS.md](./AGENTS.md)**. All architectural, DRY, security, and database guardrails in `AGENTS.md` apply authoritatively.

---

## 1. Pre-Edit Inspection Discipline
Before generating new components, helpers, or schemas, always inspect existing abstractions:
- Utilities: `@/lib/dateUtils`, `@/lib/utils` (`cn`, `getInitials`, `slugify`), `@/lib/validations`, `@/lib/auditLogger`.
- Shared Modals: `@/components/modals/ConfirmDeleteDialog`, `@/components/modals/ReportIssueDialog`.
- UI Primitives: Check `src/components/ui/` before installing via `npx shadcn@latest add <component>`.
- Notifications: Use `toast` from `sonner`.

---

## 2. Terminal & Sandbox Directives (Windows)
Always run Next.js compilation and package commands with **`BypassSandbox: true`**:
- `pnpm run lint`
- `npx tsc --noEmit`
- `pnpm run build`
- `pnpm install` / `pnpm add` / `pnpm remove`

---

## 3. Supabase MCP & Migration Parity Protocol
When database schema, policies, or functions are modified:
1. Inspect live database using Supabase MCP.
2. Create a timestamped SQL migration in `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql`.
3. Apply migration via Supabase MCP (`execute_sql`).
4. Keep TypeScript types synchronized in `src/types/database.types.ts`.

---

## 4. Verification Pipeline Before Completion
Run and verify all 3 commands pass with 0 errors before presenting work:
1. `pnpm run lint` (BypassSandbox: true)
2. `npx tsc --noEmit` (BypassSandbox: true)
3. `pnpm run build` (BypassSandbox: true)

---

## 5. Git Hygiene & Reporting
1. **No Unnecessary Commits:** Do NOT create a commit unless We have made a diiferent change from last commit. For any changes related to the last commit, just ammend it.
2. **Concise Reporting:** Clearly state what was modified (files changed and summary of actions). Do not output repetitive markdown checklist tables.
