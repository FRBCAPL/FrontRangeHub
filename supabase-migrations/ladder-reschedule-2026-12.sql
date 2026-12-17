-- Ladder match reschedule. Run in Supabase → SQL Editor. Safe to run more than once.
-- Accepting a request changes that match's date and reschedule count only.
-- It does not change match status, winners, or ladder positions.
-- Older Mongo reschedule requests are not copied.

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS reschedule_count integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.match_reschedule_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES public.users(id),
  responding_user_id uuid NOT NULL REFERENCES public.users(id),
  current_match_date timestamptz,
  proposed_dates jsonb NOT NULL DEFAULT '[]'::jsonb,
  proposed_times jsonb NOT NULL DEFAULT '{}'::jsonb,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  response_note text,
  selected_date text,
  selected_time text,
  final_match_date timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT match_reschedule_status_ok CHECK (
    status IN ('pending', 'accepted', 'declined', 'countered', 'expired')
  )
);

CREATE INDEX IF NOT EXISTS match_reschedule_match_idx
  ON public.match_reschedule_requests (match_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS match_reschedule_one_pending
  ON public.match_reschedule_requests (match_id)
  WHERE status = 'pending';

ALTER TABLE public.match_reschedule_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.match_reschedule_requests FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.hub_caller_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id
  FROM public.users u
  WHERE u.id = auth.uid()
     OR (
       length(btrim(COALESCE(auth.jwt() ->> 'email', auth.jwt() -> 'user_metadata' ->> 'email', ''))) > 0
       AND lower(u.email) = lower(btrim(COALESCE(
         auth.jwt() ->> 'email',
         auth.jwt() -> 'user_metadata' ->> 'email',
         ''
       )))
     )
  ORDER BY (u.id = auth.uid()) DESC
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.hub_caller_user_id() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.request_match_reschedule(
  p_match_id uuid,
  p_proposed_dates jsonb,
  p_proposed_times jsonb,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid;
  v_match public.matches%ROWTYPE;
  v_other uuid;
  v_reason text;
  v_dates jsonb := '[]'::jsonb;
  v_date text;
  v_id uuid;
BEGIN
  v_caller := public.hub_caller_user_id();
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sign in again, then send the reschedule.');
  END IF;

  v_reason := left(btrim(COALESCE(p_reason, '')), 500);
  IF length(v_reason) < 5 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Please provide a reason (at least 5 characters).');
  END IF;

  IF jsonb_typeof(p_proposed_dates) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_proposed_dates) < 1
     OR jsonb_array_length(p_proposed_dates) > 5 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Add one to five proposed dates.');
  END IF;

  FOR v_date IN
    SELECT jsonb_array_elements_text(p_proposed_dates)
  LOOP
    IF v_date !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RETURN jsonb_build_object('success', false, 'error', 'Each proposed date must be a calendar day.');
    END IF;
    v_dates := v_dates || to_jsonb(v_date);
  END LOOP;

  SELECT * INTO v_match FROM public.matches WHERE id = p_match_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Match not found.');
  END IF;

  IF v_match.status IS DISTINCT FROM 'scheduled' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only a scheduled match can be rescheduled.');
  END IF;

  IF v_caller IS DISTINCT FROM v_match.winner_id AND v_caller IS DISTINCT FROM v_match.loser_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only the two players on this match can reschedule it.');
  END IF;

  IF COALESCE(v_match.reschedule_count, 0) >= 2 THEN
    RETURN jsonb_build_object('success', false, 'error', 'This match has already been rescheduled 2 times.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.match_reschedule_requests
    WHERE match_id = p_match_id AND status = 'pending'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'This match already has a reschedule waiting for a reply.');
  END IF;

  v_other := CASE
    WHEN v_caller = v_match.winner_id THEN v_match.loser_id
    ELSE v_match.winner_id
  END;

  IF v_other IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'This match is missing the other player.');
  END IF;

  INSERT INTO public.match_reschedule_requests (
    match_id, requested_by, responding_user_id, current_match_date,
    proposed_dates, proposed_times, reason, status, expires_at
  ) VALUES (
    p_match_id, v_caller, v_other, v_match.match_date,
    v_dates,
    CASE WHEN jsonb_typeof(p_proposed_times) = 'object' THEN p_proposed_times ELSE '{}'::jsonb END,
    v_reason, 'pending', now() + interval '3 days'
  )
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.list_my_reschedule_requests()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid;
  v_rows jsonb;
