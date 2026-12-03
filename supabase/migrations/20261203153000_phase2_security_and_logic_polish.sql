-- ==============================================================================
-- Phase 2 Security & Logic Polish Migration
-- 1. Align Review & Moderation RLS (campus_opportunities, campus_showcases, notices)
--    + Column-guard triggers on likes_count, liked_by, stars, created_by
-- 2. Lock Squad Chat (team_post_messages) & Atomic Team Capacity (team_post_members)
-- 3. Restrict Access Control admin RPCs to Developer/Faculty + tier ceiling propagation
--    + Scope admin_update_account leadership & club mutations
-- 4. Middleware get_route_guard_context() RPC, is_developer() bypasses, (SELECT auth.uid()),
--    get_classes_overview() role gate, drop club_president_permissions & is_club_advisor()
-- 5. Event-Bound verify_event_pass_checkin() & atomic request_team_join() RPCs
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ALIGN REVIEW & MODERATION RLS + ENGAGEMENT COLUMN GUARDS
-- ------------------------------------------------------------------------------

-- 1A. `campus_opportunities`: include `action.reviews.moderate`
DROP POLICY IF EXISTS "Opportunities read policy" ON public.campus_opportunities;
CREATE POLICY "Opportunities read policy"
ON public.campus_opportunities
FOR SELECT
TO authenticated
USING (
  (status = 'published'::text)
  OR (created_by = (SELECT auth.uid()))
  OR public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.opportunities.manage', (SELECT auth.uid()))
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
);

DROP POLICY IF EXISTS "Opportunities update policy" ON public.campus_opportunities;
CREATE POLICY "Opportunities update policy"
ON public.campus_opportunities
FOR UPDATE
TO authenticated
USING (
  (created_by = (SELECT auth.uid()))
  OR public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.opportunities.manage', (SELECT auth.uid()))
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.opportunities.manage', (SELECT auth.uid()))
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
  OR (
    (created_by = (SELECT auth.uid()))
    AND status <> 'published'::text
    AND accepted_by IS NULL
  )
);

DROP POLICY IF EXISTS "Opportunities delete policy" ON public.campus_opportunities;
CREATE POLICY "Opportunities delete policy"
ON public.campus_opportunities
FOR DELETE
TO authenticated
USING (
  (created_by = (SELECT auth.uid()))
  OR public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.opportunities.manage', (SELECT auth.uid()))
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
);

CREATE OR REPLACE FUNCTION public.guard_campus_opportunity_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_can_manage boolean := (
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('action.opportunities.manage', v_uid)
    OR public.has_non_rep_permission('action.reviews.moderate', v_uid)
  );
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF current_setting('app.engagement_rpc', true) <> 'on' THEN
      NEW.likes_count := 0;
      NEW.liked_by := '{}'::uuid[];
    END IF;
    IF NOT v_can_manage THEN
      NEW.accepted_by := NULL;
      IF NEW.status = 'published' THEN
        RAISE EXCEPTION 'Access denied. Only authorized moderators or managers can publish opportunities directly.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF NOT (
    public.is_developer()
    OR current_setting('app.engagement_rpc', true) = 'on'
  ) THEN
    IF NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.likes_count IS DISTINCT FROM OLD.likes_count
       OR NEW.liked_by IS DISTINCT FROM OLD.liked_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Access denied. Opportunity ownership and like counters cannot be modified directly.';
    END IF;
  END IF;

  IF NOT v_can_manage THEN
    IF NEW.accepted_by IS DISTINCT FROM OLD.accepted_by THEN
      RAISE EXCEPTION 'Access denied. Approval metadata can only be modified by moderators.';
    END IF;
    IF NEW.status = 'published' AND NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Access denied. Only authorized moderators or managers can publish opportunities.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_campus_opportunity_columns ON public.campus_opportunities;
CREATE TRIGGER trg_guard_campus_opportunity_columns
BEFORE INSERT OR UPDATE ON public.campus_opportunities
FOR EACH ROW
EXECUTE FUNCTION public.guard_campus_opportunity_columns();

