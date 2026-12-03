-- ============================================================================
-- Phase 1: Database Security, Multi-Tenant RLS Hardening & Atomic Event RSVP
-- Migration: 20261202203500_phase1_security_rls_and_atomic_rsvp.sql
-- ============================================================================

-- ============================================================================
-- SECTION 1: Lock `profiles` Mutations & PII Exposure
-- ============================================================================

-- 1A. Replace protect_profile_system_role() so:
--   - `system_role` can ONLY change when `public.is_developer()` or `app.syncing_club_leadership = 'on'`
--     (removes `caller_has_permission('action.accounts.manage')` bypass).
--   - Immutable identity / academic tenant columns (`email`, `niat_id`, `roll_no`,
--     `class_id`, `section`) cannot be altered directly unless `public.is_developer()`
--     or `app.syncing_club_leadership = 'on'` (set inside audited admin/class RPCs).
CREATE OR REPLACE FUNCTION public.protect_profile_system_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged boolean := (
    public.is_developer()
    OR current_setting('app.syncing_club_leadership', true) = 'on'
  );
BEGIN
  IF NEW.system_role IS DISTINCT FROM OLD.system_role THEN
    IF NOT v_is_privileged THEN
      RAISE EXCEPTION 'Access denied. You cannot modify system_role directly.';
    END IF;
  END IF;

  IF (
    NEW.email IS DISTINCT FROM OLD.email
    OR NEW.niat_id IS DISTINCT FROM OLD.niat_id
    OR NEW.roll_no IS DISTINCT FROM OLD.roll_no
    OR NEW.class_id IS DISTINCT FROM OLD.class_id
    OR NEW.section IS DISTINCT FROM OLD.section
  ) THEN
    IF NOT v_is_privileged THEN
      RAISE EXCEPTION 'Access denied. Protected identity and academic fields (email, niat_id, roll_no, class_id, section) cannot be modified directly.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Ensure Faculty calling reassign_student_class() sets app.syncing_club_leadership = 'on'
-- cleanly around the class_id / section update inside the SECURITY DEFINER RPC.
CREATE OR REPLACE FUNCTION public.reassign_student_class(p_student_id uuid, p_target_class_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_section text;
  v_prev_sync text := current_setting('app.syncing_club_leadership', true);
BEGIN
  IF NOT (public.is_developer() OR public.is_faculty()) THEN
    RAISE EXCEPTION 'Access denied. Developer or Faculty privileges required to reassign class.';
  END IF;

  SELECT section INTO v_target_section
  FROM public.classes
  WHERE id = p_target_class_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target class does not exist.';
  END IF;

  DELETE FROM public.class_representatives
  WHERE student_id = p_student_id;

  PERFORM set_config('app.syncing_club_leadership', 'on', true);

  UPDATE public.profiles
  SET
    class_id = p_target_class_id,
    section = CASE
      WHEN UPPER(v_target_section) IN ('A', 'B') THEN UPPER(v_target_section)::public.user_section
      ELSE section
    END
  WHERE id = p_student_id;

  PERFORM set_config('app.syncing_club_leadership', COALESCE(v_prev_sync, 'off'), true);
  RETURN true;
END;
$$;

-- Block any direct profile writes from anon and prevent self-inserting non-student roles.
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon;

DROP POLICY IF EXISTS "Users or developers can insert profiles" ON public.profiles;
CREATE POLICY "Users or developers can insert profiles"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (
  (((SELECT auth.uid()) = id) AND system_role = 'student'::public.system_role)
  OR public.is_developer()
);

-- 1B. Restrict full `public.profiles` PII reads to owner, faculty, or developer.
DROP POLICY IF EXISTS "Profiles are readable by authenticated users" ON public.profiles;
DROP POLICY IF EXISTS "Profiles readable by owner, faculty, or developer" ON public.profiles;
CREATE POLICY "Profiles readable by owner, faculty, or developer"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  ((SELECT auth.uid()) = id)
  OR public.is_developer()
  OR public.is_faculty()
);

