-- Migration: Replace core_lead with class_rep, allow dynamic role creation/deletion by Faculty & Developer, and enforce strict Class Rep class scoping
-- Timestamp: 20261126225000

-- 1. Migrate any legacy core_lead club memberships to standard member
UPDATE public.club_memberships
SET role = 'member'
WHERE role::text = 'core_lead';

-- 2. Evolve role_permissions to support dynamic custom roles & system lock flag
ALTER TABLE public.role_permissions
  ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.role_permissions
  DROP CONSTRAINT IF EXISTS role_permissions_role_key_check;

ALTER TABLE public.role_permissions
  DROP CONSTRAINT IF EXISTS role_permissions_role_key_format_check;

ALTER TABLE public.role_permissions
  ADD CONSTRAINT role_permissions_role_key_format_check
  CHECK (role_key ~ '^[a-z][a-z0-9_]{1,40}$');

-- Remove obsolete core_lead role entry
DELETE FROM public.role_permissions
WHERE role_key = 'core_lead';

-- Mark core built-in roles as system-protected
UPDATE public.role_permissions
SET is_system = true
WHERE role_key IN ('student', 'vice_president', 'president', 'faculty', 'developer');

-- Seed / update Class Rep built-in role
INSERT INTO public.role_permissions (role_key, label, description, permissions, is_system)
VALUES (
  'class_rep',
  'Class Rep',
  'Class Representatives with tools scoped strictly to their assigned class(es).',
  '{
    "page.feed": true,
    "page.events": true,
    "page.resources": true,
    "page.media": true,
    "page.forms": true,
    "page.opportunities": false,
    "page.clubs": false,
    "page.vault": false,
    "page.teams": false,
    "page.reports": false,
    "page.classes": true,
    "page.reviews": false,
    "action.notices.publish": false,
    "action.events.manage": false,
    "action.forms.manage": true,
    "action.opportunities.manage": false,
    "action.clubs.manage": false,
    "action.vault.manage": false,
    "action.resources.moderate": false,
    "action.media.season_toggle": false,
    "action.reports.manage": false,
    "action.reviews.moderate": false,
    "action.classes.manage": false
  }'::jsonb,
  true
)
ON CONFLICT (role_key) DO UPDATE
SET
  label = EXCLUDED.label,
  description = EXCLUDED.description,
  is_system = true;

-- 3. Create user_custom_roles join table so custom roles created in Access Control can be assigned to users
CREATE TABLE IF NOT EXISTS public.user_custom_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL REFERENCES public.role_permissions(role_key) ON DELETE CASCADE,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_user_custom_role UNIQUE (user_id, role_key)
);

CREATE INDEX IF NOT EXISTS idx_user_custom_roles_user_id ON public.user_custom_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_custom_roles_role_key ON public.user_custom_roles(role_key);

ALTER TABLE public.user_custom_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and authorities can read user_custom_roles" ON public.user_custom_roles;
CREATE POLICY "Users and authorities can read user_custom_roles"
  ON public.user_custom_roles
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_developer()
    OR public.is_faculty()
  );

DROP POLICY IF EXISTS "Developer or faculty can assign custom roles" ON public.user_custom_roles;
CREATE POLICY "Developer or faculty can assign custom roles"
  ON public.user_custom_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.is_developer() OR public.is_faculty())
    AND EXISTS (
      SELECT 1 FROM public.role_permissions rp
      WHERE rp.role_key = user_custom_roles.role_key
        AND rp.is_system = false
    )
  );

DROP POLICY IF EXISTS "Developer or faculty can remove custom roles" ON public.user_custom_roles;
CREATE POLICY "Developer or faculty can remove custom roles"
  ON public.user_custom_roles
  FOR DELETE
  TO authenticated
  USING (public.is_developer() OR public.is_faculty());

-- Enable Supabase Realtime on user_custom_roles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'user_custom_roles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_custom_roles;
  END IF;
END $$;

-- 4. Update role_permissions RLS policies for dynamic custom role creation/deletion by Faculty & Developer
DROP POLICY IF EXISTS "Developer can insert role_permissions" ON public.role_permissions;
DROP POLICY IF EXISTS "Developer or Faculty can insert role_permissions" ON public.role_permissions;
CREATE POLICY "Developer or Faculty can insert role_permissions"
  ON public.role_permissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_system = false
    AND role_key <> 'developer'
    AND (public.is_developer() OR public.is_faculty())
  );

DROP POLICY IF EXISTS "Developer or scoped faculty can update role_permissions" ON public.role_permissions;
CREATE POLICY "Developer or scoped faculty can update role_permissions"
  ON public.role_permissions
  FOR UPDATE
  TO authenticated
  USING (
    role_key <> 'developer'
    AND (
      public.is_developer()
      OR (
        role_key <> 'faculty'
        AND public.is_faculty()
      )
    )
  )
  WITH CHECK (
    role_key <> 'developer'
    AND (
      public.is_developer()
      OR (
        role_key <> 'faculty'
        AND public.is_faculty()
      )
    )
  );