REVOKE ALL ON FUNCTION public.guard_campus_opportunity_columns() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.toggle_opportunity_like(p_opportunity_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_liked boolean;
  v_count int;
  v_prev_flag text := current_setting('app.engagement_rpc', true);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to like opportunities.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.opportunity_likes
    WHERE opportunity_id = p_opportunity_id AND user_id = v_user_id
  ) THEN
    DELETE FROM public.opportunity_likes
    WHERE opportunity_id = p_opportunity_id AND user_id = v_user_id;
    v_liked := false;
  ELSE
    INSERT INTO public.opportunity_likes (opportunity_id, user_id)
    VALUES (p_opportunity_id, v_user_id)
    ON CONFLICT DO NOTHING;
    v_liked := true;
  END IF;

  SELECT COUNT(*)::int INTO v_count
  FROM public.opportunity_likes
  WHERE opportunity_id = p_opportunity_id;

  PERFORM set_config('app.engagement_rpc', 'on', true);
  UPDATE public.campus_opportunities
  SET likes_count = v_count,
      liked_by = ARRAY(
        SELECT user_id FROM public.opportunity_likes
        WHERE opportunity_id = p_opportunity_id
      )
  WHERE id = p_opportunity_id;
  PERFORM set_config('app.engagement_rpc', COALESCE(v_prev_flag, 'off'), true);

  RETURN jsonb_build_object('liked', v_liked, 'likes_count', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_opportunity_like(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_opportunity_like(uuid) TO authenticated;

-- 1B. `campus_showcases`: include `action.reviews.moderate`
DROP POLICY IF EXISTS "Showcases read policy" ON public.campus_showcases;
CREATE POLICY "Showcases read policy"
ON public.campus_showcases
FOR SELECT
TO authenticated
USING (
  (status = 'published'::text)
  OR (created_by = (SELECT auth.uid()))
  OR public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.vault.manage', (SELECT auth.uid()))
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
);

DROP POLICY IF EXISTS "Showcases update policy" ON public.campus_showcases;
CREATE POLICY "Showcases update policy"
ON public.campus_showcases
FOR UPDATE
TO authenticated
USING (
  (created_by = (SELECT auth.uid()))
  OR public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.vault.manage', (SELECT auth.uid()))
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.vault.manage', (SELECT auth.uid()))
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
  OR (
    (created_by = (SELECT auth.uid()))
    AND status <> 'published'::text
    AND accepted_by IS NULL
  )
);

DROP POLICY IF EXISTS "Showcases delete policy" ON public.campus_showcases;
CREATE POLICY "Showcases delete policy"
ON public.campus_showcases
FOR DELETE
TO authenticated
USING (
  (created_by = (SELECT auth.uid()))
  OR public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.vault.manage', (SELECT auth.uid()))
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
);

CREATE OR REPLACE FUNCTION public.guard_campus_showcase_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_can_manage boolean := (
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('action.vault.manage', v_uid)
    OR public.has_non_rep_permission('action.reviews.moderate', v_uid)
  );
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF current_setting('app.engagement_rpc', true) <> 'on' THEN
      NEW.stars := 0;
      NEW.liked_by := '{}'::uuid[];
    END IF;
    IF NOT v_can_manage THEN
      NEW.accepted_by := NULL;
      IF NEW.status = 'published' THEN
        RAISE EXCEPTION 'Access denied. Only authorized moderators or managers can publish showcases directly.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF NOT (
    public.is_developer()
    OR current_setting('app.engagement_rpc', true) = 'on'
  ) THEN
    IF NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.stars IS DISTINCT FROM OLD.stars
       OR NEW.liked_by IS DISTINCT FROM OLD.liked_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Access denied. Showcase ownership and star counters cannot be modified directly.';
    END IF;
  END IF;

  IF NOT v_can_manage THEN
    IF NEW.accepted_by IS DISTINCT FROM OLD.accepted_by THEN
      RAISE EXCEPTION 'Access denied. Approval metadata can only be modified by moderators.';
    END IF;
    IF NEW.status = 'published' AND NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Access denied. Only authorized moderators or managers can publish showcases.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_campus_showcase_columns ON public.campus_showcases;
CREATE TRIGGER trg_guard_campus_showcase_columns
BEFORE INSERT OR UPDATE ON public.campus_showcases
FOR EACH ROW
EXECUTE FUNCTION public.guard_campus_showcase_columns();

REVOKE ALL ON FUNCTION public.guard_campus_showcase_columns() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.toggle_showcase_star(p_showcase_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_starred boolean;
  v_count int;
  v_prev_flag text := current_setting('app.engagement_rpc', true);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to star projects.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.showcase_stars
    WHERE showcase_id = p_showcase_id AND user_id = v_user_id
  ) THEN
    DELETE FROM public.showcase_stars
    WHERE showcase_id = p_showcase_id AND user_id = v_user_id;
    v_starred := false;
  ELSE
    INSERT INTO public.showcase_stars (showcase_id, user_id)
    VALUES (p_showcase_id, v_user_id)
    ON CONFLICT DO NOTHING;
    v_starred := true;
  END IF;

  SELECT COUNT(*)::int INTO v_count
  FROM public.showcase_stars
  WHERE showcase_id = p_showcase_id;

  PERFORM set_config('app.engagement_rpc', 'on', true);
  UPDATE public.campus_showcases
  SET stars = v_count,
      liked_by = ARRAY(
        SELECT user_id FROM public.showcase_stars
        WHERE showcase_id = p_showcase_id
      )
  WHERE id = p_showcase_id;
  PERFORM set_config('app.engagement_rpc', COALESCE(v_prev_flag, 'off'), true);

  RETURN jsonb_build_object('starred', v_starred, 'stars', v_count);
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_showcase_star(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_showcase_star(uuid) TO authenticated;

-- 1C. `notices`: allow `action.reviews.moderate` in review queue read/update/delete + guard trigger
DROP POLICY IF EXISTS "Notices select policy" ON public.notices;
CREATE POLICY "Notices select policy"
ON public.notices
FOR SELECT
TO authenticated
USING (
  (
    (status = 'published'::public.post_status)
    AND (
      (target_section = 'ALL'::public.target_audience)
      OR ((target_section)::text = (public.get_my_section())::text)
    )
  )
  OR public.is_developer()
  OR public.is_faculty()
  OR public.is_general_president()
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
  OR public.is_club_admin(club_id, (SELECT auth.uid()))
  OR (author_id = (SELECT auth.uid()))
);

DROP POLICY IF EXISTS "Notices update policy" ON public.notices;
CREATE POLICY "Notices update policy"
ON public.notices
FOR UPDATE
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
  OR (public.is_general_president() AND status = 'pending_general_review'::public.post_status)
  OR public.is_club_admin(club_id, (SELECT auth.uid()))
  OR (author_id = (SELECT auth.uid()))
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
  OR (
    public.has_non_rep_permission('action.notices.publish', (SELECT auth.uid()))
    AND (
      public.is_club_admin(club_id, (SELECT auth.uid()))
      OR (author_id = (SELECT auth.uid()))
    )
  )
  OR (
    public.is_general_president()
    AND status IN ('pending_general_review'::public.post_status, 'pending_faculty_review'::public.post_status)
    AND is_pinned = false
  )
  OR (
    (public.is_club_admin(club_id, (SELECT auth.uid())) OR (author_id = (SELECT auth.uid())))
    AND status <> 'published'::public.post_status
    AND is_pinned = false
  )
);

DROP POLICY IF EXISTS "Club admins or developers can delete notices" ON public.notices;
CREATE POLICY "Club admins or developers can delete notices"
ON public.notices
FOR DELETE
TO authenticated
USING (
  public.is_club_admin(club_id, (SELECT auth.uid()))
  OR public.is_faculty()
  OR public.is_developer()
  OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
);

CREATE OR REPLACE FUNCTION public.guard_notice_publish_and_pin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_can_publish boolean := (
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('action.notices.publish', v_uid)
  );
  v_can_moderate boolean := (
    v_can_publish
    OR public.has_non_rep_permission('action.reviews.moderate', v_uid)
  );
BEGIN
  IF TG_OP = 'UPDATE' AND NOT public.is_developer() THEN
    IF NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'Access denied. Notice author ownership cannot be modified.';
    END IF;
  END IF;

  IF NOT v_can_moderate THEN
    IF NEW.status = 'published'::public.post_status AND (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status) THEN
      RAISE EXCEPTION 'Access denied. Only faculty, developers, or authorized moderators can publish notices.';
    END IF;
  END IF;

  IF NOT v_can_publish THEN
    IF NEW.is_pinned = true AND (TG_OP = 'INSERT' OR NEW.is_pinned IS DISTINCT FROM OLD.is_pinned) THEN
      RAISE EXCEPTION 'Access denied. Only faculty, developers, or authorized publishers can pin notices.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. LOCK SQUAD CHAT & ATOMIC TEAM CAPACITY
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Team messages insert policy" ON public.team_post_messages;
CREATE POLICY "Team messages insert policy"
ON public.team_post_messages
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR (
    sender_id = (SELECT auth.uid())
    AND (
      public.is_faculty()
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
          AND tpm.status = 'accepted'::text
      )
    )
  )
);

