-- Sync public.classes <-> public.profiles.class_id & section:
-- 1. Backfill existing student/leader profiles whose class_id is NULL using active classes.
-- 2. Keep profiles.section synced when a class section is updated.
-- 3. Update admin_create_account, admin_update_account, and batch account RPCs to accept
--    and persist p_class_id + resolved section cleanly.

-- 1. Backfill existing profiles missing class_id (students & club leaders)
UPDATE public.profiles p
SET class_id = matched.id
FROM (
  SELECT DISTINCT ON (UPPER(TRIM(c.section)))
    c.id,
    UPPER(TRIM(c.section)) AS norm_sec
  FROM public.classes c
  WHERE c.status = 'active'
  ORDER BY UPPER(TRIM(c.section)), c.current_year DESC, c.batch_label DESC, c.created_at DESC
) matched
WHERE p.class_id IS NULL
  AND p.system_role IN ('student', 'president', 'vice_president')
  AND NULLIF(UPPER(TRIM(COALESCE(p.section, ''))), '') = matched.norm_sec;

-- 2. Trigger: keep profiles.section synced whenever a class section changes
CREATE OR REPLACE FUNCTION public.sync_profiles_section_on_class_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.section IS DISTINCT FROM OLD.section THEN
    UPDATE public.profiles
    SET section = NULLIF(UPPER(TRIM(COALESCE(NEW.section, ''))), '')
    WHERE class_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profiles_section_on_class_update ON public.classes;
CREATE TRIGGER trg_sync_profiles_section_on_class_update
AFTER UPDATE OF section ON public.classes
FOR EACH ROW
EXECUTE FUNCTION public.sync_profiles_section_on_class_update();

-- 3. Recreate admin_create_account with p_class_id support
DROP FUNCTION IF EXISTS public.admin_create_account(text, text, text, text, text, text, uuid, text, text);

