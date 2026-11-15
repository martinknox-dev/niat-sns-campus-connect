-- ==============================================================================
-- Migration: Create Classes and Class Representatives Schema
-- Description: Establishes Class as a first-class entity with cohort identity,
--              academic progression, faculty advisors, multi-CR assignment,
--              automated initial 1st-year student linking, and RLS policies.
-- ==============================================================================

-- 1. Create public.classes table
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department TEXT NOT NULL DEFAULT 'NIAT AI & ML',
  batch_label TEXT NOT NULL,
  section TEXT NOT NULL,
  current_year INTEGER NOT NULL DEFAULT 1 CHECK (current_year BETWEEN 1 AND 4),
  current_semester INTEGER NOT NULL DEFAULT 1 CHECK (current_semester BETWEEN 1 AND 8),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'graduated')),
  faculty_advisor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_classes_dept_batch_sec UNIQUE (department, batch_label, section)
);

CREATE INDEX IF NOT EXISTS idx_classes_batch_section ON public.classes(batch_label, section);
CREATE INDEX IF NOT EXISTS idx_classes_status ON public.classes(status);
CREATE INDEX IF NOT EXISTS idx_classes_advisor ON public.classes(faculty_advisor_id);

-- 2. Create public.class_representatives table
CREATE TABLE IF NOT EXISTS public.class_representatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_title TEXT NOT NULL DEFAULT 'Class Representative',
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_class_student UNIQUE (class_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_class_reps_class ON public.class_representatives(class_id);
CREATE INDEX IF NOT EXISTS idx_class_reps_student ON public.class_representatives(student_id);

-- 3. Add class_id foreign key to public.profiles with deletion restrict
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'class_id'
  ) THEN
    ALTER TABLE public.profiles
    ADD COLUMN class_id UUID REFERENCES public.classes(id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_class_id ON public.profiles(class_id);

-- 4. Seed initial 1st-year classes (Batch 2026–2030, Sections A and B)
INSERT INTO public.classes (department, batch_label, section, current_year, current_semester, status)
VALUES
  ('NIAT AI & ML', '2026–2030', 'A', 1, 1, 'active'),
  ('NIAT AI & ML', '2026–2030', 'B', 1, 1, 'active')
ON CONFLICT (department, batch_label, section) DO NOTHING;

-- 5. Auto-link existing student and student-leader accounts based on current section
UPDATE public.profiles p
SET class_id = c.id
FROM public.classes c
WHERE p.system_role IN ('student', 'president', 'vice_president')
  AND p.section::text = c.section
  AND c.batch_label = '2026–2030'
  AND p.class_id IS NULL;

-- 6. Enable Row Level Security (RLS)
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_representatives ENABLE ROW LEVEL SECURITY;

-- 7. Policies for public.classes
DROP POLICY IF EXISTS "classes_select_authenticated" ON public.classes;
CREATE POLICY "classes_select_authenticated" ON public.classes
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "classes_write_policy" ON public.classes;
CREATE POLICY "classes_write_policy" ON public.classes
  FOR ALL TO authenticated
  USING (public.is_developer() OR public.is_faculty())
  WITH CHECK (public.is_developer() OR public.is_faculty());

-- 8. Policies for public.class_representatives
DROP POLICY IF EXISTS "class_reps_select_authenticated" ON public.class_representatives;
CREATE POLICY "class_reps_select_authenticated" ON public.class_representatives
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "class_reps_write_policy" ON public.class_representatives;
CREATE POLICY "class_reps_write_policy" ON public.class_representatives
  FOR ALL TO authenticated
  USING (
    public.is_developer() OR
    public.is_faculty() OR
    public.is_general_president() OR
    EXISTS (
      SELECT 1 FROM public.club_memberships
      WHERE user_id = (SELECT auth.uid())
        AND role IN ('president', 'vice_president')
    )
  )
  WITH CHECK (
    public.is_developer() OR
    public.is_faculty() OR
    public.is_general_president() OR
    EXISTS (
      SELECT 1 FROM public.club_memberships
      WHERE user_id = (SELECT auth.uid())
        AND role IN ('president', 'vice_president')
    )
  );

-- 9. Aggregated Overview RPC: get_classes_overview()
CREATE OR REPLACE FUNCTION public.get_classes_overview()
RETURNS TABLE (
  id UUID,
  department TEXT,
  batch_label TEXT,
  section TEXT,
  current_year INTEGER,
  current_semester INTEGER,
  status TEXT,
  faculty_advisor_id UUID,
  advisor_name TEXT,
  advisor_email TEXT,
  student_count BIGINT,
  class_reps JSONB,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.department,
    c.batch_label,
    c.section,
    c.current_year,
    c.current_semester,
    c.status,
    c.faculty_advisor_id,
    p_adv.full_name AS advisor_name,
    NULL::text AS advisor_email,
    COALESCE(COUNT(DISTINCT p_stu.id), 0) AS student_count,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', cr.id,
            'student_id', cr.student_id,
            'student_name', p_cr.full_name,
            'student_roll_no', p_cr.roll_no,
            'role_title', cr.role_title
          )
        )
        FROM public.class_representatives cr
        JOIN public.profiles p_cr ON cr.student_id = p_cr.id
        WHERE cr.class_id = c.id
      ),
      '[]'::jsonb
    ) AS class_reps,
    c.created_at,
    c.updated_at
  FROM public.classes c
  LEFT JOIN public.profiles p_adv ON c.faculty_advisor_id = p_adv.id
  LEFT JOIN public.profiles p_stu ON c.id = p_stu.class_id
  GROUP BY c.id, p_adv.full_name
  ORDER BY c.batch_label DESC, c.section ASC;
