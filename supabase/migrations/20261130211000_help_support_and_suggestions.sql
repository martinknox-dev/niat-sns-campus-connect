-- Help & Support and Suggestion Box tables + Developer-only anonymous identity isolation

CREATE TABLE IF NOT EXISTS public.support_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_type text NOT NULL CHECK (submission_type IN ('support', 'suggestion')),
  club_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  club_names text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_anonymous boolean NOT NULL DEFAULT false,
  public_submitter_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  display_name text NOT NULL DEFAULT 'Anonymous',
  display_email text,
  display_roll_no text,
  display_section text,
  subject text,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'investigating', 'resolved', 'dismissed')),
  resolution_notes text,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_submissions_type_status
  ON public.support_submissions (submission_type, status);

CREATE INDEX IF NOT EXISTS idx_support_submissions_created_at
  ON public.support_submissions (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_submissions_club_ids
  ON public.support_submissions USING GIN (club_ids);

CREATE INDEX IF NOT EXISTS idx_support_submissions_public_submitter_id
  ON public.support_submissions (public_submitter_id);

CREATE INDEX IF NOT EXISTS idx_support_submissions_resolved_by
  ON public.support_submissions (resolved_by);

-- Developer-only identity vault (never readable by non-developers)
CREATE TABLE IF NOT EXISTS public.support_submission_identities (
  submission_id uuid PRIMARY KEY REFERENCES public.support_submissions(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  email text,
  roll_no text,
  section text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_support_submission_identities_user_id
  ON public.support_submission_identities (user_id);

ALTER TABLE public.support_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_submission_identities ENABLE ROW LEVEL SECURITY;

-- Support submissions RLS:
-- Direct INSERT blocked (all inserts go through submit_help_support SECURITY DEFINER RPC)
DROP POLICY IF EXISTS "Block direct inserts to support_submissions" ON public.support_submissions;
CREATE POLICY "Block direct inserts to support_submissions"
  ON public.support_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (false);

DROP POLICY IF EXISTS "Support submissions select by authority or owner" ON public.support_submissions;
CREATE POLICY "Support submissions select by authority or owner"
  ON public.support_submissions
  FOR SELECT
  TO authenticated
  USING (
    public.is_developer()
    OR (
      SELECT p.system_role FROM public.profiles p WHERE p.id = (SELECT auth.uid())
    ) = 'faculty'::public.system_role
    OR public_submitter_id = (SELECT auth.uid())
    OR (
      cardinality(club_ids) > 0
      AND (
        EXISTS (
          SELECT 1 FROM public.club_memberships cm
          WHERE cm.user_id = (SELECT auth.uid())
            AND cm.role IN ('president', 'vice_president', 'core_lead')
            AND cm.club_id = ANY(club_ids)
        )
        OR EXISTS (
          SELECT 1 FROM public.clubs c
          WHERE (c.president_id = (SELECT auth.uid()) OR c.vice_president_id = (SELECT auth.uid()))
            AND c.id = ANY(club_ids)
        )
      )
    )
  );

DROP POLICY IF EXISTS "Authorities can update support submissions" ON public.support_submissions;
CREATE POLICY "Authorities can update support submissions"
  ON public.support_submissions
  FOR UPDATE
  TO authenticated
  USING (
    public.is_developer()
    OR (
      SELECT p.system_role FROM public.profiles p WHERE p.id = (SELECT auth.uid())
    ) = 'faculty'::public.system_role
    OR (
      cardinality(club_ids) > 0
      AND (
        EXISTS (
          SELECT 1 FROM public.club_memberships cm
          WHERE cm.user_id = (SELECT auth.uid())
            AND cm.role IN ('president', 'vice_president', 'core_lead')
            AND cm.club_id = ANY(club_ids)
        )
        OR EXISTS (
          SELECT 1 FROM public.clubs c
          WHERE (c.president_id = (SELECT auth.uid()) OR c.vice_president_id = (SELECT auth.uid()))
            AND c.id = ANY(club_ids)
        )
      )
    )
  )
  WITH CHECK (
    public.is_developer()
    OR (
      SELECT p.system_role FROM public.profiles p WHERE p.id = (SELECT auth.uid())
    ) = 'faculty'::public.system_role
    OR (
      cardinality(club_ids) > 0
      AND (
        EXISTS (
          SELECT 1 FROM public.club_memberships cm
          WHERE cm.user_id = (SELECT auth.uid())
            AND cm.role IN ('president', 'vice_president', 'core_lead')
            AND cm.club_id = ANY(club_ids)
        )
        OR EXISTS (
          SELECT 1 FROM public.clubs c
          WHERE (c.president_id = (SELECT auth.uid()) OR c.vice_president_id = (SELECT auth.uid()))
            AND c.id = ANY(club_ids)
        )
      )
    )
  );

DROP POLICY IF EXISTS "Developers can delete support submissions" ON public.support_submissions;
CREATE POLICY "Developers can delete support submissions"
  ON public.support_submissions
  FOR DELETE
  TO authenticated
  USING (public.is_developer());

-- Identity vault RLS: strictly Developer-only
DROP POLICY IF EXISTS "Developers only can read anonymous identities" ON public.support_submission_identities;
CREATE POLICY "Developers only can read anonymous identities"
  ON public.support_submission_identities
  FOR SELECT
  TO authenticated
  USING (public.is_developer());

DROP POLICY IF EXISTS "Developers only can delete anonymous identities" ON public.support_submission_identities;
CREATE POLICY "Developers only can delete anonymous identities"
  ON public.support_submission_identities
  FOR DELETE
  TO authenticated
  USING (public.is_developer());

-- RPC to safely submit Contact Support or Suggestion Box items
CREATE OR REPLACE FUNCTION public.submit_help_support(
  p_submission_type text,
  p_club_ids uuid[] DEFAULT ARRAY[]::uuid[],
  p_subject text DEFAULT NULL,
  p_message text DEFAULT NULL,
  p_is_anonymous boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_full_name text;
  v_email text;
  v_roll_no text;
  v_section text;
  v_clean_type text := LOWER(TRIM(COALESCE(p_submission_type, '')));
  v_clean_msg text := TRIM(COALESCE(p_message, ''));
  v_clean_subject text := NULLIF(TRIM(COALESCE(p_subject, '')), '');
  v_resolved_ids uuid[] := ARRAY[]::uuid[];
  v_resolved_names text[] := ARRAY[]::text[];
  v_new_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF v_clean_type NOT IN ('support', 'suggestion') THEN
    RAISE EXCEPTION 'Invalid submission type.';
  END IF;

  IF LENGTH(v_clean_msg) < 5 THEN
    RAISE EXCEPTION 'Please enter a message with at least 5 characters.';
  END IF;

  -- For Contact Support, keep at most 1 club if supplied
  IF v_clean_type = 'support' AND p_club_ids IS NOT NULL AND cardinality(p_club_ids) > 1 THEN
    p_club_ids := ARRAY[p_club_ids[1]];
  END IF;

  IF p_club_ids IS NOT NULL AND cardinality(p_club_ids) > 0 THEN
    SELECT
      COALESCE(array_agg(c.id ORDER BY c.name), ARRAY[]::uuid[]),
      COALESCE(array_agg(c.name ORDER BY c.name), ARRAY[]::text[])
    INTO v_resolved_ids, v_resolved_names
    FROM public.clubs c
    WHERE c.id = ANY(p_club_ids);
  END IF;

  SELECT
    COALESCE(NULLIF(TRIM(p.full_name), ''), 'Campus User'),
    COALESCE(NULLIF(TRIM(p.email), ''), u.email),
    NULLIF(TRIM(p.roll_no), ''),
    p.section::text
  INTO v_full_name, v_email, v_roll_no, v_section
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  WHERE p.id = v_uid;

  INSERT INTO public.support_submissions (
    submission_type,
    club_ids,
    club_names,
    is_anonymous,
    public_submitter_id,
    display_name,
    display_email,
    display_roll_no,
    display_section,
    subject,
    message,
    status
  ) VALUES (
    v_clean_type,
    v_resolved_ids,
    v_resolved_names,
    COALESCE(p_is_anonymous, false),
    CASE WHEN COALESCE(p_is_anonymous, false) THEN NULL ELSE v_uid END,
    CASE WHEN COALESCE(p_is_anonymous, false) THEN 'Anonymous' ELSE COALESCE(v_full_name, 'Campus User') END,
    CASE WHEN COALESCE(p_is_anonymous, false) THEN NULL ELSE v_email END,
    CASE WHEN COALESCE(p_is_anonymous, false) THEN NULL ELSE v_roll_no END,
    CASE WHEN COALESCE(p_is_anonymous, false) THEN NULL ELSE v_section END,
    v_clean_subject,
    v_clean_msg,
    'pending'
  )
  RETURNING id INTO v_new_id;

  -- Store true identity in Developer-only vault table
  INSERT INTO public.support_submission_identities (
    submission_id,
    user_id,
    full_name,
    email,
    roll_no,
    section
  ) VALUES (
    v_new_id,
    v_uid,
    COALESCE(v_full_name, 'Campus User'),
    v_email,
    v_roll_no,
    v_section
  );

  RETURN v_new_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_help_support(text, uuid[], text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_help_support(text, uuid[], text, text, boolean) TO authenticated;
