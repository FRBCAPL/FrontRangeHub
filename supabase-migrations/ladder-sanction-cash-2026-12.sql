-- A cash BCA sanction fee always waits for an admin.
-- Approving it does not mark the player sanctioned and does not change ladder positions.
-- Run in Supabase → SQL Editor. Safe to run more than once.

CREATE OR REPLACE FUNCTION public.ladder_record_payment(
  p_amount numeric,
  p_payment_method text,
  p_description text,
  p_type text,
  p_notes text,
  p_status text,
  p_match_id text,
  p_tournament_registration_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_status text;
  v_type text;
  v_method text;
  v_completed int := 0;
  v_failed int := 0;
  v_rate numeric := 0;
  v_trust text := 'new';
BEGIN
  v_email := public.ladder_caller_email();
  IF v_email = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sign in required');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 10000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid amount');
  END IF;

  v_type := COALESCE(NULLIF(btrim(p_type), ''), 'other');
  v_method := lower(COALESCE(NULLIF(btrim(p_payment_method), ''), 'other'));

  SELECT count(*)::int INTO v_completed
  FROM public.ladder_payment_records
  WHERE player_email = v_email AND status = 'completed';

  SELECT count(*)::int INTO v_failed
  FROM public.ladder_payment_records
  WHERE player_email = v_email AND status = 'failed';

  IF v_completed > 0 THEN
    v_rate := (v_completed::numeric - v_failed::numeric) / v_completed::numeric;
  END IF;
  IF v_completed >= 10 AND v_rate >= 0.95 THEN
    v_trust := 'trusted';
  ELSIF v_completed >= 3 AND v_rate >= 0.8 THEN
    v_trust := 'verified';
  END IF;

  IF v_type IN ('credits_purchase', 'sanction') THEN
    v_status := 'pending_verification';
  ELSIF v_method IN ('square', 'credit_card', 'creditcard') THEN
    v_status := 'completed';
  ELSIF v_trust = 'new' THEN
    v_status := 'pending_verification';
  ELSE
    v_status := 'completed';
  END IF;

  INSERT INTO public.ladder_payment_records (
    legacy_mongo_id, player_email, amount, payment_method, description,
    payment_type, status, requires_verification, verified_by, verification_notes,
    notes, match_id, tournament_registration_id
  ) VALUES (
    'live-' || gen_random_uuid()::text,
    v_email,
    p_amount,
    v_method,
    COALESCE(NULLIF(btrim(p_description), ''), 'Ladder payment'),
    v_type,
    v_status,
    v_status = 'pending_verification',
    CASE WHEN v_status = 'completed' THEN 'system' ELSE NULL END,
    CASE WHEN v_status = 'completed' THEN 'Auto-approved for trusted user' ELSE 'Pending admin verification' END,
    NULLIF(btrim(COALESCE(p_notes, '')), ''),
    NULLIF(btrim(COALESCE(p_match_id, '')), ''),
    NULLIF(btrim(COALESCE(p_tournament_registration_id, '')), '')
  );

  RETURN jsonb_build_object(
    'success', true,
    'status', v_status,
    'requiresVerification', v_status = 'pending_verification',
    'payment', jsonb_build_object('status', v_status)
  );
END;
$$;