-- 1C. Safe non-PII directory view for Squads, Clubs, and Feed lookups.
-- Intentionally owner-invoked (security_invoker = false) with explicit column whitelist
-- and access granted strictly to `authenticated`.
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
  portfolio_url
FROM public.profiles;

ALTER VIEW public.public_profile_directory OWNER TO postgres;
REVOKE ALL ON public.public_profile_directory FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.public_profile_directory TO authenticated, service_role;

-- ============================================================================
-- SECTION 2: Lock RBAC & Cross-Club Boundaries
-- ============================================================================

-- 2A. Remove direct INSERT / UPDATE / DELETE policies for `authenticated`
--     on `role_permissions` and `user_custom_roles` (RPC-only mutations).
DROP POLICY IF EXISTS "Access control managers can delete lower-tier custom roles" ON public.role_permissions;
DROP POLICY IF EXISTS "Access control managers can insert lower-tier roles" ON public.role_permissions;
DROP POLICY IF EXISTS "Access control managers can update lower-tier roles" ON public.role_permissions;

DROP POLICY IF EXISTS "Authorities can assign lower-tier custom roles" ON public.user_custom_roles;
DROP POLICY IF EXISTS "Authorities can remove lower-tier custom roles" ON public.user_custom_roles;

REVOKE INSERT, UPDATE, DELETE ON public.role_permissions FROM authenticated, anon;
REVOKE INSERT, UPDATE, DELETE ON public.user_custom_roles FROM authenticated, anon;

-- Validated SECURITY DEFINER RPCs for assigning & removing user custom roles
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

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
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

