-- Phase 4: Dynamic Sections/Classes Targeting, Team Finder Source Links, and Account Directory Enhancements
-- Date: 2026-12-04

-- ============================================================================
-- 1. Team Finder Source Reference Columns (Events & Opportunities Linking)
-- ============================================================================

ALTER TABLE public.team_finder_posts
  ADD COLUMN IF NOT EXISTS source_type text,
  ADD COLUMN IF NOT EXISTS source_id uuid;

ALTER TABLE public.team_finder_posts
  DROP CONSTRAINT IF EXISTS team_finder_posts_source_type_check;

ALTER TABLE public.team_finder_posts
  ADD CONSTRAINT team_finder_posts_source_type_check
  CHECK (source_type IS NULL OR source_type IN ('event', 'opportunity'));

CREATE INDEX IF NOT EXISTS idx_team_finder_posts_source
  ON public.team_finder_posts (source_type, source_id)
  WHERE source_id IS NOT NULL;


-- ============================================================================
-- 2. Class-Level Targeting Support for Notices & Compliance Forms
-- ============================================================================

ALTER TABLE public.notices
  ADD COLUMN IF NOT EXISTS target_class_ids uuid[] DEFAULT NULL;

ALTER TABLE public.compliance_forms
  ADD COLUMN IF NOT EXISTS target_class_ids uuid[] DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_notices_target_class_ids
  ON public.notices USING GIN (target_class_ids);

CREATE INDEX IF NOT EXISTS idx_compliance_forms_target_class_ids
  ON public.compliance_forms USING GIN (target_class_ids);


-- ============================================================================
-- 3. Remove Hardcoded ('A' | 'B') Section Enum Locks
-- ============================================================================

-- 3a. Drop dependent view and policies before altering column types
DROP VIEW IF EXISTS public.public_profile_directory;

DROP POLICY IF EXISTS "Notices select policy" ON public.notices;
DROP POLICY IF EXISTS "Forms readable by target audience" ON public.compliance_forms;
DROP POLICY IF EXISTS "Authorized staff can insert compliance forms" ON public.compliance_forms;
DROP POLICY IF EXISTS "Authorized staff can update compliance forms" ON public.compliance_forms;
DROP POLICY IF EXISTS "Authorized staff can delete compliance forms" ON public.compliance_forms;

-- 3b. Drop functions whose return types use the old user_section enum
DROP FUNCTION IF EXISTS public.get_my_section();
DROP FUNCTION IF EXISTS public.admin_get_accounts();

-- 3c. Alter columns from enums to flexible TEXT
ALTER TABLE public.profiles
  ALTER COLUMN section TYPE text USING section::text;

ALTER TABLE public.notices
  ALTER COLUMN target_section DROP DEFAULT,
  ALTER COLUMN target_section TYPE text USING target_section::text,
  ALTER COLUMN target_section SET DEFAULT 'ALL';

ALTER TABLE public.compliance_forms
  ALTER COLUMN target_section DROP DEFAULT,
  ALTER COLUMN target_section TYPE text USING target_section::text,
  ALTER COLUMN target_section SET DEFAULT 'ALL';

ALTER TABLE public.notices
  DROP CONSTRAINT IF EXISTS notices_target_section_nonempty;
ALTER TABLE public.notices
  ADD CONSTRAINT notices_target_section_nonempty
  CHECK (NULLIF(BTRIM(target_section), '') IS NOT NULL);

ALTER TABLE public.compliance_forms
  DROP CONSTRAINT IF EXISTS compliance_forms_target_section_nonempty;
ALTER TABLE public.compliance_forms
  ADD CONSTRAINT compliance_forms_target_section_nonempty
  CHECK (NULLIF(BTRIM(target_section), '') IS NOT NULL);

-- Drop now-unused enums cleanly
DROP TYPE IF EXISTS public.user_section;
DROP TYPE IF EXISTS public.target_audience;

-- 3d. Recreate public_profile_directory view with TEXT section
CREATE VIEW public.public_profile_directory AS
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

REVOKE ALL ON public.public_profile_directory FROM PUBLIC, anon;
GRANT SELECT ON public.public_profile_directory TO authenticated;


-- ============================================================================
-- 4. Update Functions & Triggers to Use Dynamic TEXT Sections
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_my_section()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT NULLIF(UPPER(BTRIM(section)), '')
  FROM public.profiles
  WHERE id = (SELECT auth.uid());
$function$;

REVOKE ALL ON FUNCTION public.get_my_section() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_section() TO authenticated;


CREATE OR REPLACE FUNCTION public.is_user_in_target_classes(
  p_target_class_ids uuid[],
  p_user_id uuid DEFAULT auth.uid()
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    p_target_class_ids IS NULL
    OR cardinality(p_target_class_ids) = 0
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = p_user_id
        AND p.class_id = ANY (p_target_class_ids)
    );
$function$;