CREATE OR REPLACE FUNCTION public.guard_team_post_message_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_developer() THEN
    IF NEW.post_id IS DISTINCT FROM OLD.post_id
       OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Access denied. Message squad thread and sender identity cannot be changed.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_team_post_message_columns ON public.team_post_messages;
CREATE TRIGGER trg_guard_team_post_message_columns
BEFORE UPDATE ON public.team_post_messages
FOR EACH ROW
EXECUTE FUNCTION public.guard_team_post_message_columns();

REVOKE ALL ON FUNCTION public.guard_team_post_message_columns() FROM PUBLIC, anon, authenticated;

-- Drop direct client INSERT / UPDATE on `team_post_members` (must go through SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "Team post members insert policy" ON public.team_post_members;
DROP POLICY IF EXISTS "Team post members update policy" ON public.team_post_members;

CREATE OR REPLACE FUNCTION public.accept_team_join_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_post_id uuid;
  v_req public.team_join_requests%ROWTYPE;
  v_post public.team_finder_posts%ROWTYPE;
  v_members jsonb;
  v_updated_members jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_found_in_jsonb boolean := false;
  v_accepted_count integer := 0;
  v_new_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  -- Resolve post_id first so we always lock team_finder_posts before team_join_requests
  SELECT post_id INTO v_post_id
  FROM public.team_join_requests
  WHERE id = p_request_id;

  IF NOT FOUND OR v_post_id IS NULL THEN
    RAISE EXCEPTION 'Join request not found.';
  END IF;

  SELECT * INTO v_post
  FROM public.team_finder_posts
  WHERE id = v_post_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Squad post not found.';
  END IF;

  SELECT * INTO v_req
  FROM public.team_join_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Join request not found.';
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

  -- Authoritative capacity count from normalized team_post_members (+ author_id)
  SELECT COUNT(DISTINCT member_id)::integer INTO v_accepted_count
  FROM (
    SELECT v_post.author_id AS member_id
    WHERE v_post.author_id IS NOT NULL
    UNION
    SELECT tpm.user_id AS member_id
    FROM public.team_post_members tpm
    WHERE tpm.post_id = v_post.id
      AND tpm.status = 'accepted'
  ) active_members;

  v_accepted_count := GREATEST(v_accepted_count, 1);

  IF v_req.applicant_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.team_post_members
    WHERE post_id = v_post.id
      AND user_id = v_req.applicant_id
      AND status = 'accepted'
  ) THEN
    IF v_post.slots_capacity IS NOT NULL AND v_accepted_count >= v_post.slots_capacity THEN
      RAISE EXCEPTION 'Squad has reached its maximum capacity.';
    END IF;
  END IF;

  v_members := COALESCE(v_post.members, '[]'::jsonb);

  FOR v_elem IN SELECT value FROM jsonb_array_elements(v_members)
  LOOP
    IF v_req.applicant_id IS NOT NULL AND v_elem->>'id' = v_req.applicant_id::text THEN
      v_found_in_jsonb := true;
      v_updated_members := v_updated_members || jsonb_build_array(
        v_elem || jsonb_build_object('status', 'accepted')
      );
    ELSE
      v_updated_members := v_updated_members || jsonb_build_array(v_elem);
    END IF;
  END LOOP;

  IF NOT v_found_in_jsonb THEN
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

  UPDATE public.team_join_requests
  SET status = 'accepted'
  WHERE id = v_req.id;

  IF v_req.applicant_id IS NOT NULL THEN
    INSERT INTO public.team_post_members (post_id, user_id, role, status)
    VALUES (v_post.id, v_req.applicant_id, 'Squad Member', 'accepted')
    ON CONFLICT (post_id, user_id) DO UPDATE
      SET status = 'accepted';
  END IF;

  SELECT COUNT(DISTINCT member_id)::integer INTO v_new_count
  FROM (
    SELECT v_post.author_id AS member_id
    WHERE v_post.author_id IS NOT NULL
    UNION
    SELECT tpm.user_id AS member_id
    FROM public.team_post_members tpm
    WHERE tpm.post_id = v_post.id
      AND tpm.status = 'accepted'
  ) active_after;

  v_new_count := GREATEST(1, v_new_count);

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
  v_uid uuid := (SELECT auth.uid());
  v_post public.team_finder_posts%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_members jsonb;
  v_updated_members jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_is_invited boolean := false;
  v_found_in_jsonb boolean := false;
  v_accepted_count integer := 0;
  v_new_count integer := 0;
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
    SELECT COUNT(DISTINCT member_id)::integer INTO v_accepted_count
    FROM (
      SELECT v_post.author_id AS member_id
      WHERE v_post.author_id IS NOT NULL
      UNION
      SELECT tpm.user_id AS member_id
      FROM public.team_post_members tpm
      WHERE tpm.post_id = p_post_id
        AND tpm.status = 'accepted'
    ) active_members;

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

  SELECT COUNT(DISTINCT member_id)::integer INTO v_new_count
  FROM (
    SELECT v_post.author_id AS member_id
    WHERE v_post.author_id IS NOT NULL
    UNION
    SELECT tpm.user_id AS member_id
    FROM public.team_post_members tpm
    WHERE tpm.post_id = p_post_id
      AND tpm.status = 'accepted'
  ) active_after;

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

