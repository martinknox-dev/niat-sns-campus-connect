-- Migration: Dynamic Campus Advisories table, General Council Pres/VP + higher-authority RLS, and Access Control permission
-- Timestamp: 20261130095500

-- 1. Create campus_advisories table
CREATE TABLE IF NOT EXISTS public.campus_advisories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  headline TEXT NOT NULL DEFAULT 'Campus Advisory',
  message TEXT NOT NULL,
  action_text TEXT,
  action_href TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_campus_advisories_active_sort
  ON public.campus_advisories (is_active, sort_order ASC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_campus_advisories_expires_at
  ON public.campus_advisories (expires_at)
  WHERE expires_at IS NOT NULL;

-- 2. Sync get_user_effective_permissions so General Council President/VP also carry action.advisories.manage ceiling
CREATE OR REPLACE FUNCTION public.get_user_effective_permissions(check_user_id UUID DEFAULT auth.uid())
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB := '{}'::jsonb;
  v_role RECORD;
  v_key TEXT;
  v_val BOOLEAN;
  v_is_general_leader BOOLEAN := false;
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = check_user_id AND system_role = 'developer') THEN
    SELECT permissions INTO v_result FROM public.role_permissions WHERE role_key = 'developer';
    RETURN COALESCE(v_result, '{}'::jsonb);
  END IF;

  FOR v_role IN
    SELECT rp.permissions
    FROM public.role_permissions rp
    WHERE rp.role_key = COALESCE((SELECT p.system_role::text FROM public.profiles p WHERE p.id = check_user_id), 'student')
       OR EXISTS (
         SELECT 1
         FROM public.club_memberships cm
         WHERE cm.user_id = check_user_id
           AND cm.role IN ('president', 'vice_president')
           AND cm.role::text = rp.role_key
       )
       OR (
         rp.role_key = 'class_rep'
         AND EXISTS (
           SELECT 1 FROM public.class_representatives cr
           WHERE cr.student_id = check_user_id
         )
       )
       OR EXISTS (
         SELECT 1 FROM public.user_custom_roles ucr
         WHERE ucr.user_id = check_user_id
           AND ucr.role_key = rp.role_key
       )
  LOOP
    FOR v_key, v_val IN
      SELECT key, (value::text = 'true')
      FROM jsonb_each(COALESCE(v_role.permissions, '{}'::jsonb))
    LOOP
      IF v_val THEN
        v_result := v_result || jsonb_build_object(v_key, true);
      ELSIF NOT (v_result ? v_key) THEN
        v_result := v_result || jsonb_build_object(v_key, false);
      END IF;
    END LOOP;
  END LOOP;

  SELECT EXISTS (
    SELECT 1
    FROM public.clubs c
    WHERE c.slug = 'general-council'
      AND (
        c.president_id = check_user_id
        OR c.vice_president_id = check_user_id
        OR EXISTS (
          SELECT 1 FROM public.club_memberships cm
          WHERE cm.club_id = c.id
            AND cm.user_id = check_user_id
            AND cm.role IN ('president', 'vice_president')
        )
      )
  ) INTO v_is_general_leader;

  IF v_is_general_leader THEN
    v_result := v_result || jsonb_build_object('action.advisories.manage', true);
  END IF;

  RETURN v_result;
END;
$$;

-- 3. Authorization check: General Council President/VP, Faculty, Developer, or Access Control grant
CREATE OR REPLACE FUNCTION public.is_advisory_manager(check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    check_user_id IS NOT NULL
    AND (
      EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = check_user_id
          AND p.system_role IN ('developer', 'faculty')
      )
      OR EXISTS (
        SELECT 1
        FROM public.clubs c
        WHERE c.slug = 'general-council'
          AND (
            c.president_id = check_user_id
            OR c.vice_president_id = check_user_id
            OR EXISTS (
              SELECT 1 FROM public.club_memberships cm
              WHERE cm.club_id = c.id
                AND cm.user_id = check_user_id
                AND cm.role IN ('president', 'vice_president')
            )
          )
      )
      OR COALESCE(
        (public.get_user_effective_permissions(check_user_id)->>'action.advisories.manage')::boolean,
        false
      )
    );
$$;

REVOKE ALL ON FUNCTION public.is_advisory_manager(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_advisory_manager(UUID) TO authenticated;

-- 4. Enable RLS on campus_advisories
ALTER TABLE public.campus_advisories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view active campus_advisories or manage" ON public.campus_advisories;
CREATE POLICY "Users can view active campus_advisories or manage"
  ON public.campus_advisories
  FOR SELECT
  TO authenticated
  USING (
    public.is_advisory_manager((SELECT auth.uid()))
    OR (
      is_active = true
      AND (expires_at IS NULL OR expires_at > now())
    )
  );

DROP POLICY IF EXISTS "Advisory managers can insert campus_advisories" ON public.campus_advisories;
CREATE POLICY "Advisory managers can insert campus_advisories"
  ON public.campus_advisories
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_advisory_manager((SELECT auth.uid())));

DROP POLICY IF EXISTS "Advisory managers can update campus_advisories" ON public.campus_advisories;
CREATE POLICY "Advisory managers can update campus_advisories"
  ON public.campus_advisories
  FOR UPDATE
  TO authenticated
  USING (public.is_advisory_manager((SELECT auth.uid())))
  WITH CHECK (public.is_advisory_manager((SELECT auth.uid())));

DROP POLICY IF EXISTS "Advisory managers can delete campus_advisories" ON public.campus_advisories;
CREATE POLICY "Advisory managers can delete campus_advisories"
  ON public.campus_advisories
  FOR DELETE
  TO authenticated
  USING (public.is_advisory_manager((SELECT auth.uid())));

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.campus_advisories;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 5. Backfill action.advisories.manage across role_permissions
UPDATE public.role_permissions
SET permissions = COALESCE(permissions, '{}'::jsonb) || jsonb_build_object(
  'action.advisories.manage',
  role_key IN ('developer', 'faculty')
)
WHERE NOT (COALESCE(permissions, '{}'::jsonb) ? 'action.advisories.manage');

-- 6. Seed initial advisory banner if table is empty
INSERT INTO public.campus_advisories (headline, message, action_text, action_href, is_active, sort_order)
SELECT
  'Campus Advisory',
  'Odd Semester Mid-Term Club Showcase registrations close Friday at 05:00 PM. Venue allocation for Mech & Aero Labs updated.',
  'View Venue Schedule',
  '#schedule',
  true,
  0
WHERE NOT EXISTS (SELECT 1 FROM public.campus_advisories);
