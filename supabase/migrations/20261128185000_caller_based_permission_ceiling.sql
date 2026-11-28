-- Migration: Enforce caller-based permission ceiling (person changing/creating access is the maximum ceiling, not intermediate tiers)
-- Timestamp: 20261128185000

CREATE OR REPLACE FUNCTION public.clamp_permissions_for_tier(
  p_raw_permissions JSONB,
  p_caller_permissions JSONB,
  p_target_priority INTEGER,
  p_is_caller_developer BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clamped JSONB := '{}'::jsonb;
  v_key TEXT;
  v_val BOOLEAN;
BEGIN
  FOR v_key, v_val IN
    SELECT key, (value::text = 'true')
    FROM jsonb_each(COALESCE(p_raw_permissions, '{}'::jsonb))
  LOOP
    -- Non-developers cannot grant permissions they do not possess themselves.
    -- Developers (#1) have unrestricted authority over all downward priority tiers.
    IF v_val AND NOT p_is_caller_developer THEN
      IF COALESCE((p_caller_permissions->>v_key)::boolean, false) = false THEN
        v_val := false;
      END IF;
    END IF;

    v_clamped := v_clamped || jsonb_build_object(v_key, v_val);
  END LOOP;

  RETURN v_clamped;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_role_permissions(
  p_role_key TEXT,
  p_permissions JSONB
)
RETURNS public.role_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_target_priority INTEGER;
  v_caller_perms JSONB;
  v_clamped JSONB;
  v_updated public.role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_role_key = 'developer' THEN
    RAISE EXCEPTION 'Developer permissions are permanently protected and cannot be modified.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  SELECT priority INTO v_target_priority
  FROM public.role_permissions
  WHERE role_key = p_role_key;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role entry % not found in role_permissions.', p_role_key;
  END IF;

  IF NOT v_is_dev AND v_target_priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: You can only modify roles strictly below your own priority tier.';
  END IF;

  v_caller_perms := public.get_user_effective_permissions(v_caller_id);
  v_clamped := public.clamp_permissions_for_tier(
    COALESCE(p_permissions, '{}'::jsonb),
    v_caller_perms,
    v_target_priority,
    v_is_dev
  );

  UPDATE public.role_permissions
  SET
    permissions = v_clamped,
    updated_by = v_caller_id,
    updated_at = now()
  WHERE role_key = p_role_key
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_custom_role(
  p_label TEXT,
  p_description TEXT DEFAULT '',
  p_permissions JSONB DEFAULT '{}'::jsonb
)
RETURNS public.role_permissions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_new_priority INTEGER;
  v_caller_perms JSONB;
  v_clamped JSONB;
  v_clean_label TEXT;
  v_role_key TEXT;
  v_created public.role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required to create roles.';
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  v_clean_label := TRIM(COALESCE(p_label, ''));
  IF LENGTH(v_clean_label) < 2 OR LENGTH(v_clean_label) > 40 THEN
    RAISE EXCEPTION 'Role name must be between 2 and 40 characters.';
  END IF;

  v_role_key := REGEXP_REPLACE(LOWER(v_clean_label), '[^a-z0-9]+', '_', 'g');
  v_role_key := REGEXP_REPLACE(v_role_key, '^_+|_+$', '', 'g');

  IF v_role_key !~ '^[a-z][a-z0-9_]{1,40}$' THEN
    RAISE EXCEPTION 'Role name must start with a letter and produce a valid alphanumeric role key.';
  END IF;

  IF v_role_key IN ('student', 'class_rep', 'vice_president', 'president', 'faculty', 'developer', 'core_lead') THEN
    RAISE EXCEPTION 'Cannot create reserved system role key: %', v_role_key;
  END IF;

  IF EXISTS (SELECT 1 FROM public.role_permissions WHERE role_key = v_role_key) THEN
    RAISE EXCEPTION 'A role with key "%" already exists.', v_role_key;
  END IF;

  v_new_priority := GREATEST(v_caller_priority + 1, 2);

  UPDATE public.role_permissions
  SET priority = priority + 1
  WHERE priority >= v_new_priority;

  v_caller_perms := public.get_user_effective_permissions(v_caller_id);
  v_clamped := public.clamp_permissions_for_tier(
    COALESCE(p_permissions, '{}'::jsonb),
    v_caller_perms,
    v_new_priority,
    v_is_dev
  );

  INSERT INTO public.role_permissions (role_key, label, description, permissions, is_system, priority, updated_by, updated_at)
  VALUES (
    v_role_key,
    v_clean_label,
    NULLIF(TRIM(COALESCE(p_description, '')), ''),
    v_clamped,
    false,
    v_new_priority,
    v_caller_id,
    now()
  )
  RETURNING * INTO v_created;

  RETURN v_created;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_custom_role(p_role_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_target public.role_permissions;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  SELECT * INTO v_target FROM public.role_permissions WHERE role_key = p_role_key;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Role % not found.', p_role_key;
  END IF;

  IF v_target.is_system OR p_role_key IN ('student', 'class_rep', 'vice_president', 'president', 'faculty', 'developer') THEN
    RAISE EXCEPTION 'Protected core roles cannot be deleted.';
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  IF NOT v_is_dev AND v_target.priority <= v_caller_priority THEN
    RAISE EXCEPTION 'Permission denied: You can only delete custom roles strictly below your own priority tier.';
  END IF;

  DELETE FROM public.role_permissions
  WHERE role_key = p_role_key AND is_system = false;

  WITH ranked AS (
    SELECT role_key, ROW_NUMBER() OVER (ORDER BY priority ASC, label ASC) AS new_p
    FROM public.role_permissions
  )
  UPDATE public.role_permissions rp
  SET priority = r.new_p
  FROM ranked r
  WHERE rp.role_key = r.role_key;

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.reorder_role_priorities(p_ordered_keys TEXT[])
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_dev BOOLEAN;
  v_caller_priority INTEGER;
  v_total_count INTEGER;
  v_idx INTEGER;
  v_key TEXT;
  v_existing_priority INTEGER;
BEGIN
  v_caller_id := (SELECT auth.uid());
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF NOT public.is_access_control_manager(v_caller_id) THEN
    RAISE EXCEPTION 'Permission denied: Access Control privileges required.';
  END IF;

  v_is_dev := public.is_developer();
  v_caller_priority := public.get_user_min_priority(v_caller_id);

  SELECT COUNT(*) INTO v_total_count FROM public.role_permissions;
  IF p_ordered_keys IS NULL OR array_length(p_ordered_keys, 1) <> v_total_count THEN
    RAISE EXCEPTION 'Reorder payload must include all existing roles.';
  END IF;

  IF (SELECT COUNT(DISTINCT k) FROM unnest(p_ordered_keys) AS k) <> v_total_count THEN
    RAISE EXCEPTION 'Duplicate role keys in reorder list.';
  END IF;

  FOR v_idx IN 1..v_total_count LOOP
    v_key := p_ordered_keys[v_idx];
    SELECT priority INTO v_existing_priority
    FROM public.role_permissions
    WHERE role_key = v_key;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Unknown role key: %', v_key;
    END IF;

    IF v_key = 'developer' AND v_idx <> 1 THEN
      RAISE EXCEPTION 'Developer role must always stay at priority #1.';
    END IF;

    IF NOT v_is_dev AND v_existing_priority <= v_caller_priority AND v_idx <> v_existing_priority THEN
      RAISE EXCEPTION 'Permission denied: You cannot reorder roles at or above your own priority tier.';
    END IF;

    IF NOT v_is_dev AND v_existing_priority > v_caller_priority AND v_idx <= v_caller_priority THEN
      RAISE EXCEPTION 'Permission denied: Cannot promote a lower role to or above your own priority tier.';
    END IF;
  END LOOP;

  FOR v_idx IN 1..v_total_count LOOP
    UPDATE public.role_permissions
    SET priority = v_idx, updated_by = v_caller_id, updated_at = now()
    WHERE role_key = p_ordered_keys[v_idx];
  END LOOP;

  RETURN true;
END;
$$;
