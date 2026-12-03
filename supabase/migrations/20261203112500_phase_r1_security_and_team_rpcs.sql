-- ============================================================================
-- Phase R1: Security Hardening, Regression Fixes & Atomic Team Finder RPCs
-- Migration: 20261203112500_phase_r1_security_and_team_rpcs.sql
-- ============================================================================

-- ============================================================================
-- SECTION 1: Lock `clubs` Name/Slug & Migrate `campus_events` to `club_id`
-- ============================================================================

-- 1A. Deduplicate any colliding club names (case-insensitive) and enforce UNIQUE (name)
DO $$
DECLARE
  v_dup RECORD;
BEGIN
  FOR v_dup IN
    SELECT id, name,
           ROW_NUMBER() OVER (PARTITION BY LOWER(TRIM(name)) ORDER BY created_at ASC, id ASC) AS rn
    FROM public.clubs
  LOOP
    IF v_dup.rn > 1 THEN
      UPDATE public.clubs
      SET name = TRIM(v_dup.name) || ' (' || v_dup.rn || ')'
      WHERE id = v_dup.id;
    END IF;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.clubs'::regclass
      AND conname = 'clubs_name_unique'
  ) THEN
    ALTER TABLE public.clubs ADD CONSTRAINT clubs_name_unique UNIQUE (name);
  END IF;
END $$;

-- 1B. Update protect_club_leadership_columns() so clubs.name and clubs.slug
--     can ONLY be modified by public.is_developer().
CREATE OR REPLACE FUNCTION public.protect_club_leadership_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (
    NEW.name IS DISTINCT FROM OLD.name
    OR NEW.slug IS DISTINCT FROM OLD.slug
  ) THEN
    IF NOT public.is_developer() THEN
      RAISE EXCEPTION 'Access denied. Only developers can modify club name or slug.';
    END IF;
  END IF;

  IF (
    NEW.president_id IS DISTINCT FROM OLD.president_id
    OR NEW.vice_president_id IS DISTINCT FROM OLD.vice_president_id
  ) THEN
    IF NOT (
      public.is_developer()
      OR public.is_faculty()
      OR current_setting('app.syncing_club_leadership', true) = 'on'
    ) THEN
      RAISE EXCEPTION 'Access denied. Only developers or faculty can modify club President or Vice President assignments.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 1C. Add nullable `club_id` FK to `campus_events`, backfill from `club_name`, and keep synced
ALTER TABLE public.campus_events
  ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES public.clubs(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_campus_events_club_id
  ON public.campus_events(club_id);

UPDATE public.campus_events ce
SET club_id = c.id
FROM public.clubs c
WHERE ce.club_id IS NULL
  AND (
    LOWER(TRIM(c.name)) = LOWER(TRIM(ce.club_name))
    OR (LOWER(TRIM(ce.club_name)) = 'general club council' AND c.slug = 'general-council')
  );

CREATE OR REPLACE FUNCTION public.sync_campus_event_club_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_club_id UUID;
  v_club_name TEXT;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.club_id IS DISTINCT FROM OLD.club_id THEN
    IF NOT (public.is_developer() OR public.is_faculty()) THEN
      RAISE EXCEPTION 'Access denied. Only developers or faculty can reassign an event to another club.';
    END IF;
  END IF;

  IF NEW.club_id IS NOT NULL THEN
    SELECT id, name INTO v_club_id, v_club_name
    FROM public.clubs
    WHERE id = NEW.club_id;

    IF FOUND THEN
      NEW.club_name := v_club_name;
    END IF;
  ELSIF NEW.club_name IS NOT NULL THEN
    SELECT id, name INTO v_club_id, v_club_name
    FROM public.clubs
    WHERE LOWER(TRIM(name)) = LOWER(TRIM(NEW.club_name))
       OR (LOWER(TRIM(NEW.club_name)) = 'general club council' AND slug = 'general-council')
    LIMIT 1;

    IF FOUND THEN
      IF TG_OP = 'UPDATE' AND OLD.club_id IS NOT NULL AND v_club_id <> OLD.club_id THEN
        IF NOT (public.is_developer() OR public.is_faculty()) THEN
          RAISE EXCEPTION 'Access denied. Club leaders cannot transfer an event to another club.';
        END IF;
      END IF;
      NEW.club_id := v_club_id;
      NEW.club_name := v_club_name;
    ELSIF TG_OP = 'UPDATE' AND OLD.club_id IS NOT NULL THEN
      IF NOT (public.is_developer() OR public.is_faculty()) THEN
        RAISE EXCEPTION 'Access denied. Club leaders cannot detach an event from its club.';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_campus_event_club_id ON public.campus_events;
CREATE TRIGGER trg_sync_campus_event_club_id
BEFORE INSERT OR UPDATE ON public.campus_events
FOR EACH ROW
EXECUTE FUNCTION public.sync_campus_event_club_id();

CREATE OR REPLACE FUNCTION public.sync_campus_event_club_name_on_club_rename()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.campus_events
    SET club_name = NEW.name
    WHERE club_id = NEW.id
      AND club_name IS DISTINCT FROM NEW.name;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_campus_event_club_name_on_club_rename ON public.clubs;
CREATE TRIGGER trg_sync_campus_event_club_name_on_club_rename
AFTER UPDATE OF name ON public.clubs
FOR EACH ROW
EXECUTE FUNCTION public.sync_campus_event_club_name_on_club_rename();

-- 1D. Scope event & event_registration ownership strictly via `club_id` (and remove `core_lead`)
CREATE OR REPLACE FUNCTION public.can_manage_event_registrations(p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_developer()
    OR public.is_faculty()
    OR EXISTS (
      SELECT 1
      FROM public.campus_events ce
      JOIN public.clubs c ON c.id = ce.club_id
      WHERE ce.id = p_event_id
        AND (
          c.president_id = (SELECT auth.uid())
          OR c.vice_president_id = (SELECT auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.club_memberships cm
            WHERE cm.club_id = c.id
              AND cm.user_id = (SELECT auth.uid())
              AND cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
          )
        )
    );
$$;

DROP POLICY IF EXISTS "Events insert policy" ON public.campus_events;
CREATE POLICY "Events insert policy"
ON public.campus_events
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR (
    campus_events.club_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.clubs c
      WHERE c.id = campus_events.club_id
        AND (
          c.president_id = (SELECT auth.uid())
          OR c.vice_president_id = (SELECT auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.club_memberships cm
            WHERE cm.club_id = c.id
              AND cm.user_id = (SELECT auth.uid())
              AND cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
          )
        )
    )
  )
);

DROP POLICY IF EXISTS "Events update policy" ON public.campus_events;
CREATE POLICY "Events update policy"
ON public.campus_events
FOR UPDATE
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR (
    campus_events.club_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.clubs c
      WHERE c.id = campus_events.club_id
        AND (
          c.president_id = (SELECT auth.uid())
          OR c.vice_president_id = (SELECT auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.club_memberships cm
            WHERE cm.club_id = c.id
              AND cm.user_id = (SELECT auth.uid())
              AND cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
          )
        )
    )
  )
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR (
    campus_events.club_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.clubs c
      WHERE c.id = campus_events.club_id
        AND (
          c.president_id = (SELECT auth.uid())
          OR c.vice_president_id = (SELECT auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.club_memberships cm
            WHERE cm.club_id = c.id
              AND cm.user_id = (SELECT auth.uid())
              AND cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
          )
        )
    )
  )
);

DROP POLICY IF EXISTS "Events delete policy" ON public.campus_events;
CREATE POLICY "Events delete policy"
ON public.campus_events
FOR DELETE
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR (
    campus_events.club_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.clubs c
      WHERE c.id = campus_events.club_id
        AND (
          c.president_id = (SELECT auth.uid())
          OR c.vice_president_id = (SELECT auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.club_memberships cm
            WHERE cm.club_id = c.id
              AND cm.user_id = (SELECT auth.uid())
              AND cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
          )
        )
    )
  )
);

-- ============================================================================
-- SECTION 2: Lock `event_registrations` Insert, `user_devices` & Fix Directory
-- ============================================================================

-- 2A. Force attendee self-registrations through atomic register_for_campus_event() RPC
DROP POLICY IF EXISTS "Event registrations insert policy" ON public.event_registrations;
CREATE POLICY "Event registrations insert policy"
ON public.event_registrations
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_manage_event_registrations(event_id)
  OR (
    current_setting('app.event_rsvp_rpc', true) = 'on'
    AND (user_id = (SELECT auth.uid()))
    AND status IN ('registered', 'waitlist')
    AND attended_at IS NULL
    AND checked_in_by IS NULL
  )
);

-- 2B. Lock `user_devices` writes to RPCs and block cross-user device hijacking
DROP POLICY IF EXISTS "user_devices_insert_own_or_dev" ON public.user_devices;
DROP POLICY IF EXISTS "user_devices_update_own_or_dev" ON public.user_devices;
DROP POLICY IF EXISTS "user_devices_delete_own_or_dev" ON public.user_devices;