CREATE OR REPLACE FUNCTION public.request_team_join(
  p_post_id uuid,
  p_message text DEFAULT NULL
)
RETURNS public.team_join_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_post public.team_finder_posts%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_existing public.team_join_requests%ROWTYPE;
  v_accepted_count integer := 0;
  v_created public.team_join_requests%ROWTYPE;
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
    RAISE EXCEPTION 'You are already the lead of this squad.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.team_post_members
    WHERE post_id = p_post_id AND user_id = v_uid AND status = 'accepted'
  ) THEN
    RAISE EXCEPTION 'You are already an accepted member of this squad.';
  END IF;

  SELECT * INTO v_existing
  FROM public.team_join_requests
  WHERE post_id = p_post_id AND applicant_id = v_uid
  FOR UPDATE;

  IF FOUND AND v_existing.status IN ('pending', 'waitlist', 'accepted', 'invited') THEN
    RAISE EXCEPTION 'Your request status is already %.', v_existing.status;
  END IF;

  SELECT COUNT(DISTINCT member_id)::integer INTO v_accepted_count
  FROM (
    SELECT v_post.author_id AS member_id
    WHERE v_post.author_id IS NOT NULL
    UNION
    SELECT tpm.user_id AS member_id
    FROM public.team_post_members tpm
    WHERE tpm.post_id = p_post_id
      AND tpm.status = 'accepted'
  ) active_members;

  v_accepted_count := GREATEST(v_accepted_count, 1);

  IF v_post.slots_capacity IS NOT NULL AND v_accepted_count >= v_post.slots_capacity THEN
    RAISE EXCEPTION 'Squad has reached its maximum capacity.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;

  IF FOUND AND v_existing.id IS NOT NULL THEN
    UPDATE public.team_join_requests
    SET
      status = 'pending',
      applicant_name = COALESCE(v_profile.full_name, 'Campus Student'),
      applicant_roll_no = v_profile.roll_no,
      applicant_section = v_profile.section::text,
      message = NULLIF(TRIM(COALESCE(p_message, '')), '')
    WHERE id = v_existing.id
    RETURNING * INTO v_created;
  ELSE
    INSERT INTO public.team_join_requests (
      post_id,
      applicant_id,
      applicant_name,
      applicant_roll_no,
      applicant_section,
      message,
      status
    ) VALUES (
      p_post_id,
      v_uid,
      COALESCE(v_profile.full_name, 'Campus Student'),
      v_profile.roll_no,
      v_profile.section::text,
      NULLIF(TRIM(COALESCE(p_message, '')), ''),
      'pending'
    )
    RETURNING * INTO v_created;
  END IF;

  RETURN v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.request_team_join(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_team_join(uuid, text) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. ACCESS CONTROL & ACCOUNT ADMIN SCOPING
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_custom_role(
  p_label text,
  p_description text DEFAULT ''::text,
  p_permissions jsonb DEFAULT '{}'::jsonb
)
RETURNS public.role_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := (SELECT auth.uid());
  v_is_dev boolean;
  v_caller_priority integer;
  v_new_priority integer;
  v_caller_perms jsonb;
  v_clamped jsonb;
  v_clean_label text;
  v_role_key text;
  v_created public.role_permissions;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (public.is_developer() OR public.is_faculty()) THEN
    RAISE EXCEPTION 'Permission denied: Developer or Faculty privileges required to create roles.';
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

  PERFORM public.propagate_tier_ceilings();

  SELECT * INTO v_created FROM public.role_permissions WHERE role_key = v_role_key;
  RETURN v_created;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_role_permissions(
  p_role_key text,
  p_permissions jsonb
)
RETURNS public.role_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := (SELECT auth.uid());
  v_is_dev boolean;
  v_caller_priority integer;
  v_target_priority integer;
  v_caller_perms jsonb;
  v_clamped jsonb;
  v_updated public.role_permissions;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_role_key = 'developer' THEN
    RAISE EXCEPTION 'Developer permissions are permanently protected and cannot be modified.';
  END IF;

  IF NOT (public.is_developer() OR public.is_faculty()) THEN
    RAISE EXCEPTION 'Permission denied: Developer or Faculty privileges required.';
  END IF;

  LOCK TABLE public.role_permissions IN EXCLUSIVE MODE;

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
  WHERE role_key = p_role_key;

  PERFORM public.propagate_tier_ceilings();

  SELECT * INTO v_updated
  FROM public.role_permissions
  WHERE role_key = p_role_key;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_custom_role(p_role_key text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := (SELECT auth.uid());
  v_is_dev boolean;
  v_caller_priority integer;
  v_target public.role_permissions;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (public.is_developer() OR public.is_faculty()) THEN
    RAISE EXCEPTION 'Permission denied: Developer or Faculty privileges required.';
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

  PERFORM public.propagate_tier_ceilings();

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_user_custom_role(p_user_id uuid, p_role_key text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := (SELECT auth.uid());
  v_is_dev boolean;
  v_caller_priority integer;
  v_target_role public.role_permissions;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (public.is_developer() OR public.is_faculty()) THEN
    RAISE EXCEPTION 'Permission denied: Developer or Faculty privileges required.';
  END IF;

  IF p_role_key IN ('developer', 'core_lead', 'student', 'class_rep', 'vice_president', 'president', 'faculty') THEN
    RAISE EXCEPTION 'Reserved or system roles cannot be assigned as custom roles.';
  END IF;

  SELECT * INTO v_target_role
  FROM public.role_permissions
  WHERE role_key = p_role_key;

  IF NOT FOUND OR v_target_role.is_system THEN
    RAISE EXCEPTION 'Custom role % not found.', p_role_key;
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  IF NOT v_is_dev AND v_target_role.priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: You can only assign custom roles strictly below your own priority tier.';
  END IF;

  INSERT INTO public.user_custom_roles (user_id, role_key, assigned_by)
  VALUES (p_user_id, p_role_key, v_caller_id)
  ON CONFLICT (user_id, role_key) DO NOTHING;

  RETURN true;
END;
$$;

-- Also scope update_club_role_permissions so club presidents can only configure their own club
CREATE OR REPLACE FUNCTION public.update_club_role_permissions(
  p_club_id uuid,
  p_club_role text,
  p_permissions jsonb
)
RETURNS public.club_role_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := (SELECT auth.uid());
  v_is_dev boolean;
  v_caller_priority integer;
  v_target_role_key text;
  v_target_priority integer;
  v_caller_perms jsonb;
  v_clamped jsonb;
  v_saved public.club_role_permissions;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  IF NOT (public.is_developer() OR public.is_faculty() OR public.is_club_admin(p_club_id, v_caller_id)) THEN
    RAISE EXCEPTION 'Permission denied: You can only configure roles for your own club.';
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

-- Harden admin_update_account: non-developer/non-faculty callers cannot assign leadership/staff roles or mutate foreign clubs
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
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role public.system_role;
  v_sec public.user_section;
  v_old_email text;
  v_clean_email text;
  v_clean_roll text;
  v_clean_niat text;
  v_final_niat text;
  v_is_dev boolean := public.is_developer();
  v_is_faculty boolean := public.is_faculty();
  v_caller_priority integer := public.get_caller_min_priority();
  v_target_current_role text;
  v_current_priority integer;
  v_new_priority integer;
  v_actor_role public.system_role;
  v_displaced_id uuid;
  v_prev_sync text := current_setting('app.syncing_club_leadership', true);
BEGIN
  IF v_uid IS NULL OR NOT (v_is_dev OR v_is_faculty OR public.caller_has_permission('action.accounts.manage')) THEN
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

    IF NOT v_is_faculty THEN
      IF v_role IN ('developer', 'faculty', 'president', 'vice_president') THEN
        RAISE EXCEPTION 'Access denied. Only developers or faculty can assign leadership or staff roles.';
      END IF;

      IF v_target_current_role IN ('faculty', 'president', 'vice_president') THEN
        RAISE EXCEPTION 'Access denied. Only developers or faculty can modify faculty or club leadership accounts.';
      END IF;

      IF p_club_id IS NOT NULL AND NOT public.is_club_admin(p_club_id, v_uid) THEN
        RAISE EXCEPTION 'Access denied. You cannot mutate club assignments for a club you do not manage.';
      END IF;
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

  IF p_new_email IS NOT NULL AND TRIM(p_new_email) <> '' THEN
    v_clean_email := LOWER(TRIM(p_new_email));
    IF v_clean_email !~* '^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$' THEN
      RAISE EXCEPTION 'Invalid email format: %', v_clean_email;
    END IF;
    IF EXISTS (
      SELECT 1 FROM auth.users WHERE id <> p_user_id AND LOWER(email) = v_clean_email
    ) THEN
      RAISE EXCEPTION 'Email % is already assigned to another account.', v_clean_email;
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
  IF v_clean_email IS NOT NULL AND v_clean_email != v_old_email THEN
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

  SELECT system_role INTO v_actor_role FROM public.profiles WHERE id = v_uid;

  INSERT INTO public.system_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action_type, category, description, metadata
  ) VALUES (
    v_uid,
    COALESCE((SELECT full_name FROM public.profiles WHERE id = v_uid), 'Admin'),
    (SELECT email FROM auth.users WHERE id = v_uid),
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
$$;

-- ------------------------------------------------------------------------------
-- 4. MIDDLEWARE ROUTE GUARD RPC, LEGACY CLEANUP & INITPLAN/DEVELOPER BYPASSES
-- ------------------------------------------------------------------------------

-- 4A. Wrap auth.uid() in (SELECT auth.uid()) on legacy core helper functions
CREATE OR REPLACE FUNCTION public.is_developer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT system_role = 'developer' FROM public.profiles WHERE id = (SELECT auth.uid())),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_faculty()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT system_role = 'faculty' FROM public.profiles WHERE id = (SELECT auth.uid())),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.get_my_section()
RETURNS public.user_section
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT section FROM public.profiles WHERE id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_general_president()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clubs c
    JOIN public.club_memberships cm ON cm.club_id = c.id
    WHERE c.slug = 'general-council'
      AND cm.user_id = (SELECT auth.uid())
      AND cm.role IN ('president', 'vice_president')
  ) OR EXISTS (
    SELECT 1 FROM public.clubs c
    WHERE c.slug = 'general-council'
      AND (c.president_id = (SELECT auth.uid()) OR c.vice_president_id = (SELECT auth.uid()))
  );
