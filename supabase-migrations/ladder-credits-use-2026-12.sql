-- Spend, record, and approve ladder credits on the copied balances.
-- Run in Supabase → SQL Editor. Safe to run more than once.
-- A player can spend only the signed-in email. A player cannot add their own credits.
-- Square purchases are added by the server after Square confirms the card payment.

-- One copied card payment was stored twice. Keep the earlier row.
-- The balance table is not changed.
DELETE FROM public.ladder_payment_records newer
USING public.ladder_payment_records earlier
WHERE newer.external_payment_id IS NOT NULL
  AND newer.external_payment_id = earlier.external_payment_id
  AND (
    newer.created_at > earlier.created_at
    OR (newer.created_at = earlier.created_at AND newer.id > earlier.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS ladder_payment_records_external_key
  ON public.ladder_payment_records (external_payment_id)
  WHERE external_payment_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.ladder_caller_email()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT lower(btrim(COALESCE(
    auth.jwt() ->> 'email',
    auth.jwt() -> 'user_metadata' ->> 'email',
    ''
  )));
$$;

CREATE OR REPLACE FUNCTION public.ladder_my_credits()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_balance numeric := 0;
  v_purchased numeric := 0;
  v_used numeric := 0;
  v_total int := 0;
  v_failed int := 0;
  v_rate numeric := 0;
  v_trust text := 'new';
  v_recent jsonb := '[]'::jsonb;
BEGIN
  v_email := public.ladder_caller_email();
  IF v_email = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sign in required');
  END IF;

  SELECT balance, total_purchased, total_used
    INTO v_balance, v_purchased, v_used
  FROM public.ladder_credit_balances
  WHERE player_email = v_email;

  SELECT count(*)::int,
         count(*) FILTER (WHERE status = 'failed')::int
    INTO v_total, v_failed
  FROM public.ladder_payment_records
  WHERE player_email = v_email
    AND status = 'completed';

  v_failed := COALESCE((
    SELECT count(*)::int
    FROM public.ladder_payment_records
    WHERE player_email = v_email AND status = 'failed'
  ), 0);

  IF v_total > 0 THEN
    v_rate := (v_total::numeric - v_failed::numeric) / v_total::numeric;
  END IF;
  IF v_total >= 10 AND v_rate >= 0.95 THEN
    v_trust := 'trusted';
  ELSIF v_total >= 3 AND v_rate >= 0.8 THEN
    v_trust := 'verified';
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(p)::jsonb), '[]'::jsonb)
    INTO v_recent
  FROM (
    SELECT id AS "_id",
           amount,
           payment_type AS type,
           status,
           payment_method AS "paymentMethod",
           description,
           notes,
           created_at AS "createdAt"
    FROM public.ladder_payment_records
    WHERE player_email = v_email
    ORDER BY created_at DESC
    LIMIT 10
  ) p;

  RETURN jsonb_build_object(
    'success', true,
    'credits', COALESCE(v_balance, 0),
    'totalPurchased', COALESCE(v_purchased, 0),
    'totalUsed', COALESCE(v_used, 0),
    'paymentHistory', jsonb_build_object(
      'totalPayments', v_total,
      'failedPayments', v_failed,
      'successRate', v_rate,
      'trustLevel', v_trust,
      'recentPayments', v_recent
    )
  );
END;
$$;

DROP FUNCTION IF EXISTS public.ladder_use_credits(numeric, text);

CREATE OR REPLACE FUNCTION public.ladder_use_credits(
  p_amount numeric,
  p_description text,
  p_type text DEFAULT 'match_fee'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_row public.ladder_credit_balances%ROWTYPE;
BEGIN
  v_email := public.ladder_caller_email();
  IF v_email = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sign in required');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 10000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid amount');
  END IF;
  IF COALESCE(NULLIF(btrim(p_type), ''), 'match_fee') NOT IN ('match_fee', 'tournament_entry') THEN
    p_type := 'match_fee';
  END IF;

  SELECT * INTO v_row
  FROM public.ladder_credit_balances
  WHERE player_email = v_email
  FOR UPDATE;

  IF NOT FOUND OR v_row.balance < p_amount THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Insufficient credits',
      'credits', COALESCE(v_row.balance, 0)
    );
  END IF;

  UPDATE public.ladder_credit_balances
  SET balance = balance - p_amount,
      total_used = total_used + p_amount,
      last_used_at = now(),
      updated_at = now()
  WHERE player_email = v_email
  RETURNING * INTO v_row;

  INSERT INTO public.ladder_payment_records (
    legacy_mongo_id, player_email, amount, payment_method, description,
    payment_type, status, requires_verification, verified_by, verification_notes
  ) VALUES (
    'live-' || gen_random_uuid()::text,
    v_email,
    p_amount,
    'credits',
    COALESCE(NULLIF(btrim(p_description), ''), 'Ladder credit payment'),
    COALESCE(NULLIF(btrim(p_type), ''), 'match_fee'),
    'completed',
    false,
    'system',
    'Paid with credits'
  );

  RETURN jsonb_build_object('success', true, 'credits', v_row.balance);