REVOKE INSERT, UPDATE, DELETE ON public.user_devices FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.register_current_device(
  p_device_id UUID,
  p_device_name TEXT,
  p_device_type TEXT DEFAULT 'desktop',
  p_browser TEXT DEFAULT NULL,
  p_os TEXT DEFAULT NULL
)
  RETURNS JSONB
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_session_id_raw TEXT := NULLIF(TRIM(COALESCE(auth.jwt()->>'session_id', '')), '');
  v_session_id UUID;
  v_session_created_at TIMESTAMPTZ;
  v_existing public.user_devices%ROWTYPE;
  v_saved public.user_devices%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('revoked', false, 'device', NULL);
  END IF;

  IF p_device_id IS NULL THEN
    RAISE EXCEPTION 'Device ID is required.';
  END IF;

  IF v_session_id_raw IS NOT NULL THEN
    BEGIN
      v_session_id := v_session_id_raw::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_session_id := NULL;
    END;
  END IF;

  IF v_session_id IS NOT NULL THEN
    SELECT s.created_at INTO v_session_created_at
    FROM auth.sessions s
    WHERE s.id = v_session_id
      AND s.user_id = v_uid
    LIMIT 1;

    IF v_session_created_at IS NULL THEN
      UPDATE public.user_devices
      SET revoked_at = COALESCE(revoked_at, NOW()), is_current = false
      WHERE id = p_device_id AND user_id = v_uid;

      RETURN jsonb_build_object('revoked', true, 'reason', 'session_not_found', 'device', NULL);
    END IF;
  END IF;

  SELECT * INTO v_existing
  FROM public.user_devices
  WHERE id = p_device_id;

  IF v_existing.id IS NOT NULL AND v_existing.user_id <> v_uid THEN
    RAISE EXCEPTION 'Access denied. Device identifier belongs to another user.';
  END IF;

  IF v_existing.id IS NOT NULL AND v_existing.user_id = v_uid AND v_existing.revoked_at IS NOT NULL THEN
    IF v_session_id IS NULL
       OR v_existing.auth_session_id = v_session_id
       OR v_session_created_at <= v_existing.revoked_at THEN
      IF v_session_id IS NOT NULL THEN
        DELETE FROM auth.sessions WHERE id = v_session_id AND user_id = v_uid;
      END IF;
      RETURN jsonb_build_object('revoked', true, 'reason', 'device_revoked', 'device', NULL);
    END IF;
  END IF;

  DELETE FROM public.user_devices ud
  WHERE ud.user_id = v_uid
    AND ud.id <> p_device_id
    AND ud.auth_session_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM auth.sessions s WHERE s.id = ud.auth_session_id
    );

  INSERT INTO public.user_devices (
    id,
    user_id,
    device_name,
    device_type,
    browser,
    os,
    ip_address,
    is_current,
    auth_session_id,
    revoked_at,
    last_active_at
  ) VALUES (
    p_device_id,
    v_uid,
    COALESCE(NULLIF(TRIM(p_device_name), ''), 'Unknown Device'),
    COALESCE(NULLIF(TRIM(p_device_type), ''), 'desktop'),
    NULLIF(TRIM(COALESCE(p_browser, '')), ''),
    NULLIF(TRIM(COALESCE(p_os, '')), ''),
    'Current Session',
    false,
    v_session_id,
    NULL,
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    user_id = EXCLUDED.user_id,
    device_name = EXCLUDED.device_name,
    device_type = EXCLUDED.device_type,
    browser = EXCLUDED.browser,
    os = EXCLUDED.os,
    is_current = false,
    auth_session_id = COALESCE(EXCLUDED.auth_session_id, public.user_devices.auth_session_id),
    revoked_at = NULL,
    last_active_at = NOW()
  RETURNING * INTO v_saved;

  RETURN jsonb_build_object('revoked', false, 'device', to_jsonb(v_saved));
END;
$function$;

-- 2C. Include `class_id` in `public_profile_directory` for Class Rep scoping without PII exposure
CREATE OR REPLACE VIEW public.public_profile_directory AS
SELECT
  id,
  full_name,
  avatar_url,
  roll_no,
  niat_id,
  section,
  department,
  system_role,
  skills,
  github_url,
  linkedin_url,
  portfolio_url,
  class_id
FROM public.profiles;

ALTER VIEW public.public_profile_directory OWNER TO postgres;
REVOKE ALL ON public.public_profile_directory FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_profile_directory TO authenticated, service_role;

-- ============================================================================
-- SECTION 3: Close `club_memberships`, `notices` & `core_lead` Backdoors
-- ============================================================================

-- 3A. Block `core_lead` in protect_club_membership_leadership()
CREATE OR REPLACE FUNCTION public.protect_club_membership_leadership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged boolean := (
    public.is_developer()
    OR public.is_faculty()
    OR current_setting('app.syncing_club_leadership', true) = 'on'
  );
BEGIN
  IF NOT v_is_privileged THEN
    IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.role IN ('president'::public.club_role, 'vice_president'::public.club_role, 'core_lead'::public.club_role) THEN
      RAISE EXCEPTION 'Access denied. Only developers or faculty can assign elevated or legacy club leadership roles.';
    END IF;
    IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.role IN ('president'::public.club_role, 'vice_president'::public.club_role, 'core_lead'::public.club_role) THEN
      RAISE EXCEPTION 'Access denied. Only developers or faculty can modify or remove elevated or legacy club leadership roles.';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- 3B. Block changing `user_id` or `club_id` on `club_memberships` via UPDATE
CREATE OR REPLACE FUNCTION public.guard_club_membership_immutable_keys()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.club_id IS DISTINCT FROM OLD.club_id) THEN
    IF NOT (
      public.is_developer()
      OR public.is_faculty()
      OR current_setting('app.syncing_club_leadership', true) = 'on'
    ) THEN
      RAISE EXCEPTION 'Access denied. Membership user_id and club_id cannot be reassigned.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_club_membership_immutable_keys ON public.club_memberships;
CREATE TRIGGER trg_guard_club_membership_immutable_keys
BEFORE UPDATE ON public.club_memberships
FOR EACH ROW
EXECUTE FUNCTION public.guard_club_membership_immutable_keys();

-- 3C. Require developer or faculty to move ANY member from another club
CREATE OR REPLACE FUNCTION public.trg_enforce_single_club_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev_sync text := current_setting('app.syncing_club_leadership', true);
  v_holds_other_club boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.user_id = OLD.user_id AND NEW.club_id = OLD.club_id THEN
    RETURN NEW;
  END IF;

  SELECT (
    EXISTS (
      SELECT 1 FROM public.clubs c
      WHERE c.id <> NEW.club_id
        AND (c.president_id = NEW.user_id OR c.vice_president_id = NEW.user_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.club_memberships cm
      WHERE cm.user_id = NEW.user_id
        AND cm.club_id <> NEW.club_id
    )
  ) INTO v_holds_other_club;

  IF v_holds_other_club AND NOT (
    public.is_developer()
    OR public.is_faculty()
    OR COALESCE(v_prev_sync, 'off') = 'on'
  ) THEN
    RAISE EXCEPTION 'Access denied. Only developers or faculty can move an existing member from another club.';
  END IF;

  PERFORM set_config('app.syncing_club_leadership', 'on', true);

  UPDATE public.clubs
  SET
    president_id = CASE WHEN president_id = NEW.user_id THEN NULL ELSE president_id END,
    vice_president_id = CASE WHEN vice_president_id = NEW.user_id THEN NULL ELSE vice_president_id END
  WHERE id <> NEW.club_id
    AND (president_id = NEW.user_id OR vice_president_id = NEW.user_id);

  DELETE FROM public.club_memberships
  WHERE user_id = NEW.user_id
    AND club_id <> NEW.club_id;

  PERFORM set_config('app.syncing_club_leadership', COALESCE(v_prev_sync, 'off'), true);
  RETURN NEW;
END;
$$;

-- 3D. Block changing `club_id` on `notices` and drop stale 20261109134419 notice policies
DROP POLICY IF EXISTS "Students can view published notices for their section" ON public.notices;
DROP POLICY IF EXISTS "Club admins, advisors, authors, or developers can update notices" ON public.notices;

CREATE OR REPLACE FUNCTION public.guard_notice_club_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.club_id IS DISTINCT FROM OLD.club_id THEN
    IF NOT (public.is_developer() OR public.is_faculty()) THEN
      RAISE EXCEPTION 'Access denied. Notice club_id cannot be transferred to another club.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_notice_club_immutable ON public.notices;
CREATE TRIGGER trg_guard_notice_club_immutable
BEFORE UPDATE ON public.notices
FOR EACH ROW
EXECUTE FUNCTION public.guard_notice_club_immutable();

-- 3E. Remove `core_lead` from `support_submissions` policies
DROP POLICY IF EXISTS "Support submissions select by authority or owner" ON public.support_submissions;
CREATE POLICY "Support submissions select by authority or owner"
  ON public.support_submissions
  FOR SELECT
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_faculty()
    OR public_submitter_id = (SELECT auth.uid())
    OR (
      cardinality(club_ids) > 0
      AND (
        EXISTS (
          SELECT 1 FROM public.club_memberships cm
          WHERE cm.user_id = (SELECT auth.uid())
            AND cm.role IN ('president', 'vice_president')
            AND cm.club_id = ANY(club_ids)
        )
        OR EXISTS (
          SELECT 1 FROM public.clubs c
          WHERE (c.president_id = (SELECT auth.uid()) OR c.vice_president_id = (SELECT auth.uid()))
            AND c.id = ANY(club_ids)
        )
      )
    )
  );