CREATE OR REPLACE FUNCTION public.admin_create_account(
  p_email text,
  p_password text,
  p_full_name text,
  p_roll_no text,
  p_section text,
  p_system_role text,
  p_club_id uuid DEFAULT NULL::uuid,
  p_avatar_url text DEFAULT NULL::text,
  p_niat_id text DEFAULT NULL::text,
  p_class_id uuid DEFAULT NULL::uuid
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
  v_class_id uuid;
  v_class_sec text;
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

  -- Resolve class_id & section cleanly
  IF p_class_id IS NOT NULL THEN
    SELECT id, section INTO v_class_id, v_class_sec
    FROM public.classes
    WHERE id = p_class_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected class does not exist.';
    END IF;

    v_sec := NULLIF(UPPER(TRIM(COALESCE(v_class_sec, ''))), '');
  ELSE
    IF p_section IS NOT NULL AND TRIM(p_section) != '' AND LOWER(TRIM(p_section)) != 'none' THEN
      v_sec := UPPER(TRIM(p_section));
      SELECT id INTO v_class_id
      FROM public.classes
      WHERE UPPER(TRIM(section)) = v_sec
      ORDER BY (status = 'active') DESC, current_year DESC, batch_label DESC, created_at DESC
      LIMIT 1;
    ELSE
      v_sec := NULL;
      v_class_id := NULL;
    END IF;
  END IF;

  IF v_role IN ('student', 'president', 'vice_president') AND v_sec IS NULL THEN
    RAISE EXCEPTION 'Class / section is required for student and club leader accounts.';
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
      'class_id', v_class_id,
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
    class_id = v_class_id,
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
    ELSE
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
      'class_id', v_class_id,
      'club_id', p_club_id,
      'avatar_url', NULLIF(TRIM(p_avatar_url), '')
    )
  );

  RETURN v_new_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_create_account(text, text, text, text, text, text, uuid, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_account(text, text, text, text, text, text, uuid, text, text, uuid) TO authenticated;

-- 4. Recreate admin_update_account with p_class_id support
DROP FUNCTION IF EXISTS public.admin_update_account(uuid, text, text, text, text, text, text, uuid, text, text);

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
  p_niat_id text DEFAULT NULL::text,
  p_class_id uuid DEFAULT NULL::uuid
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
  v_class_id uuid;
  v_existing_class_id uuid;
  v_existing_sec text;
  v_class_sec text;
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

  SELECT class_id, section, system_role::text
  INTO v_existing_class_id, v_existing_sec, v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target account not found.';
  END IF;

  BEGIN
    v_role := p_system_role::public.system_role;
  EXCEPTION WHEN OTHERS THEN
    v_role := 'student'::public.system_role;
  END;

  IF NOT v_is_dev THEN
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

  IF v_role = 'president' AND p_club_id IS NULL THEN
    RAISE EXCEPTION 'Assigning a club is mandatory for a President.';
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

  -- Resolve class_id & section cleanly
  IF p_class_id IS NOT NULL THEN
    SELECT id, section INTO v_class_id, v_class_sec
    FROM public.classes
    WHERE id = p_class_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected class does not exist.';
    END IF;

    v_sec := NULLIF(UPPER(TRIM(COALESCE(v_class_sec, ''))), '');
  ELSIF p_section IS NOT NULL AND TRIM(p_section) != '' AND LOWER(TRIM(p_section)) != 'none' THEN
    v_sec := UPPER(TRIM(p_section));
    IF v_existing_class_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.classes WHERE id = v_existing_class_id AND UPPER(TRIM(section)) = v_sec
    ) THEN
      v_class_id := v_existing_class_id;
    ELSE
      SELECT id INTO v_class_id
      FROM public.classes
      WHERE UPPER(TRIM(section)) = v_sec
      ORDER BY (status = 'active') DESC, current_year DESC, batch_label DESC, created_at DESC
      LIMIT 1;
    END IF;
  ELSE
    v_sec := NULL;
    v_class_id := NULL;
  END IF;

  -- Clean up stale Class Rep assignments if the student moved out of their old class
  IF v_existing_class_id IS DISTINCT FROM v_class_id THEN
    DELETE FROM public.class_representatives
    WHERE student_id = p_user_id
      AND (v_class_id IS NULL OR class_id <> v_class_id);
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
    class_id = v_class_id,
    system_role = v_role,
    avatar_url = CASE
      WHEN p_avatar_url IS NOT NULL THEN NULLIF(TRIM(p_avatar_url), '')
      ELSE avatar_url
    END
  WHERE id = p_user_id
  RETURNING niat_id INTO v_final_niat;

  SELECT email INTO v_old_email FROM auth.users WHERE id = p_user_id;
  IF v_clean_email IS NOT NULL AND v_clean_email IS DISTINCT FROM LOWER(v_old_email) THEN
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
      identity_data = COALESCE(identity_data, '{}'::jsonb) || jsonb_build_object('email', v_clean_email),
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
      'class_id', v_class_id,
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
    DELETE FROM public.club_memberships
    WHERE user_id = p_user_id
      AND club_id <> p_club_id;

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
  ELSE
    UPDATE public.clubs
    SET
      president_id = CASE WHEN president_id = p_user_id THEN NULL ELSE president_id END,
      vice_president_id = CASE WHEN vice_president_id = p_user_id THEN NULL ELSE vice_president_id END
    WHERE president_id = p_user_id OR vice_president_id = p_user_id;

    IF p_club_id IS NOT NULL THEN
      DELETE FROM public.club_memberships
      WHERE user_id = p_user_id AND club_id <> p_club_id;

      INSERT INTO public.club_memberships (club_id, user_id, role)
      VALUES (p_club_id, p_user_id, 'member'::public.club_role)
      ON CONFLICT (club_id, user_id) DO UPDATE SET role = 'member'::public.club_role;
    ELSE
      DELETE FROM public.club_memberships
      WHERE user_id = p_user_id;
    END IF;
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
      'updated_role', v_role,
      'updated_roll_no', v_clean_roll,
      'updated_niat_id', v_final_niat,
      'updated_section', v_sec,
      'updated_class_id', v_class_id,
      'updated_club_id', p_club_id,
      'email_changed', (v_clean_email IS NOT NULL AND v_clean_email IS DISTINCT FROM LOWER(v_old_email)),
      'password_reset', (p_new_password IS NOT NULL AND LENGTH(TRIM(p_new_password)) >= 6),
      'avatar_updated', (p_avatar_url IS NOT NULL)
    )
  );

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_update_account(uuid, text, text, text, text, text, text, uuid, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_account(uuid, text, text, text, text, text, text, uuid, text, text, uuid) TO authenticated;

-- 5. Update batch create & update RPCs to forward class_id
CREATE OR REPLACE FUNCTION public.admin_create_accounts_batch(p_accounts jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
  v_results jsonb := '[]'::jsonb;
  v_item jsonb;
  v_idx integer := 0;
  v_club_id uuid;
  v_class_id uuid;
  v_created_id uuid;
  v_is_dev boolean := public.is_developer();
BEGIN
  IF NOT (v_is_dev OR public.caller_has_permission('action.accounts.manage')) THEN
    RAISE EXCEPTION 'Access denied. Manage Accounts permission required.';
  END IF;

  IF p_accounts IS NULL OR jsonb_typeof(p_accounts) <> 'array' THEN
    RAISE EXCEPTION 'p_accounts must be a JSON array.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_accounts)
  LOOP
    BEGIN
      v_club_id := NULLIF(TRIM(COALESCE(v_item->>'club_id', '')), '')::uuid;
      v_class_id := NULLIF(TRIM(COALESCE(v_item->>'class_id', '')), '')::uuid;

      v_created_id := public.admin_create_account(
        v_item->>'email',
        v_item->>'password',
        v_item->>'full_name',
        v_item->>'roll_no',
        COALESCE(NULLIF(TRIM(v_item->>'section'), ''), 'none'),
        COALESCE(NULLIF(TRIM(v_item->>'system_role'), ''), 'student'),
        v_club_id,
        NULLIF(TRIM(COALESCE(v_item->>'avatar_url', '')), ''),
        v_item->>'niat_id',
        v_class_id
      );

      v_results := v_results || jsonb_build_object(
        'index', v_idx,
        'email', LOWER(TRIM(COALESCE(v_item->>'email', ''))),
        'full_name', TRIM(COALESCE(v_item->>'full_name', '')),
        'success', true,
        'user_id', v_created_id,
        'error', NULL
      );
    EXCEPTION WHEN OTHERS THEN
      v_results := v_results || jsonb_build_object(
        'index', v_idx,
        'email', LOWER(TRIM(COALESCE(v_item->>'email', ''))),
        'full_name', TRIM(COALESCE(v_item->>'full_name', '')),
        'success', false,
        'user_id', NULL,
        'error', SQLERRM
      );
    END;

    v_idx := v_idx + 1;
  END LOOP;

  RETURN v_results;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_create_accounts_batch(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_accounts_batch(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_accounts_batch(p_updates jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth', 'extensions'
AS $function$
DECLARE
  v_results jsonb := '[]'::jsonb;
  v_item jsonb;
  v_idx integer := 0;
  v_user_id uuid;
  v_club_id uuid;
  v_class_id uuid;
  v_updated boolean;
  v_is_dev boolean := public.is_developer();
BEGIN
  IF NOT (v_is_dev OR public.caller_has_permission('action.accounts.manage')) THEN
    RAISE EXCEPTION 'Access denied. Manage Accounts permission required.';
  END IF;

  IF p_updates IS NULL OR jsonb_typeof(p_updates) <> 'array' THEN
    RAISE EXCEPTION 'p_updates must be a JSON array.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_updates)
  LOOP
    BEGIN
      v_user_id := NULLIF(TRIM(COALESCE(v_item->>'user_id', '')), '')::uuid;
      v_club_id := NULLIF(TRIM(COALESCE(v_item->>'club_id', '')), '')::uuid;
      v_class_id := NULLIF(TRIM(COALESCE(v_item->>'class_id', '')), '')::uuid;

      v_updated := public.admin_update_account(
        v_user_id,
        v_item->>'full_name',
        NULLIF(TRIM(COALESCE(v_item->>'roll_no', '')), ''),
        COALESCE(NULLIF(TRIM(v_item->>'section'), ''), 'none'),
        v_item->>'system_role',
        NULLIF(COALESCE(v_item->>'new_password', ''), ''),
        NULLIF(TRIM(COALESCE(v_item->>'new_email', '')), ''),
        v_club_id,
        NULLIF(TRIM(COALESCE(v_item->>'avatar_url', '')), ''),
        CASE
          WHEN v_item ? 'niat_id' THEN COALESCE(v_item->>'niat_id', '')
          ELSE NULL
        END,
        v_class_id
      );

      v_results := v_results || jsonb_build_object(
        'index', v_idx,
        'user_id', v_user_id,
        'full_name', TRIM(COALESCE(v_item->>'full_name', '')),
        'success', COALESCE(v_updated, false),
        'error', NULL
      );
    EXCEPTION WHEN OTHERS THEN
      v_results := v_results || jsonb_build_object(
        'index', v_idx,
        'user_id', COALESCE(v_item->>'user_id', ''),
        'full_name', TRIM(COALESCE(v_item->>'full_name', '')),
        'success', false,
        'error', SQLERRM
      );
    END;

    v_idx := v_idx + 1;
  END LOOP;

  RETURN v_results;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_update_accounts_batch(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_accounts_batch(jsonb) TO authenticated;
