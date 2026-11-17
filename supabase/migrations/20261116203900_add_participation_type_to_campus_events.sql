-- Migration: Add participation_type to campus_events
-- Timestamp: 2026-11-16 20:39:00

ALTER TABLE public.campus_events
ADD COLUMN IF NOT EXISTS participation_type TEXT CHECK (participation_type IN ('Individual', 'Team') OR participation_type IS NULL);

-- Create index for filtering by participation type
CREATE INDEX IF NOT EXISTS idx_campus_events_participation_type ON public.campus_events(participation_type);