REVOKE ALL ON FUNCTION public.assign_user_custom_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_user_custom_role(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_user_custom_role(p_user_id uuid, p_role_key text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := (SELECT auth.uid());
  v_is_dev boolean;
  v_caller_priority integer;
  v_target_priority integer;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  SELECT priority INTO v_target_priority
  FROM public.role_permissions
  WHERE role_key = p_role_key;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role % not found.', p_role_key;
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  IF NOT v_is_dev AND v_target_priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: You can only remove custom roles strictly below your own priority tier.';
  END IF;

  DELETE FROM public.user_custom_roles
  WHERE user_id = p_user_id AND role_key = p_role_key;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.remove_user_custom_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_user_custom_role(uuid, text) TO authenticated;

-- 2B. Restrict club leadership mutations (`clubs.president_id`, `clubs.vice_president_id`,
--     `club_memberships` president/vice_president roles) strictly to `is_developer()` or `is_faculty()`.
--     Also scope `can_manage_club_memberships(check_club_id)` to the target club (no cross-club bypass).
CREATE OR REPLACE FUNCTION public.can_manage_club_memberships(check_club_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_developer()
    OR public.is_faculty()
    OR public.is_club_admin(check_club_id, (SELECT auth.uid()))
    OR EXISTS (
      SELECT 1
      FROM public.clubs c
      WHERE c.id = check_club_id
        AND (c.president_id = (SELECT auth.uid()) OR c.vice_president_id = (SELECT auth.uid()))
    );
$$;

DROP POLICY IF EXISTS "Club leads or developers can update clubs" ON public.clubs;
CREATE POLICY "Club leads or developers can update clubs"
ON public.clubs
FOR UPDATE
TO authenticated
USING (
  (president_id = (SELECT auth.uid()))
  OR (vice_president_id = (SELECT auth.uid()))
  OR public.is_club_admin(id, (SELECT auth.uid()))
  OR public.is_faculty()
  OR public.is_developer()
)
WITH CHECK (
  (president_id = (SELECT auth.uid()))
  OR (vice_president_id = (SELECT auth.uid()))
  OR public.is_club_admin(id, (SELECT auth.uid()))
  OR public.is_faculty()
  OR public.is_developer()
);

CREATE OR REPLACE FUNCTION public.protect_club_leadership_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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

DROP TRIGGER IF EXISTS trg_protect_club_leadership_columns ON public.clubs;
CREATE TRIGGER trg_protect_club_leadership_columns
BEFORE UPDATE ON public.clubs
FOR EACH ROW
EXECUTE FUNCTION public.protect_club_leadership_columns();

DROP POLICY IF EXISTS "Club managers or developers can insert memberships" ON public.club_memberships;
CREATE POLICY "Club managers or developers can insert memberships"
ON public.club_memberships
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_manage_club_memberships(club_id)
  AND (
    role NOT IN ('president'::public.club_role, 'vice_president'::public.club_role)
    OR public.is_developer()
    OR public.is_faculty()
  )
);

DROP POLICY IF EXISTS "Club managers or developers can update memberships" ON public.club_memberships;
CREATE POLICY "Club managers or developers can update memberships"
ON public.club_memberships
FOR UPDATE
TO authenticated
USING (public.can_manage_club_memberships(club_id))
WITH CHECK (
  public.can_manage_club_memberships(club_id)
  AND (
    role NOT IN ('president'::public.club_role, 'vice_president'::public.club_role)
    OR public.is_developer()
    OR public.is_faculty()
  )
);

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
    IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.role IN ('president'::public.club_role, 'vice_president'::public.club_role) THEN
      RAISE EXCEPTION 'Access denied. Only developers or faculty can assign President or Vice President club roles.';
    END IF;
    IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.role IN ('president'::public.club_role, 'vice_president'::public.club_role) THEN
      RAISE EXCEPTION 'Access denied. Only developers or faculty can modify or remove President or Vice President club roles.';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_club_membership_leadership ON public.club_memberships;
CREATE TRIGGER trg_protect_club_membership_leadership
BEFORE INSERT OR UPDATE OR DELETE ON public.club_memberships
FOR EACH ROW
EXECUTE FUNCTION public.protect_club_membership_leadership();

-- Prevent non-developers from displacing an active President or VP of another club
-- when adding/moving a user into a new club.
CREATE OR REPLACE FUNCTION public.trg_enforce_single_club_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev_sync text := current_setting('app.syncing_club_leadership', true);
  v_holds_other_leadership boolean := false;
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
        AND cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
    )
  ) INTO v_holds_other_leadership;

  IF v_holds_other_leadership AND NOT (public.is_developer() OR COALESCE(v_prev_sync, 'off') = 'on') THEN
    RAISE EXCEPTION 'Access denied. Cannot add an active President or Vice President of another club into a new club.';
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

-- 2C. Remove global `OR is_authorized_staff()` bypasses and scope writes to specific clubs/roles.

-- Helper: true ONLY for developer, faculty, or leaders (`president`, `vice_president`, `core_lead`)
-- of the club that owns `p_event_id`.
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
      JOIN public.clubs c ON c.name = ce.club_name
      JOIN public.club_memberships cm ON cm.club_id = c.id
      WHERE ce.id = p_event_id
        AND cm.user_id = (SELECT auth.uid())
        AND cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role, 'core_lead'::public.club_role)
    );
$$;