$$;

CREATE OR REPLACE FUNCTION public.get_caller_min_priority()
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_sys_role text;
  v_min_priority integer := 999;
  v_role_priority integer;
BEGIN
  IF v_uid IS NULL THEN
    RETURN 999;
  END IF;

  SELECT system_role::text INTO v_sys_role
  FROM public.profiles
  WHERE id = v_uid;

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
    SELECT 1 FROM public.clubs WHERE president_id = v_uid
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = v_uid AND role = 'president'
  ) THEN
    SELECT COALESCE(rp.priority, 3) INTO v_role_priority
    FROM public.role_permissions rp WHERE rp.role_key = 'president';
    v_min_priority := LEAST(v_min_priority, COALESCE(v_role_priority, 3));
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.clubs WHERE vice_president_id = v_uid
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = v_uid AND role = 'vice_president'
  ) THEN
    SELECT COALESCE(rp.priority, 4) INTO v_role_priority
    FROM public.role_permissions rp WHERE rp.role_key = 'vice_president';
    v_min_priority := LEAST(v_min_priority, COALESCE(v_role_priority, 4));
  END IF;

  IF EXISTS (SELECT 1 FROM public.class_representatives WHERE student_id = v_uid) THEN
    SELECT COALESCE(rp.priority, 5) INTO v_role_priority
    FROM public.role_permissions rp WHERE rp.role_key = 'class_rep';
    v_min_priority := LEAST(v_min_priority, COALESCE(v_role_priority, 5));
  END IF;

  SELECT MIN(rp.priority) INTO v_role_priority
  FROM public.user_custom_roles ucr
  JOIN public.role_permissions rp ON rp.role_key = ucr.role_key
  WHERE ucr.user_id = v_uid
    AND ucr.role_key NOT IN ('developer', 'core_lead');

  IF v_role_priority IS NOT NULL THEN
    v_min_priority := LEAST(v_min_priority, v_role_priority);
  END IF;

  RETURN v_min_priority;
END;
$$;

