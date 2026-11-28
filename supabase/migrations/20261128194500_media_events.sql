-- Migration: Media Hub upload events table (multiple events, optional banner & close time)
-- Timestamp: 20261128194500

CREATE TABLE IF NOT EXISTS public.media_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  banner_url TEXT,
  album_category TEXT NOT NULL DEFAULT 'Culturals',
  is_open BOOLEAN NOT NULL DEFAULT true,
  closes_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_media_events_open_created
  ON public.media_events (is_open, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_media_events_closes_at
  ON public.media_events (closes_at)
  WHERE closes_at IS NOT NULL;

ALTER TABLE public.media_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Media Hub users can view media_events" ON public.media_events;
CREATE POLICY "Media Hub users can view media_events"
  ON public.media_events
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) IS NOT NULL
    AND (
      public.is_developer()
      OR public.has_media_hub_feature('upload', (SELECT auth.uid()))
      OR public.has_media_hub_feature('gallery', (SELECT auth.uid()))
      OR public.has_media_hub_feature('manage', (SELECT auth.uid()))
    )
  );

DROP POLICY IF EXISTS "Media Hub managers can insert media_events" ON public.media_events;
CREATE POLICY "Media Hub managers can insert media_events"
  ON public.media_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_developer()
    OR public.has_media_hub_feature('manage', (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Media Hub managers can update media_events" ON public.media_events;
CREATE POLICY "Media Hub managers can update media_events"
  ON public.media_events
  FOR UPDATE
  TO authenticated
  USING (
    public.is_developer()
    OR public.has_media_hub_feature('manage', (SELECT auth.uid()))
  )
  WITH CHECK (
    public.is_developer()
    OR public.has_media_hub_feature('manage', (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Media Hub managers can delete media_events" ON public.media_events;
CREATE POLICY "Media Hub managers can delete media_events"
  ON public.media_events
  FOR DELETE
  TO authenticated
  USING (
    public.is_developer()
    OR public.has_media_hub_feature('manage', (SELECT auth.uid()))
  );

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.media_events;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Seed initial event from media_season_config if table is empty
INSERT INTO public.media_events (title, description, album_category, is_open, closes_at)
SELECT
  COALESCE(NULLIF(TRIM(active_event_name), ''), 'Annual Cultural & Tech Gala 2026'),
  COALESCE(season_tagline, ''),
  'Culturals',
  COALESCE(is_open, true),
  NULL
FROM public.media_season_config
WHERE id = true
  AND NOT EXISTS (SELECT 1 FROM public.media_events);