-- `campus_events`: remove global `OR is_authorized_staff()` and require club ownership
DROP POLICY IF EXISTS "Events insert policy" ON public.campus_events;
CREATE POLICY "Events insert policy"
ON public.campus_events
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR EXISTS (
    SELECT 1
    FROM public.clubs c
    JOIN public.club_memberships cm ON cm.club_id = c.id
    WHERE c.name = campus_events.club_name
      AND cm.user_id = (SELECT auth.uid())
      AND cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role, 'core_lead'::public.club_role)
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
  OR EXISTS (
    SELECT 1
    FROM public.clubs c
    JOIN public.club_memberships cm ON cm.club_id = c.id
    WHERE c.name = campus_events.club_name
      AND cm.user_id = (SELECT auth.uid())
      AND (
        cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
        OR (cm.role = 'core_lead'::public.club_role AND campus_events.created_by = (SELECT auth.uid()))
      )
  )
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR EXISTS (
    SELECT 1
    FROM public.clubs c
    JOIN public.club_memberships cm ON cm.club_id = c.id
    WHERE c.name = campus_events.club_name
      AND cm.user_id = (SELECT auth.uid())
      AND (
        cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
        OR (cm.role = 'core_lead'::public.club_role AND campus_events.created_by = (SELECT auth.uid()))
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
  OR EXISTS (
    SELECT 1
    FROM public.clubs c
    JOIN public.club_memberships cm ON cm.club_id = c.id
    WHERE c.name = campus_events.club_name
      AND cm.user_id = (SELECT auth.uid())
      AND (
        cm.role IN ('president'::public.club_role, 'vice_president'::public.club_role)
        OR (cm.role = 'core_lead'::public.club_role AND campus_events.created_by = (SELECT auth.uid()))
      )
  )
);

-- `compliance_forms`: remove `OR is_authorized_staff()` from all policies
DROP POLICY IF EXISTS "Forms readable by target audience" ON public.compliance_forms;
CREATE POLICY "Forms readable by target audience"
ON public.compliance_forms
FOR SELECT
TO authenticated
USING (
  (target_section = 'ALL'::public.target_audience)
  OR ((target_section)::text = (public.get_my_section())::text)
  OR public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('page.forms', (SELECT auth.uid()))
  OR (
    public.is_class_rep((SELECT auth.uid()))
    AND public.is_class_rep_for_section((target_section)::text, (SELECT auth.uid()))
  )
);

DROP POLICY IF EXISTS "Authorized staff can insert compliance forms" ON public.compliance_forms;
CREATE POLICY "Authorized staff can insert compliance forms"
ON public.compliance_forms
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
  OR (
    public.is_class_rep((SELECT auth.uid()))
    AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
    AND public.is_class_rep_for_section((target_section)::text, (SELECT auth.uid()))
  )
);

DROP POLICY IF EXISTS "Authorized staff can update compliance forms" ON public.compliance_forms;
CREATE POLICY "Authorized staff can update compliance forms"
ON public.compliance_forms
FOR UPDATE
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
  OR (
    public.is_class_rep((SELECT auth.uid()))
    AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
    AND public.is_class_rep_for_section((target_section)::text, (SELECT auth.uid()))
  )
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
  OR (
    public.is_class_rep((SELECT auth.uid()))
    AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
    AND public.is_class_rep_for_section((target_section)::text, (SELECT auth.uid()))
  )
);

DROP POLICY IF EXISTS "Authorized staff can delete compliance forms" ON public.compliance_forms;
CREATE POLICY "Authorized staff can delete compliance forms"
ON public.compliance_forms
FOR DELETE
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
  OR (
    public.is_class_rep((SELECT auth.uid()))
    AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
    AND public.is_class_rep_for_section((target_section)::text, (SELECT auth.uid()))
  )
);

-- 2D. Scope `can_manage_reports()` and `class_reps_write_policy` to
--     `is_developer() OR is_faculty() OR has_non_rep_permission(...)`.
CREATE OR REPLACE FUNCTION public.can_manage_reports()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('action.reports.manage', (SELECT auth.uid()));
$$;

DROP POLICY IF EXISTS "class_reps_write_policy" ON public.class_representatives;
DROP POLICY IF EXISTS "class_reps_insert_policy" ON public.class_representatives;
DROP POLICY IF EXISTS "class_reps_update_policy" ON public.class_representatives;
DROP POLICY IF EXISTS "class_reps_delete_policy" ON public.class_representatives;

CREATE POLICY "class_reps_insert_policy"
ON public.class_representatives
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.classes.manage', (SELECT auth.uid()))
);

