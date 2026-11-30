-- Add institutional student, parent, address, community, and Drive document link fields to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS student_first_name TEXT,
  ADD COLUMN IF NOT EXISTS mother_full_name TEXT,
  ADD COLUMN IF NOT EXISTS mother_first_name TEXT,
  ADD COLUMN IF NOT EXISTS mother_name TEXT,
  ADD COLUMN IF NOT EXISTS mother_phone TEXT,
  ADD COLUMN IF NOT EXISTS father_full_name TEXT,
  ADD COLUMN IF NOT EXISTS father_first_name TEXT,
  ADD COLUMN IF NOT EXISTS father_name TEXT,
  ADD COLUMN IF NOT EXISTS father_phone TEXT,
  ADD COLUMN IF NOT EXISTS branch TEXT,
  ADD COLUMN IF NOT EXISTS qualifying_exam TEXT,
  ADD COLUMN IF NOT EXISTS aadhar_number TEXT,
  ADD COLUMN IF NOT EXISTS communication_address TEXT,
  ADD COLUMN IF NOT EXISTS state TEXT,
  ADD COLUMN IF NOT EXISTS district TEXT,
  ADD COLUMN IF NOT EXISTS taluk TEXT,
  ADD COLUMN IF NOT EXISTS communication_pincode TEXT,
  ADD COLUMN IF NOT EXISTS native_district TEXT,
  ADD COLUMN IF NOT EXISTS permanent_address TEXT,
  ADD COLUMN IF NOT EXISTS civic_status TEXT,
  ADD COLUMN IF NOT EXISTS mother_tongue TEXT,
  ADD COLUMN IF NOT EXISTS nationality TEXT DEFAULT 'Indian',
  ADD COLUMN IF NOT EXISTS nativity TEXT,
  ADD COLUMN IF NOT EXISTS religion TEXT,
  ADD COLUMN IF NOT EXISTS community_name TEXT,
  ADD COLUMN IF NOT EXISTS caste_name TEXT,
  ADD COLUMN IF NOT EXISTS community_certificate_no TEXT,
  ADD COLUMN IF NOT EXISTS profile_pic_drive_url TEXT,
  ADD COLUMN IF NOT EXISTS sign_pic_drive_url TEXT;

UPDATE public.profiles
SET nationality = 'Indian'
WHERE nationality IS NULL;
