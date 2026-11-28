-- Migration: Allow authorized club managers (faculty, club leadership, and action.clubs.manage roles) to manage club_memberships
-- Timestamp: 20261126214000

CREATE OR REPLACE FUNCTION public.can_manage_club_memberships(check_club_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_developer()
    OR public.is_club_admin(check_club_id, auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.clubs c
      WHERE c.id = check_club_id
        AND (c.president_id = auth.uid() OR c.vice_president_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.system_role = 'faculty'
    )
    OR EXISTS (
      SELECT 1
      FROM public.role_permissions rp
      WHERE (rp.permissions->>'action.clubs.manage') IN ('true', 'read_write')
        AND (
          rp.role_key = (SELECT p.system_role::text FROM public.profiles p WHERE p.id = auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.club_memberships cm
            WHERE cm.user_id = auth.uid()
              AND cm.role::text = rp.role_key
          )
        )
    );
$$;

REVOKE ALL ON FUNCTION public.can_manage_club_memberships(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_club_memberships(UUID) TO authenticated;

DROP POLICY IF EXISTS "Club admins or developers can manage memberships" ON public.club_memberships;
DROP POLICY IF EXISTS "Club admins or developers can update memberships" ON public.club_memberships;
DROP POLICY IF EXISTS "Admins or members can remove memberships" ON public.club_memberships;

CREATE POLICY "Club managers or developers can insert memberships"
  ON public.club_memberships FOR INSERT
  TO authenticated
  WITH CHECK (public.can_manage_club_memberships(club_id));

CREATE POLICY "Club managers or developers can update memberships"
  ON public.club_memberships FOR UPDATE
  TO authenticated
  USING (public.can_manage_club_memberships(club_id))
  WITH CHECK (public.can_manage_club_memberships(club_id));

CREATE POLICY "Club managers or members can delete memberships"
  ON public.club_memberships FOR DELETE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.can_manage_club_memberships(club_id)
  );