CREATE POLICY "class_reps_update_policy"
ON public.class_representatives
FOR UPDATE
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.classes.manage', (SELECT auth.uid()))
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.classes.manage', (SELECT auth.uid()))
);

CREATE POLICY "class_reps_delete_policy"
ON public.class_representatives
FOR DELETE
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.classes.manage', (SELECT auth.uid()))
);

-- ============================================================================
-- SECTION 3: Block Self-Check-In, Self-Publishing & Team Spoofing
-- ============================================================================

-- 3A. `event_registrations`: club-scoped management, block student self-check-in
DROP POLICY IF EXISTS "Event registrations select policy" ON public.event_registrations;
CREATE POLICY "Event registrations select policy"
ON public.event_registrations
FOR SELECT
TO authenticated
USING (
  (user_id = (SELECT auth.uid()))
  OR public.can_manage_event_registrations(event_id)
);

DROP POLICY IF EXISTS "Event registrations insert policy" ON public.event_registrations;
CREATE POLICY "Event registrations insert policy"
ON public.event_registrations
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_manage_event_registrations(event_id)
  OR (
    (user_id = (SELECT auth.uid()))
    AND status IN ('registered', 'waitlist')
    AND attended_at IS NULL
    AND checked_in_by IS NULL
  )
);

DROP POLICY IF EXISTS "Event registrations update policy" ON public.event_registrations;
CREATE POLICY "Event registrations update policy"
ON public.event_registrations
FOR UPDATE
TO authenticated
USING (
  (user_id = (SELECT auth.uid()))
  OR public.can_manage_event_registrations(event_id)
)
WITH CHECK (
  public.can_manage_event_registrations(event_id)
  OR (
    (user_id = (SELECT auth.uid()))
    AND status = 'cancelled'
    AND attended_at IS NULL
    AND checked_in_by IS NULL
  )
);

DROP POLICY IF EXISTS "Event registrations delete policy" ON public.event_registrations;
CREATE POLICY "Event registrations delete policy"
ON public.event_registrations
FOR DELETE
TO authenticated
USING (
  (user_id = (SELECT auth.uid()))
  OR public.can_manage_event_registrations(event_id)
);

CREATE OR REPLACE FUNCTION public.guard_event_registration_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.event_rsvp_rpc', true) = 'on' THEN
    RETURN NEW;
  END IF;

  IF NOT public.can_manage_event_registrations(NEW.event_id) THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.event_id IS DISTINCT FROM OLD.event_id THEN
      RAISE EXCEPTION 'Access denied. Registration ownership cannot be transferred.';
    END IF;

    IF NEW.status = 'attended'
       OR NEW.attended_at IS DISTINCT FROM OLD.attended_at
       OR NEW.checked_in_by IS DISTINCT FROM OLD.checked_in_by THEN
      RAISE EXCEPTION 'Access denied. Only authorized event staff may mark attendance or check-in timestamps.';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'cancelled' THEN
      RAISE EXCEPTION 'Access denied. Attendees may only cancel their own registration.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_event_registration_update ON public.event_registrations;
CREATE TRIGGER trg_guard_event_registration_update
BEFORE UPDATE ON public.event_registrations
FOR EACH ROW
EXECUTE FUNCTION public.guard_event_registration_update();

-- 3B. `notices`: enforce author_id = auth.uid() on INSERT and block non-staff
--     from setting status = 'published' or is_pinned = true.
DROP POLICY IF EXISTS "Club admins or developers can insert notices" ON public.notices;
CREATE POLICY "Club admins or developers can insert notices"
ON public.notices
FOR INSERT
TO authenticated
WITH CHECK (
  (author_id = (SELECT auth.uid()))
  AND (
    public.is_club_admin(club_id, (SELECT auth.uid()))
    OR public.is_faculty()
    OR public.is_developer()
  )
  AND (
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('action.notices.publish', (SELECT auth.uid()))
    OR (
      status <> 'published'::public.post_status
      AND is_pinned = false
    )
  )
);

