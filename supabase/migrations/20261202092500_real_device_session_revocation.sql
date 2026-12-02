-- Link public.user_devices rows to real auth.sessions IDs and track revocation tombstones
-- so revoking a device immediately terminates its Supabase Auth session and logs it out.

ALTER TABLE public.user_devices
  ADD COLUMN IF NOT EXISTS auth_session_id UUID,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS user_devices_user_active_idx
  ON public.user_devices (user_id, last_active_at DESC)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS user_devices_auth_session_idx
  ON public.user_devices (auth_session_id)
  WHERE auth_session_id IS NOT NULL;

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
  IF v_uid IS NULL OR p_device_id IS NULL THEN
    RETURN jsonb_build_object('revoked', false, 'device', NULL);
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

    -- If this JWT's session no longer exists in auth.sessions, force sign-out.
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

  -- Legacy or already-marked-revoked device check:
  -- If this device was revoked AFTER the current auth session started (or matches its auth_session_id),
  -- terminate the auth session and reject re-registration until the user signs in again.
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

  -- Clean up any stale unrevoked device rows whose auth.sessions have expired or been logged out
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

REVOKE ALL ON FUNCTION public.register_current_device(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_current_device(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_user_device(p_device_id UUID)
  RETURNS BOOLEAN
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.user_devices%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR p_device_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT * INTO v_row
  FROM public.user_devices
  WHERE id = p_device_id;

  IF v_row.id IS NULL THEN
    RETURN false;
  END IF;

  IF v_row.user_id <> v_uid AND NOT public.is_developer() THEN
    RAISE EXCEPTION 'Access denied. Cannot revoke another user''s device.';
  END IF;

  UPDATE public.user_devices
  SET
    revoked_at = NOW(),
    is_current = false
  WHERE id = p_device_id;

  IF v_row.auth_session_id IS NOT NULL THEN
    DELETE FROM auth.sessions
    WHERE id = v_row.auth_session_id
      AND user_id = v_row.user_id;
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.revoke_user_device(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_user_device(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_other_device_sessions(p_current_device_id UUID)
  RETURNS BOOLEAN
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_session_id_raw TEXT := NULLIF(TRIM(COALESCE(auth.jwt()->>'session_id', '')), '');
  v_current_session_id UUID;
BEGIN
  IF v_uid IS NULL OR p_current_device_id IS NULL THEN
    RETURN false;
  END IF;

  IF v_session_id_raw IS NOT NULL THEN
    BEGIN
      v_current_session_id := v_session_id_raw::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_current_session_id := NULL;
    END;
  END IF;

  UPDATE public.user_devices
  SET
    revoked_at = NOW(),
    is_current = false
  WHERE user_id = v_uid
    AND id <> p_current_device_id
    AND revoked_at IS NULL;

  IF v_current_session_id IS NOT NULL THEN
    DELETE FROM auth.sessions
    WHERE user_id = v_uid
      AND id <> v_current_session_id;
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.revoke_other_device_sessions(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_other_device_sessions(UUID) TO authenticated;
