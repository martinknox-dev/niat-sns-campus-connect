-- Migration: Track per-user campus_media_views and restrict view analytics to non-students
-- Timestamp: 2026-11-26 20:10:00

CREATE TABLE IF NOT EXISTS public.campus_media_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id UUID NOT NULL REFERENCES public.campus_media(id) ON DELETE CASCADE,
  viewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  view_count INTEGER NOT NULL DEFAULT 1 CHECK (view_count >= 1),
  first_viewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_viewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (media_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS idx_campus_media_views_media_last
  ON public.campus_media_views(media_id, last_viewed_at DESC);

CREATE INDEX IF NOT EXISTS idx_campus_media_views_viewer_id
  ON public.campus_media_views(viewer_id);

ALTER TABLE public.campus_media_views ENABLE ROW LEVEL SECURITY;

-- Helper: true for developers, faculty, council roles, or club leads (false for regular students)
CREATE OR REPLACE FUNCTION public.is_campus_media_viewer_analyst()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_role TEXT;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  IF public.is_developer() THEN
    RETURN true;
  END IF;

  SELECT system_role::TEXT INTO v_role
  FROM public.profiles
  WHERE id = v_uid;

  IF v_role IN ('faculty', 'developer', 'president', 'vice_president') THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.club_memberships cm
    WHERE cm.user_id = v_uid
      AND cm.role IN ('core_lead', 'vice_president', 'president')
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.is_campus_media_viewer_analyst() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_campus_media_viewer_analyst() TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'campus_media_views' AND policyname = 'Non-students can read campus_media_views'
  ) THEN
    CREATE POLICY "Non-students can read campus_media_views"
      ON public.campus_media_views
      FOR SELECT
      USING (public.is_campus_media_viewer_analyst());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'campus_media_views' AND policyname = 'Authenticated users can insert own media view'
  ) THEN
    CREATE POLICY "Authenticated users can insert own media view"
      ON public.campus_media_views
      FOR INSERT
      WITH CHECK ((SELECT auth.uid()) = viewer_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'campus_media_views' AND policyname = 'Authenticated users can update own media view'
  ) THEN
    CREATE POLICY "Authenticated users can update own media view"
      ON public.campus_media_views
      FOR UPDATE
      USING ((SELECT auth.uid()) = viewer_id)
      WITH CHECK ((SELECT auth.uid()) = viewer_id);
  END IF;
END $$;

-- Update RPC to record viewer identity and return count only to non-students
CREATE OR REPLACE FUNCTION public.increment_campus_media_views(p_media_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID;
  v_views INTEGER;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  INSERT INTO public.campus_media_views (media_id, viewer_id, view_count, first_viewed_at, last_viewed_at)
  VALUES (p_media_id, v_uid, 1, now(), now())
  ON CONFLICT (media_id, viewer_id) DO UPDATE
    SET view_count = public.campus_media_views.view_count + 1,
        last_viewed_at = now();

  UPDATE public.campus_media
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = p_media_id
  RETURNING views_count INTO v_views;

  IF public.is_campus_media_viewer_analyst() THEN
    RETURN COALESCE(v_views, 0);
  END IF;

  RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_campus_media_views(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_campus_media_views(UUID) TO authenticated;
