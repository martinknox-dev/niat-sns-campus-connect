-- Enforce single-club membership per student (1 user -> at most 1 club_memberships row)
-- Automatically clears previous club membership and leadership slot when switching clubs.

CREATE OR REPLACE FUNCTION public.trg_enforce_single_club_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_prev_sync text := current_setting('app.syncing_club_leadership', true);
BEGIN
  -- Clear any leadership slot this user holds in another club
  PERFORM set_config('app.syncing_club_leadership', 'on', true);

  UPDATE public.clubs
  SET
    president_id = CASE WHEN president_id = NEW.user_id THEN NULL ELSE president_id END,
    vice_president_id = CASE WHEN vice_president_id = NEW.user_id THEN NULL ELSE vice_president_id END
  WHERE id <> NEW.club_id
    AND (president_id = NEW.user_id OR vice_president_id = NEW.user_id);

  -- Remove existing membership row in any other club before inserting NEW row
  DELETE FROM public.club_memberships
  WHERE user_id = NEW.user_id
    AND club_id <> NEW.club_id;

  PERFORM set_config('app.syncing_club_leadership', COALESCE(v_prev_sync, 'off'), true);
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_enforce_single_club_membership ON public.club_memberships;
CREATE TRIGGER trg_enforce_single_club_membership
  BEFORE INSERT OR UPDATE OF club_id, user_id ON public.club_memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_enforce_single_club_membership();

-- Clean up any duplicate rows if any ever existed (keep most senior role / most recent)
DELETE FROM public.club_memberships cm
USING (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY user_id
           ORDER BY
             CASE role WHEN 'president' THEN 0 WHEN 'vice_president' THEN 1 ELSE 2 END,
             joined_at DESC
         ) AS rn
  FROM public.club_memberships
) ranked
WHERE cm.id = ranked.id
  AND ranked.rn > 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.club_memberships'::regclass
      AND conname = 'club_memberships_single_user_unique'
  ) THEN
    ALTER TABLE public.club_memberships
      ADD CONSTRAINT club_memberships_single_user_unique UNIQUE (user_id);
  END IF;
END $$;