-- 4B. Remove legacy club_president_permissions references from caller_has_permission & has_non_rep_permission
CREATE OR REPLACE FUNCTION public.caller_has_permission(p_perm text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_sys_role text;
  v_has_pres boolean := false;
  v_has_vp boolean := false;
  v_has_member boolean := false;
BEGIN
  IF v_uid IS NULL OR p_perm IS NULL OR btrim(p_perm) = '' THEN
    RETURN false;
  END IF;

  SELECT system_role::text INTO v_sys_role
  FROM public.profiles
  WHERE id = v_uid;

  IF v_sys_role = 'developer' THEN
    RETURN true;
  END IF;

  IF v_sys_role = 'faculty' THEN
    IF EXISTS (
      SELECT 1 FROM public.role_permissions
      WHERE role_key = 'faculty'
        AND COALESCE((permissions->>p_perm)::boolean, false)
    ) THEN
      RETURN true;
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM public.class_representatives WHERE student_id = v_uid) THEN
    IF EXISTS (
      SELECT 1 FROM public.role_permissions
      WHERE role_key = 'class_rep'
        AND COALESCE((permissions->>p_perm)::boolean, false)
    ) THEN
      RETURN true;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.user_custom_roles ucr
    JOIN public.role_permissions rp ON rp.role_key = ucr.role_key
    WHERE ucr.user_id = v_uid
      AND ucr.role_key NOT IN ('developer', 'core_lead')
      AND COALESCE((rp.permissions->>p_perm)::boolean, false)
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.clubs c
    LEFT JOIN public.club_role_permissions crp ON crp.club_id = c.id AND crp.club_role = 'president'
    CROSS JOIN (SELECT permissions FROM public.role_permissions WHERE role_key = 'president') rp_pres
    WHERE (
      c.president_id = v_uid
      OR EXISTS (
        SELECT 1 FROM public.club_memberships cm
        WHERE cm.club_id = c.id AND cm.user_id = v_uid AND cm.role = 'president'
      )
    )
    AND COALESCE((COALESCE(crp.permissions, rp_pres.permissions)->>p_perm)::boolean, false)
  ) THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.clubs WHERE president_id = v_uid
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = v_uid AND role = 'president'
  ) INTO v_has_pres;

  IF NOT v_has_pres AND v_sys_role = 'president' THEN
    IF EXISTS (
      SELECT 1 FROM public.role_permissions
      WHERE role_key = 'president'
        AND COALESCE((permissions->>p_perm)::boolean, false)
    ) THEN
      RETURN true;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.clubs c
    LEFT JOIN public.club_role_permissions crp ON crp.club_id = c.id AND crp.club_role = 'vice_president'
    CROSS JOIN (SELECT permissions FROM public.role_permissions WHERE role_key = 'vice_president') rp_vp
    WHERE (
      c.vice_president_id = v_uid
      OR EXISTS (
        SELECT 1 FROM public.club_memberships cm
        WHERE cm.club_id = c.id AND cm.user_id = v_uid AND cm.role = 'vice_president'
      )
    )
    AND COALESCE((COALESCE(crp.permissions, rp_vp.permissions)->>p_perm)::boolean, false)
  ) THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.clubs WHERE vice_president_id = v_uid
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = v_uid AND role = 'vice_president'
  ) INTO v_has_vp;

  IF NOT v_has_vp AND v_sys_role = 'vice_president' THEN
    IF EXISTS (
      SELECT 1 FROM public.role_permissions
      WHERE role_key = 'vice_president'
        AND COALESCE((permissions->>p_perm)::boolean, false)
    ) THEN
      RETURN true;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.club_memberships cm
    LEFT JOIN public.club_role_permissions crp ON crp.club_id = cm.club_id AND crp.club_role = 'member'
    CROSS JOIN (SELECT permissions FROM public.role_permissions WHERE role_key = 'student') rp_stu
    WHERE cm.user_id = v_uid
      AND cm.role = 'member'
      AND COALESCE((COALESCE(crp.permissions, rp_stu.permissions)->>p_perm)::boolean, false)
  ) THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.club_memberships WHERE user_id = v_uid AND role = 'member'
  ) INTO v_has_member;

  IF NOT v_has_pres AND NOT v_has_vp AND NOT v_has_member AND v_sys_role = 'student' THEN
    IF EXISTS (
      SELECT 1 FROM public.role_permissions
      WHERE role_key = 'student'
        AND COALESCE((permissions->>p_perm)::boolean, false)
    ) THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.has_non_rep_permission(
  perm_key text,
  check_user_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := COALESCE(check_user_id, (SELECT auth.uid()));
  v_sys_role text;
  v_has_pres boolean := false;
  v_has_vp boolean := false;
  v_has_member boolean := false;
BEGIN
  IF v_user_id IS NULL OR perm_key IS NULL OR btrim(perm_key) = '' THEN
    RETURN false;
  END IF;

  SELECT p.system_role::text INTO v_sys_role
  FROM public.profiles p
  WHERE p.id = v_user_id;

  IF v_sys_role = 'developer' THEN
    RETURN true;
  END IF;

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

  IF EXISTS (
    SELECT 1
    FROM public.user_custom_roles ucr
    JOIN public.role_permissions rp ON rp.role_key = ucr.role_key
    WHERE ucr.user_id = v_user_id
      AND ucr.role_key NOT IN ('developer', 'core_lead', 'class_rep')
      AND COALESCE(rp.permissions->>perm_key, 'false') IN ('true', 'read_write')
  ) THEN
    RETURN true;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.clubs c
    LEFT JOIN public.club_role_permissions crp
      ON crp.club_id = c.id AND crp.club_role = 'president'
    CROSS JOIN (
      SELECT permissions FROM public.role_permissions WHERE role_key = 'president'
    ) rp_pres
    WHERE (
      c.president_id = v_user_id
      OR EXISTS (
        SELECT 1 FROM public.club_memberships cm
        WHERE cm.club_id = c.id
          AND cm.user_id = v_user_id
          AND cm.role = 'president'::public.club_role
      )
    )
    AND COALESCE(
      COALESCE(crp.permissions, rp_pres.permissions)->>perm_key,
      'false'
    ) IN ('true', 'read_write')
  ) THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.clubs WHERE president_id = v_user_id
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = v_user_id AND role = 'president'::public.club_role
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

  IF EXISTS (
    SELECT 1
    FROM public.clubs c
    LEFT JOIN public.club_role_permissions crp
      ON crp.club_id = c.id AND crp.club_role = 'vice_president'
    CROSS JOIN (
      SELECT permissions FROM public.role_permissions WHERE role_key = 'vice_president'
    ) rp_vp
    WHERE (
      c.vice_president_id = v_user_id
      OR EXISTS (
        SELECT 1 FROM public.club_memberships cm
        WHERE cm.club_id = c.id
          AND cm.user_id = v_user_id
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
    SELECT 1 FROM public.clubs WHERE vice_president_id = v_user_id
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = v_user_id AND role = 'vice_president'::public.club_role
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

  IF EXISTS (
    SELECT 1
    FROM public.club_memberships cm
    LEFT JOIN public.club_role_permissions crp
      ON crp.club_id = cm.club_id AND crp.club_role = 'member'
    CROSS JOIN (
      SELECT permissions FROM public.role_permissions WHERE role_key = 'student'
    ) rp_stu
    WHERE cm.user_id = v_user_id
      AND cm.role = 'member'::public.club_role
      AND COALESCE(
        COALESCE(crp.permissions, rp_stu.permissions)->>perm_key,
        'false'
      ) IN ('true', 'read_write')
  ) THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.club_memberships WHERE user_id = v_user_id AND role = 'member'::public.club_role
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

-- 4C. Drop legacy club_president_permissions & is_club_advisor()
DROP FUNCTION IF EXISTS public.update_club_president_permissions(uuid, jsonb);
DROP FUNCTION IF EXISTS public.reset_club_president_permissions(uuid);
DROP TABLE IF EXISTS public.club_president_permissions;
DROP FUNCTION IF EXISTS public.is_club_advisor(uuid, uuid);

-- 4D. Middleware route guard RPC (replaces 8 queries + full clubs scan)
CREATE OR REPLACE FUNCTION public.get_route_guard_context()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_sys_role text;
  v_is_class_rep boolean := false;
  v_presided_clubs uuid[] := '{}'::uuid[];
  v_vp_clubs uuid[] := '{}'::uuid[];
  v_member_clubs uuid[] := '{}'::uuid[];
  v_custom_roles text[] := '{}'::text[];
  v_effective_perms jsonb := '{}'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('authenticated', false);
  END IF;

  SELECT system_role::text INTO v_sys_role
  FROM public.profiles
  WHERE id = v_uid;

  SELECT EXISTS (
    SELECT 1 FROM public.class_representatives WHERE student_id = v_uid
  ) INTO v_is_class_rep;

  SELECT COALESCE(ARRAY(
    SELECT DISTINCT cid FROM (
      SELECT id AS cid FROM public.clubs WHERE president_id = v_uid
      UNION
      SELECT club_id AS cid FROM public.club_memberships WHERE user_id = v_uid AND role = 'president'::public.club_role
    ) t
  ), '{}'::uuid[]) INTO v_presided_clubs;

  SELECT COALESCE(ARRAY(
    SELECT DISTINCT cid FROM (
      SELECT id AS cid FROM public.clubs WHERE vice_president_id = v_uid
      UNION
      SELECT club_id AS cid FROM public.club_memberships WHERE user_id = v_uid AND role = 'vice_president'::public.club_role
    ) t
  ), '{}'::uuid[]) INTO v_vp_clubs;

  SELECT COALESCE(ARRAY(
    SELECT DISTINCT club_id
    FROM public.club_memberships
    WHERE user_id = v_uid AND role = 'member'::public.club_role
  ), '{}'::uuid[]) INTO v_member_clubs;

  SELECT COALESCE(ARRAY(
    SELECT DISTINCT role_key FROM public.user_custom_roles WHERE user_id = v_uid
  ), '{}'::text[]) INTO v_custom_roles;

  v_effective_perms := public.get_user_effective_permissions(v_uid);

  RETURN jsonb_build_object(
    'authenticated', true,
    'user_id', v_uid,
    'system_role', v_sys_role,
    'is_class_rep', v_is_class_rep,
    'presided_club_ids', v_presided_clubs,
    'vp_club_ids', v_vp_clubs,
    'member_club_ids', v_member_clubs,
    'custom_roles', v_custom_roles,
    'effective_permissions', COALESCE(v_effective_perms, '{}'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_route_guard_context() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_route_guard_context() TO authenticated;

-- 4E. Gate `get_classes_overview()` by caller role
CREATE OR REPLACE FUNCTION public.get_classes_overview()
RETURNS TABLE(
  id uuid,
  department text,
  batch_label text,
  section text,
  current_year integer,
  current_semester integer,
  status text,
  faculty_advisor_id uuid,
  advisor_name text,
  advisor_email text,
  student_count bigint,
  class_reps jsonb,
  created_at timestamp with time zone,
  updated_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('page.classes', v_uid)
    OR public.has_non_rep_permission('action.classes.manage', v_uid)
    OR EXISTS (
      SELECT 1 FROM public.class_representatives cr
      WHERE cr.student_id = v_uid
    )
  ) THEN
    RAISE EXCEPTION 'Access denied. Class management permissions required.';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.department,
    c.batch_label,
    c.section,
    c.current_year,
    c.current_semester,
    c.status,
    c.faculty_advisor_id,
    p_adv.full_name AS advisor_name,
    NULL::text AS advisor_email,
    COALESCE(COUNT(DISTINCT p_stu.id), 0) AS student_count,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', cr.id,
            'student_id', cr.student_id,
            'student_name', p_cr.full_name,
            'student_roll_no', p_cr.roll_no,
            'role_title', cr.role_title
          )
        )
        FROM public.class_representatives cr
        JOIN public.profiles p_cr ON cr.student_id = p_cr.id
        WHERE cr.class_id = c.id
      ),
      '[]'::jsonb
    ) AS class_reps,
    c.created_at,
    c.updated_at
  FROM public.classes c
  LEFT JOIN public.profiles p_adv ON c.faculty_advisor_id = p_adv.id
  LEFT JOIN public.profiles p_stu ON c.id = p_stu.class_id
  GROUP BY c.id, p_adv.full_name
  ORDER BY c.batch_label DESC, c.section ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_classes_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_classes_overview() TO authenticated;

-- 4F. Add missing `is_developer()` bypasses on INSERT/UPDATE policies
DROP POLICY IF EXISTS "Authenticated upload to campus_media" ON public.campus_media;
CREATE POLICY "Authenticated upload to campus_media"
ON public.campus_media
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR (
    ((SELECT auth.uid()) IS NOT NULL)
    AND ((SELECT auth.uid()) = uploaded_by)
    AND (
      public.has_media_hub_feature('upload'::text, (SELECT auth.uid()))
      OR public.has_media_hub_feature('manage'::text, (SELECT auth.uid()))
    )
  )
);

