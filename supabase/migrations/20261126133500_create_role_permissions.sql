-- Migration: Create dynamic role_permissions matrix table, RLS policies, realtime & RPC
-- Timestamp: 2026-11-26 13:35:00

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_key TEXT PRIMARY KEY CHECK (
    role_key IN ('student', 'core_lead', 'vice_president', 'president', 'faculty', 'developer')
  ),
  label TEXT NOT NULL,
  description TEXT,
  permissions JSONB NOT NULL DEFAULT '{}'::JSONB,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_updated_by ON public.role_permissions(updated_by);

-- Enable Row Level Security
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

-- 1. SELECT: Authenticated users (and middleware/SSR contexts) can read role permission matrix
CREATE POLICY "Authenticated and anon can read role_permissions"
  ON public.role_permissions
  FOR SELECT
  USING (true);

-- 2. INSERT: Developer only (for initial seeding or new role definitions)
CREATE POLICY "Developer can insert role_permissions"
  ON public.role_permissions
  FOR INSERT
  WITH CHECK (public.is_developer());

-- 3. UPDATE:
--    - Developer can update any role EXCEPT 'developer' itself (to prevent lockout).
--    - Faculty can update 'student', 'core_lead', 'vice_president', 'president' ONLY (cannot update 'faculty' or 'developer').
CREATE POLICY "Developer or scoped faculty can update role_permissions"
  ON public.role_permissions
  FOR UPDATE
  USING (
    role_key <> 'developer'
    AND (
      public.is_developer()
      OR (
        role_key IN ('student', 'core_lead', 'vice_president', 'president')
        AND EXISTS (
          SELECT 1 FROM public.profiles
          WHERE id = (SELECT auth.uid()) AND system_role = 'faculty'
        )
      )
    )
  )
  WITH CHECK (
    role_key <> 'developer'
    AND (
      public.is_developer()
      OR (
        role_key IN ('student', 'core_lead', 'vice_president', 'president')
        AND EXISTS (
          SELECT 1 FROM public.profiles
          WHERE id = (SELECT auth.uid()) AND system_role = 'faculty'
        )
      )
    )
  );

