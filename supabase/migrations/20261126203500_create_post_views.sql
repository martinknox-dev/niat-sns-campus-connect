-- Migration: Unified polymorphic post_views table, analytics RLS, and batch RPCs across all campus post types
-- Timestamp: 2026-11-26 20:35:00

CREATE TABLE IF NOT EXISTS public.post_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type TEXT NOT NULL CHECK (
    target_type IN ('notice', 'event', 'form', 'opportunity', 'showcase', 'team', 'resource', 'media')
  ),
  target_id UUID NOT NULL,
  viewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  view_count INTEGER NOT NULL DEFAULT 1 CHECK (view_count >= 1),
  first_viewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_viewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (target_type, target_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS idx_post_views_target_last
  ON public.post_views(target_type, target_id, last_viewed_at DESC);

CREATE INDEX IF NOT EXISTS idx_post_views_viewer_id
  ON public.post_views(viewer_id);

-- Backfill any existing campus_media_views rows into post_views
INSERT INTO public.post_views (target_type, target_id, viewer_id, view_count, first_viewed_at, last_viewed_at)
SELECT 'media', media_id, viewer_id, view_count, first_viewed_at, last_viewed_at
FROM public.campus_media_views
ON CONFLICT (target_type, target_id, viewer_id) DO NOTHING;

ALTER TABLE public.post_views ENABLE ROW LEVEL SECURITY;

-- Authorized analytics viewers: anyone EXCEPT regular students
CREATE OR REPLACE FUNCTION public.can_view_post_analytics()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_campus_media_viewer_analyst();
$$;

REVOKE EXECUTE ON FUNCTION public.can_view_post_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_post_analytics() TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'post_views' AND policyname = 'Non-students can read post_views'
  ) THEN
    CREATE POLICY "Non-students can read post_views"
      ON public.post_views
      FOR SELECT
      USING (public.can_view_post_analytics());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'post_views' AND policyname = 'Authenticated users can insert own post_view'
  ) THEN
    CREATE POLICY "Authenticated users can insert own post_view"
      ON public.post_views
      FOR INSERT
      WITH CHECK ((SELECT auth.uid()) = viewer_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'post_views' AND policyname = 'Authenticated users can update own post_view'
  ) THEN
    CREATE POLICY "Authenticated users can update own post_view"
      ON public.post_views
      FOR UPDATE
      USING ((SELECT auth.uid()) = viewer_id)
      WITH CHECK ((SELECT auth.uid()) = viewer_id);
  END IF;
END $$;

-- Record a single post view (returns counts only to non-students)
CREATE OR REPLACE FUNCTION public.record_post_view(
  p_target_type TEXT,
  p_target_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_unique INTEGER;
  v_total INTEGER;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_target_type NOT IN ('notice', 'event', 'form', 'opportunity', 'showcase', 'team', 'resource', 'media') THEN
    RAISE EXCEPTION 'Invalid post target type: %', p_target_type;
  END IF;

  INSERT INTO public.post_views (target_type, target_id, viewer_id, view_count, first_viewed_at, last_viewed_at)
  VALUES (p_target_type, p_target_id, v_uid, 1, now(), now())
  ON CONFLICT (target_type, target_id, viewer_id) DO UPDATE
    SET view_count = public.post_views.view_count + 1,
        last_viewed_at = now();

  IF p_target_type = 'media' THEN
    INSERT INTO public.campus_media_views (media_id, viewer_id, view_count, first_viewed_at, last_viewed_at)
    VALUES (p_target_id, v_uid, 1, now(), now())
    ON CONFLICT (media_id, viewer_id) DO UPDATE
      SET view_count = public.campus_media_views.view_count + 1,
          last_viewed_at = now();

    UPDATE public.campus_media
    SET views_count = COALESCE(views_count, 0) + 1
    WHERE id = p_target_id;
  END IF;

  IF public.can_view_post_analytics() THEN
    SELECT COUNT(*)::INTEGER, COALESCE(SUM(view_count), 0)::INTEGER
    INTO v_unique, v_total
    FROM public.post_views
    WHERE target_type = p_target_type AND target_id = p_target_id;

    RETURN jsonb_build_object('unique_viewers', v_unique, 'total_views', v_total);
  END IF;

  RETURN jsonb_build_object('unique_viewers', NULL, 'total_views', NULL);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_post_view(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_post_view(TEXT, UUID) TO authenticated;

-- Batch fetch view counts for a page of posts (empty result for regular students)
CREATE OR REPLACE FUNCTION public.get_post_view_counts(
  p_target_type TEXT,
  p_target_ids UUID[]
)
RETURNS TABLE (
  target_id UUID,
  unique_viewers INTEGER,
  total_views INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT public.can_view_post_analytics() THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    pv.target_id,
    COUNT(*)::INTEGER AS unique_viewers,
    COALESCE(SUM(pv.view_count), 0)::INTEGER AS total_views
  FROM public.post_views pv
  WHERE pv.target_type = p_target_type
    AND pv.target_id = ANY(COALESCE(p_target_ids, ARRAY[]::UUID[]))
  GROUP BY pv.target_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_post_view_counts(TEXT, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_post_view_counts(TEXT, UUID[]) TO authenticated;
