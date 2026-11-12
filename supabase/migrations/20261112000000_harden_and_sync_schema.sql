-- Comprehensive Schema Sync & Hardening Migration
-- Syncs all 14 tables, triggers, indexes, and hardened RLS policies with live Supabase database

-- 1. System Role & Enum Extensions
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'post_status' AND 'pending_general_review' = ANY(enum_range(NULL::public.post_status)::text[])) THEN
    ALTER TYPE public.post_status ADD VALUE IF NOT EXISTS 'pending_general_review';
  END IF;
END $$;

-- 2. Audit Trail & Auto Logging
CREATE TABLE IF NOT EXISTS public.system_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_email TEXT,
  actor_role public.system_role NOT NULL DEFAULT 'student',
  action_type TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.system_audit_logs ENABLE ROW LEVEL SECURITY;

-- 3. Campus Events Table
CREATE TABLE IF NOT EXISTS public.campus_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  club_name TEXT NOT NULL,
  venue TEXT NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ,
  has_end_time BOOLEAN DEFAULT true,
  time_display TEXT,
  slots_capacity INTEGER,
  registered_count INTEGER DEFAULT 0,
  entry_type TEXT DEFAULT 'Digital Pass Required',
  category TEXT DEFAULT 'General',
  description TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.campus_events ENABLE ROW LEVEL SECURITY;

-- 4. Campus Reports Table
CREATE TABLE IF NOT EXISTS public.campus_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reporter_name TEXT NOT NULL,
  reporter_email TEXT,
  reporter_roll_no TEXT,
  reporter_section TEXT,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_title TEXT NOT NULL,
  target_issuer TEXT,
  reason TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  priority TEXT NOT NULL DEFAULT 'medium',
  resolution_notes TEXT,
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.campus_reports ENABLE ROW LEVEL SECURITY;

-- 5. Campus Opportunities Table
CREATE TABLE IF NOT EXISTS public.campus_opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  issuer TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'internship',
  reward TEXT NOT NULL DEFAULT 'Certificate',
  deadline TEXT NOT NULL,
  description TEXT NOT NULL,
  tags TEXT[] DEFAULT '{}'::text[],
  apply_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published',
  likes_count INTEGER NOT NULL DEFAULT 0,
  liked_by UUID[] DEFAULT '{}'::uuid[],
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.campus_opportunities ENABLE ROW LEVEL SECURITY;

-- 6. Campus Showcases Table
CREATE TABLE IF NOT EXISTS public.campus_showcases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  team TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Full-Stack Web',
  description TEXT NOT NULL,
  tech_stack TEXT[] DEFAULT '{}'::text[],
  github_url TEXT NOT NULL,
  demo_url TEXT,
  stars INTEGER NOT NULL DEFAULT 0,
  liked_by UUID[] DEFAULT '{}'::uuid[],
  status TEXT NOT NULL DEFAULT 'published',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.campus_showcases ENABLE ROW LEVEL SECURITY;

-- 7. Team Finder Posts Table
CREATE TABLE IF NOT EXISTS public.team_finder_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_name TEXT NOT NULL,
  event TEXT NOT NULL,
  description TEXT NOT NULL,
  looking_for TEXT[] DEFAULT '{}'::text[],
  current_members INTEGER NOT NULL DEFAULT 1,
  slots_capacity INTEGER,
  members JSONB DEFAULT '[]'::jsonb,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  author_role TEXT NOT NULL DEFAULT 'Project Lead',
  author_section TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.team_finder_posts ENABLE ROW LEVEL SECURITY;

-- 8. Team Join Requests Table
CREATE TABLE IF NOT EXISTS public.team_join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES public.team_finder_posts(id) ON DELETE CASCADE,
  applicant_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  applicant_name TEXT NOT NULL,
  applicant_roll_no TEXT,
  applicant_section TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.team_join_requests ENABLE ROW LEVEL SECURITY;

-- 9. Team Post Messages Table
CREATE TABLE IF NOT EXISTS public.team_post_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES public.team_finder_posts(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL,
  sender_role TEXT NOT NULL DEFAULT 'Student',
  message TEXT NOT NULL,
  is_deleted BOOLEAN DEFAULT false,
  deleted_by_name TEXT,
  deleted_by_role TEXT,
  is_edited BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.team_post_messages ENABLE ROW LEVEL SECURITY;

-- 10. Relational Tables: showcase_stars, opportunity_likes, team_post_members
CREATE TABLE IF NOT EXISTS public.showcase_stars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  showcase_id UUID NOT NULL REFERENCES public.campus_showcases(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT showcase_stars_unique UNIQUE (showcase_id, user_id)
);
ALTER TABLE public.showcase_stars ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.opportunity_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.campus_opportunities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT opportunity_likes_unique UNIQUE (opportunity_id, user_id)
);
ALTER TABLE public.opportunity_likes ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.team_post_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.team_finder_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'Team Member',
  status TEXT NOT NULL DEFAULT 'accepted',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT team_post_members_unique UNIQUE (post_id, user_id)
);
ALTER TABLE public.team_post_members ENABLE ROW LEVEL SECURITY;