DROP POLICY IF EXISTS "Authorities can update support submissions" ON public.support_submissions;
CREATE POLICY "Authorities can update support submissions"
  ON public.support_submissions
  FOR UPDATE
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_faculty()
    OR (
      cardinality(club_ids) > 0
      AND (
        EXISTS (
          SELECT 1 FROM public.club_memberships cm
          WHERE cm.user_id = (SELECT auth.uid())
            AND cm.role IN ('president', 'vice_president')
            AND cm.club_id = ANY(club_ids)
        )
        OR EXISTS (
          SELECT 1 FROM public.clubs c
          WHERE (c.president_id = (SELECT auth.uid()) OR c.vice_president_id = (SELECT auth.uid()))
            AND c.id = ANY(club_ids)
        )
      )
    )
  )
  WITH CHECK (
    public.is_developer()
    OR public.is_faculty()
    OR (
      cardinality(club_ids) > 0
      AND (
        EXISTS (
          SELECT 1 FROM public.club_memberships cm
          WHERE cm.user_id = (SELECT auth.uid())
            AND cm.role IN ('president', 'vice_president')
            AND cm.club_id = ANY(club_ids)
        )
        OR EXISTS (
          SELECT 1 FROM public.clubs c
          WHERE (c.president_id = (SELECT auth.uid()) OR c.vice_president_id = (SELECT auth.uid()))
            AND c.id = ANY(club_ids)
        )
      )
    )
  );

-- ============================================================================
-- SECTION 4: RBAC Permission Evaluation, Hierarchy Locks & Account RPC Fixes
-- ============================================================================

-- 4A. Keep get_user_min_priority() aligned with clubs.president_id / vice_president_id
CREATE OR REPLACE FUNCTION public.get_user_min_priority(check_user_id UUID DEFAULT auth.uid())
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sys_role TEXT;
  v_min_priority INTEGER := 999;
  v_role_priority INTEGER;
BEGIN
  IF check_user_id IS NULL THEN
    RETURN 999;
  END IF;

  SELECT system_role::text INTO v_sys_role
  FROM public.profiles
  WHERE id = check_user_id;

  IF v_sys_role = 'developer' THEN
    RETURN 1;
  END IF;

  IF v_sys_role IS NOT NULL THEN
    SELECT COALESCE(rp.priority, CASE v_sys_role
      WHEN 'faculty' THEN 2
      WHEN 'president' THEN 3
      WHEN 'vice_president' THEN 4
      WHEN 'student' THEN 6
      ELSE 999
    END) INTO v_role_priority
    FROM public.role_permissions rp
    WHERE rp.role_key = v_sys_role;

    v_min_priority := LEAST(v_min_priority, COALESCE(v_role_priority, 999));
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.clubs WHERE president_id = check_user_id
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = check_user_id AND role = 'president'
  ) THEN
    SELECT COALESCE(rp.priority, 3) INTO v_role_priority
    FROM public.role_permissions rp WHERE rp.role_key = 'president';
    v_min_priority := LEAST(v_min_priority, COALESCE(v_role_priority, 3));
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.clubs WHERE vice_president_id = check_user_id
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = check_user_id AND role = 'vice_president'
  ) THEN
    SELECT COALESCE(rp.priority, 4) INTO v_role_priority
    FROM public.role_permissions rp WHERE rp.role_key = 'vice_president';
    v_min_priority := LEAST(v_min_priority, COALESCE(v_role_priority, 4));
  END IF;

  IF EXISTS (SELECT 1 FROM public.class_representatives WHERE student_id = check_user_id) THEN
    SELECT COALESCE(rp.priority, 5) INTO v_role_priority
    FROM public.role_permissions rp WHERE rp.role_key = 'class_rep';
    v_min_priority := LEAST(v_min_priority, COALESCE(v_role_priority, 5));
  END IF;

  SELECT MIN(rp.priority) INTO v_role_priority
  FROM public.user_custom_roles ucr
  JOIN public.role_permissions rp ON rp.role_key = ucr.role_key
  WHERE ucr.user_id = check_user_id
    AND ucr.role_key NOT IN ('developer', 'core_lead');

  IF v_role_priority IS NOT NULL THEN
    v_min_priority := LEAST(v_min_priority, v_role_priority);
  END IF;

  RETURN v_min_priority;
END;
$$;

-- 4B. Update has_non_rep_permission() to honor per-club `club_role_permissions` overrides
CREATE OR REPLACE FUNCTION public.has_non_rep_permission(perm_key TEXT, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sys_role TEXT;
  v_has_pres BOOLEAN := false;
  v_has_vp BOOLEAN := false;
  v_has_member BOOLEAN := false;
BEGIN
  IF check_user_id IS NULL OR perm_key IS NULL OR btrim(perm_key) = '' THEN
    RETURN false;
  END IF;

  SELECT p.system_role::text INTO v_sys_role
  FROM public.profiles p
  WHERE p.id = check_user_id;

  IF v_sys_role = 'developer' THEN
    RETURN true;
  END IF;

  -- Non-club global role (e.g. faculty)
  IF v_sys_role IS NOT NULL AND v_sys_role NOT IN ('president', 'vice_president', 'student', 'class_rep') THEN
    IF EXISTS (
      SELECT 1
      FROM public.role_permissions rp
      WHERE rp.role_key = v_sys_role
        AND COALESCE(rp.permissions->>perm_key, 'false') IN ('true', 'read_write')
    ) THEN
      RETURN true;
    END IF;
  END IF;

  -- Custom roles (excluding class_rep, developer, core_lead)
  IF EXISTS (
    SELECT 1
    FROM public.user_custom_roles ucr
    JOIN public.role_permissions rp ON rp.role_key = ucr.role_key
    WHERE ucr.user_id = check_user_id
      AND ucr.role_key NOT IN ('developer', 'core_lead', 'class_rep')
      AND COALESCE(rp.permissions->>perm_key, 'false') IN ('true', 'read_write')
  ) THEN
    RETURN true;
  END IF;

  -- Club Presidents (per-club club_role_permissions -> club_president_permissions -> global president)
  IF EXISTS (
    SELECT 1
    FROM public.clubs c
    LEFT JOIN public.club_role_permissions crp
      ON crp.club_id = c.id AND crp.club_role = 'president'
    LEFT JOIN public.club_president_permissions cpp
      ON cpp.club_id = c.id
    CROSS JOIN (
      SELECT permissions FROM public.role_permissions WHERE role_key = 'president'
    ) rp_pres
    WHERE (
      c.president_id = check_user_id
      OR EXISTS (
        SELECT 1 FROM public.club_memberships cm
        WHERE cm.club_id = c.id
          AND cm.user_id = check_user_id
          AND cm.role = 'president'::public.club_role
      )
    )
    AND COALESCE(
      COALESCE(crp.permissions, cpp.permissions, rp_pres.permissions)->>perm_key,
      'false'
    ) IN ('true', 'read_write')
  ) THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.clubs WHERE president_id = check_user_id
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = check_user_id AND role = 'president'::public.club_role
  ) INTO v_has_pres;

  IF NOT v_has_pres AND v_sys_role = 'president' THEN
    IF EXISTS (
      SELECT 1 FROM public.role_permissions
      WHERE role_key = 'president'
        AND COALESCE(permissions->>perm_key, 'false') IN ('true', 'read_write')
    ) THEN
      RETURN true;
    END IF;
  END IF;

  -- Club Vice Presidents (per-club club_role_permissions -> global vice_president)
  IF EXISTS (
    SELECT 1
    FROM public.clubs c
    LEFT JOIN public.club_role_permissions crp
      ON crp.club_id = c.id AND crp.club_role = 'vice_president'
    CROSS JOIN (
      SELECT permissions FROM public.role_permissions WHERE role_key = 'vice_president'
    ) rp_vp
    WHERE (
      c.vice_president_id = check_user_id
      OR EXISTS (
        SELECT 1 FROM public.club_memberships cm
        WHERE cm.club_id = c.id
          AND cm.user_id = check_user_id
          AND cm.role = 'vice_president'::public.club_role
      )
    )
    AND COALESCE(
      COALESCE(crp.permissions, rp_vp.permissions)->>perm_key,
      'false'
    ) IN ('true', 'read_write')
  ) THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.clubs WHERE vice_president_id = check_user_id
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = check_user_id AND role = 'vice_president'::public.club_role
  ) INTO v_has_vp;

  IF NOT v_has_vp AND v_sys_role = 'vice_president' THEN
    IF EXISTS (
      SELECT 1 FROM public.role_permissions
      WHERE role_key = 'vice_president'
        AND COALESCE(permissions->>perm_key, 'false') IN ('true', 'read_write')
    ) THEN
      RETURN true;
    END IF;
  END IF;

  -- Club Members (per-club club_role_permissions -> global student)
  IF EXISTS (
    SELECT 1
    FROM public.club_memberships cm
    LEFT JOIN public.club_role_permissions crp
      ON crp.club_id = cm.club_id AND crp.club_role = 'member'
    CROSS JOIN (
      SELECT permissions FROM public.role_permissions WHERE role_key = 'student'
    ) rp_stu
    WHERE cm.user_id = check_user_id
      AND cm.role = 'member'::public.club_role
      AND COALESCE(
        COALESCE(crp.permissions, rp_stu.permissions)->>perm_key,
        'false'
      ) IN ('true', 'read_write')
  ) THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.club_memberships WHERE user_id = check_user_id AND role = 'member'::public.club_role
  ) INTO v_has_member;

  IF NOT v_has_pres AND NOT v_has_vp AND NOT v_has_member AND COALESCE(v_sys_role, 'student') = 'student' THEN
    IF EXISTS (
      SELECT 1 FROM public.role_permissions
      WHERE role_key = 'student'
        AND COALESCE(permissions->>perm_key, 'false') IN ('true', 'read_write')
    ) THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

