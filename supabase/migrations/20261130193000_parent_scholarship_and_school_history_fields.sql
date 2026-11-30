-- Add parent socioeconomic, scholarship, loan, school category, and 7th-12th school history fields (items 30-65) to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS parent_occupation TEXT,
  ADD COLUMN IF NOT EXISTS parent_annual_income TEXT,
  ADD COLUMN IF NOT EXISTS pmss_scholarship_eligible TEXT,
  ADD COLUMN IF NOT EXISTS planning_educational_loan TEXT,
  ADD COLUMN IF NOT EXISTS school_category TEXT,
  ADD COLUMN IF NOT EXISTS school_civic_status TEXT,
  ADD COLUMN IF NOT EXISTS studied_8_to_12_in_tn TEXT,
  ADD COLUMN IF NOT EXISTS studied_rte_6_to_8_govt_9_to_12 TEXT,
  -- 7th Standard
  ADD COLUMN IF NOT EXISTS grade7_school_name TEXT,
  ADD COLUMN IF NOT EXISTS grade7_year_of_passing TEXT,
  ADD COLUMN IF NOT EXISTS grade7_state TEXT,
  ADD COLUMN IF NOT EXISTS grade7_district TEXT,
  ADD COLUMN IF NOT EXISTS grade7_block TEXT,
  -- 8th Standard
  ADD COLUMN IF NOT EXISTS grade8_school_name TEXT,
  ADD COLUMN IF NOT EXISTS grade8_year_of_passing TEXT,
  ADD COLUMN IF NOT EXISTS grade8_state TEXT,
  ADD COLUMN IF NOT EXISTS grade8_district TEXT,
  ADD COLUMN IF NOT EXISTS grade8_block TEXT,
  -- 9th Standard
  ADD COLUMN IF NOT EXISTS grade9_school_name TEXT,
  ADD COLUMN IF NOT EXISTS grade9_year_of_passing TEXT,
  ADD COLUMN IF NOT EXISTS grade9_district TEXT,
  ADD COLUMN IF NOT EXISTS grade9_state TEXT,
  -- 10th Standard
  ADD COLUMN IF NOT EXISTS grade10_school_name TEXT,
  ADD COLUMN IF NOT EXISTS grade10_year_of_passing TEXT,
  ADD COLUMN IF NOT EXISTS grade10_state TEXT,
  ADD COLUMN IF NOT EXISTS grade10_district TEXT,
  -- 11th Standard
  ADD COLUMN IF NOT EXISTS grade11_school_name TEXT,
  ADD COLUMN IF NOT EXISTS grade11_year_of_passing TEXT,
  ADD COLUMN IF NOT EXISTS grade11_state TEXT,
  ADD COLUMN IF NOT EXISTS grade11_district TEXT,
  ADD COLUMN IF NOT EXISTS grade11_block TEXT,
  -- 12th Standard
  ADD COLUMN IF NOT EXISTS grade12_school_name TEXT,
  ADD COLUMN IF NOT EXISTS grade12_year_of_passing TEXT,
  ADD COLUMN IF NOT EXISTS grade12_state TEXT,
  ADD COLUMN IF NOT EXISTS grade12_district TEXT,
  ADD COLUMN IF NOT EXISTS grade12_block TEXT;
