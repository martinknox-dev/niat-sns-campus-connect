-- Add Account Management permissions ('page.accounts' and 'action.accounts.manage') to Access Control
-- and update Account Management RPCs to authorize via role/club permissions with strict tier protection.

-- 1. Seed 'page.accounts' and 'action.accounts.manage' in existing role_permissions rows
UPDATE public.role_permissions
SET permissions = COALESCE(permissions, '{}'::jsonb) || jsonb_build_object(
  'page.accounts', (role_key = 'developer'),
  'action.accounts.manage', (role_key = 'developer')
)
WHERE NOT (
  COALESCE(permissions, '{}'::jsonb) ? 'page.accounts'
  AND COALESCE(permissions, '{}'::jsonb) ? 'action.accounts.manage'
);

-- 2. Helper: Compute caller's minimum priority number (1 = Developer [highest], 6 = Student)
CREATE OR REPLACE FUNCTION public.get_caller_min_priority()
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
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

  -- Priority from system_role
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

  -- Priority from club leadership (president / vice_president)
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

  -- Priority from Class Representative status
  IF EXISTS (SELECT 1 FROM public.class_representatives WHERE student_id = v_uid) THEN
    SELECT COALESCE(rp.priority, 5) INTO v_role_priority
    FROM public.role_permissions rp WHERE rp.role_key = 'class_rep';
    v_min_priority := LEAST(v_min_priority, COALESCE(v_role_priority, 5));
  END IF;

  -- Priority from assigned custom roles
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

REVOKE ALL ON FUNCTION public.get_caller_min_priority() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_caller_min_priority() TO authenticated;

