-- Prevent created_by / updated_by actor UUID spoofing by non-developer loading highlight managers

DROP POLICY IF EXISTS "Managers can insert loading highlights" ON public.loading_highlights;
CREATE POLICY "Managers can insert loading highlights"
  ON public.loading_highlights
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.is_developer() OR public.is_loading_highlights_manager((SELECT auth.uid())))
    AND (created_by IS NULL OR created_by = (SELECT auth.uid()) OR public.is_developer())
  );

DROP POLICY IF EXISTS "Managers can insert loading_feed_config" ON public.loading_feed_config;
CREATE POLICY "Managers can insert loading_feed_config"
  ON public.loading_feed_config
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (public.is_developer() OR public.is_loading_highlights_manager((SELECT auth.uid())))
    AND (updated_by IS NULL OR updated_by = (SELECT auth.uid()) OR public.is_developer())
  );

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
    (public.is_developer() OR public.is_loading_highlights_manager((SELECT auth.uid())))
    AND (updated_by IS NULL OR updated_by = (SELECT auth.uid()) OR public.is_developer())
  );
