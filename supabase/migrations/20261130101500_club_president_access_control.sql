-- Migration: Per-club President Access Control overrides & dynamic permission resolution
-- Timestamp: 20261130101500

-- 1. Create club_president_permissions table
CREATE TABLE IF NOT EXISTS public.club_president_permissions (
  club_id UUID PRIMARY KEY REFERENCES public.clubs(id) ON DELETE CASCADE,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.club_president_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view club_president_permissions" ON public.club_president_permissions;
CREATE POLICY "Authenticated users can view club_president_permissions"
  ON public.club_president_permissions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.club_president_permissions;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Update get_user_effective_permissions to resolve per-club president overrides
CREATE OR REPLACE FUNCTION public.get_user_effective_permissions(check_user_id UUID DEFAULT auth.uid())
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB := '{}'::jsonb;
  v_sys_role TEXT;
  v_role RECORD;
  v_pres_club RECORD;
  v_has_pres_club BOOLEAN := false;
  v_pres_default_perms JSONB;
  v_source_perms JSONB;
  v_key TEXT;
  v_val BOOLEAN;
  v_is_general_leader BOOLEAN := false;
BEGIN
  SELECT p.system_role::TEXT INTO v_sys_role
  FROM public.profiles p
  WHERE p.id = check_user_id;

  IF v_sys_role = 'developer' THEN
    SELECT permissions INTO v_result FROM public.role_permissions WHERE role_key = 'developer';
    RETURN COALESCE(v_result, '{}'::jsonb);
  END IF;

  -- A. Merge non-president roles (system role other than president, VP memberships, class_rep, custom roles)
  FOR v_role IN
    SELECT rp.permissions
    FROM public.role_permissions rp
    WHERE (
        rp.role_key = COALESCE(v_sys_role, 'student')
        AND rp.role_key <> 'president'
      )
      OR (
        rp.role_key = 'vice_president'
        AND EXISTS (
          SELECT 1 FROM public.club_memberships cm
          WHERE cm.user_id = check_user_id AND cm.role = 'vice_president'
        )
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
        WHERE ucr.user_id = check_user_id AND ucr.role_key = rp.role_key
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

  -- B. Merge club-specific President permissions (falling back to global 'president' if no override row)
  SELECT permissions INTO v_pres_default_perms
  FROM public.role_permissions
  WHERE role_key = 'president';

  FOR v_pres_club IN
    SELECT DISTINCT c.id, cpp.permissions AS custom_permissions
    FROM public.clubs c
    LEFT JOIN public.club_president_permissions cpp ON cpp.club_id = c.id
    WHERE c.president_id = check_user_id
       OR EXISTS (
         SELECT 1 FROM public.club_memberships cm
         WHERE cm.club_id = c.id
           AND cm.user_id = check_user_id
           AND cm.role = 'president'
       )
  LOOP
    v_has_pres_club := true;
    v_source_perms := COALESCE(v_pres_club.custom_permissions, v_pres_default_perms, '{}'::jsonb);

    FOR v_key, v_val IN
      SELECT key, (value::text = 'true')
      FROM jsonb_each(v_source_perms)
    LOOP
      IF v_val THEN
        v_result := v_result || jsonb_build_object(v_key, true);
      ELSIF NOT (v_result ? v_key) THEN
        v_result := v_result || jsonb_build_object(v_key, false);
      END IF;
    END LOOP;
  END LOOP;

  -- Fallback if profile has system_role = 'president' with no linked club yet
  IF NOT v_has_pres_club AND v_sys_role = 'president' THEN
    FOR v_key, v_val IN
      SELECT key, (value::text = 'true')
      FROM jsonb_each(COALESCE(v_pres_default_perms, '{}'::jsonb))
    LOOP
      IF v_val THEN
        v_result := v_result || jsonb_build_object(v_key, true);
      ELSIF NOT (v_result ? v_key) THEN
        v_result := v_result || jsonb_build_object(v_key, false);
      END IF;
    END LOOP;
  END IF;

  -- C. General Club Council President & Vice President always retain Campus Advisory management
  SELECT EXISTS (
    SELECT 1
    FROM public.clubs c
    WHERE c.slug = 'general-council'
      AND (
        c.president_id = check_user_id
        OR c.vice_president_id = check_user_id
        OR EXISTS (
          SELECT 1 FROM public.club_memberships cm
          WHERE cm.club_id = c.id
            AND cm.user_id = check_user_id
            AND cm.role IN ('president', 'vice_president')
        )
      )
  ) INTO v_is_general_leader;

  IF v_is_general_leader THEN
    v_result := v_result || jsonb_build_object('action.advisories.manage', true);
  END IF;

  RETURN v_result;
END;
$$;

-- 3. Secure RPC to save custom permissions for a specific Club President
CREATE OR REPLACE FUNCTION public.update_club_president_permissions(
  p_club_id UUID,
  p_permissions JSONB
)
RETURNS public.club_president_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_president_priority INTEGER;
  v_caller_perms JSONB;
  v_clamped JSONB;
  v_saved public.club_president_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.clubs WHERE id = p_club_id) THEN
    RAISE EXCEPTION 'Club not found.';
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  SELECT priority INTO v_president_priority
  FROM public.role_permissions
  WHERE role_key = 'president';

  v_president_priority := COALESCE(v_president_priority, 3);

  IF NOT v_is_dev AND v_president_priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: Only roles strictly above President tier can configure specific Club Presidents.';
  END IF;

  v_caller_perms := public.get_user_effective_permissions(v_caller_id);
  v_clamped := public.clamp_permissions_for_tier(
    COALESCE(p_permissions, '{}'::jsonb),
    v_caller_perms,
    v_president_priority,
    v_is_dev
  );

  INSERT INTO public.club_president_permissions (club_id, permissions, updated_by, updated_at)
  VALUES (p_club_id, v_clamped, v_caller_id, now())
  ON CONFLICT (club_id) DO UPDATE
    SET
      permissions = EXCLUDED.permissions,
      updated_by = EXCLUDED.updated_by,
      updated_at = EXCLUDED.updated_at
  RETURNING * INTO v_saved;

  RETURN v_saved;
END;
$$;

REVOKE ALL ON FUNCTION public.update_club_president_permissions(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_club_president_permissions(UUID, JSONB) TO authenticated;

-- 4. Secure RPC to clear override & restore default President inheritance for a club
CREATE OR REPLACE FUNCTION public.reset_club_president_permissions(p_club_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_president_priority INTEGER;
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

  SELECT priority INTO v_president_priority
  FROM public.role_permissions
  WHERE role_key = 'president';

  v_president_priority := COALESCE(v_president_priority, 3);

  IF NOT v_is_dev AND v_president_priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: Only roles strictly above President tier can reset specific Club Presidents.';
  END IF;

  DELETE FROM public.club_president_permissions
  WHERE club_id = p_club_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_club_president_permissions(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_club_president_permissions(UUID) TO authenticated;