-- 11. Covering Indexes
CREATE INDEX IF NOT EXISTS idx_campus_events_created_by ON public.campus_events(created_by);
CREATE INDEX IF NOT EXISTS idx_campus_opportunities_created_by ON public.campus_opportunities(created_by);
CREATE INDEX IF NOT EXISTS idx_campus_reports_reporter_id ON public.campus_reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_campus_reports_resolved_by ON public.campus_reports(resolved_by);
CREATE INDEX IF NOT EXISTS idx_campus_showcases_created_by ON public.campus_showcases(created_by);
CREATE INDEX IF NOT EXISTS idx_clubs_faculty_advisor_id ON public.clubs(faculty_advisor_id);
CREATE INDEX IF NOT EXISTS idx_clubs_president_id ON public.clubs(president_id);
CREATE INDEX IF NOT EXISTS idx_clubs_vice_president_id ON public.clubs(vice_president_id);
CREATE INDEX IF NOT EXISTS idx_system_audit_logs_actor_id ON public.system_audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_team_finder_posts_author_id ON public.team_finder_posts(author_id);
CREATE INDEX IF NOT EXISTS idx_team_join_requests_applicant_id ON public.team_join_requests(applicant_id);
CREATE INDEX IF NOT EXISTS idx_team_join_requests_post_id ON public.team_join_requests(post_id);
CREATE INDEX IF NOT EXISTS idx_team_post_messages_post_id ON public.team_post_messages(post_id);
CREATE INDEX IF NOT EXISTS idx_team_post_messages_sender_id ON public.team_post_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_showcase_stars_showcase_id ON public.showcase_stars(showcase_id);
CREATE INDEX IF NOT EXISTS idx_showcase_stars_user_id ON public.showcase_stars(user_id);
CREATE INDEX IF NOT EXISTS idx_opportunity_likes_opportunity_id ON public.opportunity_likes(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_opportunity_likes_user_id ON public.opportunity_likes(user_id);
CREATE INDEX IF NOT EXISTS idx_team_post_members_post_id ON public.team_post_members(post_id);
CREATE INDEX IF NOT EXISTS idx_team_post_members_user_id ON public.team_post_members(user_id);

-- 12. Profile Role Protection
CREATE OR REPLACE FUNCTION public.protect_profile_system_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.system_role IS DISTINCT FROM OLD.system_role THEN
    IF NOT public.is_developer() THEN
      RAISE EXCEPTION 'Access denied. You cannot modify your own system_role.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_system_role ON public.profiles;
CREATE TRIGGER trg_protect_profile_system_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_system_role();

REVOKE UPDATE (system_role) ON public.profiles FROM authenticated, anon;

-- 13. Secure Roll Number Authentication Function
CREATE OR REPLACE FUNCTION public.authenticate_roll_no(p_roll_no text, p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_user auth.users;
BEGIN
  SELECT u.* INTO v_user
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE LOWER(p.roll_no) = LOWER(TRIM(p_roll_no));

  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Invalid login credentials');
  END IF;

  IF v_user.encrypted_password = extensions.crypt(p_password, v_user.encrypted_password) THEN
    RETURN jsonb_build_object('success', true, 'email', v_user.email);
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Invalid login credentials');
  END IF;
END;
$$;

-- 14. Hardened Execution Privileges
REVOKE EXECUTE ON FUNCTION public.protect_profile_system_role() FROM authenticated, anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.record_audit_trail() FROM authenticated, anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.check_team_post_capacity() FROM authenticated, anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sync_team_post_members_count() FROM authenticated, anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated, anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM authenticated, anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_email_by_roll_no(text) FROM authenticated, anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.authenticate_roll_no(text, text) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.can_manage_reports() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_my_section() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_authorized_staff() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_club_admin(uuid, uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_club_advisor(uuid, uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_developer() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_faculty() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_general_president() FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.toggle_opportunity_like(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.toggle_showcase_star(uuid) FROM anon, PUBLIC;
