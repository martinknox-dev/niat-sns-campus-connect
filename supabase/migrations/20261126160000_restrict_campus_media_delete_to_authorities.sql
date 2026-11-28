-- Migration: Restrict campus_media deletion/updates to campus authorities (students can only report)
-- Timestamp: 2026-11-26 16:00:00

DROP POLICY IF EXISTS "Owners, faculty, or developer can delete campus_media" ON public.campus_media;

CREATE POLICY "Authorities can delete campus_media"
  ON public.campus_media
  FOR DELETE
  USING (
    public.is_developer()
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      LEFT JOIN public.role_permissions rp
        ON rp.role_key = p.system_role::TEXT
      WHERE p.id = (SELECT auth.uid())
        AND (
          p.system_role IN ('faculty', 'president', 'vice_president')
          OR COALESCE((rp.permissions->>'action.media.season_toggle')::BOOLEAN, false) = true
        )
    )
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'campus_media' AND policyname = 'Authorities can update campus_media'
  ) THEN
    CREATE POLICY "Authorities can update campus_media"
      ON public.campus_media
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
              p.system_role IN ('faculty', 'president', 'vice_president')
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
              p.system_role IN ('faculty', 'president', 'vice_president')
              OR COALESCE((rp.permissions->>'action.media.season_toggle')::BOOLEAN, false) = true
            )
        )
      );
  END IF;
END $$;