DROP POLICY IF EXISTS "Notices update policy" ON public.notices;
CREATE POLICY "Notices update policy"
ON public.notices
FOR UPDATE
TO authenticated
USING (
  public.is_developer()
  OR public.is_faculty()
  OR (public.is_general_president() AND status = 'pending_general_review'::public.post_status)
  OR public.is_club_admin(club_id, (SELECT auth.uid()))
  OR (author_id = (SELECT auth.uid()))
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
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

CREATE OR REPLACE FUNCTION public.guard_notice_publish_and_pin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_can_publish boolean := (
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('action.notices.publish', (SELECT auth.uid()))
  );
BEGIN
  IF NOT v_can_publish THEN
    IF NEW.status = 'published'::public.post_status AND (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status) THEN
      RAISE EXCEPTION 'Access denied. Only faculty, developers, or authorized publishers can publish notices.';
    END IF;
    IF NEW.is_pinned = true AND (TG_OP = 'INSERT' OR NEW.is_pinned IS DISTINCT FROM OLD.is_pinned) THEN
      RAISE EXCEPTION 'Access denied. Only faculty, developers, or authorized publishers can pin notices.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_notice_publish_and_pin ON public.notices;
CREATE TRIGGER trg_guard_notice_publish_and_pin
BEFORE INSERT OR UPDATE ON public.notices
FOR EACH ROW
EXECUTE FUNCTION public.guard_notice_publish_and_pin();

-- 3C. `campus_opportunities`: remove global is_authorized_staff(), enforce created_by = auth.uid(),
--     block non-staff self-publishing.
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
);

DROP POLICY IF EXISTS "Opportunities insert policy" ON public.campus_opportunities;
CREATE POLICY "Opportunities insert policy"
ON public.campus_opportunities
FOR INSERT
TO authenticated
WITH CHECK (
  (created_by = (SELECT auth.uid()))
  AND (
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('action.opportunities.manage', (SELECT auth.uid()))
    OR (status <> 'published'::text AND accepted_by IS NULL)
  )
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
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.opportunities.manage', (SELECT auth.uid()))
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
);

-- 3D. `campus_showcases`: remove global is_authorized_staff(), enforce created_by = auth.uid(),
--     block non-staff self-publishing.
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
);

DROP POLICY IF EXISTS "Showcases insert policy" ON public.campus_showcases;
CREATE POLICY "Showcases insert policy"
ON public.campus_showcases
FOR INSERT
TO authenticated
WITH CHECK (
  (created_by = (SELECT auth.uid()))
  AND (
    public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('action.vault.manage', (SELECT auth.uid()))
    OR (status <> 'published'::text AND accepted_by IS NULL)
  )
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
)
WITH CHECK (
  public.is_developer()
  OR public.is_faculty()
  OR public.has_non_rep_permission('action.vault.manage', (SELECT auth.uid()))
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
);

-- 3E. Team Finder (`team_*`) & `campus_reports` ownership and visibility hardening

-- Switch `team_*` SELECT policies from `public` to `authenticated`
DROP POLICY IF EXISTS "Team posts read policy" ON public.team_finder_posts;
CREATE POLICY "Team posts read policy"
ON public.team_finder_posts
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Team requests read policy" ON public.team_join_requests;
CREATE POLICY "Team requests read policy"
ON public.team_join_requests
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Team post members read policy" ON public.team_post_members;
CREATE POLICY "Team post members read policy"
ON public.team_post_members
FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Team messages read policy" ON public.team_post_messages;
CREATE POLICY "Team messages read policy"
ON public.team_post_messages
FOR SELECT
TO authenticated
USING (true);

-- `team_finder_posts`: enforce author_id = auth.uid() on INSERT
DROP POLICY IF EXISTS "Team posts insert policy" ON public.team_finder_posts;
CREATE POLICY "Team posts insert policy"
ON public.team_finder_posts
FOR INSERT
TO authenticated
WITH CHECK (author_id = (SELECT auth.uid()));