-- 4C. Lock `student` / `class_rep` / `member` against `page.access_control = true`
--     and serialize/guard priority reordering so built-in tiers cannot be inverted.
UPDATE public.role_permissions
SET permissions = permissions || jsonb_build_object('page.access_control', false)
WHERE role_key IN ('student', 'class_rep')
  AND COALESCE((permissions->>'page.access_control')::boolean, false) = true;

UPDATE public.club_role_permissions
SET permissions = permissions || jsonb_build_object('page.access_control', false)
WHERE club_role = 'member'
  AND COALESCE((permissions->>'page.access_control')::boolean, false) = true;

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
    RAISE EXCEPTION 'Permission denied: You can only modify roles strictly below your own priority tier.';
  END IF;

  v_caller_perms := public.get_user_effective_permissions(v_caller_id);
  v_clamped := public.clamp_permissions_for_tier(
    COALESCE(p_permissions, '{}'::jsonb),
    v_caller_perms,
    v_target_priority,
    v_is_dev
  );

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

  RETURN v_updated;
END;
$$;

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

  IF p_club_role = 'member' THEN
    v_clamped := v_clamped || jsonb_build_object('page.access_control', false);
  END IF;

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

  LOCK TABLE public.role_permissions IN EXCLUSIVE MODE;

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

  RETURN v_created;
END;
$$;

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

  LOCK TABLE public.role_permissions IN EXCLUSIVE MODE;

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
    RAISE EXCEPTION 'Permission denied: You can only delete custom roles strictly below your own priority tier.';
  END IF;

  DELETE FROM public.role_permissions
  WHERE role_key = p_role_key AND is_system = false;

  WITH ranked AS (
    SELECT role_key, ROW_NUMBER() OVER (ORDER BY priority ASC, label ASC) AS new_p
    FROM public.role_permissions
  )
  UPDATE public.role_permissions rp
  SET priority = r.new_p
  FROM ranked r
  WHERE rp.role_key = r.role_key;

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
  v_builtin_order TEXT[] := ARRAY['developer', 'faculty', 'president', 'vice_president', 'class_rep', 'student'];
  v_prev_builtin_pos INTEGER := 0;
  v_curr_builtin_pos INTEGER;
  v_bkey TEXT;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  LOCK TABLE public.role_permissions IN EXCLUSIVE MODE;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  SELECT COUNT(*) INTO v_total_count FROM public.role_permissions;
  IF p_ordered_keys IS NULL OR array_length(p_ordered_keys, 1) <> v_total_count THEN
    RAISE EXCEPTION 'Reorder payload must include all existing roles.';
  END IF;

  IF (SELECT COUNT(DISTINCT k) FROM unnest(p_ordered_keys) AS k) <> v_total_count THEN
    RAISE EXCEPTION 'Duplicate role keys in reorder list.';
  END IF;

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

  -- Built-in tier hierarchy must never be inverted
  FOREACH v_bkey IN ARRAY v_builtin_order LOOP
    v_curr_builtin_pos := array_position(p_ordered_keys, v_bkey);
    IF v_curr_builtin_pos IS NOT NULL THEN
      IF v_curr_builtin_pos <= v_prev_builtin_pos THEN
        RAISE EXCEPTION 'Built-in role hierarchy order (developer > faculty > president > vice_president > class_rep > student) cannot be inverted.';
      END IF;
      v_prev_builtin_pos := v_curr_builtin_pos;
    END IF;
  END LOOP;

  FOR v_idx IN 1..v_total_count LOOP
    UPDATE public.role_permissions
    SET priority = v_idx, updated_by = v_caller_id, updated_at = now()
    WHERE role_key = p_ordered_keys[v_idx];
  END LOOP;

  RETURN true;
END;
$$;

-- 4D. Harden handle_new_user(), fix admin_create_account() regression, and enforce
--     get_user_min_priority(p_user_id) in admin_update_account() & admin_delete_account()
CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
DECLARE
  v_full_name TEXT;
  v_roll_no TEXT;
  v_niat_id TEXT;
  v_section public.user_section;
  v_system_role public.system_role;
  v_avatar_url TEXT;
  v_is_admin_context BOOLEAN := (
    current_setting('app.creating_account_rpc', true) = 'on'
    OR current_setting('app.syncing_club_leadership', true) = 'on'
  );
