-- Add created_by and created_by_name to compliance_forms
ALTER TABLE public.compliance_forms
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_name TEXT;

CREATE INDEX IF NOT EXISTS idx_compliance_forms_created_by ON public.compliance_forms(created_by);
