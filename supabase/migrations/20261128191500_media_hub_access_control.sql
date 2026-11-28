-- Migration: Media Club President-controlled Media Hub access matrix (Gallery, Drive Folders, Upload, Settings/Manage)
-- Timestamp: 20261128191500

-- 1. Add access_config JSONB column to media_season_config
ALTER TABLE public.media_season_config
  ADD COLUMN IF NOT EXISTS access_config JSONB NOT NULL DEFAULT '{
    "developer": { "gallery": true, "drive": true, "upload": true, "manage": true },
    "faculty": { "gallery": true, "drive": true, "upload": true, "manage": true },
    "media_club_vp": { "gallery": true, "drive": true, "upload": true, "manage": true },
    "media_club_members": { "gallery": true, "drive": true, "upload": true, "manage": false },
    "all_presidents": { "gallery": true, "drive": true, "upload": true, "manage": true },
    "all_vice_presidents": { "gallery": true, "drive": true, "upload": true, "manage": true },
    "class_reps": { "gallery": true, "drive": true, "upload": true, "manage": false },
    "other_students": { "gallery": true, "drive": true, "upload": true, "manage": false }
  }'::jsonb;

-- 2. Media Club President & feature authorization helpers
CREATE OR REPLACE FUNCTION public.is_media_club_president(check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.clubs c
    WHERE (c.slug = 'media-club' OR LOWER(c.name) = 'media club')
      AND (
        c.president_id = check_user_id
        OR EXISTS (
          SELECT 1
          FROM public.club_memberships cm
          WHERE cm.club_id = c.id
            AND cm.user_id = check_user_id
            AND cm.role = 'president'
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_media_club_president(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_media_club_president(UUID) TO authenticated;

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

  -- Media Club President ALWAYS retains full control
  IF public.is_media_club_president(check_user_id) THEN
    RETURN true;
  END IF;

  SELECT access_config INTO v_config
  FROM public.media_season_config
  WHERE id = true;

  v_config := COALESCE(v_config, '{}'::jsonb);

  SELECT system_role::TEXT INTO v_sys_role
  FROM public.profiles
  WHERE id = check_user_id;

  IF v_sys_role = 'developer' THEN
    RETURN COALESCE((v_config->'developer'->>p_feature)::boolean, true);
  END IF;

  IF v_sys_role = 'faculty' AND COALESCE((v_config->'faculty'->>p_feature)::boolean, true) THEN
    RETURN true;
  END IF;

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

REVOKE ALL ON FUNCTION public.has_media_hub_feature(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_media_hub_feature(TEXT, UUID) TO authenticated;

-- 3. Protect access_config from direct modification except by Media Club President
CREATE OR REPLACE FUNCTION public.protect_media_hub_access_config()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.access_config IS DISTINCT FROM OLD.access_config THEN
    IF NOT public.is_media_club_president((SELECT auth.uid())) THEN
      RAISE EXCEPTION 'Only the Media Club President may change Media Hub access settings.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_media_hub_access_config ON public.media_season_config;
CREATE TRIGGER trg_protect_media_hub_access_config
  BEFORE UPDATE ON public.media_season_config
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_media_hub_access_config();

-- 4. RPC for Media Club President to update Media Hub Access Control
CREATE OR REPLACE FUNCTION public.update_media_hub_access_config(p_access_config JSONB)
RETURNS public.media_season_config
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_updated public.media_season_config;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_media_club_president(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Only the Media Club President can configure Media Hub access.';
  END IF;

  UPDATE public.media_season_config
  SET
    access_config = COALESCE(p_access_config, '{}'::jsonb),
    updated_by = v_caller_id,
    updated_at = now()
  WHERE id = true
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.update_media_hub_access_config(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_media_hub_access_config(JSONB) TO authenticated;

-- 5. Sync RLS policies on media_season_config and campus_media with Media Hub Access Config
DROP POLICY IF EXISTS "Authorities can update media_season_config" ON public.media_season_config;
CREATE POLICY "Authorities can update media_season_config"
  ON public.media_season_config
  FOR UPDATE
  TO authenticated
  USING (public.has_media_hub_feature('manage', (SELECT auth.uid())))
  WITH CHECK (public.has_media_hub_feature('manage', (SELECT auth.uid())));

DROP POLICY IF EXISTS "Authenticated upload to campus_media" ON public.campus_media;
CREATE POLICY "Authenticated upload to campus_media"
  ON public.campus_media
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) IS NOT NULL
    AND (SELECT auth.uid()) = uploaded_by
    AND (
      public.has_media_hub_feature('upload', (SELECT auth.uid()))
      OR public.has_media_hub_feature('manage', (SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "Authorities can update campus_media" ON public.campus_media;
CREATE POLICY "Authorities can update campus_media"
  ON public.campus_media
  FOR UPDATE
  TO authenticated
  USING (public.has_media_hub_feature('manage', (SELECT auth.uid())))
  WITH CHECK (public.has_media_hub_feature('manage', (SELECT auth.uid())));

DROP POLICY IF EXISTS "Authorities can delete campus_media" ON public.campus_media;
CREATE POLICY "Authorities can delete campus_media"
  ON public.campus_media
  FOR DELETE
  TO authenticated
  USING (public.has_media_hub_feature('manage', (SELECT auth.uid())));
