-- Migration: Add role priority ordering, strict hierarchical permission ceilings, and role management RPCs
-- Timestamp: 20261128183000

-- 1. Add priority column to role_permissions (lower number = higher authority)
ALTER TABLE public.role_permissions
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 100;

-- Seed initial priority hierarchy for built-in roles and existing custom roles
UPDATE public.role_permissions
SET priority = CASE role_key
  WHEN 'developer' THEN 1
  WHEN 'faculty' THEN 2
  WHEN 'president' THEN 3
  WHEN 'vice_president' THEN 4
  WHEN 'class_rep' THEN 5
  WHEN 'student' THEN 6
  ELSE 100
END;

WITH numbered_custom AS (
  SELECT role_key, 6 + ROW_NUMBER() OVER (ORDER BY label ASC) AS new_priority
  FROM public.role_permissions
  WHERE role_key NOT IN ('developer', 'faculty', 'president', 'vice_president', 'class_rep', 'student')
)
UPDATE public.role_permissions rp
SET priority = nc.new_priority
FROM numbered_custom nc
WHERE rp.role_key = nc.role_key;

-- Seed page.access_control key on existing rows (true for developer, faculty, president; false otherwise)
UPDATE public.role_permissions
SET permissions = permissions || jsonb_build_object(
  'page.access_control',
  CASE
    WHEN role_key IN ('developer', 'faculty', 'president') THEN true
    ELSE COALESCE((permissions->>'page.access_control')::boolean, false)
  END
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_priority ON public.role_permissions(priority ASC);

-- 2. Hierarchy & Effective Permission Helper Functions
CREATE OR REPLACE FUNCTION public.get_user_min_priority(check_user_id UUID DEFAULT auth.uid())
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT MIN(rp.priority)
      FROM public.role_permissions rp
      WHERE rp.role_key = (SELECT p.system_role::text FROM public.profiles p WHERE p.id = check_user_id)
         OR EXISTS (
           SELECT 1
           FROM public.club_memberships cm
           WHERE cm.user_id = check_user_id
             AND cm.role IN ('president', 'vice_president')
             AND cm.role::text = rp.role_key
         )
         OR (
           rp.role_key = 'class_rep'
           AND EXISTS (
             SELECT 1 FROM public.class_representatives cr
             WHERE cr.student_id = check_user_id
           )
         )
         OR EXISTS (
           SELECT 1 FROM public.user_custom_roles ucr
           WHERE ucr.user_id = check_user_id
             AND ucr.role_key = rp.role_key
         )
    ),
    999
  );
$$;

