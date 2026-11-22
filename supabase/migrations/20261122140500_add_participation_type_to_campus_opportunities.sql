-- Migration: Add participation_type to campus_opportunities
-- Timestamp: 2026-11-22 14:05:00

ALTER TABLE public.campus_opportunities
ADD COLUMN IF NOT EXISTS participation_type TEXT CHECK (participation_type IN ('Individual', 'Team') OR participation_type IS NULL);

-- Create index for filtering by participation type
CREATE INDEX IF NOT EXISTS idx_campus_opportunities_participation_type ON public.campus_opportunities(participation_type);
