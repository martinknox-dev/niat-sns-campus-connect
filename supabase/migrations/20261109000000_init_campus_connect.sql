-- 1. Create Enums idempotently
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_section') THEN
    CREATE TYPE public.user_section AS ENUM ('A', 'B');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'system_role') THEN
    CREATE TYPE public.system_role AS ENUM ('student', 'faculty', 'developer');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'club_role') THEN
    CREATE TYPE public.club_role AS ENUM ('member', 'core_lead', 'vice_president', 'president');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'target_audience') THEN
    CREATE TYPE public.target_audience AS ENUM ('ALL', 'A', 'B');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'post_status') THEN
    CREATE TYPE public.post_status AS ENUM ('pending_faculty_review', 'published', 'archived');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'form_status') THEN
    CREATE TYPE public.form_status AS ENUM ('pending', 'submitted');
  END IF;
END $$;

-- 2. Tables & Constraints

-- Profiles table (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  roll_no TEXT UNIQUE NOT NULL,
  section public.user_section NOT NULL,
  system_role public.system_role NOT NULL DEFAULT 'student',
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Clubs table
CREATE TABLE IF NOT EXISTS public.clubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  logo_url TEXT,
  faculty_advisor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Club memberships table
CREATE TABLE IF NOT EXISTS public.club_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.club_role NOT NULL DEFAULT 'member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT club_memberships_club_user_unique UNIQUE (club_id, user_id)
);

-- Notices table
CREATE TABLE IF NOT EXISTS public.notices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id UUID NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  circular_no TEXT,
  content TEXT NOT NULL,
  target_section public.target_audience NOT NULL DEFAULT 'ALL',
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  status public.post_status NOT NULL DEFAULT 'pending_faculty_review',
  session_specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Compliance forms table
CREATE TABLE IF NOT EXISTS public.compliance_forms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  issuer_name TEXT NOT NULL,
  deadline TIMESTAMPTZ NOT NULL,
  target_section public.target_audience NOT NULL DEFAULT 'ALL',
  prefill_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- User form submissions table
CREATE TABLE IF NOT EXISTS public.user_form_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id UUID NOT NULL REFERENCES public.compliance_forms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT user_form_submissions_form_user_unique UNIQUE (form_id, user_id)
);

-- Helpful performance indexes
CREATE INDEX IF NOT EXISTS idx_club_memberships_club_id ON public.club_memberships(club_id);
CREATE INDEX IF NOT EXISTS idx_club_memberships_user_id ON public.club_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_notices_club_id ON public.notices(club_id);
CREATE INDEX IF NOT EXISTS idx_notices_author_id ON public.notices(author_id);
CREATE INDEX IF NOT EXISTS idx_notices_status_target ON public.notices(status, target_section);
CREATE INDEX IF NOT EXISTS idx_compliance_forms_target_section ON public.compliance_forms(target_section);
CREATE INDEX IF NOT EXISTS idx_user_form_submissions_user_id ON public.user_form_submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_form_submissions_form_id ON public.user_form_submissions(form_id);

-- 3. Security Definer Helper Functions (prevents recursive RLS and optimizes role checks)

