-- Add mother_email and father_email columns to public.profiles (personal_email & email already exist)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS mother_email TEXT,
  ADD COLUMN IF NOT EXISTS father_email TEXT;
