-- Record a BCA sanction card payment after Stripe confirms it.
-- Does not mark the player sanctioned and does not change ladder positions.
-- Run in Supabase → SQL Editor. Safe to run more than once.

CREATE OR REPLACE FUNCTION public.ladder_record_card_sanction(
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
      'stripe-' || btrim(p_external_payment_id),
      v_email,
      p_amount,
      'stripe',
      COALESCE(NULLIF(btrim(p_description), ''), 'BCA Sanctioning Fee'),
      'sanction',
      'completed',
      false,
      'system',
      'Card payment confirmed by Stripe. The sanction flag was not changed.',
      btrim(p_external_payment_id)
    );
  EXCEPTION
    WHEN unique_violation THEN
      RETURN jsonb_build_object('success', true, 'alreadyProcessed', true);
  END;

  RETURN jsonb_build_object('success', true, 'alreadyProcessed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.ladder_record_card_sanction(text, numeric, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ladder_record_card_sanction(text, numeric, text, text) TO service_role;