-- `team_join_requests`: enforce applicant_id = auth.uid() on self-requests
-- (squad authors may also insert 'invited' rows for their own squad posts),
-- and add WITH CHECK on UPDATE so only squad author_id or developer can set status = 'accepted'.
DROP POLICY IF EXISTS "Team requests insert policy" ON public.team_join_requests;
CREATE POLICY "Team requests insert policy"
ON public.team_join_requests
FOR INSERT
TO authenticated
WITH CHECK (
  (applicant_id = (SELECT auth.uid()) AND status IN ('pending', 'waitlist'))
  OR (
    status = 'invited'
    AND EXISTS (
      SELECT 1
      FROM public.team_finder_posts tp
      WHERE tp.id = post_id
        AND tp.author_id = (SELECT auth.uid())
    )
  )
);

DROP POLICY IF EXISTS "Team requests update policy" ON public.team_join_requests;
CREATE POLICY "Team requests update policy"
ON public.team_join_requests
FOR UPDATE
TO authenticated
USING (
  (applicant_id = (SELECT auth.uid()))
  OR EXISTS (
    SELECT 1
    FROM public.team_finder_posts tp
    WHERE tp.id = team_join_requests.post_id
      AND tp.author_id = (SELECT auth.uid())
  )
  OR public.is_developer()
)
WITH CHECK (
  public.is_developer()
  OR EXISTS (
    SELECT 1
    FROM public.team_finder_posts tp
    WHERE tp.id = team_join_requests.post_id
      AND tp.author_id = (SELECT auth.uid())
  )
  OR (
    (applicant_id = (SELECT auth.uid()))
    AND status IN ('rejected', 'cancelled', 'withdrawn')
  )
);

