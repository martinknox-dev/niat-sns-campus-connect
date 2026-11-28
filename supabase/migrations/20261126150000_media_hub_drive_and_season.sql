-- Migration: Add Google Shared Drive metadata to campus_media, global media_season_config, and view counter RPC
-- Timestamp: 2026-11-26 15:00:00

-- 1. Extend public.campus_media for Google Shared Drive tracking
ALTER TABLE public.campus_media
  ADD COLUMN IF NOT EXISTS storage_provider TEXT NOT NULL DEFAULT 'supabase'
    CHECK (storage_provider IN ('supabase', 'google_drive')),
  ADD COLUMN IF NOT EXISTS drive_file_id TEXT,
  ADD COLUMN IF NOT EXISTS mime_type TEXT,
  ADD COLUMN IF NOT EXISTS file_size_bytes BIGINT;

CREATE INDEX IF NOT EXISTS idx_campus_media_drive_file_id
  ON public.campus_media(drive_file_id)
  WHERE drive_file_id IS NOT NULL;

-- 2. Global single-row Media Season Configuration
CREATE TABLE IF NOT EXISTS public.media_season_config (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id = true),
  is_open BOOLEAN NOT NULL DEFAULT true,
  active_event_name TEXT NOT NULL DEFAULT 'Annual Cultural & Tech Gala 2026',
  season_tagline TEXT NOT NULL DEFAULT 'Drop your high-res photos and video moments to be featured in the official campus highlight reel!',
  closing_date DATE DEFAULT '2026-11-30',
  max_files_per_drop INTEGER NOT NULL DEFAULT 10 CHECK (max_files_per_drop BETWEEN 1 AND 50),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_media_season_config_updated_by
  ON public.media_season_config(updated_by);

INSERT INTO public.media_season_config (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.media_season_config ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'media_season_config' AND policyname = 'Public read media_season_config'
  ) THEN
    CREATE POLICY "Public read media_season_config"
      ON public.media_season_config
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'media_season_config' AND policyname = 'Authorities can update media_season_config'
  ) THEN
    CREATE POLICY "Authorities can update media_season_config"
      ON public.media_season_config
      FOR UPDATE
      USING (
        public.is_developer()
        OR EXISTS (
          SELECT 1
          FROM public.profiles p
          LEFT JOIN public.role_permissions rp
            ON rp.role_key = p.system_role::TEXT
          WHERE p.id = (SELECT auth.uid())
            AND (
              p.system_role = 'faculty'
              OR COALESCE((rp.permissions->>'action.media.season_toggle')::BOOLEAN, false) = true
            )
        )
      )
      WITH CHECK (
        public.is_developer()
        OR EXISTS (
          SELECT 1
          FROM public.profiles p
          LEFT JOIN public.role_permissions rp
            ON rp.role_key = p.system_role::TEXT
          WHERE p.id = (SELECT auth.uid())
            AND (
              p.system_role = 'faculty'
              OR COALESCE((rp.permissions->>'action.media.season_toggle')::BOOLEAN, false) = true
            )
        )
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'media_season_config'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.media_season_config;
  END IF;
END $$;

-- 3. Authenticated View Counter RPC
CREATE OR REPLACE FUNCTION public.increment_campus_media_views(p_media_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_views INTEGER;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  UPDATE public.campus_media
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = p_media_id
  RETURNING views_count INTO v_views;

  RETURN COALESCE(v_views, 0);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_campus_media_views(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_campus_media_views(UUID) TO authenticated;