BEGIN
  v_full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    'Campus User'
  );

  v_roll_no := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'roll_no', '')), '');
  v_niat_id := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'niat_id', '')), '');

  BEGIN
    v_section := (NEW.raw_user_meta_data->>'section')::public.user_section;
  EXCEPTION WHEN OTHERS THEN
    v_section := NULL;
  END;

  IF v_is_admin_context THEN
    BEGIN
      v_system_role := COALESCE(
        (NEW.raw_user_meta_data->>'system_role')::public.system_role,
        'student'::public.system_role
      );
    EXCEPTION WHEN OTHERS THEN
      v_system_role := 'student'::public.system_role;
    END;
  ELSE
    v_system_role := 'student'::public.system_role;
  END IF;

  IF v_system_role = 'student' AND v_roll_no IS NULL AND v_niat_id IS NULL THEN
    v_roll_no := 'TEMP-' || SUBSTRING(NEW.id::text, 1, 8);
  END IF;

  v_avatar_url := NEW.raw_user_meta_data->>'avatar_url';

  INSERT INTO public.profiles (
    id,
    full_name,
    roll_no,
    niat_id,
    section,
    system_role,
    avatar_url
  ) VALUES (
    NEW.id,
    v_full_name,
    v_roll_no,
    v_niat_id,
    v_section,
    v_system_role,
    v_avatar_url
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    roll_no = EXCLUDED.roll_no,
    niat_id = COALESCE(EXCLUDED.niat_id, public.profiles.niat_id),
    section = EXCLUDED.section,
    system_role = CASE
      WHEN v_is_admin_context THEN EXCLUDED.system_role
      ELSE public.profiles.system_role
    END,
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url);

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_create_account(
  p_email text,
  p_password text,
  p_full_name text,
  p_roll_no text,
  p_section text,
  p_system_role text,
  p_club_id uuid DEFAULT NULL::uuid,
  p_avatar_url text DEFAULT NULL::text,
  p_niat_id text DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
  v_new_id UUID;
  v_role public.system_role;
  v_sec public.user_section;
  v_clean_email TEXT;
  v_clean_name TEXT;
  v_clean_roll TEXT;
  v_clean_niat TEXT;
  v_is_dev boolean := public.is_developer();
  v_caller_priority integer := public.get_caller_min_priority();
  v_target_priority integer;
  v_actor_role public.system_role;
  v_prev_sync text := current_setting('app.syncing_club_leadership', true);
  v_prev_create text := current_setting('app.creating_account_rpc', true);
BEGIN
  IF NOT (v_is_dev OR public.caller_has_permission('action.accounts.manage')) THEN
    RAISE EXCEPTION 'Access denied. Manage Accounts permission required.';
  END IF;

  v_clean_email := LOWER(TRIM(COALESCE(p_email, '')));
  v_clean_name := TRIM(COALESCE(p_full_name, ''));
  v_clean_roll := NULLIF(TRIM(COALESCE(p_roll_no, '')), '');
  v_clean_niat := TRIM(COALESCE(p_niat_id, ''));

  IF v_clean_name = '' OR LENGTH(v_clean_name) < 2 THEN
    RAISE EXCEPTION 'Full name must be at least 2 characters long.';
  END IF;

  IF v_clean_email = '' OR v_clean_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Please provide a valid institutional email address.';
  END IF;

  IF p_password IS NULL OR LENGTH(p_password) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters long.';
  END IF;

  IF v_clean_niat = '' THEN
    RAISE EXCEPTION 'NIAT ID is mandatory for account creation.';
  END IF;

  IF LEFT(v_clean_niat, 1) <> 'N' THEN
    RAISE EXCEPTION 'Invalid NIAT ID. NIAT ID must start with ''N''.';
  END IF;

  BEGIN
    v_role := p_system_role::public.system_role;
  EXCEPTION WHEN OTHERS THEN
    v_role := 'student'::public.system_role;
  END;

  IF NOT v_is_dev THEN
    IF v_role = 'developer' THEN
      RAISE EXCEPTION 'Access denied. Only developers can create developer accounts.';
    END IF;
    SELECT COALESCE(rp.priority, CASE v_role::text
      WHEN 'faculty' THEN 2
      WHEN 'president' THEN 3
      WHEN 'vice_president' THEN 4
      WHEN 'student' THEN 6
      ELSE 999
    END) INTO v_target_priority
    FROM public.role_permissions rp
    WHERE rp.role_key = v_role::text;

    IF COALESCE(v_target_priority, 999) <= v_caller_priority THEN
      RAISE EXCEPTION 'Access denied. You can only create accounts with a role strictly below your own tier.';
    END IF;
  END IF;

  IF v_role IN ('student', 'president', 'vice_president') AND (p_section IS NULL OR TRIM(p_section) = '' OR p_section = 'none') THEN
    RAISE EXCEPTION 'Section is required for student and club leader accounts.';
  END IF;

  IF v_role = 'president' AND p_club_id IS NULL THEN
    RAISE EXCEPTION 'Assigning a club is mandatory for a President.';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE LOWER(email) = v_clean_email) THEN
    RAISE EXCEPTION 'An account with email % already exists.', v_clean_email;
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE LOWER(TRIM(niat_id)) = LOWER(v_clean_niat)) THEN
    RAISE EXCEPTION 'NIAT ID % is already assigned to another account.', v_clean_niat;
  END IF;

  IF v_clean_roll IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles WHERE LOWER(TRIM(roll_no)) = LOWER(v_clean_roll)
  ) THEN
    RAISE EXCEPTION 'Roll / Register Number % is already assigned to another account.', v_clean_roll;
  END IF;

  IF p_section IS NOT NULL AND TRIM(p_section) != '' AND p_section != 'none' THEN
    BEGIN
      v_sec := UPPER(TRIM(p_section))::public.user_section;
    EXCEPTION WHEN OTHERS THEN
      v_sec := NULL;
    END;
  ELSE
    v_sec := NULL;
  END IF;

  v_new_id := gen_random_uuid();

  PERFORM set_config('app.creating_account_rpc', 'on', true);
  PERFORM set_config('app.syncing_club_leadership', 'on', true);

  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    phone_change, phone_change_token, email_change_token_current, reauthentication_token,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) VALUES (
    v_new_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    v_clean_email, extensions.crypt(p_password, extensions.gen_salt('bf')), NOW(),
    '', '', '', '', '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object(
      'full_name', v_clean_name,
      'roll_no', v_clean_roll,
      'niat_id', v_clean_niat,
      'section', v_sec,
      'system_role', v_role,
      'avatar_url', NULLIF(TRIM(p_avatar_url), '')
    ),
    NOW(), NOW()
  );

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) VALUES (
    gen_random_uuid(),
    v_new_id,
    jsonb_build_object('sub', v_new_id::text, 'email', v_clean_email),
    'email',
    v_new_id::text,
    NOW(), NOW(), NOW()
  );

  UPDATE public.profiles
  SET
    roll_no = v_clean_roll,
    niat_id = v_clean_niat,
    avatar_url = NULLIF(TRIM(p_avatar_url), ''),
    email = COALESCE(NULLIF(btrim(email), ''), v_clean_email)
  WHERE id = v_new_id;

  IF p_club_id IS NOT NULL THEN
    IF v_role IN ('president', 'vice_president') THEN
      INSERT INTO public.club_memberships (club_id, user_id, role)
      VALUES (p_club_id, v_new_id, v_role::text::public.club_role)
      ON CONFLICT (club_id, user_id) DO UPDATE SET role = EXCLUDED.role;

      IF v_role = 'president' THEN
        UPDATE public.clubs SET president_id = v_new_id WHERE id = p_club_id;
      ELSIF v_role = 'vice_president' THEN
        UPDATE public.clubs SET vice_president_id = v_new_id WHERE id = p_club_id;
      END IF;
    ELSIF v_role = 'student' THEN
      INSERT INTO public.club_memberships (club_id, user_id, role)
      VALUES (p_club_id, v_new_id, 'member'::public.club_role)
      ON CONFLICT (club_id, user_id) DO UPDATE SET role = EXCLUDED.role;
    END IF;
  END IF;

  PERFORM set_config('app.creating_account_rpc', COALESCE(v_prev_create, 'off'), true);
  PERFORM set_config('app.syncing_club_leadership', COALESCE(v_prev_sync, 'off'), true);

  SELECT system_role INTO v_actor_role FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.system_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action_type, category, description, metadata
  ) VALUES (
    auth.uid(),
    COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()), 'Admin'),
    (SELECT email FROM auth.users WHERE id = auth.uid()),
    COALESCE(v_actor_role, 'student'::public.system_role),
    'account.create',
    'account',
    'Created ' || v_role || ' account for ' || v_clean_name || ' (' || v_clean_email || ')',
    jsonb_build_object(
      'target_user_id', v_new_id,
      'target_email', v_clean_email,
      'role', v_role,
      'roll_no', v_clean_roll,
      'niat_id', v_clean_niat,
      'section', v_sec,
      'club_id', p_club_id,
      'avatar_url', NULLIF(TRIM(p_avatar_url), '')
    )
  );

  RETURN v_new_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_account(
  p_user_id uuid,
  p_full_name text,
  p_roll_no text,
  p_section text,
  p_system_role text,
  p_new_password text DEFAULT NULL::text,
  p_new_email text DEFAULT NULL::text,
  p_club_id uuid DEFAULT NULL::uuid,
  p_avatar_url text DEFAULT NULL::text,
  p_niat_id text DEFAULT NULL::text
)
  RETURNS boolean
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
  v_role public.system_role;
  v_sec public.user_section;
  v_old_email TEXT;
  v_clean_email TEXT;
  v_clean_roll TEXT;
  v_clean_niat TEXT;
  v_final_niat TEXT;
  v_is_dev boolean := public.is_developer();
  v_caller_priority integer := public.get_caller_min_priority();
  v_target_current_role text;
  v_current_priority integer;
  v_new_priority integer;
  v_actor_role public.system_role;
  v_displaced_id uuid;
  v_prev_sync text := current_setting('app.syncing_club_leadership', true);
