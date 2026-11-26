-- Migration: Create Supabase Storage Buckets (avatars, club-logos, learning-resources, notice-posters, campus-media) & campus_media table
-- Timestamp: 2026-11-26 14:15:00

-- 1. Storage Buckets Provisioning
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'avatars',
    'avatars',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'club-logos',
    'club-logos',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
  ),
  (
    'learning-resources',
    'learning-resources',
    true,
    26214400,
    ARRAY['application/pdf']
  ),
  (
    'notice-posters',
    'notice-posters',
    true,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'campus-media',
    'campus-media',
    true,
    52428800,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Storage Object RLS Policies
DO $$
BEGIN
  -- Public read access across campus asset buckets
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read campus assets'
  ) THEN
    CREATE POLICY "Public read campus assets"
      ON storage.objects
      FOR SELECT
      USING (bucket_id IN ('avatars', 'club-logos', 'learning-resources', 'notice-posters', 'campus-media'));
  END IF;

  -- Avatars: Users upload inside their own user folder (or Developer anywhere)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated upload own avatar or dev override'
  ) THEN
    CREATE POLICY "Authenticated upload own avatar or dev override"
      ON storage.objects
      FOR INSERT
      WITH CHECK (
        bucket_id = 'avatars'
        AND (SELECT auth.uid()) IS NOT NULL
        AND (
          (storage.foldername(name))[1] = (SELECT auth.uid())::text
          OR public.is_developer()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated update or delete own avatar or dev override'
  ) THEN
    CREATE POLICY "Authenticated update or delete own avatar or dev override"
      ON storage.objects
      FOR UPDATE
      USING (
        bucket_id = 'avatars'
        AND (
          owner = (SELECT auth.uid())
          OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
          OR public.is_developer()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Delete own avatar or dev override'
  ) THEN
    CREATE POLICY "Delete own avatar or dev override"
      ON storage.objects
      FOR DELETE
      USING (
        bucket_id = 'avatars'
        AND (
          owner = (SELECT auth.uid())
          OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
          OR public.is_developer()
        )
      );
  END IF;

  -- Club logos, learning resources, notice posters, campus media: authenticated insert
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Authenticated upload campus buckets'
  ) THEN
    CREATE POLICY "Authenticated upload campus buckets"
      ON storage.objects
      FOR INSERT
      WITH CHECK (
        bucket_id IN ('club-logos', 'learning-resources', 'notice-posters', 'campus-media')
        AND (SELECT auth.uid()) IS NOT NULL
      );
  END IF;

  -- Owner, Faculty, or Developer can delete uploaded campus assets
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Owner or authority delete campus buckets'
  ) THEN
    CREATE POLICY "Owner or authority delete campus buckets"
      ON storage.objects
      FOR DELETE
      USING (
        bucket_id IN ('club-logos', 'learning-resources', 'notice-posters', 'campus-media')
        AND (
          owner = (SELECT auth.uid())
          OR public.is_developer()
          OR EXISTS (
            SELECT 1 FROM public.profiles
            WHERE id = (SELECT auth.uid()) AND system_role = 'faculty'
          )
        )
      );
  END IF;
END $$;

-- 3. Campus Media Table (Temporary Supabase persistence prior to Google Drive API)
CREATE TABLE IF NOT EXISTS public.campus_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  event_title TEXT NOT NULL,
  album_category TEXT NOT NULL CHECK (album_category IN ('Culturals', 'Hackathons', 'Symposiums', 'Sports', 'Campus Life')),
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  file_url TEXT NOT NULL,
  storage_path TEXT,
  aspect_ratio TEXT DEFAULT 'landscape',
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  views_count INTEGER DEFAULT 1,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_campus_media_category ON public.campus_media(album_category);
CREATE INDEX IF NOT EXISTS idx_campus_media_uploaded_by ON public.campus_media(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_campus_media_created_at ON public.campus_media(created_at DESC);

ALTER TABLE public.campus_media ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'campus_media' AND policyname = 'Public read for campus_media'
  ) THEN
    CREATE POLICY "Public read for campus_media"
      ON public.campus_media
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'campus_media' AND policyname = 'Authenticated upload to campus_media'
  ) THEN
    CREATE POLICY "Authenticated upload to campus_media"
      ON public.campus_media
      FOR INSERT
      WITH CHECK (
        (SELECT auth.uid()) IS NOT NULL
        AND ((SELECT auth.uid()) = uploaded_by OR public.is_developer())
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'campus_media' AND policyname = 'Owners, faculty, or developer can delete campus_media'
  ) THEN
    CREATE POLICY "Owners, faculty, or developer can delete campus_media"
      ON public.campus_media
      FOR DELETE
      USING (
        (SELECT auth.uid()) = uploaded_by
        OR public.is_developer()
        OR EXISTS (
          SELECT 1 FROM public.profiles
          WHERE id = (SELECT auth.uid()) AND system_role = 'faculty'
        )
      );
  END IF;
END $$;

-- Enable Supabase Realtime on campus_media
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'campus_media'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.campus_media;
  END IF;
END $$;
