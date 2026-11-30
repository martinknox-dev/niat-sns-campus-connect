-- Add Block columns for 9th & 10th standards and Last Name columns for Student, Mother, and Father
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS student_last_name TEXT,
  ADD COLUMN IF NOT EXISTS mother_last_name TEXT,
  ADD COLUMN IF NOT EXISTS father_last_name TEXT,
  ADD COLUMN IF NOT EXISTS grade9_block TEXT,
  ADD COLUMN IF NOT EXISTS grade10_block TEXT;