BEGIN
  IF NOT (v_is_dev OR public.caller_has_permission('action.accounts.manage')) THEN
    RAISE EXCEPTION 'Access denied. Manage Accounts permission required.';
  END IF;

  BEGIN
    v_role := p_system_role::public.system_role;
  EXCEPTION WHEN OTHERS THEN
    v_role := 'student'::public.system_role;
  END;

  IF NOT v_is_dev THEN
    SELECT system_role::text INTO v_target_current_role FROM public.profiles WHERE id = p_user_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Target account not found.';
    END IF;

    v_current_priority := public.get_user_min_priority(p_user_id);

    IF v_target_current_role = 'developer' OR v_current_priority <= 1 OR v_role = 'developer' THEN
      RAISE EXCEPTION 'Access denied. Developer accounts cannot be modified or assigned.';
    END IF;

    SELECT COALESCE(rp.priority, CASE v_role::text
      WHEN 'faculty' THEN 2 WHEN 'president' THEN 3 WHEN 'vice_president' THEN 4 WHEN 'student' THEN 6 ELSE 999 END)
    INTO v_new_priority FROM public.role_permissions rp WHERE rp.role_key = v_role::text;

    IF COALESCE(v_current_priority, 999) <= v_caller_priority OR COALESCE(v_new_priority, 999) <= v_caller_priority THEN
      RAISE EXCEPTION 'Access denied. You can only modify and assign roles strictly below your own tier.';
    END IF;
  END IF;

  v_clean_roll := NULLIF(TRIM(COALESCE(p_roll_no, '')), '');
  IF v_clean_roll IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles WHERE id <> p_user_id AND LOWER(TRIM(roll_no)) = LOWER(v_clean_roll)
  ) THEN
    RAISE EXCEPTION 'Roll / Register Number % is already assigned to another account.', v_clean_roll;
  END IF;

  IF p_niat_id IS NOT NULL THEN
    v_clean_niat := NULLIF(TRIM(p_niat_id), '');
    IF v_clean_niat IS NULL THEN
      RAISE EXCEPTION 'NIAT ID is mandatory.';
    END IF;
    IF LEFT(v_clean_niat, 1) <> 'N' THEN
      RAISE EXCEPTION 'Invalid NIAT ID. NIAT ID must start with ''N''.';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.profiles WHERE id <> p_user_id AND LOWER(TRIM(niat_id)) = LOWER(v_clean_niat)
    ) THEN
      RAISE EXCEPTION 'NIAT ID % is already assigned to another account.', v_clean_niat;
    END IF;
  END IF;

  IF p_section IS NOT NULL AND TRIM(p_section) != '' AND p_section != 'none' THEN
    BEGIN
      v_sec := UPPER(TRIM(p_section))::public.user_section;
    EXCEPTION WHEN OTHERS THEN
      v_sec := NULL;
    END;
  ELSE
    v_sec := NULL;
  END IF;

  PERFORM set_config('app.syncing_club_leadership', 'on', true);

  UPDATE public.profiles
  SET
    full_name = p_full_name,
    roll_no = v_clean_roll,
    niat_id = CASE
      WHEN p_niat_id IS NOT NULL THEN v_clean_niat
      ELSE niat_id
    END,
    section = v_sec,
    system_role = v_role,
    avatar_url = CASE
      WHEN p_avatar_url IS NOT NULL THEN NULLIF(TRIM(p_avatar_url), '')
      ELSE avatar_url
    END
  WHERE id = p_user_id
  RETURNING niat_id INTO v_final_niat;

  SELECT email INTO v_old_email FROM auth.users WHERE id = p_user_id;
  IF p_new_email IS NOT NULL AND TRIM(p_new_email) != '' THEN
    v_clean_email := LOWER(TRIM(p_new_email));
    IF v_clean_email != v_old_email THEN
      UPDATE auth.users
      SET
        email = v_clean_email,
        email_change = '',
        email_change_token_new = '',
        email_change_token_current = '',
        updated_at = NOW()
      WHERE id = p_user_id;

      UPDATE auth.identities
      SET
        email = v_clean_email,
        identity_data = identity_data || jsonb_build_object('email', v_clean_email),
        updated_at = NOW()
      WHERE user_id = p_user_id;

      UPDATE public.profiles SET email = v_clean_email WHERE id = p_user_id;
    END IF;
  END IF;

  UPDATE auth.users
  SET
    raw_user_meta_data = jsonb_build_object(
      'full_name', p_full_name,
      'roll_no', v_clean_roll,
      'niat_id', v_final_niat,
      'section', v_sec,
      'system_role', v_role,
      'avatar_url', CASE
        WHEN p_avatar_url IS NOT NULL THEN NULLIF(TRIM(p_avatar_url), '')
        ELSE raw_user_meta_data->>'avatar_url'
      END
    ),
    encrypted_password = CASE
      WHEN p_new_password IS NOT NULL AND LENGTH(TRIM(p_new_password)) >= 6
      THEN extensions.crypt(p_new_password, extensions.gen_salt('bf'))
      ELSE encrypted_password
    END,
    updated_at = NOW()
  WHERE id = p_user_id;

  IF v_role IN ('president', 'vice_president') AND p_club_id IS NOT NULL THEN
    UPDATE public.club_memberships
    SET role = 'member'::public.club_role
    WHERE user_id = p_user_id
      AND club_id <> p_club_id
      AND role IN ('president'::public.club_role, 'vice_president'::public.club_role);

    UPDATE public.clubs
    SET
      president_id = CASE WHEN president_id = p_user_id AND id <> p_club_id THEN NULL ELSE president_id END,
      vice_president_id = CASE WHEN vice_president_id = p_user_id AND id <> p_club_id THEN NULL ELSE vice_president_id END
    WHERE (president_id = p_user_id OR vice_president_id = p_user_id) AND id <> p_club_id;

    IF v_role = 'president' THEN
      SELECT president_id INTO v_displaced_id FROM public.clubs WHERE id = p_club_id;
      UPDATE public.club_memberships
      SET role = 'member'::public.club_role
      WHERE club_id = p_club_id AND role = 'president'::public.club_role AND user_id <> p_user_id;
      UPDATE public.clubs SET president_id = p_user_id WHERE id = p_club_id;
    ELSE
      SELECT vice_president_id INTO v_displaced_id FROM public.clubs WHERE id = p_club_id;
      UPDATE public.club_memberships
      SET role = 'member'::public.club_role
      WHERE club_id = p_club_id AND role = 'vice_president'::public.club_role AND user_id <> p_user_id;
      UPDATE public.clubs SET vice_president_id = p_user_id WHERE id = p_club_id;
    END IF;

    INSERT INTO public.club_memberships (club_id, user_id, role)
    VALUES (p_club_id, p_user_id, v_role::text::public.club_role)
    ON CONFLICT (club_id, user_id) DO UPDATE SET role = EXCLUDED.role;

    IF v_displaced_id IS NOT NULL AND v_displaced_id <> p_user_id THEN
      PERFORM public.recompute_user_club_system_role(v_displaced_id);
    END IF;
  ELSIF v_role IN ('student', 'faculty', 'developer') THEN
    UPDATE public.club_memberships
    SET role = 'member'::public.club_role
    WHERE user_id = p_user_id
      AND role IN ('president'::public.club_role, 'vice_president'::public.club_role);

    UPDATE public.clubs
    SET
      president_id = CASE WHEN president_id = p_user_id THEN NULL ELSE president_id END,
      vice_president_id = CASE WHEN vice_president_id = p_user_id THEN NULL ELSE vice_president_id END
    WHERE president_id = p_user_id OR vice_president_id = p_user_id;
  END IF;

  PERFORM set_config('app.syncing_club_leadership', COALESCE(v_prev_sync, 'off'), true);

  SELECT system_role INTO v_actor_role FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.system_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action_type, category, description, metadata
  ) VALUES (
    auth.uid(),
    COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()), 'Admin'),
    (SELECT email FROM auth.users WHERE id = auth.uid()),
    COALESCE(v_actor_role, 'student'::public.system_role),
    'account.update',
    'account',
    'Updated account details for ' || p_full_name,
    jsonb_build_object(
      'target_user_id', p_user_id,
      'role', v_role,
      'roll_no', v_clean_roll,
      'niat_id', v_final_niat,
      'section', v_sec,
      'email_changed', (v_clean_email IS NOT NULL AND v_clean_email != v_old_email),
      'password_changed', (p_new_password IS NOT NULL AND LENGTH(TRIM(p_new_password)) >= 6)
    )
  );

  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_account(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_name TEXT;
  v_email TEXT;
  v_target_role text;
  v_target_priority integer;
  v_is_dev boolean := public.is_developer();
  v_caller_priority integer := public.get_caller_min_priority();
  v_actor_role public.system_role;
BEGIN
  IF NOT (v_is_dev OR public.caller_has_permission('action.accounts.manage')) THEN
    RAISE EXCEPTION 'Access denied. Manage Accounts permission required.';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot delete your own active account.';
  END IF;

  SELECT full_name, system_role::text INTO v_name, v_target_role FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target account not found.';
  END IF;

  IF NOT v_is_dev THEN
    v_target_priority := public.get_user_min_priority(p_user_id);

    IF v_target_role = 'developer' OR v_target_priority <= 1 THEN
      RAISE EXCEPTION 'Access denied. Developer accounts cannot be deleted.';
    END IF;

    IF COALESCE(v_target_priority, 999) <= v_caller_priority THEN
      RAISE EXCEPTION 'Access denied. You can only delete accounts strictly below your own tier.';
    END IF;
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = p_user_id;

  DELETE FROM auth.users WHERE id = p_user_id;

  SELECT system_role INTO v_actor_role FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.system_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action_type, category, description, metadata
  ) VALUES (
    auth.uid(),
    COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()), 'Admin'),
    (SELECT email FROM auth.users WHERE id = auth.uid()),
    COALESCE(v_actor_role, 'student'::public.system_role),
    'account.delete',
    'account',
    'Deleted account for ' || COALESCE(v_name, 'Unknown') || ' (' || COALESCE(v_email, 'No Email') || ')',
    jsonb_build_object('deleted_user_id', p_user_id, 'deleted_email', v_email)
  );

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_delete_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_account(uuid) TO authenticated;

-- 4E. Revoke EXECUTE from PUBLIC, anon, authenticated on trigger helpers
DO $$
DECLARE
  v_sig text;
  v_triggers text[] := ARRAY[
    'public.handle_new_user()',
    'public.sync_event_registration_count()',
    'public.sync_profile_email_on_insert()',
    'public.trg_sync_clubs_leadership()',
    'public.trg_sync_club_memberships_leadership()',
    'public.protect_media_hub_access_config()',
    'public.record_audit_trail()',
    'public.sync_campus_event_club_id()',
    'public.sync_campus_event_club_name_on_club_rename()',
    'public.guard_club_membership_immutable_keys()',
    'public.guard_notice_club_immutable()'
  ];
BEGIN
  FOREACH v_sig IN ARRAY v_triggers LOOP
    IF to_regprocedure(v_sig) IS NOT NULL THEN
      EXECUTE 'REVOKE ALL ON FUNCTION ' || v_sig || ' FROM PUBLIC, anon, authenticated';
    END IF;
  END LOOP;
END $$;

-- ============================================================================
-- SECTION 5: Storage, `learning_resources`, `support_submissions` & `team_*`
-- ============================================================================

-- 5A. Tighten `storage.objects` bucket uploads
DROP POLICY IF EXISTS "Authenticated upload campus buckets" ON storage.objects;
DROP POLICY IF EXISTS "Authorities or club leads upload club-logos and notice-posters" ON storage.objects;
DROP POLICY IF EXISTS "Media uploaders upload campus-media" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload learning-resources" ON storage.objects;

CREATE POLICY "Authorities or club leads upload club-logos and notice-posters"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id IN ('club-logos', 'notice-posters')
  AND (
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('action.notices.publish', (SELECT auth.uid()))
    OR public.has_non_rep_permission('action.clubs.manage', (SELECT auth.uid()))
    OR EXISTS (
      SELECT 1 FROM public.club_memberships cm
      WHERE cm.user_id = (SELECT auth.uid())
        AND cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
    )
    OR EXISTS (
      SELECT 1 FROM public.clubs c
      WHERE c.president_id = (SELECT auth.uid()) OR c.vice_president_id = (SELECT auth.uid())
    )
  )
);

