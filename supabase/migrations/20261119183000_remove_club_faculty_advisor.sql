-- Migration: Remove faculty advisor from clubs
-- Timestamp: 20261119183000

-- 1. Drop old policies
DROP POLICY IF EXISTS "Club advisors or developers can update clubs" ON public.clubs;
DROP POLICY IF EXISTS "Club leads or developers can update clubs" ON public.clubs;
DROP POLICY IF EXISTS "Notices select policy" ON public.notices;
DROP POLICY IF EXISTS "Notices update policy" ON public.notices;
DROP POLICY IF EXISTS "Club admins or developers can delete notices" ON public.notices;
DROP POLICY IF EXISTS "Club admins or developers can insert notices" ON public.notices;

-- 2. Drop and recreate is_club_advisor as a safe no-op
DROP FUNCTION IF EXISTS public.is_club_advisor CASCADE;

CREATE OR REPLACE FUNCTION public.is_club_advisor(check_club_id uuid, check_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT false;
$$;

-- 3. Recreate clean RLS policies without faculty advisor on clubs
CREATE POLICY "Club leads or developers can update clubs"
ON public.clubs
FOR UPDATE
TO authenticated
USING (
  president_id = (SELECT auth.uid())
  OR vice_president_id = (SELECT auth.uid())
  OR is_club_admin(id, (SELECT auth.uid()))
  OR is_developer()
)
WITH CHECK (
  president_id = (SELECT auth.uid())
  OR vice_president_id = (SELECT auth.uid())
  OR is_club_admin(id, (SELECT auth.uid()))
  OR is_developer()
);

CREATE POLICY "Notices select policy"
ON public.notices
FOR SELECT
TO authenticated
USING (
  ((status = 'published'::post_status) AND ((target_section = 'ALL'::target_audience) OR ((target_section)::text = (get_my_section())::text)))
  OR is_developer()
  OR is_faculty()
  OR is_general_president()
  OR is_club_admin(club_id, (SELECT auth.uid()))
  OR (author_id = (SELECT auth.uid()))
);

CREATE POLICY "Notices update policy"
ON public.notices
FOR UPDATE
TO authenticated
USING (
  is_developer()
  OR is_faculty()
  OR (is_general_president() AND (status = 'pending_general_review'::post_status))
  OR is_club_admin(club_id, (SELECT auth.uid()))
  OR (author_id = (SELECT auth.uid()))
)
WITH CHECK (
  is_developer()
  OR is_faculty()
  OR (is_general_president() AND (status = ANY (ARRAY['pending_general_review'::post_status, 'pending_faculty_review'::post_status])))
  OR is_club_admin(club_id, (SELECT auth.uid()))
  OR (author_id = (SELECT auth.uid()))
);

CREATE POLICY "Club admins or developers can insert notices"
ON public.notices
FOR INSERT
TO authenticated
WITH CHECK (
  is_club_admin(club_id, (SELECT auth.uid()))
  OR is_faculty()
  OR is_developer()
);

CREATE POLICY "Club admins or developers can delete notices"
ON public.notices
FOR DELETE
TO authenticated
USING (
  is_club_admin(club_id, (SELECT auth.uid()))
  OR is_faculty()
  OR is_developer()
);

-- 4. Drop column faculty_advisor_id from public.clubs
ALTER TABLE public.clubs DROP COLUMN IF EXISTS faculty_advisor_id CASCADE;