REVOKE ALL ON FUNCTION public.get_user_min_priority(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_min_priority(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_user_effective_permissions(check_user_id UUID DEFAULT auth.uid())
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB := '{}'::jsonb;
  v_role RECORD;
  v_key TEXT;
  v_val BOOLEAN;
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = check_user_id AND system_role = 'developer') THEN
    SELECT permissions INTO v_result FROM public.role_permissions WHERE role_key = 'developer';
    RETURN COALESCE(v_result, '{}'::jsonb);
  END IF;

  FOR v_role IN
    SELECT rp.permissions
    FROM public.role_permissions rp
    WHERE rp.role_key = COALESCE((SELECT p.system_role::text FROM public.profiles p WHERE p.id = check_user_id), 'student')
       OR EXISTS (
         SELECT 1
         FROM public.club_memberships cm
         WHERE cm.user_id = check_user_id
           AND cm.role IN ('president', 'vice_president')
           AND cm.role::text = rp.role_key
       )
       OR (
         rp.role_key = 'class_rep'
         AND EXISTS (
           SELECT 1 FROM public.class_representatives cr
           WHERE cr.student_id = check_user_id
         )
       )
       OR EXISTS (
         SELECT 1 FROM public.user_custom_roles ucr
         WHERE ucr.user_id = check_user_id
           AND ucr.role_key = rp.role_key
       )
  LOOP
    FOR v_key, v_val IN
      SELECT key, (value::text = 'true')
      FROM jsonb_each(COALESCE(v_role.permissions, '{}'::jsonb))
    LOOP
      IF v_val THEN
        v_result := v_result || jsonb_build_object(v_key, true);
      ELSIF NOT (v_result ? v_key) THEN
        v_result := v_result || jsonb_build_object(v_key, false);
      END IF;
    END LOOP;
  END LOOP;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_user_effective_permissions(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_effective_permissions(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.is_access_control_manager(check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_developer()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = check_user_id AND p.system_role IN ('developer', 'faculty')
    )
    OR (
      COALESCE((public.get_user_effective_permissions(check_user_id)->>'page.access_control')::boolean, false) = true
      AND public.get_user_min_priority(check_user_id) < (
        SELECT COALESCE(MAX(priority), 999) FROM public.role_permissions
      )
    );
$$;

REVOKE ALL ON FUNCTION public.is_access_control_manager(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_access_control_manager(UUID) TO authenticated;

-- Helper: Clamp target permissions so no key exceeds caller permissions or any superior role (priority < target_priority)
CREATE OR REPLACE FUNCTION public.clamp_permissions_for_tier(
  p_raw_permissions JSONB,
  p_caller_permissions JSONB,
  p_target_priority INTEGER,
  p_is_caller_developer BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clamped JSONB := '{}'::jsonb;
  v_key TEXT;
  v_val BOOLEAN;
  v_sup RECORD;
BEGIN
  FOR v_key, v_val IN
    SELECT key, (value::text = 'true')
    FROM jsonb_each(COALESCE(p_raw_permissions, '{}'::jsonb))
  LOOP
    IF v_val THEN
      -- Caller ceiling: non-developers cannot grant permissions they do not possess
      IF NOT p_is_caller_developer AND COALESCE((p_caller_permissions->>v_key)::boolean, false) = false THEN
        v_val := false;
      END IF;

      -- Superior role ceiling: a subsidiary cannot have true for a permission disabled on any role above it
      IF v_val THEN
        FOR v_sup IN
          SELECT permissions
          FROM public.role_permissions
          WHERE priority < p_target_priority
            AND role_key <> 'developer'
        LOOP
          IF COALESCE((v_sup.permissions->>v_key)::boolean, false) = false THEN
            v_val := false;
            EXIT;
          END IF;
        END LOOP;
      END IF;
    END IF;

    v_clamped := v_clamped || jsonb_build_object(v_key, v_val);
  END LOOP;

  RETURN v_clamped;
END;
$$;

REVOKE ALL ON FUNCTION public.clamp_permissions_for_tier(JSONB, JSONB, INTEGER, BOOLEAN) FROM PUBLIC, anon;

-- Helper: After updating or reordering a tier, clamp all lower-tier roles so subsidiaries never exceed parent access
CREATE OR REPLACE FUNCTION public.propagate_tier_ceilings()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role RECORD;
  v_clamped JSONB;
BEGIN
  FOR v_role IN
    SELECT role_key, priority, permissions
    FROM public.role_permissions
    WHERE role_key <> 'developer'
    ORDER BY priority ASC
  LOOP
    v_clamped := public.clamp_permissions_for_tier(
      v_role.permissions,
      v_role.permissions,
      v_role.priority,
      true
    );

    IF v_clamped IS DISTINCT FROM v_role.permissions THEN
      UPDATE public.role_permissions
      SET permissions = v_clamped
      WHERE role_key = v_role.role_key;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.propagate_tier_ceilings() FROM PUBLIC, anon;

-- 3. Update RLS Policies for user_custom_roles and role_permissions (allow scoped Access Control managers)
DROP POLICY IF EXISTS "Users and authorities can read user_custom_roles" ON public.user_custom_roles;
CREATE POLICY "Users and authorities can read user_custom_roles"
  ON public.user_custom_roles
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_access_control_manager((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Developer or faculty can assign custom roles" ON public.user_custom_roles;
CREATE POLICY "Authorities can assign lower-tier custom roles"
  ON public.user_custom_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_access_control_manager((SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.role_permissions rp
      WHERE rp.role_key = user_custom_roles.role_key
        AND rp.is_system = false
        AND (
          public.is_developer()
          OR rp.priority > public.get_user_min_priority((SELECT auth.uid()))
        )
    )
  );

DROP POLICY IF EXISTS "Developer or faculty can remove custom roles" ON public.user_custom_roles;
CREATE POLICY "Authorities can remove lower-tier custom roles"
  ON public.user_custom_roles
  FOR DELETE
  TO authenticated
  USING (
    public.is_access_control_manager((SELECT auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.role_permissions rp
      WHERE rp.role_key = user_custom_roles.role_key
        AND (
          public.is_developer()
          OR rp.priority > public.get_user_min_priority((SELECT auth.uid()))
        )
    )
  );

DROP POLICY IF EXISTS "Developer or Faculty can insert role_permissions" ON public.role_permissions;
CREATE POLICY "Access control managers can insert lower-tier roles"
  ON public.role_permissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    is_system = false
    AND role_key <> 'developer'
    AND public.is_access_control_manager((SELECT auth.uid()))
    AND (
      public.is_developer()
      OR priority > public.get_user_min_priority((SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "Developer or scoped faculty can update role_permissions" ON public.role_permissions;
CREATE POLICY "Access control managers can update lower-tier roles"
  ON public.role_permissions
  FOR UPDATE
  TO authenticated
  USING (
    role_key <> 'developer'
    AND public.is_access_control_manager((SELECT auth.uid()))
    AND (
      public.is_developer()
      OR priority > public.get_user_min_priority((SELECT auth.uid()))
    )
  )
  WITH CHECK (
    role_key <> 'developer'
    AND public.is_access_control_manager((SELECT auth.uid()))
    AND (
      public.is_developer()
      OR priority > public.get_user_min_priority((SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "Developer or Faculty can delete custom role_permissions" ON public.role_permissions;
CREATE POLICY "Access control managers can delete lower-tier custom roles"
  ON public.role_permissions
  FOR DELETE
  TO authenticated
  USING (
    is_system = false
    AND role_key NOT IN ('student', 'class_rep', 'vice_president', 'president', 'faculty', 'developer')
    AND public.is_access_control_manager((SELECT auth.uid()))
    AND (
      public.is_developer()
      OR priority > public.get_user_min_priority((SELECT auth.uid()))
    )
  );

-- 4. Update & Add Dynamic Role Management RPCs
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
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_target_priority INTEGER;
  v_caller_perms JSONB;
  v_clamped JSONB;
  v_updated public.role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_role_key = 'developer' THEN
    RAISE EXCEPTION 'Developer permissions are permanently protected and cannot be modified.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  SELECT priority INTO v_target_priority
  FROM public.role_permissions
  WHERE role_key = p_role_key;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role entry % not found in role_permissions.', p_role_key;
  END IF;

  IF NOT v_is_dev AND v_target_priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: You can only modify roles strictly below your own tier.';
  END IF;

  v_caller_perms := public.get_user_effective_permissions(v_caller_id);
  v_clamped := public.clamp_permissions_for_tier(
    COALESCE(p_permissions, '{}'::jsonb),
    v_caller_perms,
    v_target_priority,
    v_is_dev
  );

  -- Never grant Access Control page to bottom student/class_rep roles via API
  IF p_role_key IN ('student', 'class_rep') THEN
    v_clamped := v_clamped || jsonb_build_object('page.access_control', false);
  END IF;

  UPDATE public.role_permissions
  SET
    permissions = v_clamped,
    updated_by = v_caller_id,
    updated_at = now()
  WHERE role_key = p_role_key
  RETURNING * INTO v_updated;

  -- Automatically clamp any subsidiary role permissions downward if this tier reduced access
  PERFORM public.propagate_tier_ceilings();

  SELECT * INTO v_updated FROM public.role_permissions WHERE role_key = p_role_key;
  RETURN v_updated;
END;
$$;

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
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_new_priority INTEGER;
  v_caller_perms JSONB;
  v_clamped JSONB;
  v_clean_label TEXT;
  v_role_key TEXT;
  v_created public.role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required to create roles.';
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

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

  -- Place newly created role immediately below creator's own tier so creator's full ceiling is available
  v_new_priority := GREATEST(v_caller_priority + 1, 2);

  UPDATE public.role_permissions
  SET priority = priority + 1
  WHERE priority >= v_new_priority;

  v_caller_perms := public.get_user_effective_permissions(v_caller_id);
  v_clamped := public.clamp_permissions_for_tier(
    COALESCE(p_permissions, '{}'::jsonb),
    v_caller_perms,
    v_new_priority,
    v_is_dev
  );

  INSERT INTO public.role_permissions (role_key, label, description, permissions, is_system, priority, updated_by, updated_at)
  VALUES (
    v_role_key,
    v_clean_label,
    NULLIF(TRIM(COALESCE(p_description, '')), ''),
    v_clamped,
    false,
    v_new_priority,
    v_caller_id,
    now()
  )
  RETURNING * INTO v_created;

  PERFORM public.propagate_tier_ceilings();
  RETURN v_created;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_custom_role_details(
  p_role_key TEXT,
  p_label TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL
)
RETURNS public.role_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_target public.role_permissions;
  v_clean_label TEXT;
  v_updated public.role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_role_key = 'developer' THEN
    RAISE EXCEPTION 'Developer role cannot be modified.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  SELECT * INTO v_target FROM public.role_permissions WHERE role_key = p_role_key;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role % not found.', p_role_key;
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  IF NOT v_is_dev AND v_target.priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: You can only edit roles strictly below your own tier.';
  END IF;

  v_clean_label := v_target.label;
  IF NOT v_target.is_system AND p_label IS NOT NULL THEN
    v_clean_label := TRIM(p_label);
    IF LENGTH(v_clean_label) < 2 OR LENGTH(v_clean_label) > 40 THEN
      RAISE EXCEPTION 'Role name must be between 2 and 40 characters.';
    END IF;
  END IF;

  UPDATE public.role_permissions
  SET
    label = v_clean_label,
    description = CASE
      WHEN p_description IS NULL THEN description
      ELSE NULLIF(TRIM(p_description), '')
    END,
    updated_by = v_caller_id,
    updated_at = now()
  WHERE role_key = p_role_key
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.update_custom_role_details(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_custom_role_details(TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_custom_role(p_role_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_target public.role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  SELECT * INTO v_target FROM public.role_permissions WHERE role_key = p_role_key;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role % not found.', p_role_key;
  END IF;

  IF v_target.is_system OR p_role_key IN ('student', 'class_rep', 'vice_president', 'president', 'faculty', 'developer') THEN
    RAISE EXCEPTION 'Protected core roles cannot be deleted.';
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  IF NOT v_is_dev AND v_target.priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: You can only delete custom roles strictly below your own tier.';
  END IF;

  DELETE FROM public.role_permissions
  WHERE role_key = p_role_key AND is_system = false;

  -- Compact priorities cleanly
  WITH ranked AS (
    SELECT role_key, ROW_NUMBER() OVER (ORDER BY priority ASC, label ASC) AS new_p
    FROM public.role_permissions
  )
  UPDATE public.role_permissions rp
  SET priority = r.new_p
  FROM ranked r
  WHERE rp.role_key = r.role_key;

  PERFORM public.propagate_tier_ceilings();
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.reorder_role_priorities(p_ordered_keys TEXT[])
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_total_count INTEGER;
  v_idx INTEGER;
  v_key TEXT;
  v_existing_priority INTEGER;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  SELECT COUNT(*) INTO v_total_count FROM public.role_permissions;
  IF p_ordered_keys IS NULL OR array_length(p_ordered_keys, 1) <> v_total_count THEN
    RAISE EXCEPTION 'Reorder payload must include all existing roles.';
  END IF;

  IF (SELECT COUNT(DISTINCT k) FROM unnest(p_ordered_keys) AS k) <> v_total_count THEN
    RAISE EXCEPTION 'Duplicate role keys in reorder list.';
  END IF;

  -- Verify all keys exist and higher-or-equal priority slots remain untouched
  FOR v_idx IN 1..v_total_count LOOP
    v_key := p_ordered_keys[v_idx];
    SELECT priority INTO v_existing_priority
    FROM public.role_permissions
    WHERE role_key = v_key;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Unknown role key: %', v_key;
    END IF;

    IF v_key = 'developer' AND v_idx <> 1 THEN
      RAISE EXCEPTION 'Developer role must always stay at priority #1.';
    END IF;

    IF NOT v_is_dev AND v_existing_priority <= v_caller_priority AND v_idx <> v_existing_priority THEN
      RAISE EXCEPTION 'Permission denied: You cannot reorder roles at or above your own priority tier.';
    END IF;

    IF NOT v_is_dev AND v_existing_priority > v_caller_priority AND v_idx <= v_caller_priority THEN
      RAISE EXCEPTION 'Permission denied: Cannot promote a lower role to or above your own priority tier.';
    END IF;
  END LOOP;

  FOR v_idx IN 1..v_total_count LOOP
    UPDATE public.role_permissions
    SET priority = v_idx, updated_by = v_caller_id, updated_at = now()
    WHERE role_key = p_ordered_keys[v_idx];
  END LOOP;

  -- Ensure hierarchy ceiling remains consistent after priority changes
  PERFORM public.propagate_tier_ceilings();
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.reorder_role_priorities(TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reorder_role_priorities(TEXT[]) TO authenticated;
