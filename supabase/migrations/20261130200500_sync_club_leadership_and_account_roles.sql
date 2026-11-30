-- Keep clubs.president_id / clubs.vice_president_id, club_memberships.role,
-- profiles.system_role, and auth.users metadata automatically synchronized.

CREATE OR REPLACE FUNCTION public.protect_profile_system_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.system_role IS DISTINCT FROM OLD.system_role THEN
    IF NOT (
      public.is_developer()
      OR current_setting('app.syncing_club_leadership', true) = 'on'
      OR public.caller_has_permission('action.accounts.manage')
    ) THEN
      RAISE EXCEPTION 'Access denied. You cannot modify system_role directly.';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.recompute_user_club_system_role(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_current_role public.system_role;
  v_target_role public.system_role;
  v_prev_sync text := current_setting('app.syncing_club_leadership', true);
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  SELECT system_role INTO v_current_role
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Preserve privileged platform roles (developer & faculty)
  IF v_current_role IN ('developer', 'faculty') THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.clubs WHERE president_id = p_user_id
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = p_user_id AND role = 'president'
  ) THEN
    v_target_role := 'president'::public.system_role;
  ELSIF EXISTS (
    SELECT 1 FROM public.clubs WHERE vice_president_id = p_user_id
    UNION ALL
    SELECT 1 FROM public.club_memberships WHERE user_id = p_user_id AND role = 'vice_president'
  ) THEN
    v_target_role := 'vice_president'::public.system_role;
  ELSE
    v_target_role := 'student'::public.system_role;
  END IF;

  IF v_target_role IS DISTINCT FROM v_current_role THEN
    PERFORM set_config('app.syncing_club_leadership', 'on', true);

    UPDATE public.profiles
    SET system_role = v_target_role
    WHERE id = p_user_id;

    UPDATE auth.users
    SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('system_role', v_target_role::text),
        updated_at = NOW()
    WHERE id = p_user_id;

    PERFORM set_config('app.syncing_club_leadership', COALESCE(v_prev_sync, 'off'), true);
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.recompute_user_club_system_role(uuid) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.trg_sync_clubs_leadership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_affected_ids uuid[] := ARRAY[]::uuid[];
  v_uid uuid;