CREATE POLICY "Media uploaders upload campus-media"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'campus-media'
  AND (SELECT auth.uid()) IS NOT NULL
  AND (
    public.has_media_hub_feature('upload', (SELECT auth.uid()))
    OR public.has_media_hub_feature('manage', (SELECT auth.uid()))
  )
);

CREATE POLICY "Authenticated upload learning-resources"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'learning-resources'
  AND (SELECT auth.uid()) IS NOT NULL
);

-- 5B. Harden `learning_resources` (URL check, authenticated SELECT, column guard)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.learning_resources'::regclass
      AND conname = 'learning_resources_url_http_check'
  ) THEN
    ALTER TABLE public.learning_resources
      ADD CONSTRAINT learning_resources_url_http_check CHECK (url ~* '^https?://');
  END IF;
END $$;

DROP POLICY IF EXISTS "Public read for learning resources" ON public.learning_resources;
CREATE POLICY "Public read for learning resources"
ON public.learning_resources
FOR SELECT
TO authenticated
USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Authors or developers can update learning resources" ON public.learning_resources;
CREATE POLICY "Authors or developers can update learning resources"
ON public.learning_resources
FOR UPDATE
TO authenticated
USING ((SELECT auth.uid()) = created_by OR public.is_developer())
WITH CHECK ((SELECT auth.uid()) = created_by OR public.is_developer());

CREATE OR REPLACE FUNCTION public.toggle_resource_upvote(p_resource_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_upvoted_by UUID[];
  v_has_upvoted BOOLEAN;
  v_new_count INTEGER;
  v_prev_guard TEXT := current_setting('app.resource_upvote_rpc', true);
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to upvote resources.';
  END IF;

  SELECT upvoted_by INTO v_upvoted_by
  FROM public.learning_resources
  WHERE id = p_resource_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Learning resource not found.';
  END IF;

  v_upvoted_by := COALESCE(v_upvoted_by, ARRAY[]::UUID[]);
  v_has_upvoted := v_user_id = ANY(v_upvoted_by);

  IF v_has_upvoted THEN
    v_upvoted_by := array_remove(v_upvoted_by, v_user_id);
  ELSE
    v_upvoted_by := array_append(v_upvoted_by, v_user_id);
  END IF;

  v_new_count := cardinality(v_upvoted_by);

  PERFORM set_config('app.resource_upvote_rpc', 'on', true);

  UPDATE public.learning_resources
  SET
    upvoted_by = v_upvoted_by,
    upvotes_count = v_new_count,
    updated_at = now()
  WHERE id = p_resource_id;

  PERFORM set_config('app.resource_upvote_rpc', COALESCE(v_prev_guard, 'off'), true);

  RETURN jsonb_build_object(
    'upvoted', NOT v_has_upvoted,
    'upvotes_count', v_new_count
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_learning_resource_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (
    public.is_developer()
    OR current_setting('app.resource_upvote_rpc', true) = 'on'
  ) THEN
    IF NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.upvotes_count IS DISTINCT FROM OLD.upvotes_count
       OR NEW.upvoted_by IS DISTINCT FROM OLD.upvoted_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Access denied. Resource ownership and upvote counters cannot be modified directly.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_learning_resource_columns ON public.learning_resources;
CREATE TRIGGER trg_guard_learning_resource_columns
BEFORE UPDATE ON public.learning_resources
FOR EACH ROW
EXECUTE FUNCTION public.guard_learning_resource_columns();

REVOKE ALL ON FUNCTION public.guard_learning_resource_columns() FROM PUBLIC, anon, authenticated;

-- 5C. Harden `support_submissions` immutable submitter/message fields on UPDATE
CREATE OR REPLACE FUNCTION public.guard_support_submission_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_developer() OR public.is_faculty()) THEN
    IF NEW.submission_type IS DISTINCT FROM OLD.submission_type
       OR NEW.club_ids IS DISTINCT FROM OLD.club_ids
       OR NEW.club_names IS DISTINCT FROM OLD.club_names
       OR NEW.is_anonymous IS DISTINCT FROM OLD.is_anonymous
       OR NEW.public_submitter_id IS DISTINCT FROM OLD.public_submitter_id
       OR NEW.display_name IS DISTINCT FROM OLD.display_name
       OR NEW.display_email IS DISTINCT FROM OLD.display_email
       OR NEW.display_roll_no IS DISTINCT FROM OLD.display_roll_no
       OR NEW.display_section IS DISTINCT FROM OLD.display_section
       OR NEW.subject IS DISTINCT FROM OLD.subject
       OR NEW.message IS DISTINCT FROM OLD.message
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Access denied. Only resolution status and notes can be updated on support submissions.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_support_submission_columns ON public.support_submissions;
CREATE TRIGGER trg_guard_support_submission_columns
BEFORE UPDATE ON public.support_submissions
FOR EACH ROW
EXECUTE FUNCTION public.guard_support_submission_columns();

REVOKE ALL ON FUNCTION public.guard_support_submission_columns() FROM PUBLIC, anon, authenticated;

-- 5D. Backfill `team_post_members` from existing `team_finder_posts` and restrict
--     `team_post_messages` & `team_join_requests` SELECT visibility
INSERT INTO public.team_post_members (post_id, user_id, role, status)
SELECT tp.id, tp.author_id, COALESCE(NULLIF(TRIM(tp.author_role), ''), 'Squad Lead'), 'accepted'
FROM public.team_finder_posts tp
JOIN public.profiles p ON p.id = tp.author_id
WHERE tp.author_id IS NOT NULL
ON CONFLICT (post_id, user_id) DO NOTHING;

INSERT INTO public.team_post_members (post_id, user_id, role, status)
SELECT
  tp.id,
  (elem->>'id')::uuid,
  COALESCE(NULLIF(TRIM(elem->>'role'), ''), 'Team Member'),
  CASE
    WHEN elem->>'status' IN ('accepted', 'invited') THEN elem->>'status'
    ELSE 'accepted'
  END
FROM public.team_finder_posts tp
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(tp.members, '[]'::jsonb)) AS elem
JOIN public.profiles p ON p.id = (elem->>'id')::uuid
WHERE elem->>'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND COALESCE(elem->>'status', 'accepted') <> 'rejected'
ON CONFLICT (post_id, user_id) DO NOTHING;

DROP POLICY IF EXISTS "Team messages read policy" ON public.team_post_messages;
CREATE POLICY "Team messages read policy"
ON public.team_post_messages
FOR SELECT
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR public.is_general_president()
  OR public.can_manage_reports()
  OR (sender_id = (SELECT auth.uid()))
  OR EXISTS (
    SELECT 1
    FROM public.team_finder_posts tp
    WHERE tp.id = team_post_messages.post_id
      AND tp.author_id = (SELECT auth.uid())
  )
  OR EXISTS (
    SELECT 1
    FROM public.team_post_members tpm
    WHERE tpm.post_id = team_post_messages.post_id
      AND tpm.user_id = (SELECT auth.uid())
      AND tpm.status = 'accepted'
  )
);

DROP POLICY IF EXISTS "Team requests read policy" ON public.team_join_requests;
CREATE POLICY "Team requests read policy"
ON public.team_join_requests
FOR SELECT
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR (applicant_id = (SELECT auth.uid()))
  OR EXISTS (
    SELECT 1
    FROM public.team_finder_posts tp
    WHERE tp.id = team_join_requests.post_id
      AND tp.author_id = (SELECT auth.uid())
  )
  OR EXISTS (
    SELECT 1
    FROM public.team_post_members tpm
    WHERE tpm.post_id = team_join_requests.post_id
      AND tpm.user_id = (SELECT auth.uid())
      AND tpm.status = 'accepted'
  )
);

