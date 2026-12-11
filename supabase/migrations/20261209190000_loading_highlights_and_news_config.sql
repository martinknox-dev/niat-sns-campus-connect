-- Loading Spotlight highlights deck + world news configuration + RBAC permission

-- 1. Create public.loading_highlights table
CREATE TABLE IF NOT EXISTS public.loading_highlights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 32),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 4 AND 240),
  author_source text NULL CHECK (author_source IS NULL OR char_length(btrim(author_source)) <= 80),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loading_highlights_active_created
  ON public.loading_highlights (is_active, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_loading_highlights_created_by
  ON public.loading_highlights (created_by);

-- 2. Create singleton public.loading_feed_config table
CREATE TABLE IF NOT EXISTS public.loading_feed_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  enable_world_news boolean NOT NULL DEFAULT true,
  news_topics text[] NOT NULL DEFAULT ARRAY['tech', 'sports']::text[],
  updated_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Permission helper (SECURITY DEFINER with locked search_path)
CREATE OR REPLACE FUNCTION public.is_loading_highlights_manager(check_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT check_user_id IS NOT NULL AND (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = check_user_id
        AND p.system_role IN ('developer', 'faculty')
    )
    OR COALESCE(
      (public.get_user_effective_permissions(check_user_id)->>'action.loading_tips.manage')::boolean,
      false
    )
  );
$$;

REVOKE ALL ON FUNCTION public.is_loading_highlights_manager(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_loading_highlights_manager(uuid) TO authenticated;

-- 4. Enable RLS & define policies
ALTER TABLE public.loading_highlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loading_feed_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read active loading highlights or manage" ON public.loading_highlights;
CREATE POLICY "Authenticated users can read active loading highlights or manage"
  ON public.loading_highlights
  FOR SELECT
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_loading_highlights_manager((SELECT auth.uid()))
    OR is_active = true
  );

DROP POLICY IF EXISTS "Managers can insert loading highlights" ON public.loading_highlights;
CREATE POLICY "Managers can insert loading highlights"
  ON public.loading_highlights
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_developer()
    OR public.is_loading_highlights_manager((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Managers can update loading highlights" ON public.loading_highlights;
CREATE POLICY "Managers can update loading highlights"
  ON public.loading_highlights
  FOR UPDATE
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_loading_highlights_manager((SELECT auth.uid()))
  )
  WITH CHECK (
    public.is_developer()
    OR public.is_loading_highlights_manager((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Managers can delete loading highlights" ON public.loading_highlights;
CREATE POLICY "Managers can delete loading highlights"
  ON public.loading_highlights
  FOR DELETE
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_loading_highlights_manager((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Authenticated users can read loading_feed_config" ON public.loading_feed_config;
CREATE POLICY "Authenticated users can read loading_feed_config"
  ON public.loading_feed_config
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Managers can update loading_feed_config" ON public.loading_feed_config;
CREATE POLICY "Managers can update loading_feed_config"
  ON public.loading_feed_config
  FOR UPDATE
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_loading_highlights_manager((SELECT auth.uid()))
  )
  WITH CHECK (
    public.is_developer()
    OR public.is_loading_highlights_manager((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Managers can insert loading_feed_config" ON public.loading_feed_config;
CREATE POLICY "Managers can insert loading_feed_config"
  ON public.loading_feed_config
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_developer()
    OR public.is_loading_highlights_manager((SELECT auth.uid()))
  );

-- 5. Enable Realtime replication
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.loading_highlights;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.loading_feed_config;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 6. Backfill action.loading_tips.manage across role_permissions
UPDATE public.role_permissions
SET permissions = COALESCE(permissions, '{}'::jsonb) || jsonb_build_object(
  'action.loading_tips.manage',
  role_key IN ('developer', 'faculty')
)
WHERE NOT (COALESCE(permissions, '{}'::jsonb) ? 'action.loading_tips.manage');

-- 7. Seed default singleton config & starter highlights if empty
INSERT INTO public.loading_feed_config (id, enable_world_news, news_topics)
VALUES (true, true, ARRAY['tech', 'sports']::text[])
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.loading_highlights (category, content, author_source, is_active)
SELECT v.category, v.content, v.author_source, true
FROM (
  VALUES
    ('Tech Tip', 'Break complex pull requests into small commits so reviewers catch logic bugs faster.', 'Engineering Habit'),
    ('Tip', 'Save recurring form values once in Profile Autofill to fill registration forms in one click.', 'Campus Portal'),
    ('Quote', 'Make it work, make it right, make it fast.', 'Kent Beck'),
    ('Advice', 'Read error messages word by word before changing code—half the fix is usually stated directly.', 'Dev Advice'),
    ('Tech Tip', 'Always check affected row counts after database updates to catch silent permission blocks early.', 'SQL Practice'),
    ('Tip', 'Pin active event passes inside Events Hub before check-in so your QR code opens right away.', 'Campus Portal')
) AS v(category, content, author_source)
WHERE NOT EXISTS (SELECT 1 FROM public.loading_highlights);