CREATE OR REPLACE FUNCTION public.is_developer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT system_role = 'developer' FROM public.profiles WHERE id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.get_my_section()
RETURNS public.user_section
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT section FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_club_admin(check_club_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.club_memberships
    WHERE club_id = check_club_id
      AND user_id = check_user_id
      AND role IN ('president', 'vice_president')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_club_advisor(check_club_id UUID, check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clubs
    WHERE id = check_club_id
      AND faculty_advisor_id = check_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.get_email_by_roll_no(p_roll_no TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
BEGIN
  SELECT u.email INTO v_email
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE LOWER(p.roll_no) = LOWER(TRIM(p_roll_no));

  RETURN v_email;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_email_by_roll_no(TEXT) TO anon, authenticated;

-- 4. Auto-Profile Creation Trigger from auth.users

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_roll_no TEXT;
  v_section public.user_section;
  v_system_role public.system_role;
  v_avatar_url TEXT;
BEGIN
  v_full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    'Student'
  );

  v_roll_no := COALESCE(
    NEW.raw_user_meta_data->>'roll_no',
    'TEMP-' || SUBSTRING(NEW.id::text, 1, 8)
  );

  BEGIN
    v_section := (NEW.raw_user_meta_data->>'section')::public.user_section;
  EXCEPTION WHEN OTHERS THEN
    v_section := 'A'::public.user_section;
  END;

  BEGIN
    v_system_role := (NEW.raw_user_meta_data->>'system_role')::public.system_role;
  EXCEPTION WHEN OTHERS THEN
    v_system_role := 'student'::public.system_role;
  END;

  v_avatar_url := NEW.raw_user_meta_data->>'avatar_url';

  INSERT INTO public.profiles (
    id,
    full_name,
    roll_no,
    section,
    system_role,
    avatar_url
  ) VALUES (
    NEW.id,
    v_full_name,
    v_roll_no,
    v_section,
    v_system_role,
    v_avatar_url
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    roll_no = EXCLUDED.roll_no,
    section = EXCLUDED.section,
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 5. Row-Level Security (RLS)

-- Enable RLS on every table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compliance_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_form_submissions ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
DROP POLICY IF EXISTS "Profiles are readable by authenticated users" ON public.profiles;
CREATE POLICY "Profiles are readable by authenticated users"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_developer())
  WITH CHECK (auth.uid() = id OR public.is_developer());

DROP POLICY IF EXISTS "Users or developers can insert profiles" ON public.profiles;
CREATE POLICY "Users or developers can insert profiles"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id OR public.is_developer());

DROP POLICY IF EXISTS "Developers can delete profiles" ON public.profiles;
CREATE POLICY "Developers can delete profiles"
  ON public.profiles FOR DELETE
  TO authenticated
  USING (public.is_developer());

-- Clubs Policies
DROP POLICY IF EXISTS "Clubs are readable by authenticated users" ON public.clubs;
CREATE POLICY "Clubs are readable by authenticated users"
  ON public.clubs FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Club advisors or developers can update clubs" ON public.clubs;
CREATE POLICY "Club advisors or developers can update clubs"
  ON public.clubs FOR UPDATE
  TO authenticated
  USING (faculty_advisor_id = auth.uid() OR public.is_club_admin(id, auth.uid()) OR public.is_developer())
  WITH CHECK (faculty_advisor_id = auth.uid() OR public.is_club_admin(id, auth.uid()) OR public.is_developer());

DROP POLICY IF EXISTS "Developers can insert clubs" ON public.clubs;
CREATE POLICY "Developers can insert clubs"
  ON public.clubs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_developer());

DROP POLICY IF EXISTS "Developers can delete clubs" ON public.clubs;
CREATE POLICY "Developers can delete clubs"
  ON public.clubs FOR DELETE
  TO authenticated
  USING (public.is_developer());

-- Club Memberships Policies
DROP POLICY IF EXISTS "Club memberships are readable by authenticated users" ON public.club_memberships;
CREATE POLICY "Club memberships are readable by authenticated users"
  ON public.club_memberships FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Club admins or developers can manage memberships" ON public.club_memberships;
CREATE POLICY "Club admins or developers can manage memberships"
  ON public.club_memberships FOR INSERT
  TO authenticated
  WITH CHECK (public.is_club_admin(club_id, auth.uid()) OR public.is_developer());

DROP POLICY IF EXISTS "Club admins or developers can update memberships" ON public.club_memberships;
CREATE POLICY "Club admins or developers can update memberships"
  ON public.club_memberships FOR UPDATE
  TO authenticated
  USING (public.is_club_admin(club_id, auth.uid()) OR public.is_developer())
  WITH CHECK (public.is_club_admin(club_id, auth.uid()) OR public.is_developer());

DROP POLICY IF EXISTS "Admins or members can remove memberships" ON public.club_memberships;
CREATE POLICY "Admins or members can remove memberships"
  ON public.club_memberships FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_club_admin(club_id, auth.uid()) OR public.is_developer());

-- Notices Policies
DROP POLICY IF EXISTS "Students can view published notices for their section" ON public.notices;
CREATE POLICY "Students can view published notices for their section"
  ON public.notices FOR SELECT
  TO authenticated
  USING (
    (status = 'published' AND (target_section = 'ALL' OR target_section::text = public.get_my_section()::text))
    OR public.is_club_admin(club_id, auth.uid())
    OR public.is_club_advisor(club_id, auth.uid())
    OR author_id = auth.uid()
    OR public.is_developer()
  );

