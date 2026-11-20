-- Migration: Create event registrations and attendance management
-- Timestamp: 20261119194500

-- Create event_registrations table
CREATE TABLE IF NOT EXISTS public.event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.campus_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pass_code text NOT NULL,
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'waitlist', 'attended', 'cancelled')),
  registered_at timestamp with time zone NOT NULL DEFAULT now(),
  attended_at timestamp with time zone,
  checked_in_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes text,
  CONSTRAINT uq_event_user UNIQUE (event_id, user_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_event_reg_event ON public.event_registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_event_reg_user ON public.event_registrations(user_id);
CREATE INDEX IF NOT EXISTS idx_event_reg_pass_code ON public.event_registrations(pass_code);

-- Enable RLS
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;

-- 1. SELECT policy: Users can view their own registrations; authorities/developers can view all
DROP POLICY IF EXISTS "Event registrations select policy" ON public.event_registrations;
CREATE POLICY "Event registrations select policy"
ON public.event_registrations
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR is_authorized_staff()
  OR is_developer()
);

-- 2. INSERT policy: Users can register themselves; authorities can register attendees
DROP POLICY IF EXISTS "Event registrations insert policy" ON public.event_registrations;
CREATE POLICY "Event registrations insert policy"
ON public.event_registrations
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  OR is_authorized_staff()
  OR is_developer()
);

-- 3. UPDATE policy: Users can cancel their own; authorities can mark attendance
DROP POLICY IF EXISTS "Event registrations update policy" ON public.event_registrations;
CREATE POLICY "Event registrations update policy"
ON public.event_registrations
FOR UPDATE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR is_authorized_staff()
  OR is_developer()
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  OR is_authorized_staff()
  OR is_developer()
);

-- 4. DELETE policy: Users can delete their own; authorities can delete any
DROP POLICY IF EXISTS "Event registrations delete policy" ON public.event_registrations;
CREATE POLICY "Event registrations delete policy"
ON public.event_registrations
FOR DELETE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR is_authorized_staff()
  OR is_developer()
);

-- 5. Trigger function to keep campus_events.registered_count in sync
CREATE OR REPLACE FUNCTION public.sync_event_registration_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_event_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_event_id := OLD.event_id;
  ELSE
    target_event_id := NEW.event_id;
  END IF;

  UPDATE public.campus_events
  SET registered_count = (
    SELECT COUNT(*)::integer
    FROM public.event_registrations
    WHERE event_id = target_event_id
      AND status IN ('registered', 'attended')
  )
  WHERE id = target_event_id;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_event_registrations_sync_count ON public.event_registrations;
CREATE TRIGGER trg_event_registrations_sync_count
AFTER INSERT OR UPDATE OR DELETE ON public.event_registrations
FOR EACH ROW
EXECUTE FUNCTION public.sync_event_registration_count();