-- ============================================================================
-- SECTION 6: Atomic Team Finder Membership RPCs (Prevent Capacity Races)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.accept_team_join_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_req public.team_join_requests%ROWTYPE;
  v_post public.team_finder_posts%ROWTYPE;
  v_members JSONB;
  v_updated_members JSONB := '[]'::jsonb;
  v_elem JSONB;
  v_found_in_jsonb BOOLEAN := false;
  v_accepted_count INTEGER := 0;
  v_new_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_req
  FROM public.team_join_requests
  WHERE id = p_request_id;

  IF NOT FOUND OR v_req.post_id IS NULL THEN
    RAISE EXCEPTION 'Join request not found.';
  END IF;

  SELECT * INTO v_post
  FROM public.team_finder_posts
  WHERE id = v_req.post_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Squad post not found.';
  END IF;

  IF v_post.author_id <> v_uid AND NOT public.is_developer() THEN
    RAISE EXCEPTION 'Access denied. Only the squad lead can accept join requests.';
  END IF;

  IF v_req.status = 'accepted' THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_accepted', true,
      'post_id', v_post.id,
      'request_id', v_req.id,
      'members', COALESCE(v_post.members, '[]'::jsonb),
      'current_members', v_post.current_members
    );
  END IF;

  IF v_req.status NOT IN ('pending', 'waitlist') THEN
    RAISE EXCEPTION 'Only pending or waitlisted requests can be accepted.';
  END IF;

  v_members := COALESCE(v_post.members, '[]'::jsonb);

  -- Count existing accepted members prior to accepting applicant
  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_members)
  LOOP
    IF COALESCE(v_elem->>'status', 'accepted') NOT IN ('invited', 'rejected') THEN
      v_accepted_count := v_accepted_count + 1;
    END IF;
  END LOOP;
  v_accepted_count := GREATEST(v_accepted_count, 1);

  -- Check if applicant is already an accepted member
  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_members)
  LOOP
    IF v_req.applicant_id IS NOT NULL AND v_elem->>'id' = v_req.applicant_id::text THEN
      v_found_in_jsonb := true;
      IF COALESCE(v_elem->>'status', 'accepted') IN ('invited', 'rejected') THEN
        IF v_post.slots_capacity IS NOT NULL AND v_accepted_count >= v_post.slots_capacity THEN
          RAISE EXCEPTION 'Squad has reached its maximum capacity.';
        END IF;
      END IF;
      v_updated_members := v_updated_members || jsonb_build_array(
        v_elem || jsonb_build_object('status', 'accepted')
      );
    ELSE
      v_updated_members := v_updated_members || jsonb_build_array(v_elem);
    END IF;
  END LOOP;

  IF NOT v_found_in_jsonb THEN
    IF v_post.slots_capacity IS NOT NULL AND v_accepted_count >= v_post.slots_capacity THEN
      RAISE EXCEPTION 'Squad has reached its maximum capacity.';
    END IF;

    v_updated_members := v_updated_members || jsonb_build_array(
      jsonb_strip_nulls(jsonb_build_object(
        'id', v_req.applicant_id,
        'name', v_req.applicant_name,
        'roll_no', v_req.applicant_roll_no,
        'section', v_req.applicant_section,
        'role', 'Squad Member',
        'status', 'accepted'
      ))
    );
  END IF;

  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_updated_members)
  LOOP
    IF COALESCE(v_elem->>'status', 'accepted') NOT IN ('invited', 'rejected') THEN
      v_new_count := v_new_count + 1;
    END IF;
  END LOOP;
  v_new_count := GREATEST(1, v_new_count);

  UPDATE public.team_join_requests
  SET status = 'accepted'
  WHERE id = v_req.id;

  IF v_req.applicant_id IS NOT NULL THEN
    INSERT INTO public.team_post_members (post_id, user_id, role, status)
    VALUES (v_post.id, v_req.applicant_id, 'Squad Member', 'accepted')
    ON CONFLICT (post_id, user_id) DO UPDATE
      SET status = 'accepted';
  END IF;

  UPDATE public.team_finder_posts
  SET
    members = v_updated_members,
    current_members = v_new_count,
    updated_at = now()
  WHERE id = v_post.id;

  RETURN jsonb_build_object(
    'success', true,
    'already_accepted', false,
    'post_id', v_post.id,
    'request_id', v_req.id,
    'members', v_updated_members,
    'current_members', v_new_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_team_join_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_team_join_request(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.respond_to_team_invitation(p_post_id uuid, p_accept boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_post public.team_finder_posts%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_members JSONB;
  v_updated_members JSONB := '[]'::jsonb;
  v_elem JSONB;
  v_is_invited BOOLEAN := false;
  v_found_in_jsonb BOOLEAN := false;
  v_accepted_count INTEGER := 0;
  v_new_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_post
  FROM public.team_finder_posts
  WHERE id = p_post_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Squad post not found.';
  END IF;

  v_members := COALESCE(v_post.members, '[]'::jsonb);

  IF EXISTS (
    SELECT 1 FROM public.team_post_members
    WHERE post_id = p_post_id AND user_id = v_uid AND status = 'invited'
  ) OR EXISTS (
    SELECT 1 FROM public.team_join_requests
    WHERE post_id = p_post_id AND applicant_id = v_uid AND status = 'invited'
  ) OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_members) AS m
    WHERE m->>'id' = v_uid::text AND m->>'status' = 'invited'
  ) THEN
    v_is_invited := true;
  END IF;

  IF NOT v_is_invited THEN
    RAISE EXCEPTION 'No active squad invitation found for your account.';
  END IF;

  IF p_accept THEN
    FOR v_elem IN SELECT value FROM jsonb_array_elements(v_members)
    LOOP
      IF COALESCE(v_elem->>'status', 'accepted') NOT IN ('invited', 'rejected') THEN
        v_accepted_count := v_accepted_count + 1;
      END IF;
    END LOOP;
    v_accepted_count := GREATEST(v_accepted_count, 1);

    IF v_post.slots_capacity IS NOT NULL AND v_accepted_count >= v_post.slots_capacity THEN
      RAISE EXCEPTION 'Squad has reached its maximum capacity.';
    END IF;

    FOR v_elem IN SELECT value FROM jsonb_array_elements(v_members)
    LOOP
      IF v_elem->>'id' = v_uid::text THEN
        v_found_in_jsonb := true;
        v_updated_members := v_updated_members || jsonb_build_array(
          v_elem || jsonb_build_object('status', 'accepted')
        );
      ELSE
        v_updated_members := v_updated_members || jsonb_build_array(v_elem);
      END IF;
    END LOOP;

    IF NOT v_found_in_jsonb THEN
      SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
      v_updated_members := v_updated_members || jsonb_build_array(
        jsonb_strip_nulls(jsonb_build_object(
          'id', v_uid,
          'name', COALESCE(v_profile.full_name, 'Campus Member'),
          'roll_no', v_profile.roll_no,
          'section', v_profile.section::text,
          'role', 'Team Member',
          'status', 'accepted'
        ))
      );
    END IF;

    INSERT INTO public.team_post_members (post_id, user_id, role, status)
    VALUES (p_post_id, v_uid, 'Team Member', 'accepted')
    ON CONFLICT (post_id, user_id) DO UPDATE
      SET status = 'accepted';

    UPDATE public.team_join_requests
    SET status = 'accepted'
    WHERE post_id = p_post_id
      AND applicant_id = v_uid
      AND status = 'invited';
  ELSE
    FOR v_elem IN SELECT value FROM jsonb_array_elements(v_members)
    LOOP
      IF COALESCE(v_elem->>'id', '') <> v_uid::text THEN
        v_updated_members := v_updated_members || jsonb_build_array(v_elem);
      END IF;
    END LOOP;

    DELETE FROM public.team_post_members
    WHERE post_id = p_post_id
      AND user_id = v_uid
      AND status = 'invited';

    UPDATE public.team_join_requests
    SET status = 'rejected'
    WHERE post_id = p_post_id
      AND applicant_id = v_uid
      AND status = 'invited';
  END IF;

  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_updated_members)
  LOOP
    IF COALESCE(v_elem->>'status', 'accepted') NOT IN ('invited', 'rejected') THEN
      v_new_count := v_new_count + 1;
    END IF;
  END LOOP;
  v_new_count := GREATEST(1, v_new_count);

  UPDATE public.team_finder_posts
  SET
    members = v_updated_members,
    current_members = v_new_count,
    updated_at = now()
  WHERE id = p_post_id;

  RETURN jsonb_build_object(
    'success', true,
    'accepted', p_accept,
    'post_id', p_post_id,
    'members', v_updated_members,
    'current_members', v_new_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.respond_to_team_invitation(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_team_invitation(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.leave_team_squad(p_post_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_post public.team_finder_posts%ROWTYPE;
  v_members JSONB;
  v_updated_members JSONB := '[]'::jsonb;
  v_elem JSONB;
  v_was_member BOOLEAN := false;
  v_new_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_post
  FROM public.team_finder_posts
  WHERE id = p_post_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Squad post not found.';
  END IF;

  IF v_post.author_id = v_uid THEN
    RAISE EXCEPTION 'Squad lead cannot leave their own squad; delete or edit it instead.';
  END IF;

  v_members := COALESCE(v_post.members, '[]'::jsonb);

  IF EXISTS (
    SELECT 1 FROM public.team_post_members
    WHERE post_id = p_post_id AND user_id = v_uid
  ) OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_members) AS m
    WHERE m->>'id' = v_uid::text
  ) THEN
    v_was_member := true;
  END IF;

  IF NOT v_was_member THEN
    RAISE EXCEPTION 'You are not a member of this squad.';
  END IF;

  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_members)
  LOOP
    IF COALESCE(v_elem->>'id', '') <> v_uid::text THEN
      v_updated_members := v_updated_members || jsonb_build_array(v_elem);
    END IF;
  END LOOP;

  DELETE FROM public.team_post_members
  WHERE post_id = p_post_id AND user_id = v_uid;

  UPDATE public.team_join_requests
  SET status = 'withdrawn'
  WHERE post_id = p_post_id
    AND applicant_id = v_uid
    AND status = 'accepted';

  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_updated_members)
  LOOP
    IF COALESCE(v_elem->>'status', 'accepted') NOT IN ('invited', 'rejected') THEN
      v_new_count := v_new_count + 1;
    END IF;
  END LOOP;
  v_new_count := GREATEST(1, v_new_count);

  UPDATE public.team_finder_posts
  SET
    members = v_updated_members,
    current_members = v_new_count,
    updated_at = now()
  WHERE id = p_post_id;

  RETURN jsonb_build_object(
    'success', true,
    'post_id', p_post_id,
    'members', v_updated_members,
    'current_members', v_new_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.leave_team_squad(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_team_squad(uuid) TO authenticated;
