-- Extend public.profiles with unified student identity, academic, and auto-prefill columns
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS register_no TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS personal_email TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS dob TEXT,
  ADD COLUMN IF NOT EXISTS gender TEXT,
  ADD COLUMN IF NOT EXISTS department TEXT,
  ADD COLUMN IF NOT EXISTS batch_year TEXT,
  ADD COLUMN IF NOT EXISTS college_name TEXT NOT NULL DEFAULT 'SNS College of Technology',
  ADD COLUMN IF NOT EXISTS github_url TEXT,
  ADD COLUMN IF NOT EXISTS linkedin_url TEXT,
  ADD COLUMN IF NOT EXISTS portfolio_url TEXT,
  ADD COLUMN IF NOT EXISTS skills TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

-- Backfill college email from auth.users where profiles.email is currently NULL
UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id
  AND (p.email IS NULL OR btrim(p.email) = '');

-- Keep new users synced with email on future auth signups if handle_new_user doesn't set it
CREATE OR REPLACE FUNCTION public.sync_profile_email_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email IS NULL OR btrim(NEW.email) = '' THEN
    SELECT email INTO NEW.email FROM auth.users WHERE id = NEW.id;
  END IF;
  IF NEW.college_name IS NULL OR btrim(NEW.college_name) = '' THEN
    NEW.college_name := 'SNS College of Technology';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_profile_email_on_insert ON public.profiles;
CREATE TRIGGER trg_sync_profile_email_on_insert
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_email_on_insert();

COMMENT ON COLUMN public.profiles.register_no IS 'University Register Number for official compliance & exam forms.';
COMMENT ON COLUMN public.profiles.college_name IS 'Institution name used in form auto-prefill and TSV exports.';
COMMENT ON COLUMN public.profiles.skills IS 'Array of student technical skills/tags for hackathon matchmaking.';
