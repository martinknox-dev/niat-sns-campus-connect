-- ==============================================================================
-- Migration: 20261120142000_create_user_fcm_tokens.sql
-- Description: Create public.user_fcm_tokens for Firebase Cloud Messaging push notifications
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.user_fcm_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  device_type TEXT NOT NULL DEFAULT 'web',
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_user_fcm_tokens_user_id ON public.user_fcm_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_fcm_tokens_token ON public.user_fcm_tokens(token);

-- Enable RLS
ALTER TABLE public.user_fcm_tokens ENABLE ROW LEVEL SECURITY;

-- 1. SELECT: Users can view their own tokens; authorized staff & developers can view all
DROP POLICY IF EXISTS "user_fcm_tokens_select_policy" ON public.user_fcm_tokens;
CREATE POLICY "user_fcm_tokens_select_policy"
ON public.user_fcm_tokens
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR public.is_developer()
);

-- 2. INSERT: Users can register their device push token
DROP POLICY IF EXISTS "user_fcm_tokens_insert_policy" ON public.user_fcm_tokens;
CREATE POLICY "user_fcm_tokens_insert_policy"
ON public.user_fcm_tokens
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  OR public.is_developer()
);

-- 3. UPDATE: Users can update their tokens
DROP POLICY IF EXISTS "user_fcm_tokens_update_policy" ON public.user_fcm_tokens;
CREATE POLICY "user_fcm_tokens_update_policy"
ON public.user_fcm_tokens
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

-- 4. DELETE: Users can remove device push tokens
DROP POLICY IF EXISTS "user_fcm_tokens_delete_policy" ON public.user_fcm_tokens;
CREATE POLICY "user_fcm_tokens_delete_policy"
ON public.user_fcm_tokens
FOR DELETE
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR public.is_developer()
);