-- 3. Helper: Evaluate whether authenticated caller has a dynamic Access Control permission
CREATE OR REPLACE FUNCTION public.caller_has_permission(p_perm text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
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

  -- Direct non-club roles (faculty, class_rep, custom roles)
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

  -- Presided clubs (per-club president overrides -> legacy president overrides -> default president)
  IF EXISTS (
    SELECT 1 FROM public.clubs c
    LEFT JOIN public.club_role_permissions crp ON crp.club_id = c.id AND crp.club_role = 'president'
    LEFT JOIN public.club_president_permissions cpp ON cpp.club_id = c.id
    CROSS JOIN (SELECT permissions FROM public.role_permissions WHERE role_key = 'president') rp_pres
    WHERE (
      c.president_id = v_uid
      OR EXISTS (
        SELECT 1 FROM public.club_memberships cm
        WHERE cm.club_id = c.id AND cm.user_id = v_uid AND cm.role = 'president'
      )
    )
    AND COALESCE((COALESCE(crp.permissions, cpp.permissions, rp_pres.permissions)->>p_perm)::boolean, false)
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

  -- Vice President clubs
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

  -- Club members / generic students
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

REVOKE ALL ON FUNCTION public.caller_has_permission(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.caller_has_permission(text) TO authenticated;

-- 4. Update Account Management RPCs to respect Access Control + Priority Ceilings
CREATE OR REPLACE FUNCTION public.admin_get_accounts()
RETURNS TABLE(id uuid, full_name text, email text, roll_no text, section user_section, system_role system_role, avatar_url text, created_at timestamp with time zone, club_id uuid, club_name text)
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
    p.id,
    p.full_name,
    u.email::TEXT,
    p.roll_no,
    p.section,
    p.system_role,
    p.avatar_url,
    p.created_at,
    cm.club_id,
    c.name AS club_name
  FROM public.profiles p
  LEFT JOIN auth.users u ON p.id = u.id
  LEFT JOIN public.club_memberships cm ON p.id = cm.user_id AND cm.role IN ('president', 'vice_president')
  LEFT JOIN public.clubs c ON cm.club_id = c.id
  ORDER BY p.created_at DESC;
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
  v_is_dev boolean := public.is_developer();
  v_caller_priority integer := public.get_caller_min_priority();
  v_target_priority integer;
  v_actor_role text;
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

  IF v_role IN ('student', 'president', 'vice_president') AND (p_roll_no IS NULL OR TRIM(p_roll_no) = '') THEN
    RAISE EXCEPTION 'Roll number is required for student and club leader accounts.';
  END IF;

  IF v_role IN ('student', 'president', 'vice_president') AND (p_section IS NULL OR TRIM(p_section) = '' OR p_section = 'none') THEN
    RAISE EXCEPTION 'Section is required for student and club leader accounts.';
  END IF;

  IF v_role = 'president' AND p_club_id IS NULL THEN
    RAISE EXCEPTION 'Assigning a club is mandatory for a President.';
  END IF;

  IF p_section IS NOT NULL AND TRIM(p_section) != '' AND p_section != 'none' THEN
    BEGIN
      v_sec := p_section::public.user_section;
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
    LOWER(TRIM(p_email)), extensions.crypt(p_password, extensions.gen_salt('bf')), NOW(),
    '', '', '', '', '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object(
      'full_name', p_full_name,
      'roll_no', p_roll_no,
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
    jsonb_build_object('sub', v_new_id::text, 'email', LOWER(TRIM(p_email))),
    'email',
    v_new_id::text,
    NOW(), NOW(), NOW()
  );

  UPDATE public.profiles
  SET avatar_url = NULLIF(TRIM(p_avatar_url), '')
  WHERE id = v_new_id;

  IF v_role IN ('president', 'vice_president') AND p_club_id IS NOT NULL THEN
    INSERT INTO public.club_memberships (club_id, user_id, role)
    VALUES (p_club_id, v_new_id, v_role::text::public.club_role)
    ON CONFLICT (club_id, user_id) DO UPDATE SET role = EXCLUDED.role;

    IF v_role = 'president' THEN
      UPDATE public.clubs SET president_id = v_new_id WHERE id = p_club_id;
    ELSIF v_role = 'vice_president' THEN
      UPDATE public.clubs SET vice_president_id = v_new_id WHERE id = p_club_id;
    END IF;
  END IF;

  SELECT system_role::text INTO v_actor_role FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.system_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action_type, category, description, metadata
  ) VALUES (
    auth.uid(),
    COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()), 'Admin'),
    (SELECT email FROM auth.users WHERE id = auth.uid()),
    COALESCE(v_actor_role, 'student'),
    'account.create',
    'account',
    'Created ' || v_role || ' account for ' || p_full_name || ' (' || LOWER(TRIM(p_email)) || ')',
    jsonb_build_object(
      'target_user_id', v_new_id,
      'target_email', LOWER(TRIM(p_email)),
      'role', v_role,
      'roll_no', p_roll_no,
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
  p_avatar_url text DEFAULT NULL::text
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
  v_is_dev boolean := public.is_developer();
  v_caller_priority integer := public.get_caller_min_priority();
  v_target_current_role text;
  v_current_priority integer;
  v_new_priority integer;
  v_actor_role text;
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

  IF p_section IS NOT NULL AND TRIM(p_section) != '' AND p_section != 'none' THEN
    BEGIN
      v_sec := p_section::public.user_section;
    EXCEPTION WHEN OTHERS THEN
      v_sec := NULL;
    END;
  ELSE
    v_sec := NULL;
  END IF;

  UPDATE public.profiles
  SET
    full_name = p_full_name,
    roll_no = p_roll_no,
    section = v_sec,
    system_role = v_role,
    avatar_url = CASE
      WHEN p_avatar_url IS NOT NULL THEN NULLIF(TRIM(p_avatar_url), '')
      ELSE avatar_url
    END
  WHERE id = p_user_id;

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
      'roll_no', p_roll_no,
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
    INSERT INTO public.club_memberships (club_id, user_id, role)
    VALUES (p_club_id, p_user_id, v_role::text::public.club_role)
    ON CONFLICT (club_id, user_id) DO UPDATE SET role = EXCLUDED.role;

    IF v_role = 'president' THEN
      UPDATE public.clubs SET president_id = p_user_id WHERE id = p_club_id;
    ELSIF v_role = 'vice_president' THEN
      UPDATE public.clubs SET vice_president_id = p_user_id WHERE id = p_club_id;
    END IF;
  END IF;

  SELECT system_role::text INTO v_actor_role FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.system_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action_type, category, description, metadata
  ) VALUES (
    auth.uid(),
    COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()), 'Admin'),
    (SELECT email FROM auth.users WHERE id = auth.uid()),
    COALESCE(v_actor_role, 'student'),
    'account.update',
    'account',
    'Updated account details for ' || p_full_name,
    jsonb_build_object(
      'target_user_id', p_user_id,
      'role', v_role,
      'roll_no', p_roll_no,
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
  v_actor_role text;
BEGIN
  IF NOT (v_is_dev OR public.caller_has_permission('action.accounts.manage')) THEN
    RAISE EXCEPTION 'Access denied. Manage Accounts permission required.';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot delete your own active account.';
  END IF;

  SELECT full_name, system_role::text INTO v_name, v_target_role FROM public.profiles WHERE id = p_user_id;
  IF NOT v_is_dev THEN
    IF v_target_role = 'developer' THEN
      RAISE EXCEPTION 'Access denied. Developer accounts cannot be deleted.';
    END IF;
    SELECT COALESCE(rp.priority, CASE v_target_role
      WHEN 'faculty' THEN 2 WHEN 'president' THEN 3 WHEN 'vice_president' THEN 4 WHEN 'student' THEN 6 ELSE 999 END)
    INTO v_target_priority FROM public.role_permissions rp WHERE rp.role_key = v_target_role;

    IF COALESCE(v_target_priority, 999) <= v_caller_priority THEN
      RAISE EXCEPTION 'Access denied. You can only delete accounts strictly below your own tier.';
    END IF;
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = p_user_id;

  DELETE FROM auth.users WHERE id = p_user_id;

  SELECT system_role::text INTO v_actor_role FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.system_audit_logs (
    actor_id, actor_name, actor_email, actor_role, action_type, category, description, metadata
  ) VALUES (
    auth.uid(),
    COALESCE((SELECT full_name FROM public.profiles WHERE id = auth.uid()), 'Admin'),
    (SELECT email FROM auth.users WHERE id = auth.uid()),
    COALESCE(v_actor_role, 'student'),
    'account.delete',
    'account',
    'Deleted account for ' || COALESCE(v_name, 'Unknown') || ' (' || COALESCE(v_email, 'No Email') || ')',
    jsonb_build_object('deleted_user_id', p_user_id, 'deleted_email', v_email)
  );

  RETURN true;
END;
$function$;
