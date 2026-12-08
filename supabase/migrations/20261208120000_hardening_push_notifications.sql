-- Hardening push notifications:
-- 1. Persist per-user notification preferences (all categories enabled by default).
-- 2. Add SECURITY DEFINER RPCs for FCM token registration & cleanup so shared browsers
--    switching accounts can safely reassign UNIQUE(token) rows without RLS failures.

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS notification_preferences jsonb NOT NULL DEFAULT '{
  "notices": true,
  "forms": true,
  "events": true,
  "opportunities": true,
  "teams": true,
  "reports": true,
  "push_enabled": true
}'::jsonb;

CREATE OR REPLACE FUNCTION public.upsert_my_fcm_token(
  p_token text,
  p_device_type text DEFAULT 'web',
  p_user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_clean_token text := btrim(COALESCE(p_token, ''));
  v_device_type text := COALESCE(NULLIF(btrim(p_device_type), ''), 'web');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to register push token' USING ERRCODE = '42501';
  END IF;

  IF v_clean_token = '' OR length(v_clean_token) > 4096 THEN
    RAISE EXCEPTION 'Invalid FCM token' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_fcm_tokens (
    user_id,
    token,
    device_type,
    user_agent,
    last_used_at
  )
  VALUES (
    v_uid,
    v_clean_token,
    left(v_device_type, 32),
    left(p_user_agent, 512),
    now()
  )
  ON CONFLICT (token) DO UPDATE
  SET
    user_id = EXCLUDED.user_id,
    device_type = EXCLUDED.device_type,
    user_agent = EXCLUDED.user_agent,
    last_used_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_my_fcm_token(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_my_fcm_token(text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.remove_my_fcm_token(
  p_token text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_clean_token text := btrim(COALESCE(p_token, ''));
BEGIN
  IF v_uid IS NULL OR v_clean_token = '' THEN
    RETURN;
  END IF;

  DELETE FROM public.user_fcm_tokens
  WHERE token = v_clean_token
    AND user_id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.remove_my_fcm_token(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_my_fcm_token(text) TO authenticated;
