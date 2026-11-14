-- ==============================================================================
-- Migration: 20261114074100_create_user_devices.sql
-- Description: Create public.user_devices table with strict RLS and developer bypass
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.user_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_name TEXT NOT NULL,
  device_type TEXT NOT NULL DEFAULT 'desktop', -- 'desktop', 'mobile', 'tablet'
  browser TEXT,
  os TEXT,
  ip_address TEXT,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_current BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index foreign key and query columns
CREATE INDEX IF NOT EXISTS idx_user_devices_user_id ON public.user_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_user_devices_last_active ON public.user_devices(last_active_at DESC);

-- Enable RLS
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;

-- 1. SELECT: Users can view their own devices; developers can view all
DROP POLICY IF EXISTS "user_devices_select_own_or_dev" ON public.user_devices;
CREATE POLICY "user_devices_select_own_or_dev"
ON public.user_devices
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR public.is_developer()
);

-- 2. INSERT: Users can register their own devices; developers can register for any
DROP POLICY IF EXISTS "user_devices_insert_own_or_dev" ON public.user_devices;
CREATE POLICY "user_devices_insert_own_or_dev"
ON public.user_devices
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  OR public.is_developer()
);

-- 3. UPDATE: Users can update their own devices; developers can update any
DROP POLICY IF EXISTS "user_devices_update_own_or_dev" ON public.user_devices;
CREATE POLICY "user_devices_update_own_or_dev"
ON public.user_devices
FOR UPDATE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR public.is_developer()
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  OR public.is_developer()
);

-- 4. DELETE: Users can revoke their own devices; developers can revoke any
DROP POLICY IF EXISTS "user_devices_delete_own_or_dev" ON public.user_devices;
CREATE POLICY "user_devices_delete_own_or_dev"
ON public.user_devices
FOR DELETE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR public.is_developer()
);

-- Realtime publication for live session sync
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
      AND schemaname = 'public' 
      AND tablename = 'user_devices'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_devices;
  END IF;
END $$;