DROP POLICY IF EXISTS "Authenticated users can submit reports" ON public.campus_reports;
CREATE POLICY "Authenticated users can submit reports"
ON public.campus_reports
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR (reporter_id = (SELECT auth.uid()))
);

DROP POLICY IF EXISTS "Team posts insert policy" ON public.team_finder_posts;
CREATE POLICY "Team posts insert policy"
ON public.team_finder_posts
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR (author_id = (SELECT auth.uid()))
);

DROP POLICY IF EXISTS "Authenticated users can insert own post_view" ON public.post_views;
CREATE POLICY "Authenticated users can insert own post_view"
ON public.post_views
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR ((SELECT auth.uid()) = viewer_id)
);

DROP POLICY IF EXISTS "Authenticated users can update own post_view" ON public.post_views;
CREATE POLICY "Authenticated users can update own post_view"
ON public.post_views
FOR UPDATE
TO authenticated
USING (
  public.is_developer()
  OR ((SELECT auth.uid()) = viewer_id)
)
WITH CHECK (
  public.is_developer()
  OR ((SELECT auth.uid()) = viewer_id)
);

DROP POLICY IF EXISTS "Authenticated users can insert own media view" ON public.campus_media_views;
CREATE POLICY "Authenticated users can insert own media view"
ON public.campus_media_views
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR ((SELECT auth.uid()) = viewer_id)
);

