-- Require NIAT ID (p_roll_no) for ALL account creations and provide batch create/update RPCs.

CREATE OR REPLACE FUNCTION public.admin_create_account(
  p_email text,
  p_password text,
  p_full_name text,
  p_roll_no text,
  p_section text,
  p_system_role text,
  p_club_id uuid DEFAULT NULL::uuid,
  p_avatar_url text DEFAULT NULL::text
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
  v_is_dev boolean := public.is_developer();
  v_caller_priority integer := public.get_caller_min_priority();
  v_target_priority integer;
  v_actor_role public.system_role;
BEGIN
  IF NOT (v_is_dev OR public.caller_has_permission('action.accounts.manage')) THEN
    RAISE EXCEPTION 'Access denied. Manage Accounts permission required.';
  END IF;

  v_clean_email := LOWER(TRIM(COALESCE(p_email, '')));
  v_clean_name := TRIM(COALESCE(p_full_name, ''));
  v_clean_roll := TRIM(COALESCE(p_roll_no, ''));

  IF v_clean_name = '' OR LENGTH(v_clean_name) < 2 THEN
    RAISE EXCEPTION 'Full name must be at least 2 characters long.';
  END IF;

  IF v_clean_email = '' OR v_clean_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Please provide a valid institutional email address.';
  END IF;

  IF p_password IS NULL OR LENGTH(p_password) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters long.';
  END IF;

  IF v_clean_roll = '' THEN
    RAISE EXCEPTION 'NIAT ID (Roll Number) is mandatory for account creation.';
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

  IF EXISTS (SELECT 1 FROM public.profiles WHERE LOWER(TRIM(roll_no)) = LOWER(v_clean_roll)) THEN
    RAISE EXCEPTION 'NIAT ID % is already assigned to another account.', v_clean_roll;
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
      'section', v_sec,
      'club_id', p_club_id,
      'avatar_url', NULLIF(TRIM(p_avatar_url), '')
    )
  );

  RETURN v_new_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_create_accounts_batch(
  p_accounts jsonb
)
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

      v_created_id := public.admin_create_account(
        v_item->>'email',
        v_item->>'password',
        v_item->>'full_name',
        v_item->>'roll_no',
        COALESCE(NULLIF(TRIM(v_item->>'section'), ''), 'none'),
        COALESCE(NULLIF(TRIM(v_item->>'system_role'), ''), 'student'),
        v_club_id,
        NULLIF(TRIM(COALESCE(v_item->>'avatar_url', '')), '')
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

CREATE OR REPLACE FUNCTION public.admin_update_accounts_batch(
  p_updates jsonb
)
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

      v_updated := public.admin_update_account(
        v_user_id,
        v_item->>'full_name',
        NULLIF(TRIM(COALESCE(v_item->>'roll_no', '')), ''),
        COALESCE(NULLIF(TRIM(v_item->>'section'), ''), 'none'),
        v_item->>'system_role',
        NULLIF(COALESCE(v_item->>'new_password', ''), ''),
        NULLIF(TRIM(COALESCE(v_item->>'new_email', '')), ''),
        v_club_id,
        NULLIF(TRIM(COALESCE(v_item->>'avatar_url', '')), '')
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

REVOKE ALL ON FUNCTION public.admin_create_accounts_batch(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_accounts_batch(jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_accounts_batch(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_accounts_batch(jsonb) TO authenticated;