DROP POLICY IF EXISTS "Club admins or developers can insert notices" ON public.notices;
CREATE POLICY "Club admins or developers can insert notices"
  ON public.notices FOR INSERT
  TO authenticated
  WITH CHECK (public.is_club_admin(club_id, auth.uid()) OR public.is_developer());

DROP POLICY IF EXISTS "Club admins, advisors, authors, or developers can update notices" ON public.notices;
CREATE POLICY "Club admins, advisors, authors, or developers can update notices"
  ON public.notices FOR UPDATE
  TO authenticated
  USING (
    public.is_club_admin(club_id, auth.uid())
    OR public.is_club_advisor(club_id, auth.uid())
    OR author_id = auth.uid()
    OR public.is_developer()
  )
  WITH CHECK (
    public.is_club_admin(club_id, auth.uid())
    OR public.is_club_advisor(club_id, auth.uid())
    OR author_id = auth.uid()
    OR public.is_developer()
  );

DROP POLICY IF EXISTS "Club admins or developers can delete notices" ON public.notices;
CREATE POLICY "Club admins or developers can delete notices"
  ON public.notices FOR DELETE
  TO authenticated
  USING (public.is_club_admin(club_id, auth.uid()) OR public.is_developer());

-- Compliance Forms Policies
DROP POLICY IF EXISTS "Forms readable by target audience" ON public.compliance_forms;
CREATE POLICY "Forms readable by target audience"
  ON public.compliance_forms FOR SELECT
  TO authenticated
  USING (
    target_section = 'ALL'
    OR target_section::text = public.get_my_section()::text
    OR public.is_developer()
  );

DROP POLICY IF EXISTS "Developers can insert compliance forms" ON public.compliance_forms;
CREATE POLICY "Developers can insert compliance forms"
  ON public.compliance_forms FOR INSERT
  TO authenticated
  WITH CHECK (public.is_developer());

DROP POLICY IF EXISTS "Developers can update compliance forms" ON public.compliance_forms;
CREATE POLICY "Developers can update compliance forms"
  ON public.compliance_forms FOR UPDATE
  TO authenticated
  USING (public.is_developer())
  WITH CHECK (public.is_developer());

DROP POLICY IF EXISTS "Developers can delete compliance forms" ON public.compliance_forms;
CREATE POLICY "Developers can delete compliance forms"
  ON public.compliance_forms FOR DELETE
  TO authenticated
  USING (public.is_developer());

-- User Form Submissions Policies
DROP POLICY IF EXISTS "Users can read own submissions" ON public.user_form_submissions;
CREATE POLICY "Users can read own submissions"
  ON public.user_form_submissions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_developer());

DROP POLICY IF EXISTS "Users can create own submissions" ON public.user_form_submissions;
CREATE POLICY "Users can create own submissions"
  ON public.user_form_submissions FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.is_developer());

DROP POLICY IF EXISTS "Users can update own submissions" ON public.user_form_submissions;
CREATE POLICY "Users can update own submissions"
  ON public.user_form_submissions FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_developer())
  WITH CHECK (user_id = auth.uid() OR public.is_developer());

DROP POLICY IF EXISTS "Users can delete own submissions" ON public.user_form_submissions;
CREATE POLICY "Users can delete own submissions"
  ON public.user_form_submissions FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_developer());

-- 6. Seed Data (Initial starter clubs)
INSERT INTO public.clubs (name, slug, description)
VALUES 
  ('ACM Student Chapter', 'acm-student-chapter', 'Advancing computing as a science & profession at NIAT x SNSCT.'),
  ('Robotics & Automation Club (NIAT)', 'robotics-automation-club', 'Autonomous systems, hardware engineering, and bot building.'),
  ('Design & Innovation Guild', 'design-innovation-guild', 'UI/UX design systems, creative computing, and product craftsmanship.'),
  ('NullByte Security Club', 'nullbyte-security-club', 'Cybersecurity, penetration testing, CTF challenges, and defensive protocols.')
ON CONFLICT (slug) DO NOTHING;