DROP POLICY IF EXISTS "Authenticated users can update own media view" ON public.campus_media_views;
CREATE POLICY "Authenticated users can update own media view"
ON public.campus_media_views
FOR UPDATE
TO authenticated
USING (
  public.is_developer()
  OR ((SELECT auth.uid()) = viewer_id)
)
WITH CHECK (
  public.is_developer()
  OR ((SELECT auth.uid()) = viewer_id)
);

-- ------------------------------------------------------------------------------
-- 5. EVENT-BOUND CHECK-IN RPC
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.verify_event_pass_checkin(
  p_event_id uuid,
  p_pass_payload text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_event record;
  v_reg public.event_registrations%ROWTYPE;
  v_raw text := TRIM(COALESCE(p_pass_payload, ''));
  v_pass_code text;
  v_payload_event_id text;
  v_parsed jsonb;
  v_is_scoped_rep boolean := false;
  v_now timestamptz := now();
  v_prev_rsvp text := current_setting('app.event_rsvp_rpc', true);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF v_raw = '' THEN
    RAISE EXCEPTION 'Pass code is required.';
  END IF;

  SELECT id, club_id, title
  INTO v_event
  FROM public.campus_events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.';
  END IF;

  IF LEFT(v_raw, 1) = '{' AND RIGHT(v_raw, 1) = '}' THEN
    BEGIN
      v_parsed := v_raw::jsonb;
      v_payload_event_id := NULLIF(TRIM(COALESCE(v_parsed->>'eventId', v_parsed->>'event_id', '')), '');
      IF v_payload_event_id IS NOT NULL AND LOWER(v_payload_event_id) <> LOWER(p_event_id::text) THEN
        RAISE EXCEPTION 'This pass belongs to a different event.';
      END IF;
      v_pass_code := NULLIF(TRIM(COALESCE(v_parsed->>'passCode', v_parsed->>'pass_code', '')), '');
    EXCEPTION WHEN invalid_text_representation OR data_exception THEN
      RAISE EXCEPTION 'Invalid pass payload format.';
    END;
  ELSE
    v_pass_code := v_raw;
  END IF;

  IF v_pass_code IS NULL OR v_pass_code = '' THEN
    RAISE EXCEPTION 'A valid event pass code is required (roll numbers alone cannot be used for check-in).';
  END IF;

  SELECT * INTO v_reg
  FROM public.event_registrations
  WHERE event_id = p_event_id
    AND UPPER(pass_code) = UPPER(v_pass_code)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No registration found for this event matching pass "%".', v_pass_code;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.class_representatives cr
    JOIN public.profiles p ON p.id = v_reg.user_id
    WHERE cr.student_id = v_uid
      AND p.class_id = cr.class_id
  ) INTO v_is_scoped_rep;

  IF NOT (
    public.can_manage_event_registrations(p_event_id)
    OR (public.has_non_rep_permission('action.events.manage', v_uid) AND v_event.club_id IS NULL)
    OR v_is_scoped_rep
  ) THEN
    RAISE EXCEPTION 'Access denied. You do not have check-in permission for this attendee.';
  END IF;

  IF v_reg.status = 'cancelled' THEN
    RAISE EXCEPTION 'Registration for pass "%" was cancelled.', v_reg.pass_code;
  END IF;

  IF v_reg.status = 'attended' THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_attended', true,
      'registration_id', v_reg.id,
      'event_id', v_reg.event_id,
      'user_id', v_reg.user_id,
      'pass_code', v_reg.pass_code,
      'status', v_reg.status,
      'attended_at', v_reg.attended_at,
      'checked_in_by', v_reg.checked_in_by
    );
  END IF;

  PERFORM set_config('app.event_rsvp_rpc', 'on', true);
  UPDATE public.event_registrations
  SET
    status = 'attended',
    attended_at = v_now,
    checked_in_by = v_uid
  WHERE id = v_reg.id;
  PERFORM set_config('app.event_rsvp_rpc', COALESCE(v_prev_rsvp, 'off'), true);

  RETURN jsonb_build_object(
    'success', true,
    'already_attended', false,
    'registration_id', v_reg.id,
    'event_id', v_reg.event_id,
    'user_id', v_reg.user_id,
    'pass_code', v_reg.pass_code,
    'status', 'attended',
    'attended_at', v_now,
    'checked_in_by', v_uid
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_event_pass_checkin(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_event_pass_checkin(uuid, text) TO authenticated;
