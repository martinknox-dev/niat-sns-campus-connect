-- Migration: Add tags column to public.campus_events
ALTER TABLE public.campus_events
  ADD COLUMN IF NOT EXISTS tags text[] DEFAULT '{}';

-- Create index on tags for fast array queries
CREATE INDEX IF NOT EXISTS idx_campus_events_tags ON public.campus_events USING GIN (tags);
