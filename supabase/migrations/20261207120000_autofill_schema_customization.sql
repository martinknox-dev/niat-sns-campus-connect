-- ============================================================================
-- Migration: Customizable Autofill Schema & Custom Student Field Values
-- ============================================================================

-- 1. Add JSONB storage on profiles for custom dynamic autofill fields
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS custom_autofill_values jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 2. Shared campus autofill form structure (categories + fields + options)
CREATE TABLE IF NOT EXISTS public.autofill_schema_config (
  id text PRIMARY KEY DEFAULT 'default',
  categories jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_autofill_schema_config_updated_by
  ON public.autofill_schema_config(updated_by);

ALTER TABLE public.autofill_schema_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read autofill schema"
  ON public.autofill_schema_config;
CREATE POLICY "Authenticated users can read autofill schema"
  ON public.autofill_schema_config
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Managers can insert autofill schema"
  ON public.autofill_schema_config;
CREATE POLICY "Managers can insert autofill schema"
  ON public.autofill_schema_config
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_developer()
    OR public.is_authorized_staff()
    OR public.caller_has_permission('action.forms.manage')
  );

DROP POLICY IF EXISTS "Managers can update autofill schema"
  ON public.autofill_schema_config;
CREATE POLICY "Managers can update autofill schema"
  ON public.autofill_schema_config
  FOR UPDATE
  TO authenticated
  USING (
    public.is_developer()
    OR public.is_authorized_staff()
    OR public.caller_has_permission('action.forms.manage')
  )
  WITH CHECK (
    public.is_developer()
    OR public.is_authorized_staff()
    OR public.caller_has_permission('action.forms.manage')
  );

DROP POLICY IF EXISTS "Developers can delete autofill schema"
  ON public.autofill_schema_config;
CREATE POLICY "Developers can delete autofill schema"
  ON public.autofill_schema_config
  FOR DELETE
  TO authenticated
  USING (public.is_developer());
