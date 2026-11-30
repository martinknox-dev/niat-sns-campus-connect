-- Migration: Generalized per-club role Access Control overrides (Club Presidents, Club Vice Presidents, Club Members)
-- Timestamp: 20261130102500

-- 1. Create normalized club_role_permissions table
CREATE TABLE IF NOT EXISTS public.club_role_permissions (
  club_id UUID NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  club_role TEXT NOT NULL CHECK (club_role IN ('president', 'vice_president', 'member')),
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (club_id, club_role)
);

CREATE INDEX IF NOT EXISTS idx_club_role_permissions_role
  ON public.club_role_permissions (club_role, club_id);

-- Migrate any existing club_president_permissions rows cleanly
INSERT INTO public.club_role_permissions (club_id, club_role, permissions, updated_by, updated_at)
SELECT club_id, 'president', permissions, updated_by, updated_at
FROM public.club_president_permissions
ON CONFLICT (club_id, club_role) DO NOTHING;

ALTER TABLE public.club_role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can view club_role_permissions" ON public.club_role_permissions;
CREATE POLICY "Authenticated users can view club_role_permissions"
  ON public.club_role_permissions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.club_role_permissions;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Update get_user_effective_permissions to resolve per-club president, vice_president, and member overrides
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
  v_club_rec RECORD;
  v_has_pres_club BOOLEAN := false;
  v_has_vp_club BOOLEAN := false;
  v_has_member_club BOOLEAN := false;
  v_pres_default_perms JSONB;
  v_vp_default_perms JSONB;
  v_student_default_perms JSONB;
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

  -- A. Non-club roles (faculty, class_rep, user_custom_roles)
  FOR v_role IN
    SELECT rp.permissions
    FROM public.role_permissions rp
    WHERE (
        rp.role_key = COALESCE(v_sys_role, 'student')
        AND rp.role_key NOT IN ('president', 'vice_president', 'student')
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

  SELECT permissions INTO v_pres_default_perms FROM public.role_permissions WHERE role_key = 'president';
  SELECT permissions INTO v_vp_default_perms FROM public.role_permissions WHERE role_key = 'vice_president';
  SELECT permissions INTO v_student_default_perms FROM public.role_permissions WHERE role_key = 'student';

  -- B. Club Presidents (per club)
  FOR v_club_rec IN
    SELECT DISTINCT c.id, crp.permissions AS custom_permissions
    FROM public.clubs c
    LEFT JOIN public.club_role_permissions crp
      ON crp.club_id = c.id AND crp.club_role = 'president'
    WHERE c.president_id = check_user_id
       OR EXISTS (
         SELECT 1 FROM public.club_memberships cm
         WHERE cm.club_id = c.id
           AND cm.user_id = check_user_id
           AND cm.role = 'president'
       )
  LOOP
    v_has_pres_club := true;
    v_source_perms := COALESCE(v_club_rec.custom_permissions, v_pres_default_perms, '{}'::jsonb);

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

  -- C. Club Vice Presidents (per club)
  FOR v_club_rec IN
    SELECT DISTINCT c.id, crp.permissions AS custom_permissions
    FROM public.clubs c
    LEFT JOIN public.club_role_permissions crp
      ON crp.club_id = c.id AND crp.club_role = 'vice_president'
    WHERE c.vice_president_id = check_user_id
       OR EXISTS (
         SELECT 1 FROM public.club_memberships cm
         WHERE cm.club_id = c.id
           AND cm.user_id = check_user_id
           AND cm.role = 'vice_president'
       )
  LOOP
    v_has_vp_club := true;
    v_source_perms := COALESCE(v_club_rec.custom_permissions, v_vp_default_perms, '{}'::jsonb);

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

  IF NOT v_has_vp_club AND v_sys_role = 'vice_president' THEN
    FOR v_key, v_val IN
      SELECT key, (value::text = 'true')
      FROM jsonb_each(COALESCE(v_vp_default_perms, '{}'::jsonb))
    LOOP
      IF v_val THEN
        v_result := v_result || jsonb_build_object(v_key, true);
      ELSIF NOT (v_result ? v_key) THEN
        v_result := v_result || jsonb_build_object(v_key, false);
      END IF;
    END LOOP;
  END IF;

  -- D. Club Members (per club)
  FOR v_club_rec IN
    SELECT DISTINCT cm.club_id AS id, crp.permissions AS custom_permissions
    FROM public.club_memberships cm
    LEFT JOIN public.club_role_permissions crp
      ON crp.club_id = cm.club_id AND crp.club_role = 'member'
    WHERE cm.user_id = check_user_id
      AND cm.role NOT IN ('president', 'vice_president')
  LOOP
    v_has_member_club := true;
    v_source_perms := COALESCE(v_club_rec.custom_permissions, v_student_default_perms, '{}'::jsonb);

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

  IF NOT v_has_pres_club
     AND NOT v_has_vp_club
     AND NOT v_has_member_club
     AND COALESCE(v_sys_role, 'student') = 'student' THEN
    FOR v_key, v_val IN
      SELECT key, (value::text = 'true')
      FROM jsonb_each(COALESCE(v_student_default_perms, '{}'::jsonb))
    LOOP
      IF v_val THEN
        v_result := v_result || jsonb_build_object(v_key, true);
      ELSIF NOT (v_result ? v_key) THEN
        v_result := v_result || jsonb_build_object(v_key, false);
      END IF;
    END LOOP;
  END IF;

  -- E. General Club Council President & Vice President always retain Campus Advisory management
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

-- 3. Generalized RPCs to save or reset per-club role overrides
CREATE OR REPLACE FUNCTION public.update_club_role_permissions(
  p_club_id UUID,
  p_club_role TEXT,
  p_permissions JSONB
)
RETURNS public.club_role_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_target_role_key TEXT;
  v_target_priority INTEGER;
  v_caller_perms JSONB;
  v_clamped JSONB;
  v_saved public.club_role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  IF p_club_role NOT IN ('president', 'vice_president', 'member') THEN
    RAISE EXCEPTION 'Invalid club role: %', p_club_role;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.clubs WHERE id = p_club_id) THEN
    RAISE EXCEPTION 'Club not found.';
  END IF;

  v_target_role_key := CASE WHEN p_club_role = 'member' THEN 'student' ELSE p_club_role END;

  SELECT priority INTO v_target_priority
  FROM public.role_permissions
  WHERE role_key = v_target_role_key;

  v_target_priority := COALESCE(
    v_target_priority,
    CASE p_club_role
      WHEN 'president' THEN 3
      WHEN 'vice_president' THEN 4
      ELSE 6
    END
  );

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  IF NOT v_is_dev AND v_target_priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: You can only configure club roles strictly below your own priority tier.';
  END IF;

  v_caller_perms := public.get_user_effective_permissions(v_caller_id);
  v_clamped := public.clamp_permissions_for_tier(
    COALESCE(p_permissions, '{}'::jsonb),
    v_caller_perms,
    v_target_priority,
    v_is_dev
  );

  INSERT INTO public.club_role_permissions (club_id, club_role, permissions, updated_by, updated_at)
  VALUES (p_club_id, p_club_role, v_clamped, v_caller_id, now())
  ON CONFLICT (club_id, club_role) DO UPDATE
    SET
      permissions = EXCLUDED.permissions,
      updated_by = EXCLUDED.updated_by,
      updated_at = EXCLUDED.updated_at
  RETURNING * INTO v_saved;

  RETURN v_saved;
END;
$$;

REVOKE ALL ON FUNCTION public.update_club_role_permissions(UUID, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_club_role_permissions(UUID, TEXT, JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.reset_club_role_permissions(
  p_club_id UUID,
  p_club_role TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_target_role_key TEXT;
  v_target_priority INTEGER;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  IF p_club_role NOT IN ('president', 'vice_president', 'member') THEN
    RAISE EXCEPTION 'Invalid club role: %', p_club_role;
  END IF;

  v_target_role_key := CASE WHEN p_club_role = 'member' THEN 'student' ELSE p_club_role END;

  SELECT priority INTO v_target_priority
  FROM public.role_permissions
  WHERE role_key = v_target_role_key;

  v_target_priority := COALESCE(
    v_target_priority,
    CASE p_club_role
      WHEN 'president' THEN 3
      WHEN 'vice_president' THEN 4
      ELSE 6
    END
  );

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  IF NOT v_is_dev AND v_target_priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: You can only reset club roles strictly below your own priority tier.';
  END IF;

  DELETE FROM public.club_role_permissions
  WHERE club_id = p_club_id
    AND club_role = p_club_role;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_club_role_permissions(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_club_role_permissions(UUID, TEXT) TO authenticated;
