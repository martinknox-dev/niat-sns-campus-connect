-- Security audit hardening:
-- 1. Lock down write privileges on public_profile_directory view to read-only for authenticated
-- 2. Revoke direct RPC EXECUTE on SECURITY DEFINER trigger functions from PUBLIC, anon, authenticated
-- 3. Prevent cross-user permission probing and remove hardcoded faculty bypass in is_loading_highlights_manager
-- 4. Enforce loading_highlights (140 chars) and loading_feed_config topic allowlist at DB level

-- 1. Restrict public_profile_directory to SELECT for authenticated users
REVOKE ALL ON TABLE public.public_profile_directory FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.public_profile_directory TO authenticated, service_role;

-- 2. Revoke RPC execution on SECURITY DEFINER trigger functions (triggers continue executing normally)
REVOKE ALL ON FUNCTION public.ensure_team_post_author_member() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_campus_events_club_name() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_profiles_section_on_class_update() FROM PUBLIC, anon, authenticated;

-- 3. Harden is_loading_highlights_manager: prevent cross-user probing & respect Access Control role toggle
CREATE OR REPLACE FUNCTION public.is_loading_highlights_manager(check_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT check_user_id IS NOT NULL
    AND (check_user_id = (SELECT auth.uid()) OR public.is_developer())
    AND (
      EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = check_user_id
          AND p.system_role = 'developer'
      )
      OR COALESCE(
        (public.get_user_effective_permissions(check_user_id)->>'action.loading_tips.manage')::boolean,
        false
      )
    );
$$;

REVOKE ALL ON FUNCTION public.is_loading_highlights_manager(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_loading_highlights_manager(uuid) TO authenticated;

-- 4. Align DB constraints with server/client validation rules
ALTER TABLE public.loading_highlights
  DROP CONSTRAINT IF EXISTS loading_highlights_content_check,
  ADD CONSTRAINT loading_highlights_content_check
    CHECK (char_length(btrim(content)) BETWEEN 4 AND 140);

ALTER TABLE public.loading_feed_config
  DROP CONSTRAINT IF EXISTS loading_feed_config_topics_check,
  ADD CONSTRAINT loading_feed_config_topics_check
    CHECK (news_topics <@ ARRAY['tech', 'sports', 'world', 'science']::text[]);