BEGIN
  v_caller := public.hub_caller_user_id();
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sign in again, then open your matches.', 'requests', '[]'::jsonb);
  END IF;

  UPDATE public.match_reschedule_requests
  SET status = 'expired', responded_at = now()
  WHERE status = 'pending'
    AND expires_at < now()
    AND (requested_by = v_caller OR responding_user_id = v_caller);

  SELECT COALESCE(jsonb_agg(item ORDER BY item->>'createdAt' DESC), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'id', r.id,
      'matchId', r.match_id,
      'status', r.status,
      'role', CASE WHEN r.responding_user_id = v_caller THEN 'respond' ELSE 'waiting' END,
      'reason', r.reason,
      'currentDate', r.current_match_date,
      'proposedDates', r.proposed_dates,
      'proposedTimes', r.proposed_times,
      'expiresAt', r.expires_at,
      'createdAt', r.created_at,
      'rescheduleCount', COALESCE(m.reschedule_count, 0),
      'requestedBy', jsonb_build_object(
        'firstName', asker.first_name,
        'lastName', asker.last_name
      ),
      'respondingPlayer', jsonb_build_object(
        'firstName', replier.first_name,
        'lastName', replier.last_name
      )
    ) AS item
    FROM public.match_reschedule_requests r
    JOIN public.matches m ON m.id = r.match_id
    JOIN public.users asker ON asker.id = r.requested_by
    JOIN public.users replier ON replier.id = r.responding_user_id
    WHERE r.status = 'pending'
      AND (r.requested_by = v_caller OR r.responding_user_id = v_caller)
  ) listed;

  RETURN jsonb_build_object('success', true, 'requests', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_match_reschedule(
  p_request_id uuid,
  p_action text,
  p_selected_date text,
  p_selected_time text,
  p_response_note text,
  p_counter_dates jsonb,
  p_counter_times jsonb,
  p_counter_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid;
  v_req public.match_reschedule_requests%ROWTYPE;
  v_action text;
  v_date text;
  v_time text;
  v_note text;
  v_ts timestamptz;
  v_dates jsonb := '[]'::jsonb;
  v_one text;
  v_new_id uuid;
  v_updated int;
BEGIN
  v_caller := public.hub_caller_user_id();
  IF v_caller IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sign in again, then reply to the reschedule.');
  END IF;

  SELECT * INTO v_req FROM public.match_reschedule_requests WHERE id = p_request_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Reschedule request not found.');
  END IF;

  IF v_req.status IS DISTINCT FROM 'pending' THEN
    RETURN jsonb_build_object('success', false, 'error', 'That reschedule was already answered.');
  END IF;

  IF v_caller IS DISTINCT FROM v_req.responding_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'The other player replies to this request.');
  END IF;

  IF v_req.expires_at < now() THEN
    UPDATE public.match_reschedule_requests
    SET status = 'expired', responded_at = now()
    WHERE id = v_req.id;
    RETURN jsonb_build_object('success', false, 'error', 'That reschedule request expired.');
  END IF;

  v_action := lower(btrim(COALESCE(p_action, '')));
  v_note := left(btrim(COALESCE(p_response_note, '')), 500);

  IF v_action = 'decline' THEN
    UPDATE public.match_reschedule_requests
    SET status = 'declined', response_note = NULLIF(v_note, ''), responded_at = now()
    WHERE id = v_req.id;
    RETURN jsonb_build_object('success', true, 'status', 'declined');
  END IF;

  IF v_action = 'accept' THEN
    v_date := btrim(COALESCE(p_selected_date, ''));
    IF v_date !~ '^\d{4}-\d{2}-\d{2}$' OR NOT (v_req.proposed_dates ? v_date) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Pick one of the proposed dates.');
    END IF;

    v_time := btrim(COALESCE(p_selected_time, ''));
    IF v_time !~ '^\d{2}:\d{2}$' THEN
      v_time := COALESCE(v_req.proposed_times ->> v_date, '12:00');
    END IF;
    IF v_time !~ '^\d{2}:\d{2}$' THEN
      v_time := '12:00';
    END IF;

    v_ts := (v_date || ' ' || v_time || ':00')::timestamp AT TIME ZONE 'America/Denver';

    UPDATE public.matches
    SET match_date = v_ts,
        reschedule_count = COALESCE(reschedule_count, 0) + 1
    WHERE id = v_req.match_id
      AND status = 'scheduled';

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated <> 1 THEN
      RETURN jsonb_build_object('success', false, 'error', 'The match is no longer scheduled, so the date was not changed.');
    END IF;

    UPDATE public.match_reschedule_requests
    SET status = 'accepted',
        selected_date = v_date,
        selected_time = v_time,
        final_match_date = v_ts,
        response_note = NULLIF(v_note, ''),
        responded_at = now()
    WHERE id = v_req.id;

    RETURN jsonb_build_object('success', true, 'status', 'accepted', 'matchDate', v_ts);
  END IF;

  IF v_action = 'counter' THEN
    IF jsonb_typeof(p_counter_dates) IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_counter_dates) < 1
       OR jsonb_array_length(p_counter_dates) > 5 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Add one to five counter dates.');
    END IF;

    FOR v_one IN
      SELECT jsonb_array_elements_text(p_counter_dates)
    LOOP
      IF v_one !~ '^\d{4}-\d{2}-\d{2}$' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Each counter date must be a calendar day.');
      END IF;
      v_dates := v_dates || to_jsonb(v_one);
    END LOOP;

    UPDATE public.match_reschedule_requests
    SET status = 'countered',
        response_note = NULLIF(left(btrim(COALESCE(p_counter_reason, '')), 500), ''),
        responded_at = now()
    WHERE id = v_req.id;

    INSERT INTO public.match_reschedule_requests (
      match_id, requested_by, responding_user_id, current_match_date,
      proposed_dates, proposed_times, reason, status, expires_at
    ) VALUES (
      v_req.match_id,
      v_caller,
      v_req.requested_by,
      v_req.current_match_date,
      v_dates,
      CASE WHEN jsonb_typeof(p_counter_times) = 'object' THEN p_counter_times ELSE '{}'::jsonb END,
      left(btrim(COALESCE(NULLIF(p_counter_reason, ''), 'Counter-proposal with different dates')), 500),
      'pending',
      now() + interval '3 days'
    )
    RETURNING id INTO v_new_id;

    RETURN jsonb_build_object('success', true, 'status', 'countered', 'id', v_new_id);
  END IF;

  RETURN jsonb_build_object('success', false, 'error', 'Unknown reschedule reply.');
END;
$$;

REVOKE ALL ON FUNCTION public.request_match_reschedule(uuid, jsonb, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_my_reschedule_requests() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.respond_match_reschedule(uuid, text, text, text, text, jsonb, jsonb, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.request_match_reschedule(uuid, jsonb, jsonb, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_reschedule_requests() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.respond_match_reschedule(uuid, text, text, text, text, jsonb, jsonb, text) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