-- `team_post_members`: restrict INSERT and UPDATE strictly to squad author or developer
-- (allows members to delete their own membership row to leave a squad).
DROP POLICY IF EXISTS "Team post members insert policy" ON public.team_post_members;
CREATE POLICY "Team post members insert policy"
ON public.team_post_members
FOR INSERT
TO authenticated
WITH CHECK (
  public.is_developer()
  OR EXISTS (
    SELECT 1
    FROM public.team_finder_posts tp
    WHERE tp.id = team_post_members.post_id
      AND tp.author_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "Team post members update policy" ON public.team_post_members;
CREATE POLICY "Team post members update policy"
ON public.team_post_members
FOR UPDATE
TO authenticated
USING (
  public.is_developer()
  OR EXISTS (
    SELECT 1
    FROM public.team_finder_posts tp
    WHERE tp.id = team_post_members.post_id
      AND tp.author_id = (SELECT auth.uid())
  )
)
WITH CHECK (
  public.is_developer()
  OR EXISTS (
    SELECT 1
    FROM public.team_finder_posts tp
    WHERE tp.id = team_post_members.post_id
      AND tp.author_id = (SELECT auth.uid())
  )
);

-- `team_post_messages`: enforce sender_id = auth.uid() on INSERT & UPDATE ownership
DROP POLICY IF EXISTS "Team messages insert policy" ON public.team_post_messages;
CREATE POLICY "Team messages insert policy"
ON public.team_post_messages
FOR INSERT
TO authenticated
WITH CHECK (sender_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Team messages update policy" ON public.team_post_messages;
CREATE POLICY "Team messages update policy"
ON public.team_post_messages
FOR UPDATE
TO authenticated
USING (
  (sender_id = (SELECT auth.uid()))
  OR public.is_developer()
  OR public.is_faculty()
)
WITH CHECK (
  (sender_id = (SELECT auth.uid()))
  OR public.is_developer()
  OR public.is_faculty()
);

-- `campus_reports`: prevent spoofing another user's reporter_id on INSERT
DROP POLICY IF EXISTS "Authenticated users can submit reports" ON public.campus_reports;
CREATE POLICY "Authenticated users can submit reports"
ON public.campus_reports
FOR INSERT
TO authenticated
WITH CHECK (reporter_id = (SELECT auth.uid()));

-- ============================================================================
-- SECTION 4: Revoke Public Roll-Number Oracle & Add Atomic Event RSVP RPC
-- ============================================================================

-- 4A. Lock authenticate_roll_no so only Next.js Server Actions (`service_role`) can invoke it
REVOKE ALL ON FUNCTION public.authenticate_roll_no(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.authenticate_roll_no(text, text) TO service_role;

-- 4B. Atomic Event RSVP RPC: locks the campus_events row FOR UPDATE to prevent capacity race conditions
CREATE OR REPLACE FUNCTION public.register_for_campus_event(p_event_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_event record;
  v_existing record;
  v_active_count integer;
  v_target_status text;
  v_pass_code text;
  v_reg record;
  v_prev_rsvp text := current_setting('app.event_rsvp_rpc', true);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  -- Serialize capacity check + insertion per event row
  SELECT id, slots_capacity
  INTO v_event
  FROM public.campus_events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found.';
  END IF;

  -- Check if user already holds an active registration or waitlist entry
  SELECT id, status, pass_code
  INTO v_existing
  FROM public.event_registrations
  WHERE event_id = p_event_id
    AND user_id = v_uid
  FOR UPDATE;

  IF FOUND AND v_existing.status IN ('registered', 'waitlist', 'attended') THEN
    RETURN jsonb_build_object(
      'registration_id', v_existing.id,
      'status', v_existing.status,
      'pass_code', v_existing.pass_code,
      'already_registered', true,
      'registered_count', (SELECT registered_count FROM public.campus_events WHERE id = p_event_id)
    );
  END IF;

  -- Count active confirmed/attended seats while event row lock is held
  SELECT COUNT(*)::integer
  INTO v_active_count
  FROM public.event_registrations
  WHERE event_id = p_event_id
    AND status IN ('registered', 'attended');

  IF v_event.slots_capacity IS NOT NULL AND v_active_count >= v_event.slots_capacity THEN
    v_target_status := 'waitlist';
  ELSE
    v_target_status := 'registered';
  END IF;

  v_pass_code := 'SNSCT-EVT-'
    || UPPER(SUBSTRING(REPLACE(p_event_id::text, '-', ''), 1, 4))
    || '-'
    || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 4));

  PERFORM set_config('app.event_rsvp_rpc', 'on', true);

  INSERT INTO public.event_registrations (
    event_id,
    user_id,
    pass_code,
    status,
    registered_at,
    attended_at,
    checked_in_by
  ) VALUES (
    p_event_id,
    v_uid,
    v_pass_code,
    v_target_status,
    now(),
    NULL,
    NULL
  )
  ON CONFLICT (event_id, user_id) DO UPDATE SET
    pass_code = COALESCE(NULLIF(public.event_registrations.pass_code, ''), EXCLUDED.pass_code),
    status = EXCLUDED.status,
    registered_at = now(),
    attended_at = NULL,
    checked_in_by = NULL
  RETURNING id, status, pass_code INTO v_reg;

  PERFORM set_config('app.event_rsvp_rpc', COALESCE(v_prev_rsvp, 'off'), true);

  RETURN jsonb_build_object(
    'registration_id', v_reg.id,
    'status', v_reg.status,
    'pass_code', v_reg.pass_code,
    'already_registered', false,
    'registered_count', (SELECT registered_count FROM public.campus_events WHERE id = p_event_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_for_campus_event(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_for_campus_event(uuid) TO authenticated;

-- Tighten EXECUTE grants on internal helper & trigger functions
REVOKE ALL ON FUNCTION public.can_manage_event_registrations(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_event_registrations(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.protect_profile_system_role() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_club_leadership_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_club_membership_leadership() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_enforce_single_club_membership() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_event_registration_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_notice_publish_and_pin() FROM PUBLIC, anon, authenticated;