REVOKE ALL ON FUNCTION public.is_user_in_target_classes(uuid[], uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_user_in_target_classes(uuid[], uuid) TO authenticated;


CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_full_name text;
  v_roll_no text;
  v_niat_id text;
  v_section text;
  v_system_role public.system_role;
  v_avatar_url text;
  v_is_admin_context boolean := (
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
  v_section := NULLIF(UPPER(TRIM(COALESCE(NEW.raw_user_meta_data->>'section', ''))), '');

  IF v_section = 'NONE' THEN
    v_section := NULL;
  END IF;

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

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;


CREATE OR REPLACE FUNCTION public.admin_get_accounts()
RETURNS TABLE(
  id uuid,
  full_name text,
  email text,
  roll_no text,
  niat_id text,
  section text,
  class_id uuid,
  system_role public.system_role,
  avatar_url text,
  created_at timestamp with time zone,
  club_id uuid,
  club_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
BEGIN
  IF NOT (
    public.is_developer()
    OR public.caller_has_permission('page.accounts')
    OR public.caller_has_permission('action.accounts.manage')
  ) THEN
    RAISE EXCEPTION 'Access denied. Account Management permission required.';
  END IF;

  RETURN QUERY
  SELECT
    t.id,
    t.full_name,
    t.email,
    t.roll_no,
    t.niat_id,
    t.section,
    t.class_id,
    t.system_role,
    t.avatar_url,
    t.created_at,
    t.club_id,
    t.club_name
  FROM (
    SELECT DISTINCT ON (p.id)
      p.id,
      p.full_name,
      u.email::text AS email,
      p.roll_no,
      p.niat_id,
      p.section,
      p.class_id,
      p.system_role,
      p.avatar_url,
      p.created_at,
      COALESCE(c_direct.id, cm.club_id) AS club_id,
      COALESCE(c_direct.name, c.name) AS club_name
    FROM public.profiles p
    LEFT JOIN auth.users u ON p.id = u.id
    LEFT JOIN public.clubs c_direct
      ON (c_direct.president_id = p.id OR c_direct.vice_president_id = p.id)
    LEFT JOIN public.club_memberships cm
      ON p.id = cm.user_id AND cm.role IN ('president', 'vice_president')
    LEFT JOIN public.clubs c ON cm.club_id = c.id
    ORDER BY
      p.id,
      (CASE
        WHEN c_direct.president_id = p.id THEN 0
        WHEN c_direct.vice_president_id = p.id THEN 1
        WHEN cm.role = 'president' THEN 2
        WHEN cm.role = 'vice_president' THEN 3
        ELSE 4
      END),
      cm.joined_at DESC NULLS LAST
  ) t
  ORDER BY t.created_at DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_accounts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_accounts() TO authenticated;


CREATE OR REPLACE FUNCTION public.reassign_student_class(
  p_student_id uuid,
  p_target_class_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
    section = COALESCE(NULLIF(UPPER(TRIM(v_target_section)), ''), section)
  WHERE id = p_student_id;

  PERFORM set_config('app.syncing_club_leadership', COALESCE(v_prev_sync, 'off'), true);
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.reassign_student_class(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reassign_student_class(uuid, uuid) TO authenticated;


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
  v_sec text;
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

  IF v_role IN ('student', 'president', 'vice_president') AND (p_section IS NULL OR TRIM(p_section) = '' OR LOWER(TRIM(p_section)) = 'none') THEN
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

  IF p_section IS NOT NULL AND TRIM(p_section) != '' AND LOWER(TRIM(p_section)) != 'none' THEN
    v_sec := UPPER(TRIM(p_section));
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
    section = v_sec,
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
  v_uid uuid := (SELECT auth.uid());
  v_role public.system_role;
  v_sec text;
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

  IF p_section IS NOT NULL AND TRIM(p_section) != '' AND LOWER(TRIM(p_section)) != 'none' THEN
    v_sec := UPPER(TRIM(p_section));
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
    WHERE user_id = p_user_id AND provider = 'email';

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
$function$;

REVOKE ALL ON FUNCTION public.admin_update_account(uuid, text, text, text, text, text, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_account(uuid, text, text, text, text, text, text, uuid, text, text) TO authenticated;


-- ============================================================================
-- 5. Recreate Notices & Compliance Forms RLS Policies with Dynamic Sections & Class Lists
-- ============================================================================

CREATE POLICY "Notices select policy"
  ON public.notices
  FOR SELECT
  TO authenticated
  USING (
    (
      status = 'published'::public.post_status
      AND (
        UPPER(COALESCE(target_section, 'ALL')) = 'ALL'
        OR UPPER(target_section) = UPPER(COALESCE(public.get_my_section(), ''))
      )
      AND public.is_user_in_target_classes(target_class_ids, (SELECT auth.uid()))
    )
    OR public.is_developer()
    OR public.is_faculty()
    OR public.is_general_president()
    OR public.has_non_rep_permission('action.reviews.moderate', (SELECT auth.uid()))
    OR public.is_club_admin(club_id, (SELECT auth.uid()))
    OR (author_id = (SELECT auth.uid()))
  );

CREATE POLICY "Forms readable by target audience"
  ON public.compliance_forms
  FOR SELECT
  TO authenticated
  USING (
    (
      (
        UPPER(COALESCE(target_section, 'ALL')) = 'ALL'
        OR UPPER(target_section) = UPPER(COALESCE(public.get_my_section(), ''))
      )
      AND public.is_user_in_target_classes(target_class_ids, (SELECT auth.uid()))
    )
    OR public.is_developer()
    OR public.is_faculty()
    OR public.has_non_rep_permission('page.forms', (SELECT auth.uid()))
    OR (
      public.is_class_rep((SELECT auth.uid()))
      AND public.is_class_rep_for_section(target_section, (SELECT auth.uid()))
    )
  );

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
      AND public.is_class_rep_for_section(target_section, (SELECT auth.uid()))
    )
  );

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
          AND public.is_class_rep_for_section(target_section, (SELECT auth.uid()))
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
          AND public.is_class_rep_for_section(target_section, (SELECT auth.uid()))
        )
      )
    )
  );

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
          AND public.is_class_rep_for_section(target_section, (SELECT auth.uid()))
        )
      )
    )
  );