END;
$$;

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

CREATE OR REPLACE FUNCTION public.ladder_admin_pending_payments()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows jsonb;
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(p)::jsonb), '[]'::jsonb)
    INTO v_rows
  FROM (
    SELECT id AS "_id",
           player_email AS "playerEmail",
           amount,
           payment_type AS type,
           status,
           payment_method AS "paymentMethod",
           description,
           notes,
           match_id AS "matchId",
           created_at AS "createdAt"
    FROM public.ladder_payment_records
    WHERE status = 'pending_verification'
    ORDER BY created_at DESC
  ) p;

  RETURN jsonb_build_object('success', true, 'pendingPayments', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION public.ladder_admin_verify_payment(
  p_id uuid,
  p_verified boolean,
  p_notes text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.ladder_payment_records%ROWTYPE;
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;

  SELECT * INTO v_row
  FROM public.ladder_payment_records
  WHERE id = p_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Payment not found');
  END IF;
  IF v_row.status <> 'pending_verification' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Payment is not pending');
  END IF;

  UPDATE public.ladder_payment_records
  SET status = CASE WHEN p_verified THEN 'completed' ELSE 'failed' END,
      verified_by = 'admin',
      verification_notes = COALESCE(NULLIF(btrim(p_notes), ''), CASE WHEN p_verified THEN 'Verified by admin' ELSE 'Rejected by admin' END),
      verified_at = now(),
      updated_at = now()
  WHERE id = p_id;

  IF p_verified AND v_row.payment_type = 'credits_purchase' THEN
    INSERT INTO public.ladder_credit_balances (
      player_email, balance, total_purchased, total_used, last_purchase_at
    ) VALUES (
      v_row.player_email, v_row.amount, v_row.amount, 0, now()
    )
    ON CONFLICT (player_email) DO UPDATE
    SET balance = public.ladder_credit_balances.balance + EXCLUDED.balance,
        total_purchased = public.ladder_credit_balances.total_purchased + EXCLUDED.total_purchased,
        last_purchase_at = now(),
        updated_at = now();
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.ladder_add_square_credits(
  p_email text,
  p_amount numeric,
  p_external_payment_id text,
  p_description text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized');
  END IF;
  v_email := lower(btrim(COALESCE(p_email, '')));
  IF v_email = '' OR p_external_payment_id IS NULL OR btrim(p_external_payment_id) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Missing payment');
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 10000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid amount');
  END IF;

  BEGIN
    INSERT INTO public.ladder_payment_records (
      legacy_mongo_id, player_email, amount, payment_method, description,
      payment_type, status, requires_verification, verified_by, verification_notes,
      external_payment_id
    ) VALUES (
      'square-' || btrim(p_external_payment_id),
      v_email,
      p_amount,
      'square',
      COALESCE(NULLIF(btrim(p_description), ''), 'Credits purchase'),
      'credits_purchase',
      'completed',
      false,
      'system',
      'Credits added after Square confirmed the card payment',
      btrim(p_external_payment_id)
    );
  EXCEPTION
    WHEN unique_violation THEN
      RETURN jsonb_build_object('success', true, 'alreadyProcessed', true);
  END;

  INSERT INTO public.ladder_credit_balances (
    player_email, balance, total_purchased, total_used, last_purchase_at
  ) VALUES (
    v_email, p_amount, p_amount, 0, now()
  )
  ON CONFLICT (player_email) DO UPDATE
  SET balance = public.ladder_credit_balances.balance + EXCLUDED.balance,
      total_purchased = public.ladder_credit_balances.total_purchased + EXCLUDED.total_purchased,
      last_purchase_at = now(),
      updated_at = now();

  RETURN jsonb_build_object('success', true, 'alreadyProcessed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.ladder_caller_email() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ladder_my_credits() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ladder_use_credits(numeric, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ladder_record_payment(numeric, text, text, text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ladder_admin_pending_payments() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ladder_admin_verify_payment(uuid, boolean, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ladder_add_square_credits(text, numeric, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.ladder_my_credits() TO authenticated;
GRANT EXECUTE ON FUNCTION public.ladder_use_credits(numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ladder_record_payment(numeric, text, text, text, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ladder_admin_pending_payments() TO authenticated;
GRANT EXECUTE ON FUNCTION public.ladder_admin_verify_payment(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ladder_add_square_credits(text, numeric, text, text) TO service_role;
