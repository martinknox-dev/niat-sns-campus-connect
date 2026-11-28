-- Migration: Grant Developer & Faculty permanent unrestricted Media Hub access & Settings control
-- Timestamp: 20261128193000

-- 1. Combined settings-admin check: Developer, Faculty, and Media Club President
CREATE OR REPLACE FUNCTION public.is_media_hub_admin(check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_media_club_president(check_user_id)
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = check_user_id
        AND p.system_role IN ('developer', 'faculty')
    );
$$;

REVOKE ALL ON FUNCTION public.is_media_hub_admin(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_media_hub_admin(UUID) TO authenticated;

-- 2. Update feature check so Developer, Faculty, and Media Club President ALWAYS have full access
--    (their access cannot be restricted by access_config)
CREATE OR REPLACE FUNCTION public.has_media_hub_feature(
  p_feature TEXT,
  check_user_id UUID DEFAULT auth.uid()
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_config JSONB;
  v_sys_role TEXT;
  v_media_club_id UUID;
  v_is_media_vp BOOLEAN := false;
  v_is_media_member BOOLEAN := false;
  v_is_any_pres BOOLEAN := false;
  v_is_any_vp BOOLEAN := false;
  v_is_class_rep BOOLEAN := false;
  v_custom_role TEXT;
BEGIN
  IF check_user_id IS NULL THEN
    RETURN false;
  END IF;

  IF p_feature NOT IN ('gallery', 'drive', 'upload', 'manage') THEN
    RETURN false;
  END IF;

  -- Developer, Faculty, and Media Club President ALWAYS retain full unrestricted access
  IF public.is_media_hub_admin(check_user_id) THEN
    RETURN true;
  END IF;

  SELECT access_config INTO v_config
  FROM public.media_season_config
  WHERE id = true;

  v_config := COALESCE(v_config, '{}'::jsonb);

  SELECT system_role::TEXT INTO v_sys_role
  FROM public.profiles
  WHERE id = check_user_id;

  SELECT id INTO v_media_club_id
  FROM public.clubs
  WHERE slug = 'media-club' OR LOWER(name) = 'media club'
  LIMIT 1;

  IF v_media_club_id IS NOT NULL THEN
    SELECT (
      c.vice_president_id = check_user_id
      OR EXISTS (
        SELECT 1 FROM public.club_memberships cm
        WHERE cm.club_id = c.id AND cm.user_id = check_user_id AND cm.role = 'vice_president'
      )
    ) INTO v_is_media_vp
    FROM public.clubs c
    WHERE c.id = v_media_club_id;

    SELECT EXISTS (
      SELECT 1 FROM public.club_memberships cm
      WHERE cm.club_id = v_media_club_id
        AND cm.user_id = check_user_id
        AND cm.role NOT IN ('president', 'vice_president')
    ) INTO v_is_media_member;
  END IF;

  IF v_is_media_vp AND COALESCE((v_config->'media_club_vp'->>p_feature)::boolean, true) THEN
    RETURN true;
  END IF;

  IF v_is_media_member AND COALESCE((v_config->'media_club_members'->>p_feature)::boolean, p_feature <> 'manage') THEN
    RETURN true;
  END IF;

  SELECT (
    v_sys_role = 'president'
    OR EXISTS (
      SELECT 1 FROM public.club_memberships cm
      WHERE cm.user_id = check_user_id
        AND cm.role = 'president'
        AND (v_media_club_id IS NULL OR cm.club_id <> v_media_club_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.clubs c
      WHERE c.president_id = check_user_id
        AND (v_media_club_id IS NULL OR c.id <> v_media_club_id)
    )
  ) INTO v_is_any_pres;

  IF v_is_any_pres AND COALESCE((v_config->'all_presidents'->>p_feature)::boolean, true) THEN
    RETURN true;
  END IF;

  SELECT (
    NOT v_is_media_vp
    AND (
      v_sys_role = 'vice_president'
      OR EXISTS (
        SELECT 1 FROM public.club_memberships cm
        WHERE cm.user_id = check_user_id
          AND cm.role = 'vice_president'
          AND (v_media_club_id IS NULL OR cm.club_id <> v_media_club_id)
      )
      OR EXISTS (
        SELECT 1 FROM public.clubs c
        WHERE c.vice_president_id = check_user_id
          AND (v_media_club_id IS NULL OR c.id <> v_media_club_id)
      )
    )
  ) INTO v_is_any_vp;

  IF v_is_any_vp AND COALESCE((v_config->'all_vice_presidents'->>p_feature)::boolean, true) THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.class_representatives cr
    WHERE cr.student_id = check_user_id
  ) INTO v_is_class_rep;

  IF v_is_class_rep AND COALESCE((v_config->'class_reps'->>p_feature)::boolean, p_feature <> 'manage') THEN
    RETURN true;
  END IF;

  -- Custom roles optionally configured in access_config
  FOR v_custom_role IN
    SELECT ucr.role_key FROM public.user_custom_roles ucr WHERE ucr.user_id = check_user_id
  LOOP
    IF COALESCE((v_config->v_custom_role->>p_feature)::boolean, false) THEN
      RETURN true;
    END IF;
  END LOOP;

  -- General students (not Media Club, not Class Rep, not Pres/VP/Faculty/Developer)
  IF v_sys_role = 'student'
     AND NOT v_is_media_member
     AND NOT v_is_media_vp
     AND NOT v_is_any_pres
     AND NOT v_is_any_vp
     AND NOT v_is_class_rep THEN
    RETURN COALESCE((v_config->'other_students'->>p_feature)::boolean, p_feature <> 'manage');
  END IF;

  RETURN false;
END;
$$;

-- 3. Allow Developer, Faculty, and Media Club President (plus migration/service roles) to update access_config
CREATE OR REPLACE FUNCTION public.protect_media_hub_access_config()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.access_config IS DISTINCT FROM OLD.access_config THEN
    IF current_user IN ('postgres', 'supabase_admin')
       OR COALESCE((SELECT auth.role()), '') = 'service_role' THEN
      RETURN NEW;
    END IF;
    IF NOT public.is_media_hub_admin((SELECT auth.uid())) THEN
      RAISE EXCEPTION 'Only Developer, Faculty, or the Media Club President may change Media Hub access settings.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_media_hub_access_config(p_access_config JSONB)
RETURNS public.media_season_config
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_sanitized JSONB;
  v_updated public.media_season_config;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_media_hub_admin(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Only Developer, Faculty, or the Media Club President can configure Media Hub access.';
  END IF;

  -- Strip fixed-access admin groups so they can never be restricted in config
  v_sanitized := COALESCE(p_access_config, '{}'::jsonb) - 'developer' - 'faculty';

  UPDATE public.media_season_config
  SET
    access_config = v_sanitized,
    updated_by = v_caller_id,
    updated_at = now()
  WHERE id = true
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

-- Clean up legacy developer/faculty keys from existing row
UPDATE public.media_season_config
SET access_config = COALESCE(access_config, '{}'::jsonb) - 'developer' - 'faculty'
WHERE id = true;
