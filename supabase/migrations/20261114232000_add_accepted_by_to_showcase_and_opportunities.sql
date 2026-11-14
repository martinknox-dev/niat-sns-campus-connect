-- Migration: Add accepted_by column to campus_showcases and campus_opportunities
-- Timestamp: 2026-11-14 23:20:00

ALTER TABLE public.campus_showcases 
ADD COLUMN IF NOT EXISTS accepted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_campus_showcases_accepted_by ON public.campus_showcases(accepted_by);

ALTER TABLE public.campus_opportunities 
ADD COLUMN IF NOT EXISTS accepted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_campus_opportunities_accepted_by ON public.campus_opportunities(accepted_by);
