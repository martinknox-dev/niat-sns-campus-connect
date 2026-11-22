-- Migration: Create learning_resources schema and upvoting RPC
-- Timestamp: 2026-11-22 14:35:00

CREATE TABLE IF NOT EXISTS public.learning_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('youtube', 'pdf', 'article', 'drive')),
  url TEXT NOT NULL,
  subject_tag TEXT NOT NULL,
  semester_target TEXT DEFAULT 'ALL',
  upvotes_count INTEGER DEFAULT 0,
  upvoted_by UUID[] DEFAULT ARRAY[]::UUID[],
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for high-performance query execution
CREATE INDEX IF NOT EXISTS idx_learning_resources_created_by ON public.learning_resources(created_by);
CREATE INDEX IF NOT EXISTS idx_learning_resources_subject ON public.learning_resources(subject_tag);
CREATE INDEX IF NOT EXISTS idx_learning_resources_type ON public.learning_resources(resource_type);
CREATE INDEX IF NOT EXISTS idx_learning_resources_created_at ON public.learning_resources(created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE public.learning_resources ENABLE ROW LEVEL SECURITY;

-- 1. SELECT Policy: Everyone authenticated or anon can browse resources
CREATE POLICY "Public read for learning resources"
  ON public.learning_resources
  FOR SELECT
  USING (true);

-- 2. INSERT Policy: Authenticated students & authorities can share resources
CREATE POLICY "Authenticated users can insert learning resources"
  ON public.learning_resources
  FOR INSERT
  WITH CHECK (
    (SELECT auth.uid()) IS NOT NULL
    AND ((SELECT auth.uid()) = created_by OR public.is_developer())
  );

-- 3. UPDATE Policy: Resource author or Developer can update
CREATE POLICY "Authors or developers can update learning resources"
  ON public.learning_resources
  FOR UPDATE
  USING (
    (SELECT auth.uid()) = created_by OR public.is_developer()
  );

-- 4. DELETE Policy: Resource author, Faculty, or Developer can delete
CREATE POLICY "Authors, faculty, or developers can delete learning resources"
  ON public.learning_resources
  FOR DELETE
  USING (
    (SELECT auth.uid()) = created_by
    OR public.is_developer()
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (SELECT auth.uid()) AND system_role = 'faculty'
    )
  );

-- Atomic Upvoting Function with race-condition prevention
CREATE OR REPLACE FUNCTION public.toggle_resource_upvote(p_resource_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_upvoted_by UUID[];
  v_has_upvoted BOOLEAN;
  v_new_count INTEGER;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to upvote resources.';
  END IF;

  SELECT upvoted_by INTO v_upvoted_by
  FROM public.learning_resources
  WHERE id = p_resource_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Learning resource not found.';
  END IF;

  v_upvoted_by := COALESCE(v_upvoted_by, ARRAY[]::UUID[]);
  v_has_upvoted := v_user_id = ANY(v_upvoted_by);

  IF v_has_upvoted THEN
    v_upvoted_by := array_remove(v_upvoted_by, v_user_id);
  ELSE
    v_upvoted_by := array_append(v_upvoted_by, v_user_id);
  END IF;

  v_new_count := cardinality(v_upvoted_by);

  UPDATE public.learning_resources
  SET
    upvoted_by = v_upvoted_by,
    upvotes_count = v_new_count,
    updated_at = now()
  WHERE id = p_resource_id;

  RETURN jsonb_build_object(
    'upvoted', NOT v_has_upvoted,
    'upvotes_count', v_new_count
  );
END;
$$;

-- Grant execution to authenticated users
REVOKE EXECUTE ON FUNCTION public.toggle_resource_upvote(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_resource_upvote(UUID) TO authenticated;