BEGIN
  IF current_setting('app.syncing_club_leadership', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  PERFORM set_config('app.syncing_club_leadership', 'on', true);

  IF TG_OP = 'DELETE' THEN
    IF OLD.president_id IS NOT NULL THEN
      v_affected_ids := array_append(v_affected_ids, OLD.president_id);
    END IF;
    IF OLD.vice_president_id IS NOT NULL THEN
      v_affected_ids := array_append(v_affected_ids, OLD.vice_president_id);
    END IF;
  ELSE
    -- Demote outgoing president if replaced/cleared
    IF TG_OP = 'UPDATE' AND OLD.president_id IS NOT NULL AND OLD.president_id IS DISTINCT FROM NEW.president_id THEN
      IF OLD.president_id IS DISTINCT FROM NEW.vice_president_id THEN
        UPDATE public.club_memberships
        SET role = 'member'::public.club_role
        WHERE club_id = NEW.id
          AND user_id = OLD.president_id
          AND role = 'president'::public.club_role;
      END IF;
      v_affected_ids := array_append(v_affected_ids, OLD.president_id);
    END IF;

    -- Demote outgoing vice president if replaced/cleared
    IF TG_OP = 'UPDATE' AND OLD.vice_president_id IS NOT NULL AND OLD.vice_president_id IS DISTINCT FROM NEW.vice_president_id THEN
      IF OLD.vice_president_id IS DISTINCT FROM NEW.president_id THEN
        UPDATE public.club_memberships
        SET role = 'member'::public.club_role
        WHERE club_id = NEW.id
          AND user_id = OLD.vice_president_id
          AND role = 'vice_president'::public.club_role;
      END IF;
      v_affected_ids := array_append(v_affected_ids, OLD.vice_president_id);
    END IF;

    -- Demote any stray president rows and promote current NEW.president_id
    FOR v_uid IN
      SELECT user_id FROM public.club_memberships
      WHERE club_id = NEW.id
        AND role = 'president'::public.club_role
        AND user_id IS DISTINCT FROM NEW.president_id
    LOOP
      v_affected_ids := array_append(v_affected_ids, v_uid);
    END LOOP;

    UPDATE public.club_memberships
    SET role = 'member'::public.club_role
    WHERE club_id = NEW.id
      AND role = 'president'::public.club_role
      AND user_id IS DISTINCT FROM NEW.president_id;

    IF NEW.president_id IS NOT NULL THEN
      INSERT INTO public.club_memberships (club_id, user_id, role)
      VALUES (NEW.id, NEW.president_id, 'president'::public.club_role)
      ON CONFLICT (club_id, user_id) DO UPDATE SET role = 'president'::public.club_role;
      v_affected_ids := array_append(v_affected_ids, NEW.president_id);
    END IF;

    -- Demote any stray VP rows and promote current NEW.vice_president_id
    FOR v_uid IN
      SELECT user_id FROM public.club_memberships
      WHERE club_id = NEW.id
        AND role = 'vice_president'::public.club_role
        AND user_id IS DISTINCT FROM NEW.vice_president_id
    LOOP
      v_affected_ids := array_append(v_affected_ids, v_uid);
    END LOOP;

    UPDATE public.club_memberships
    SET role = 'member'::public.club_role
    WHERE club_id = NEW.id
      AND role = 'vice_president'::public.club_role
      AND user_id IS DISTINCT FROM NEW.vice_president_id;

    IF NEW.vice_president_id IS NOT NULL AND NEW.vice_president_id IS DISTINCT FROM NEW.president_id THEN
      INSERT INTO public.club_memberships (club_id, user_id, role)
      VALUES (NEW.id, NEW.vice_president_id, 'vice_president'::public.club_role)
      ON CONFLICT (club_id, user_id) DO UPDATE SET role = 'vice_president'::public.club_role;
      v_affected_ids := array_append(v_affected_ids, NEW.vice_president_id);
    END IF;
  END IF;

  FOR v_uid IN
    SELECT DISTINCT unnest(v_affected_ids)
  LOOP
    PERFORM public.recompute_user_club_system_role(v_uid);
  END LOOP;

  PERFORM set_config('app.syncing_club_leadership', 'off', true);
  RETURN COALESCE(NEW, OLD);
END;
$function$;

DROP TRIGGER IF EXISTS trg_sync_clubs_leadership ON public.clubs;
CREATE TRIGGER trg_sync_clubs_leadership
  AFTER INSERT OR UPDATE OF president_id, vice_president_id OR DELETE ON public.clubs
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_sync_clubs_leadership();

CREATE OR REPLACE FUNCTION public.trg_sync_club_memberships_leadership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_affected_ids uuid[] := ARRAY[]::uuid[];
  v_uid uuid;
BEGIN
  IF current_setting('app.syncing_club_leadership', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  PERFORM set_config('app.syncing_club_leadership', 'on', true);

  IF TG_OP = 'DELETE' THEN
    UPDATE public.clubs
    SET
      president_id = CASE WHEN president_id = OLD.user_id THEN NULL ELSE president_id END,
      vice_president_id = CASE WHEN vice_president_id = OLD.user_id THEN NULL ELSE vice_president_id END
    WHERE id = OLD.club_id
      AND (president_id = OLD.user_id OR vice_president_id = OLD.user_id);

    v_affected_ids := array_append(v_affected_ids, OLD.user_id);
  ELSE
    IF NEW.role = 'president'::public.club_role THEN
      FOR v_uid IN
        SELECT president_id FROM public.clubs WHERE id = NEW.club_id AND president_id IS NOT NULL AND president_id <> NEW.user_id
        UNION
        SELECT user_id FROM public.club_memberships WHERE club_id = NEW.club_id AND role = 'president'::public.club_role AND user_id <> NEW.user_id
      LOOP
        v_affected_ids := array_append(v_affected_ids, v_uid);
      END LOOP;

      UPDATE public.club_memberships
      SET role = 'member'::public.club_role
      WHERE club_id = NEW.club_id
        AND role = 'president'::public.club_role
        AND user_id <> NEW.user_id;

      UPDATE public.clubs
      SET
        president_id = NEW.user_id,
        vice_president_id = CASE WHEN vice_president_id = NEW.user_id THEN NULL ELSE vice_president_id END
      WHERE id = NEW.club_id;

      v_affected_ids := array_append(v_affected_ids, NEW.user_id);

    ELSIF NEW.role = 'vice_president'::public.club_role THEN
      FOR v_uid IN
        SELECT vice_president_id FROM public.clubs WHERE id = NEW.club_id AND vice_president_id IS NOT NULL AND vice_president_id <> NEW.user_id
        UNION
        SELECT user_id FROM public.club_memberships WHERE club_id = NEW.club_id AND role = 'vice_president'::public.club_role AND user_id <> NEW.user_id
      LOOP
        v_affected_ids := array_append(v_affected_ids, v_uid);
      END LOOP;

      UPDATE public.club_memberships
      SET role = 'member'::public.club_role
      WHERE club_id = NEW.club_id
        AND role = 'vice_president'::public.club_role
        AND user_id <> NEW.user_id;

      UPDATE public.clubs
      SET
        vice_president_id = NEW.user_id,
        president_id = CASE WHEN president_id = NEW.user_id THEN NULL ELSE president_id END
      WHERE id = NEW.club_id;

      v_affected_ids := array_append(v_affected_ids, NEW.user_id);

    ELSE
      -- Demoted to member: clear president/VP slot on clubs if they held it
      UPDATE public.clubs
      SET
        president_id = CASE WHEN president_id = NEW.user_id THEN NULL ELSE president_id END,
        vice_president_id = CASE WHEN vice_president_id = NEW.user_id THEN NULL ELSE vice_president_id END
      WHERE id = NEW.club_id
        AND (president_id = NEW.user_id OR vice_president_id = NEW.user_id);

      v_affected_ids := array_append(v_affected_ids, NEW.user_id);
    END IF;

    IF TG_OP = 'UPDATE' AND OLD.user_id IS DISTINCT FROM NEW.user_id THEN
      v_affected_ids := array_append(v_affected_ids, OLD.user_id);
    END IF;
  END IF;

  FOR v_uid IN
    SELECT DISTINCT unnest(v_affected_ids)
  LOOP
    PERFORM public.recompute_user_club_system_role(v_uid);
  END LOOP;

  PERFORM set_config('app.syncing_club_leadership', 'off', true);
  RETURN COALESCE(NEW, OLD);
END;
$function$;

DROP TRIGGER IF EXISTS trg_sync_club_memberships_leadership ON public.club_memberships;
CREATE TRIGGER trg_sync_club_memberships_leadership
  AFTER INSERT OR UPDATE OR DELETE ON public.club_memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_sync_club_memberships_leadership();

-- Update admin_get_accounts to avoid duplicate rows & resolve club assignment cleanly from clubs + club_memberships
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
    t.id,
    t.full_name,
    t.email,
    t.roll_no,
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

-- Ensure Account Management edits also sync clubs & club_memberships when switching to/from president/VP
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

  IF p_section IS NOT NULL AND TRIM(p_section) != '' AND p_section != 'none' THEN
    BEGIN
      v_sec := p_section::public.user_section;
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

  -- Synchronize club leadership & demote replaced officeholders cleanly
  IF v_role IN ('president', 'vice_president') AND p_club_id IS NOT NULL THEN
    -- Clear previous club leadership for this user if switching to a different club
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

    -- Identify and demote anyone currently holding the target slot in p_club_id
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
    -- Demote any club officer roles back to regular member when lowered/reassigned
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
      'roll_no', p_roll_no,
      'section', v_sec,
      'email_changed', (v_clean_email IS NOT NULL AND v_clean_email != v_old_email),
      'password_changed', (p_new_password IS NOT NULL AND LENGTH(TRIM(p_new_password)) >= 6)
    )
  );

  RETURN true;
END;
$function$;

-- Backfill existing clubs -> club_memberships -> profiles.system_role parity
DO $$
DECLARE
  v_uid uuid;
BEGIN
  FOR v_uid IN
    SELECT id FROM public.profiles
    WHERE system_role IN ('student'::public.system_role, 'president'::public.system_role, 'vice_president'::public.system_role)
  LOOP
    PERFORM public.recompute_user_club_system_role(v_uid);
  END LOOP;
END $$;