DROP POLICY IF EXISTS "Developer or Faculty can delete custom role_permissions" ON public.role_permissions;
CREATE POLICY "Developer or Faculty can delete custom role_permissions"
  ON public.role_permissions
  FOR DELETE
  TO authenticated
  USING (
    is_system = false
    AND role_key NOT IN ('student', 'class_rep', 'vice_president', 'president', 'faculty', 'developer')
    AND (public.is_developer() OR public.is_faculty())
  );

-- 5. RPCs for managing dynamic roles in Access Control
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

  IF v_caller_role = 'developer' THEN
    NULL;
  ELSIF v_caller_role = 'faculty' THEN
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

CREATE OR REPLACE FUNCTION public.create_custom_role(
  p_label TEXT,
  p_description TEXT DEFAULT '',
  p_permissions JSONB DEFAULT '{}'::jsonb
)
RETURNS public.role_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
  v_clean_label TEXT;
  v_role_key TEXT;
  v_created public.role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT system_role::TEXT INTO v_caller_role
  FROM public.profiles
  WHERE id = v_caller_id;

  IF v_caller_role NOT IN ('developer', 'faculty') THEN
    RAISE EXCEPTION 'Permission denied: Only Faculty or Developer accounts may create roles.';
  END IF;

  v_clean_label := TRIM(COALESCE(p_label, ''));
  IF LENGTH(v_clean_label) < 2 OR LENGTH(v_clean_label) > 40 THEN
    RAISE EXCEPTION 'Role name must be between 2 and 40 characters.';
  END IF;

  v_role_key := REGEXP_REPLACE(LOWER(v_clean_label), '[^a-z0-9]+', '_', 'g');
  v_role_key := REGEXP_REPLACE(v_role_key, '^_+|_+$', '', 'g');

  IF v_role_key !~ '^[a-z][a-z0-9_]{1,40}$' THEN
    RAISE EXCEPTION 'Role name must start with a letter and produce a valid alphanumeric role key.';
  END IF;

  IF v_role_key IN ('student', 'class_rep', 'vice_president', 'president', 'faculty', 'developer', 'core_lead') THEN
    RAISE EXCEPTION 'Cannot create reserved system role key: %', v_role_key;
  END IF;

  IF EXISTS (SELECT 1 FROM public.role_permissions WHERE role_key = v_role_key) THEN
    RAISE EXCEPTION 'A role with key "%" already exists.', v_role_key;
  END IF;

  INSERT INTO public.role_permissions (role_key, label, description, permissions, is_system, updated_by, updated_at)
  VALUES (
    v_role_key,
    v_clean_label,
    NULLIF(TRIM(COALESCE(p_description, '')), ''),
    COALESCE(p_permissions, '{}'::jsonb),
    false,
    v_caller_id,
    now()
  )
  RETURNING * INTO v_created;

  RETURN v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.create_custom_role(TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_custom_role(TEXT, TEXT, JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_custom_role(p_role_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_caller_role TEXT;
  v_is_system BOOLEAN;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT system_role::TEXT INTO v_caller_role
  FROM public.profiles
  WHERE id = v_caller_id;

  IF v_caller_role NOT IN ('developer', 'faculty') THEN
    RAISE EXCEPTION 'Permission denied: Only Faculty or Developer accounts may delete roles.';
  END IF;

  SELECT is_system INTO v_is_system
  FROM public.role_permissions
  WHERE role_key = p_role_key;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role % not found.', p_role_key;
  END IF;

  IF v_is_system OR p_role_key IN ('student', 'class_rep', 'vice_president', 'president', 'faculty', 'developer') THEN
    RAISE EXCEPTION 'Protected core roles cannot be deleted.';
  END IF;

  DELETE FROM public.role_permissions
  WHERE role_key = p_role_key AND is_system = false;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_custom_role(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_custom_role(TEXT) TO authenticated;

-- 6. Class Rep Scope Helpers & Strict Class-Scoped RLS Enforcement
CREATE OR REPLACE FUNCTION public.is_class_rep(check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_representatives cr
    WHERE cr.student_id = check_user_id
  );
$$;

REVOKE ALL ON FUNCTION public.is_class_rep(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_class_rep(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_class_rep_for_class(check_class_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_representatives cr
    WHERE cr.class_id = check_class_id
      AND cr.student_id = check_user_id
  );
$$;

REVOKE ALL ON FUNCTION public.is_class_rep_for_class(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_class_rep_for_class(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_class_rep_for_section(check_section TEXT, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_representatives cr
    JOIN public.classes c ON c.id = cr.class_id
    WHERE cr.student_id = check_user_id
      AND UPPER(c.section) = UPPER(COALESCE(check_section, ''))
      AND UPPER(COALESCE(check_section, '')) <> 'ALL'
  );
$$;

REVOKE ALL ON FUNCTION public.is_class_rep_for_section(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_class_rep_for_section(TEXT, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.has_non_rep_permission(perm_key TEXT, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_developer()
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = check_user_id
        AND p.system_role = 'developer'
    )
    OR EXISTS (
      SELECT 1
      FROM public.role_permissions rp
      WHERE rp.role_key <> 'class_rep'
        AND COALESCE(rp.permissions->>perm_key, 'false') IN ('true', 'read_write')
        AND (
          rp.role_key = (SELECT p.system_role::text FROM public.profiles p WHERE p.id = check_user_id)
          OR EXISTS (
            SELECT 1 FROM public.club_memberships cm
            WHERE cm.user_id = check_user_id
              AND cm.role IN ('vice_president', 'president')
              AND cm.role::text = rp.role_key
          )
          OR EXISTS (
            SELECT 1 FROM public.user_custom_roles ucr
            WHERE ucr.user_id = check_user_id
              AND ucr.role_key = rp.role_key
          )
        )
    );
$$;

REVOKE ALL ON FUNCTION public.has_non_rep_permission(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_non_rep_permission(TEXT, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.has_effective_permission(perm_key TEXT, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.has_non_rep_permission(perm_key, check_user_id)
    OR (
      public.is_class_rep(check_user_id)
      AND EXISTS (
        SELECT 1
        FROM public.role_permissions rp
        WHERE rp.role_key = 'class_rep'
          AND COALESCE(rp.permissions->>perm_key, 'false') IN ('true', 'read_write')
      )
    );
$$;

REVOKE ALL ON FUNCTION public.has_effective_permission(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_effective_permission(TEXT, UUID) TO authenticated;

-- Sync club membership helper to also support user_custom_roles
CREATE OR REPLACE FUNCTION public.can_manage_club_memberships(check_club_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_developer()
    OR public.is_club_admin(check_club_id, auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.clubs c
      WHERE c.id = check_club_id
        AND (c.president_id = auth.uid() OR c.vice_president_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.system_role = 'faculty'
    )
    OR public.has_non_rep_permission('action.clubs.manage', auth.uid());
$$;

-- Sync post/media viewer analyst check to replace core_lead with class_rep
CREATE OR REPLACE FUNCTION public.is_campus_media_viewer_analyst()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_role TEXT;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  IF public.is_developer() THEN
    RETURN true;
  END IF;

  SELECT system_role::TEXT INTO v_role
  FROM public.profiles
  WHERE id = v_uid;

  IF v_role IN ('faculty', 'developer', 'president', 'vice_president') THEN
    RETURN true;
  END IF;

  IF public.is_class_rep(v_uid) THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.club_memberships cm
    WHERE cm.user_id = v_uid
      AND cm.role IN ('vice_president', 'president')
  );
END;
$$;

-- Strictly scope Class Rep permissions on compliance_forms to THEIR class section(s) only
DROP POLICY IF EXISTS "Forms readable by target audience" ON public.compliance_forms;
CREATE POLICY "Forms readable by target audience"
  ON public.compliance_forms FOR SELECT
  TO authenticated
  USING (
    target_section = 'ALL'::target_audience
    OR target_section::text = public.get_my_section()::text
    OR public.is_developer()
    OR public.is_faculty()
    OR public.is_authorized_staff()
    OR public.has_non_rep_permission('page.forms', (SELECT auth.uid()))
    OR (public.is_class_rep((SELECT auth.uid())) AND public.is_class_rep_for_section(target_section::text, (SELECT auth.uid())))
  );

DROP POLICY IF EXISTS "Authorized staff can insert compliance forms" ON public.compliance_forms;
CREATE POLICY "Authorized staff can insert compliance forms"
  ON public.compliance_forms FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_developer()
    OR public.is_faculty()
    OR public.is_authorized_staff()
    OR public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
    OR (
      public.is_class_rep((SELECT auth.uid()))
      AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
      AND public.is_class_rep_for_section(target_section::text, (SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "Authorized staff can update compliance forms" ON public.compliance_forms;
CREATE POLICY "Authorized staff can update compliance forms"
  ON public.compliance_forms FOR UPDATE
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_faculty()
    OR public.is_authorized_staff()
    OR public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
    OR (
      public.is_class_rep((SELECT auth.uid()))
      AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
      AND public.is_class_rep_for_section(target_section::text, (SELECT auth.uid()))
    )
  )
  WITH CHECK (
    public.is_developer()
    OR public.is_faculty()
    OR public.is_authorized_staff()
    OR public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
    OR (
      public.is_class_rep((SELECT auth.uid()))
      AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
      AND public.is_class_rep_for_section(target_section::text, (SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "Authorized staff can delete compliance forms" ON public.compliance_forms;
CREATE POLICY "Authorized staff can delete compliance forms"
  ON public.compliance_forms FOR DELETE
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_faculty()
    OR public.is_authorized_staff()
    OR public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
    OR (
      public.is_class_rep((SELECT auth.uid()))
      AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
      AND public.is_class_rep_for_section(target_section::text, (SELECT auth.uid()))
    )
  );
