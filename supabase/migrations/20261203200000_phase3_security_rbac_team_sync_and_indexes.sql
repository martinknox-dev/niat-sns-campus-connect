-- Phase 3 Security, RBAC Parity, Team Sync, Storage/Audit Lock, and Missing FK Indexes
-- Date: 2026-12-03

-- ============================================================================
-- 1. Close Asymmetric RBAC & Account RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.reset_club_role_permissions(
  p_club_id uuid,
  p_club_role text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_id uuid;
  v_is_dev boolean;
  v_caller_priority integer;
  v_target_role_key text;
  v_target_priority integer;
BEGIN
  v_caller_id := (SELECT auth.uid());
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
    RAISE EXCEPTION 'Permission denied: You can only reset club roles strictly below your own priority tier.';
  END IF;

  DELETE FROM public.club_role_permissions
  WHERE club_id = p_club_id
    AND club_role = p_club_role;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.reset_club_role_permissions(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_club_role_permissions(uuid, text) TO authenticated;


CREATE OR REPLACE FUNCTION public.remove_user_custom_role(
  p_user_id uuid,
  p_role_key text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_id uuid := (SELECT auth.uid());
  v_is_dev boolean;
  v_caller_priority integer;
  v_target_priority integer;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT (public.is_developer() OR public.is_faculty()) THEN
    RAISE EXCEPTION 'Permission denied: Developer or Faculty privileges required.';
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
$function$;

REVOKE ALL ON FUNCTION public.remove_user_custom_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_user_custom_role(uuid, text) TO authenticated;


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
  v_uid uuid := (SELECT auth.uid());
  v_new_id uuid;
  v_role public.system_role;
  v_sec public.user_section;
  v_clean_email text;
  v_clean_name text;
  v_clean_roll text;
  v_clean_niat text;
  v_is_dev boolean := public.is_developer();
  v_is_faculty boolean := public.is_faculty();
  v_caller_priority integer := public.get_caller_min_priority();
  v_target_priority integer;
  v_actor_role public.system_role;
  v_displaced_id uuid;
  v_prev_sync text := current_setting('app.syncing_club_leadership', true);
  v_prev_create text := current_setting('app.creating_account_rpc', true);
BEGIN
  IF v_uid IS NULL OR NOT (v_is_dev OR v_is_faculty OR public.caller_has_permission('action.accounts.manage')) THEN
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

    IF NOT v_is_faculty THEN
      IF v_role IN ('developer', 'faculty', 'president', 'vice_president') THEN
        RAISE EXCEPTION 'Access denied. Only developers or faculty can assign leadership or staff roles.';
      END IF;

      IF p_club_id IS NULL OR NOT public.is_club_admin(p_club_id, v_uid) THEN
        RAISE EXCEPTION 'Access denied. You can only create accounts scoped to a club you manage.';
      END IF;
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
      IF v_role = 'president' THEN
        SELECT president_id INTO v_displaced_id FROM public.clubs WHERE id = p_club_id;
        UPDATE public.club_memberships
        SET role = 'member'::public.club_role
        WHERE club_id = p_club_id
          AND role = 'president'::public.club_role
          AND user_id <> v_new_id;
        UPDATE public.clubs SET president_id = v_new_id WHERE id = p_club_id;
      ELSE
        SELECT vice_president_id INTO v_displaced_id FROM public.clubs WHERE id = p_club_id;
        UPDATE public.club_memberships
        SET role = 'member'::public.club_role
        WHERE club_id = p_club_id
          AND role = 'vice_president'::public.club_role
          AND user_id <> v_new_id;
        UPDATE public.clubs SET vice_president_id = v_new_id WHERE id = p_club_id;
      END IF;

      INSERT INTO public.club_memberships (club_id, user_id, role)
      VALUES (p_club_id, v_new_id, v_role::text::public.club_role)
      ON CONFLICT (club_id, user_id) DO UPDATE SET role = EXCLUDED.role;

      IF v_displaced_id IS NOT NULL AND v_displaced_id <> v_new_id THEN
        PERFORM public.recompute_user_club_system_role(v_displaced_id);
      END IF;
    ELSIF v_role = 'student' THEN
      INSERT INTO public.club_memberships (club_id, user_id, role)
      VALUES (p_club_id, v_new_id, 'member'::public.club_role)
      ON CONFLICT (club_id, user_id) DO UPDATE SET role = EXCLUDED.role;
    END IF;
  END IF;

  PERFORM set_config('app.creating_account_rpc', COALESCE(v_prev_create, 'off'), true);
  PERFORM set_config('app.syncing_club_leadership', COALESCE(v_prev_sync, 'off'), true);

  SELECT system_role INTO v_actor_role FROM public.profiles WHERE id = v_uid;

  INSERT INTO public.system_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action_type, category, description, metadata
  ) VALUES (
    v_uid,
    COALESCE((SELECT full_name FROM public.profiles WHERE id = v_uid), 'Admin'),
    (SELECT email FROM auth.users WHERE id = v_uid),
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

REVOKE ALL ON FUNCTION public.admin_create_account(text, text, text, text, text, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_account(text, text, text, text, text, text, uuid, text, text) TO authenticated;


CREATE OR REPLACE FUNCTION public.admin_delete_account(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_name text;
  v_email text;
  v_target_role text;
  v_target_priority integer;
  v_is_dev boolean := public.is_developer();
  v_is_faculty boolean := public.is_faculty();
  v_caller_priority integer := public.get_caller_min_priority();
  v_actor_role public.system_role;
BEGIN
  IF v_uid IS NULL OR NOT (v_is_dev OR v_is_faculty OR public.caller_has_permission('action.accounts.manage')) THEN
    RAISE EXCEPTION 'Access denied. Manage Accounts permission required.';
  END IF;

  IF p_user_id = v_uid THEN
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

    IF NOT v_is_faculty THEN
      IF v_target_role IN ('faculty', 'president', 'vice_president') THEN
        RAISE EXCEPTION 'Access denied. Only developers or faculty can delete faculty or club leadership accounts.';
      END IF;

      IF NOT EXISTS (
        SELECT 1
        FROM public.club_memberships cm
        WHERE cm.user_id = p_user_id
          AND public.is_club_admin(cm.club_id, v_uid)
      ) THEN
        RAISE EXCEPTION 'Access denied. You can only delete student accounts belonging to a club you manage.';
      END IF;
    END IF;

    IF COALESCE(v_target_priority, 999) <= v_caller_priority THEN
      RAISE EXCEPTION 'Access denied. You can only delete accounts strictly below your own tier.';
    END IF;
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = p_user_id;

  DELETE FROM auth.users WHERE id = p_user_id;

  SELECT system_role INTO v_actor_role FROM public.profiles WHERE id = v_uid;

  INSERT INTO public.system_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action_type, category, description, metadata
  ) VALUES (
    v_uid,
    COALESCE((SELECT full_name FROM public.profiles WHERE id = v_uid), 'Admin'),
    (SELECT email FROM auth.users WHERE id = v_uid),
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


-- ============================================================================
-- 2. Lock Audit Logs, Compliance Forms, Storage, {public} SELECTs, & system_role
-- ============================================================================

-- 2a. Audit Logs: server-side/RPC-only inserts
DROP POLICY IF EXISTS "Authenticated users can insert audit logs" ON public.system_audit_logs;
REVOKE INSERT ON public.system_audit_logs FROM authenticated, anon;

-- 2b. Compliance Forms: non-faculty/non-developer UPDATE/DELETE scoped to created_by = auth.uid()
DROP POLICY IF EXISTS "Authorized staff can update compliance forms" ON public.compliance_forms;
CREATE POLICY "Authorized staff can update compliance forms"
  ON public.compliance_forms
  FOR UPDATE
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_faculty()
    OR (
      created_by = (SELECT auth.uid())
      AND (
        public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
        OR (
          public.is_class_rep((SELECT auth.uid()))
          AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
          AND public.is_class_rep_for_section((target_section)::text, (SELECT auth.uid()))
        )
      )
    )
  )
  WITH CHECK (
    public.is_developer()
    OR public.is_faculty()
    OR (
      created_by = (SELECT auth.uid())
      AND (
        public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
        OR (
          public.is_class_rep((SELECT auth.uid()))
          AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
          AND public.is_class_rep_for_section((target_section)::text, (SELECT auth.uid()))
        )
      )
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
    OR (
      created_by = (SELECT auth.uid())
      AND (
        public.has_non_rep_permission('action.forms.manage', (SELECT auth.uid()))
        OR (
          public.is_class_rep((SELECT auth.uid()))
          AND public.has_effective_permission('action.forms.manage', (SELECT auth.uid()))
          AND public.is_class_rep_for_section((target_section)::text, (SELECT auth.uid()))
        )
      )
    )
  );

-- 2c. Storage DELETE policy split: restrict campus-media strictly to has_media_hub_feature('manage', auth.uid())
DROP POLICY IF EXISTS "Owner or authority delete campus buckets" ON storage.objects;
DROP POLICY IF EXISTS "Owner or authority delete non-media campus buckets" ON storage.objects;
DROP POLICY IF EXISTS "Media managers delete campus-media" ON storage.objects;

CREATE POLICY "Owner or authority delete non-media campus buckets"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = ANY (ARRAY['club-logos'::text, 'learning-resources'::text, 'notice-posters'::text])
    AND (
      owner = (SELECT auth.uid())
      OR public.is_developer()
      OR public.is_faculty()
    )
  );

CREATE POLICY "Media managers delete campus-media"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'campus-media'::text
    AND public.has_media_hub_feature('manage'::text, (SELECT auth.uid()))
  );

-- 2d. Switch remaining {public} SELECT policies to TO authenticated
DROP POLICY IF EXISTS "Public read campus_events" ON public.campus_events;
DROP POLICY IF EXISTS "Authenticated read campus_events" ON public.campus_events;
CREATE POLICY "Authenticated read campus_events"
  ON public.campus_events
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read for campus_media" ON public.campus_media;
DROP POLICY IF EXISTS "Authenticated read campus_media" ON public.campus_media;
CREATE POLICY "Authenticated read campus_media"
  ON public.campus_media
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read media_season_config" ON public.media_season_config;
DROP POLICY IF EXISTS "Authenticated read media_season_config" ON public.media_season_config;
CREATE POLICY "Authenticated read media_season_config"
  ON public.media_season_config
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Opportunity likes read policy" ON public.opportunity_likes;
CREATE POLICY "Opportunity likes read policy"
  ON public.opportunity_likes
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Showcase stars read policy" ON public.showcase_stars;
CREATE POLICY "Showcase stars read policy"
  ON public.showcase_stars
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated and anon can read role_permissions" ON public.role_permissions;
DROP POLICY IF EXISTS "Authenticated can read role_permissions" ON public.role_permissions;
CREATE POLICY "Authenticated can read role_permissions"
  ON public.role_permissions
  FOR SELECT
  TO authenticated
  USING (true);

-- 2e. Re-apply column-level revoke on profiles.system_role
REVOKE UPDATE (system_role) ON public.profiles FROM authenticated, anon;


-- ============================================================================
-- 3. Unify Team Finder Capacity, Author Row Sync, & RPC-Gated Join Requests
-- ============================================================================

-- 3a. Trigger to automatically add post author as accepted member on INSERT
CREATE OR REPLACE FUNCTION public.ensure_team_post_author_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.author_id IS NOT NULL THEN
    INSERT INTO public.team_post_members (post_id, user_id, role, status)
    VALUES (
      NEW.id,
      NEW.author_id,
      COALESCE(NULLIF(TRIM(NEW.author_role), ''), 'Squad Organizer'),
      'accepted'
    )
    ON CONFLICT (post_id, user_id) DO UPDATE
      SET status = 'accepted';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_ensure_team_post_author_member ON public.team_finder_posts;
CREATE TRIGGER trg_ensure_team_post_author_member
  AFTER INSERT ON public.team_finder_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_team_post_author_member();

-- Backfill author rows for any pre-existing posts missing one
INSERT INTO public.team_post_members (post_id, user_id, role, status)
SELECT
  tp.id,
  tp.author_id,
  COALESCE(NULLIF(TRIM(tp.author_role), ''), 'Squad Organizer'),
  'accepted'
FROM public.team_finder_posts tp
WHERE tp.author_id IS NOT NULL
ON CONFLICT (post_id, user_id) DO NOTHING;

-- 3b. Unify check_team_post_capacity() with FOR UPDATE lock + accepted count check
CREATE OR REPLACE FUNCTION public.check_team_post_capacity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_cap int;
  v_curr int;
BEGIN
  IF NEW.status <> 'accepted' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'accepted' AND OLD.post_id = NEW.post_id THEN
    RETURN NEW;
  END IF;

  SELECT slots_capacity INTO v_cap
  FROM public.team_finder_posts
  WHERE id = NEW.post_id
  FOR UPDATE;

  IF v_cap IS NOT NULL THEN
    SELECT COUNT(*)::int INTO v_curr
    FROM public.team_post_members
    WHERE post_id = NEW.post_id
      AND status = 'accepted'
      AND user_id <> NEW.user_id;

    IF v_curr >= v_cap THEN
      RAISE EXCEPTION 'This squad is already at full capacity (% slots).', v_cap;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_check_team_post_capacity ON public.team_post_members;
CREATE TRIGGER trg_check_team_post_capacity
  BEFORE INSERT OR UPDATE OF status, post_id ON public.team_post_members
  FOR EACH ROW
  EXECUTE FUNCTION public.check_team_post_capacity();

-- 3c. Unify sync_team_post_members_count() to count team_post_members (status = 'accepted')
CREATE OR REPLACE FUNCTION public.sync_team_post_members_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_post_id uuid;
  v_count int;
BEGIN
  v_post_id := COALESCE(NEW.post_id, OLD.post_id);

  SELECT COUNT(*)::int INTO v_count
  FROM public.team_post_members
  WHERE post_id = v_post_id
    AND status = 'accepted';

  UPDATE public.team_finder_posts
  SET
    current_members = GREATEST(1, v_count),
    updated_at = NOW()
  WHERE id = v_post_id;

  IF TG_OP = 'UPDATE' AND OLD.post_id IS DISTINCT FROM NEW.post_id THEN
    SELECT COUNT(*)::int INTO v_count
    FROM public.team_post_members
    WHERE post_id = OLD.post_id
      AND status = 'accepted';

    UPDATE public.team_finder_posts
    SET
      current_members = GREATEST(1, v_count),
      updated_at = NOW()
    WHERE id = OLD.post_id;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

DROP TRIGGER IF EXISTS trg_sync_team_post_members_count ON public.team_post_members;
CREATE TRIGGER trg_sync_team_post_members_count
  AFTER INSERT OR DELETE OR UPDATE ON public.team_post_members
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_team_post_members_count();

-- 3d. Gate team_join_requests writes strictly behind SECURITY DEFINER RPCs
CREATE OR REPLACE FUNCTION public.request_team_join(
  p_post_id uuid,
  p_message text DEFAULT NULL::text
)
RETURNS team_join_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_post public.team_finder_posts%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_existing public.team_join_requests%ROWTYPE;
  v_accepted_count integer := 0;
  v_created public.team_join_requests%ROWTYPE;
  v_prev_rpc text := current_setting('app.team_rpc', true);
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

  SELECT COUNT(*)::integer INTO v_accepted_count
  FROM public.team_post_members
  WHERE post_id = p_post_id
    AND status = 'accepted';

  v_accepted_count := GREATEST(v_accepted_count, 1);

  IF v_post.slots_capacity IS NOT NULL AND v_accepted_count >= v_post.slots_capacity THEN
    RAISE EXCEPTION 'Squad has reached its maximum capacity.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;

  PERFORM set_config('app.team_rpc', 'on', true);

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

  PERFORM set_config('app.team_rpc', COALESCE(v_prev_rpc, 'off'), true);

  RETURN v_created;
END;
$function$;


CREATE OR REPLACE FUNCTION public.accept_team_join_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
  v_prev_rpc text := current_setting('app.team_rpc', true);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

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

  SELECT COUNT(*)::integer INTO v_accepted_count
  FROM public.team_post_members
  WHERE post_id = v_post.id
    AND status = 'accepted';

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

  PERFORM set_config('app.team_rpc', 'on', true);

  UPDATE public.team_join_requests
  SET status = 'accepted'
  WHERE id = v_req.id;

  IF v_req.applicant_id IS NOT NULL THEN
    INSERT INTO public.team_post_members (post_id, user_id, role, status)
    VALUES (v_post.id, v_req.applicant_id, 'Squad Member', 'accepted')
    ON CONFLICT (post_id, user_id) DO UPDATE
      SET status = 'accepted';
  END IF;

  PERFORM set_config('app.team_rpc', COALESCE(v_prev_rpc, 'off'), true);

  SELECT COUNT(*)::integer INTO v_new_count
  FROM public.team_post_members
  WHERE post_id = v_post.id
    AND status = 'accepted';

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
$function$;


CREATE OR REPLACE FUNCTION public.reject_team_join_request(p_request_id uuid)
RETURNS public.team_join_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_post_id uuid;
  v_post public.team_finder_posts%ROWTYPE;
  v_req public.team_join_requests%ROWTYPE;
  v_prev_rpc text := current_setting('app.team_rpc', true);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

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

  IF v_post.author_id <> v_uid AND NOT public.is_developer() THEN
    RAISE EXCEPTION 'Access denied. Only the squad lead can decline join requests.';
  END IF;

  SELECT * INTO v_req
  FROM public.team_join_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF v_req.status = 'rejected' THEN
    RETURN v_req;
  END IF;

  IF v_req.status NOT IN ('pending', 'waitlist') THEN
    RAISE EXCEPTION 'Only pending or waitlisted requests can be rejected.';
  END IF;

  PERFORM set_config('app.team_rpc', 'on', true);

  UPDATE public.team_join_requests
  SET status = 'rejected'
  WHERE id = v_req.id
  RETURNING * INTO v_req;

  PERFORM set_config('app.team_rpc', COALESCE(v_prev_rpc, 'off'), true);

  RETURN v_req;
END;
$function$;

REVOKE ALL ON FUNCTION public.reject_team_join_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_team_join_request(uuid) TO authenticated;


CREATE OR REPLACE FUNCTION public.respond_to_team_invitation(
  p_post_id uuid,
  p_accept boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
  v_prev_rpc text := current_setting('app.team_rpc', true);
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

  PERFORM set_config('app.team_rpc', 'on', true);

  IF p_accept THEN
    SELECT COUNT(*)::integer INTO v_accepted_count
    FROM public.team_post_members
    WHERE post_id = p_post_id
      AND status = 'accepted';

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

  PERFORM set_config('app.team_rpc', COALESCE(v_prev_rpc, 'off'), true);

  SELECT COUNT(*)::integer INTO v_new_count
  FROM public.team_post_members
  WHERE post_id = p_post_id
    AND status = 'accepted';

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
$function$;


CREATE OR REPLACE FUNCTION public.leave_team_squad(p_post_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_post public.team_finder_posts%ROWTYPE;
  v_members jsonb;
  v_updated_members jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_was_member boolean := false;
  v_new_count integer := 0;
  v_prev_rpc text := current_setting('app.team_rpc', true);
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

  PERFORM set_config('app.team_rpc', 'on', true);

  DELETE FROM public.team_post_members
  WHERE post_id = p_post_id AND user_id = v_uid;

  UPDATE public.team_join_requests
  SET status = 'withdrawn'
  WHERE post_id = p_post_id
    AND applicant_id = v_uid
    AND status = 'accepted';

  PERFORM set_config('app.team_rpc', COALESCE(v_prev_rpc, 'off'), true);

  SELECT COUNT(*)::integer INTO v_new_count
  FROM public.team_post_members
  WHERE post_id = p_post_id
    AND status = 'accepted';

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
$function$;

DROP POLICY IF EXISTS "Team requests insert policy" ON public.team_join_requests;
CREATE POLICY "Team requests insert policy"
  ON public.team_join_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (
    current_setting('app.team_rpc', true) = 'on'
    AND (
      (applicant_id = (SELECT auth.uid()) AND status IN ('pending', 'waitlist'))
      OR (
        status = 'invited'
        AND EXISTS (
          SELECT 1 FROM public.team_finder_posts tp
          WHERE tp.id = team_join_requests.post_id
            AND tp.author_id = (SELECT auth.uid())
        )
      )
    )
  );

DROP POLICY IF EXISTS "Team requests update policy" ON public.team_join_requests;
CREATE POLICY "Team requests update policy"
  ON public.team_join_requests
  FOR UPDATE
  TO authenticated
  USING (
    current_setting('app.team_rpc', true) = 'on'
    AND (
      applicant_id = (SELECT auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.team_finder_posts tp
        WHERE tp.id = team_join_requests.post_id
          AND tp.author_id = (SELECT auth.uid())
      )
      OR public.is_developer()
    )
  )
  WITH CHECK (
    current_setting('app.team_rpc', true) = 'on'
    AND (
      public.is_developer()
      OR EXISTS (
        SELECT 1 FROM public.team_finder_posts tp
        WHERE tp.id = team_join_requests.post_id
          AND tp.author_id = (SELECT auth.uid())
      )
      OR (
        applicant_id = (SELECT auth.uid())
        AND status IN ('pending', 'accepted', 'rejected', 'cancelled', 'withdrawn')
      )
    )
  );

DROP POLICY IF EXISTS "Team requests delete policy" ON public.team_join_requests;
CREATE POLICY "Team requests delete policy"
  ON public.team_join_requests
  FOR DELETE
  TO authenticated
  USING (
    current_setting('app.team_rpc', true) = 'on'
    AND (
      applicant_id = (SELECT auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.team_finder_posts tp
        WHERE tp.id = team_join_requests.post_id
          AND tp.author_id = (SELECT auth.uid())
      )
      OR public.is_developer()
    )
  );


-- ============================================================================
-- 4. Add Missing Foreign-Key Indexes
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_campus_advisories_created_by
  ON public.campus_advisories (created_by);

CREATE INDEX IF NOT EXISTS idx_class_representatives_assigned_by
  ON public.class_representatives (assigned_by);

CREATE INDEX IF NOT EXISTS idx_club_role_permissions_updated_by
  ON public.club_role_permissions (updated_by);

CREATE INDEX IF NOT EXISTS idx_event_registrations_checked_in_by
  ON public.event_registrations (checked_in_by);

CREATE INDEX IF NOT EXISTS idx_media_events_created_by
  ON public.media_events (created_by);

CREATE INDEX IF NOT EXISTS idx_user_custom_roles_assigned_by
  ON public.user_custom_roles (assigned_by);
