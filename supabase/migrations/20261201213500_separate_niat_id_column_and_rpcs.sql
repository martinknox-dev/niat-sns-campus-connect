-- Separate NIAT ID (e.g. N26T03A0040) from University/College Roll/Register Number (roll_no)
-- and enforce both NIAT ID and Roll / Register Number as mandatory on account creation.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS niat_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_niat_id_key
  ON public.profiles USING btree (LOWER(TRIM(niat_id)))
  WHERE niat_id IS NOT NULL AND TRIM(niat_id) <> '';

-- Sync handle_new_user() trigger so niat_id from user metadata is persisted on profile creation.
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

  BEGIN
    v_system_role := (NEW.raw_user_meta_data->>'system_role')::public.system_role;
  EXCEPTION WHEN OTHERS THEN
    v_system_role := 'student'::public.system_role;
  END;

  -- If student and roll_no is missing, assign fallback TEMP roll_no
  IF v_system_role = 'student' AND v_roll_no IS NULL THEN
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
    system_role = EXCLUDED.system_role,
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url);

  RETURN NEW;
END;
$function$;

-- Allow Roll Number / NIAT ID password sign-in via either identifier.
CREATE OR REPLACE FUNCTION public.authenticate_roll_no(p_roll_no text, p_password text)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_user auth.users;
BEGIN
  SELECT u.* INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE LOWER(TRIM(p.roll_no)) = LOWER(TRIM(p_roll_no))
     OR LOWER(TRIM(p.niat_id)) = LOWER(TRIM(p_roll_no))
  LIMIT 1;

  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Invalid login credentials');
  END IF;

  IF v_user.encrypted_password = extensions.crypt(p_password, v_user.encrypted_password) THEN
    RETURN jsonb_build_object('success', true, 'email', v_user.email);
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Invalid login credentials');
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.authenticate_roll_no(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.authenticate_roll_no(text, text) TO anon, authenticated;

-- Update admin_get_accounts() to return niat_id alongside roll_no.
DROP FUNCTION IF EXISTS public.admin_get_accounts();

CREATE OR REPLACE FUNCTION public.admin_get_accounts()
  RETURNS TABLE(
    id uuid,
    full_name text,
    email text,
    roll_no text,
    niat_id text,
    section public.user_section,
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
    t.system_role,
    t.avatar_url,
    t.created_at,
    t.club_id,
    t.club_name
  FROM (
    SELECT DISTINCT ON (p.id)
      p.id,
      p.full_name,
      u.email::TEXT AS email,
      p.roll_no,
      p.niat_id,
      p.section,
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

-- Drop old 8-arg signature so PostgREST resolves single unambiguous RPC.
DROP FUNCTION IF EXISTS public.admin_create_account(text, text, text, text, text, text, uuid, text);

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
BEGIN
  IF NOT (v_is_dev OR public.caller_has_permission('action.accounts.manage')) THEN
    RAISE EXCEPTION 'Access denied. Manage Accounts permission required.';
  END IF;

  v_clean_email := LOWER(TRIM(COALESCE(p_email, '')));
  v_clean_name := TRIM(COALESCE(p_full_name, ''));
  v_clean_roll := TRIM(COALESCE(p_roll_no, ''));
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

  IF v_clean_roll = '' THEN
    RAISE EXCEPTION 'Roll / Register Number is mandatory for account creation.';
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

  IF EXISTS (SELECT 1 FROM public.profiles WHERE LOWER(TRIM(roll_no)) = LOWER(v_clean_roll)) THEN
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

REVOKE ALL ON FUNCTION public.admin_create_account(text, text, text, text, text, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_account(text, text, text, text, text, text, uuid, text, text) TO authenticated;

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
        NULLIF(TRIM(COALESCE(v_item->>'avatar_url', '')), ''),
        v_item->>'niat_id'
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

-- Drop old 9-arg signature so PostgREST resolves single unambiguous RPC.
DROP FUNCTION IF EXISTS public.admin_update_account(uuid, text, text, text, text, text, text, uuid, text);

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
    IF v_target_current_role = 'developer' OR v_role = 'developer' THEN
      RAISE EXCEPTION 'Access denied. Developer accounts cannot be modified or assigned.';
    END IF;

    SELECT COALESCE(rp.priority, CASE v_target_current_role
      WHEN 'faculty' THEN 2 WHEN 'president' THEN 3 WHEN 'vice_president' THEN 4 WHEN 'student' THEN 6 ELSE 999 END)
    INTO v_current_priority FROM public.role_permissions rp WHERE rp.role_key = v_target_current_role;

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
    IF v_clean_niat IS NOT NULL AND EXISTS (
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

  PERFORM set_config('app.syncing_club_leadership', 'off', true);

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

REVOKE ALL ON FUNCTION public.admin_update_account(uuid, text, text, text, text, text, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_account(uuid, text, text, text, text, text, text, uuid, text, text) TO authenticated;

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
        NULLIF(TRIM(COALESCE(v_item->>'avatar_url', '')), ''),
        CASE
          WHEN v_item ? 'niat_id' THEN COALESCE(v_item->>'niat_id', '')
          ELSE NULL
        END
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
