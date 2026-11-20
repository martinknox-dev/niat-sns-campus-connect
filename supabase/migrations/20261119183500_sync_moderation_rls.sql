-- Migration: Sync moderation RLS policies for campus_opportunities and campus_showcases
-- Timestamp: 20261119183500

DROP POLICY IF EXISTS "Opportunities read policy" ON public.campus_opportunities;
DROP POLICY IF EXISTS "Opportunities update policy" ON public.campus_opportunities;
DROP POLICY IF EXISTS "Opportunities delete policy" ON public.campus_opportunities;

CREATE POLICY "Opportunities read policy"
ON public.campus_opportunities
FOR SELECT
TO authenticated
USING (
  (status = 'published')
  OR (created_by = (SELECT auth.uid()))
  OR is_authorized_staff()
);

CREATE POLICY "Opportunities update policy"
ON public.campus_opportunities
FOR UPDATE
TO authenticated
USING (
  (created_by = (SELECT auth.uid()))
  OR is_authorized_staff()
)
WITH CHECK (
  (created_by = (SELECT auth.uid()))
  OR is_authorized_staff()
);

CREATE POLICY "Opportunities delete policy"
ON public.campus_opportunities
FOR DELETE
TO authenticated
USING (
  (created_by = (SELECT auth.uid()))
  OR is_authorized_staff()
);

DROP POLICY IF EXISTS "Showcases read policy" ON public.campus_showcases;
DROP POLICY IF EXISTS "Showcases update policy" ON public.campus_showcases;
DROP POLICY IF EXISTS "Showcases delete policy" ON public.campus_showcases;

CREATE POLICY "Showcases read policy"
ON public.campus_showcases
FOR SELECT
TO authenticated
USING (
  (status = 'published')
  OR (created_by = (SELECT auth.uid()))
  OR is_authorized_staff()
);

CREATE POLICY "Showcases update policy"
ON public.campus_showcases
FOR UPDATE
TO authenticated
USING (
  (created_by = (SELECT auth.uid()))
  OR is_authorized_staff()
)
WITH CHECK (
  (created_by = (SELECT auth.uid()))
  OR is_authorized_staff()
);

CREATE POLICY "Showcases delete policy"
ON public.campus_showcases
FOR DELETE
TO authenticated
USING (
  (created_by = (SELECT auth.uid()))
  OR is_authorized_staff()
);
