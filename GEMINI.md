# Project Directives & Guardrails

## Supabase & RLS Guardrails
1. NEVER use `auth.users` directly in foreign keys or frontend queries; always reference `public.profiles(id)`.
2. When creating RLS policies that check club roles, NEVER query the same table inside its own policy without a security definer function or helper view to avoid infinite recursion.
3. Every table MUST have RLS enabled (`ALTER TABLE <name> ENABLE ROW LEVEL SECURITY;`).
4. Always test both positive and negative cases:
   - A club admin CAN edit their own club's posts.
   - A club admin CANNOT edit another club's posts.
5. Use `@supabase/ssr` with cookie methods in Next.js Server Components and Route Handlers; do NOT use deprecated `@supabase/auth-helpers-nextjs`.

## UI Component Directives
1. Do NOT manually code complex UI primitives (Dialogs, Dropdowns, Sheets, Tables, Form controls).
2. Always execute `npx shadcn@latest add <component>` via the terminal harness.
3. Keep layout components server-side by default; add `"use client"` ONLY to interactive leaf nodes (e.g., RSVP button, modal triggers, search inputs).

## Build & Terminal Directives
1. Always run Next.js build and compile commands (`pnpm run build`, `pnpm build`, `pnpm exec next build`) with **Bypass Sandbox** enabled (`BypassSandbox: true`). On Windows, the default sandbox token (Low Mandatory Integrity) blocks `.next` directory filesystem writes and font downloads.