-- Seed default role permissions matching current platform behavior
INSERT INTO public.role_permissions (role_key, label, description, permissions)
VALUES
  (
    'student',
    'Student',
    'Standard campus student account with access to core feeds, events, and learning resources.',
    '{
      "page.feed": true,
      "page.events": true,
      "page.resources": true,
      "page.media": true,
      "page.forms": false,
      "page.opportunities": false,
      "page.clubs": false,
      "page.vault": false,
      "page.teams": false,
      "page.reports": false,
      "page.classes": false,
      "page.reviews": false,
      "action.notices.publish": false,
      "action.events.manage": false,
      "action.forms.manage": false,
      "action.opportunities.manage": false,
      "action.clubs.manage": false,
      "action.vault.manage": false,
      "action.resources.moderate": false,
      "action.media.season_toggle": false,
      "action.reports.manage": false,
      "action.reviews.moderate": false,
      "action.classes.manage": false
    }'::jsonb
  ),
  (
    'core_lead',
    'Core Lead',
    'Club core committee lead with event attendance, moderation, and campus tools access.',
    '{
      "page.feed": true,
      "page.events": true,
      "page.resources": true,
      "page.media": true,
      "page.forms": true,
      "page.opportunities": true,
      "page.clubs": true,
      "page.vault": true,
      "page.teams": true,
      "page.reports": true,
      "page.classes": false,
      "page.reviews": true,
      "action.notices.publish": false,
      "action.events.manage": true,
      "action.forms.manage": true,
      "action.opportunities.manage": false,
      "action.clubs.manage": false,
      "action.vault.manage": false,
      "action.resources.moderate": false,
      "action.media.season_toggle": false,
      "action.reports.manage": true,
      "action.reviews.moderate": true,
      "action.classes.manage": false
    }'::jsonb
  ),
  (
    'vice_president',
    'Vice President',
    'Club Vice President or Council Executive with club, event, and review privileges.',
    '{
      "page.feed": true,
      "page.events": true,
      "page.resources": true,
      "page.media": true,
      "page.forms": true,
      "page.opportunities": true,
      "page.clubs": true,
      "page.vault": true,
      "page.teams": true,
      "page.reports": true,
      "page.classes": true,
      "page.reviews": true,
      "action.notices.publish": false,
      "action.events.manage": true,
      "action.forms.manage": true,
      "action.opportunities.manage": false,
      "action.clubs.manage": false,
      "action.vault.manage": false,
      "action.resources.moderate": false,
      "action.media.season_toggle": false,
      "action.reports.manage": true,
      "action.reviews.moderate": true,
      "action.classes.manage": false
    }'::jsonb
  ),
  (
    'president',
    'President',
    'Club President or General Council President with leadership oversight across modules.',
    '{
      "page.feed": true,
      "page.events": true,
      "page.resources": true,
      "page.media": true,
      "page.forms": true,
      "page.opportunities": true,
      "page.clubs": true,
      "page.vault": true,
      "page.teams": true,
      "page.reports": true,
      "page.classes": true,
      "page.reviews": true,
      "action.notices.publish": false,
      "action.events.manage": true,
      "action.forms.manage": true,
      "action.opportunities.manage": false,
      "action.clubs.manage": false,
      "action.vault.manage": false,
      "action.resources.moderate": false,
      "action.media.season_toggle": false,
      "action.reports.manage": true,
      "action.reviews.moderate": true,
      "action.classes.manage": false
    }'::jsonb
  ),
  (
    'faculty',
    'Faculty',
    'Faculty coordinator & academic authority. Configurable exclusively by Developers.',
    '{
      "page.feed": true,
      "page.events": true,
      "page.resources": true,
      "page.media": true,
      "page.forms": true,
      "page.opportunities": true,
      "page.clubs": true,
      "page.vault": true,
      "page.teams": true,
      "page.reports": true,
      "page.classes": true,
      "page.reviews": true,
      "action.notices.publish": true,
      "action.events.manage": true,
      "action.forms.manage": true,
      "action.opportunities.manage": true,
      "action.clubs.manage": true,
      "action.vault.manage": true,
      "action.resources.moderate": true,
      "action.media.season_toggle": true,
      "action.reports.manage": true,
      "action.reviews.moderate": true,
      "action.classes.manage": true
    }'::jsonb
  ),
  (
    'developer',
    'Developer',
    'Platform administrator with permanent full access across all portals and system settings.',
    '{
      "page.feed": true,
      "page.events": true,
      "page.resources": true,
      "page.media": true,
      "page.forms": true,
      "page.opportunities": true,
      "page.clubs": true,
      "page.vault": true,
      "page.teams": true,
      "page.reports": true,
      "page.classes": true,
      "page.reviews": true,
      "action.notices.publish": true,
      "action.events.manage": true,
      "action.forms.manage": true,
      "action.opportunities.manage": true,
      "action.clubs.manage": true,
      "action.vault.manage": true,
      "action.resources.moderate": true,
      "action.media.season_toggle": true,
      "action.reports.manage": true,
      "action.reviews.moderate": true,
      "action.classes.manage": true
    }'::jsonb
  )
ON CONFLICT (role_key) DO NOTHING;

-- RPC function enforcing role hierarchy server-side
CREATE OR REPLACE FUNCTION public.update_role_permissions(
  p_role_key TEXT,
  p_permissions JSONB
)
RETURNS public.role_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
  v_updated public.role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT system_role::TEXT INTO v_caller_role
  FROM public.profiles
  WHERE id = v_caller_id;

  IF p_role_key = 'developer' THEN
    RAISE EXCEPTION 'Developer permissions are permanently protected and cannot be modified.';
  END IF;

  IF p_role_key NOT IN ('student', 'core_lead', 'vice_president', 'president', 'faculty') THEN
    RAISE EXCEPTION 'Invalid target role key: %', p_role_key;
  END IF;

  IF v_caller_role = 'developer' THEN
    -- Developer can modify Student, Core Lead, Vice President, President, and Faculty
    NULL;
  ELSIF v_caller_role = 'faculty' THEN
    -- Faculty can ONLY modify Student, Core Lead, Vice President, and President
    IF p_role_key = 'faculty' THEN
      RAISE EXCEPTION 'Permission denied: Faculty cannot modify Faculty permissions. Only a Developer may configure Faculty access.';
    END IF;
  ELSE
    RAISE EXCEPTION 'Permission denied: Only Faculty or Developer accounts may modify role permissions.';
  END IF;

  UPDATE public.role_permissions
  SET
    permissions = COALESCE(p_permissions, '{}'::jsonb),
    updated_by = v_caller_id,
    updated_at = now()
  WHERE role_key = p_role_key
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role entry % not found in role_permissions.', p_role_key;
  END IF;

  RETURN v_updated;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.update_role_permissions(TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_role_permissions(TEXT, JSONB) TO authenticated;

-- Enable Supabase Realtime on role_permissions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'role_permissions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.role_permissions;
  END IF;
END $$;
