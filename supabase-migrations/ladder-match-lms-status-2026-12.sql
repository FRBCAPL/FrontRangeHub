-- Track whether a completed ladder match has been entered in the external LMS.
-- Run in Supabase → SQL Editor. Safe to run more than once.

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS lms_status text,
  ADD COLUMN IF NOT EXISTS lms_scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS lms_completed_at timestamptz;

ALTER TABLE public.matches
  DROP CONSTRAINT IF EXISTS matches_lms_status_ok;

ALTER TABLE public.matches
  ADD CONSTRAINT matches_lms_status_ok CHECK (
    lms_status IS NULL
    OR lms_status IN ('not_entered', 'scheduled', 'completed')
  );

-- Same admin match update, plus the LMS fields.
CREATE OR REPLACE FUNCTION public.update_match_admin(
  p_match_id uuid,
  p_updates jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_row_count int;
BEGIN
  SELECT COALESCE(is_admin, false) INTO v_is_admin
  FROM public.users
  WHERE id = auth.uid()
  LIMIT 1;

  IF NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized: admin only');
  END IF;

  UPDATE public.matches m
  SET
    match_date      = CASE WHEN p_updates ? 'match_date'      THEN (p_updates->>'match_date')::timestamptz ELSE m.match_date END,
    game_type       = CASE WHEN p_updates ? 'game_type'       THEN (p_updates->>'game_type')             ELSE m.game_type END,
    race_length     = CASE WHEN p_updates ? 'race_length'     THEN (p_updates->'race_length')::int       ELSE m.race_length END,
    status          = CASE WHEN p_updates ? 'status'          THEN (p_updates->>'status')               ELSE m.status END,
    score           = CASE WHEN p_updates ? 'score'           THEN (p_updates->>'score')                 ELSE m.score END,
    notes           = CASE WHEN p_updates ? 'notes'           THEN (p_updates->>'notes')                 ELSE m.notes END,
    location        = CASE WHEN p_updates ? 'location'        THEN (p_updates->>'location')             ELSE m.location END,
    winner_id       = CASE WHEN p_updates ? 'winner_id'       THEN (p_updates->>'winner_id')            ELSE m.winner_id END,
    loser_id        = CASE WHEN p_updates ? 'loser_id'        THEN (p_updates->>'loser_id')             ELSE m.loser_id END,
    winner_name     = CASE WHEN p_updates ? 'winner_name'     THEN (p_updates->>'winner_name')          ELSE m.winner_name END,
    loser_name      = CASE WHEN p_updates ? 'loser_name'      THEN (p_updates->>'loser_name')           ELSE m.loser_name END,
    winner_position = CASE WHEN p_updates ? 'winner_position' THEN (p_updates->'winner_position')::int ELSE m.winner_position END,
    loser_position  = CASE WHEN p_updates ? 'loser_position'  THEN (p_updates->'loser_position')::int  ELSE m.loser_position END,
    match_type      = CASE WHEN p_updates ? 'match_type'      THEN (p_updates->>'match_type')           ELSE m.match_type END,
    ladder_id       = CASE WHEN p_updates ? 'ladder_id'       THEN (p_updates->>'ladder_id')            ELSE m.ladder_id END,
    lms_status      = CASE WHEN p_updates ? 'lms_status'      THEN (p_updates->>'lms_status')           ELSE m.lms_status END,
    lms_scheduled_at = CASE WHEN p_updates ? 'lms_scheduled_at' THEN (p_updates->>'lms_scheduled_at')::timestamptz ELSE m.lms_scheduled_at END,
    lms_completed_at = CASE WHEN p_updates ? 'lms_completed_at' THEN (p_updates->>'lms_completed_at')::timestamptz ELSE m.lms_completed_at END
  WHERE m.id = p_match_id;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  IF v_row_count = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Match not found');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

NOTIFY pgrst, 'reload schema';