$$;

REVOKE EXECUTE ON FUNCTION public.get_classes_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_classes_overview() TO authenticated;

-- 10. Promotion RPC: promote_class_academic_year()
CREATE OR REPLACE FUNCTION public.promote_class_academic_year(
  p_class_id UUID,
  p_new_year INTEGER,
  p_new_semester INTEGER,
  p_status TEXT DEFAULT 'active'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (public.is_developer() OR public.is_faculty()) THEN
    RAISE EXCEPTION 'Access denied. Developer or Faculty privileges required to promote academic progress.';
  END IF;

  UPDATE public.classes
  SET
    current_year = p_new_year,
    current_semester = p_new_semester,
    status = p_status,
    updated_at = NOW()
  WHERE id = p_class_id;

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.promote_class_academic_year(UUID, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_class_academic_year(UUID, INTEGER, INTEGER, TEXT) TO authenticated;

-- 11. Student Class Reassignment RPC: reassign_student_class()
CREATE OR REPLACE FUNCTION public.reassign_student_class(
  p_student_id UUID,
  p_target_class_id UUID
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_section TEXT;
BEGIN
  -- Permission check: Developer or Faculty required
  IF NOT (public.is_developer() OR public.is_faculty()) THEN
    RAISE EXCEPTION 'Access denied. Developer or Faculty privileges required to reassign class.';
  END IF;

  -- Verify target class exists and get section
  SELECT section INTO v_target_section
  FROM public.classes
  WHERE id = p_target_class_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target class does not exist.';
  END IF;

  -- Remove any existing CR record for this student (prevents dangling cross-section CR)
  DELETE FROM public.class_representatives
  WHERE student_id = p_student_id;

  -- Update student profile with new class and section
  UPDATE public.profiles
  SET
    class_id = p_target_class_id,
    section = CASE 
      WHEN UPPER(v_target_section) IN ('A', 'B') THEN UPPER(v_target_section)::public.user_section
      ELSE section
    END,
    updated_at = NOW()
  WHERE id = p_student_id;

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reassign_student_class(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reassign_student_class(UUID, UUID) TO authenticated;

