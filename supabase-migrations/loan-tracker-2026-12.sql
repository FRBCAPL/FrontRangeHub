-- Personal loan tracker for the hub admin.
-- Run in Supabase → SQL Editor. Safe to run more than once.
-- Tables stay locked. The app talks through admin-only functions.

CREATE TABLE IF NOT EXISTS public.personal_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  lender text NOT NULL DEFAULT '',
  original_amount numeric(12,2) NOT NULL,
  current_balance numeric(12,2) NOT NULL,
  interest_rate numeric(7,4),
  payment_amount numeric(12,2),
  due_day integer,
  start_date date,
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT personal_loans_name_ok CHECK (length(btrim(name)) > 0),
  CONSTRAINT personal_loans_original_ok CHECK (original_amount >= 0),
  CONSTRAINT personal_loans_balance_ok CHECK (current_balance >= 0),
  CONSTRAINT personal_loans_payment_ok CHECK (payment_amount IS NULL OR payment_amount >= 0),
  CONSTRAINT personal_loans_due_day_ok CHECK (due_day IS NULL OR (due_day >= 1 AND due_day <= 31)),
  CONSTRAINT personal_loans_status_ok CHECK (status IN ('active', 'paid_off'))
);

CREATE TABLE IF NOT EXISTS public.personal_loan_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.personal_loans(id) ON DELETE CASCADE,
  paid_on date NOT NULL,
  amount numeric(12,2) NOT NULL,
  principal_amount numeric(12,2),
  interest_amount numeric(12,2),
  method text NOT NULL DEFAULT 'other',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT personal_loan_payments_amount_ok CHECK (amount > 0),
  CONSTRAINT personal_loan_payments_principal_ok CHECK (principal_amount IS NULL OR principal_amount >= 0),
  CONSTRAINT personal_loan_payments_interest_ok CHECK (interest_amount IS NULL OR interest_amount >= 0),
  CONSTRAINT personal_loan_payments_method_ok CHECK (
    method IN ('cash', 'check', 'transfer', 'card', 'other')
  )
);

CREATE INDEX IF NOT EXISTS personal_loans_status_name_idx
  ON public.personal_loans (status, name);

CREATE INDEX IF NOT EXISTS personal_loan_payments_loan_paid_idx
  ON public.personal_loan_payments (loan_id, paid_on DESC, created_at DESC);

ALTER TABLE public.personal_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_loan_payments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.personal_loans FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.personal_loan_payments FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.hub_caller_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE (
      COALESCE(u.is_admin, false)
      OR COALESCE(u.is_super_admin, false)
      OR COALESCE(u.is_platform_admin, false)
    )
    AND (
      u.id = auth.uid()
      OR (
        length(btrim(COALESCE(auth.jwt() ->> 'email', auth.jwt() -> 'user_metadata' ->> 'email', ''))) > 0
        AND lower(u.email) = lower(btrim(COALESCE(
          auth.jwt() ->> 'email',
          auth.jwt() -> 'user_metadata' ->> 'email',
          ''
        )))
      )
    )
  );
$$;

REVOKE ALL ON FUNCTION public.hub_caller_is_admin() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.personal_loans_list()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loans jsonb;
  v_payments jsonb;
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized: admin only');
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(l) ORDER BY l.status, l.name), '[]'::jsonb)
  INTO v_loans
  FROM public.personal_loans l;

  SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.paid_on DESC, p.created_at DESC), '[]'::jsonb)
  INTO v_payments
  FROM public.personal_loan_payments p;

  RETURN jsonb_build_object('success', true, 'loans', v_loans, 'payments', v_payments);
END;
$$;

CREATE OR REPLACE FUNCTION public.personal_loans_save_loan(p_loan jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_name text;
  v_row public.personal_loans%ROWTYPE;
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized: admin only');
  END IF;

  v_name := btrim(COALESCE(p_loan ->> 'name', ''));
  IF v_name = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Loan name is required.');
  END IF;

  BEGIN
    v_id := NULLIF(p_loan ->> 'id', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    v_id := NULL;
  END;

  IF v_id IS NULL THEN
    INSERT INTO public.personal_loans (
      name, lender, original_amount, current_balance, interest_rate,
      payment_amount, due_day, start_date, notes, status
    ) VALUES (
      v_name,
      btrim(COALESCE(p_loan ->> 'lender', '')),
      COALESCE((p_loan ->> 'original_amount')::numeric, 0),
      COALESCE((p_loan ->> 'current_balance')::numeric, (p_loan ->> 'original_amount')::numeric, 0),
      NULLIF(p_loan ->> 'interest_rate', '')::numeric,
      NULLIF(p_loan ->> 'payment_amount', '')::numeric,
      NULLIF(p_loan ->> 'due_day', '')::integer,
      NULLIF(p_loan ->> 'start_date', '')::date,
      COALESCE(p_loan ->> 'notes', ''),
      CASE WHEN COALESCE(p_loan ->> 'status', 'active') = 'paid_off' THEN 'paid_off' ELSE 'active' END
    )
    RETURNING * INTO v_row;
  ELSE
    UPDATE public.personal_loans SET
      name = v_name,
      lender = btrim(COALESCE(p_loan ->> 'lender', '')),
      original_amount = COALESCE((p_loan ->> 'original_amount')::numeric, original_amount),
      current_balance = COALESCE((p_loan ->> 'current_balance')::numeric, current_balance),
      interest_rate = NULLIF(p_loan ->> 'interest_rate', '')::numeric,
      payment_amount = NULLIF(p_loan ->> 'payment_amount', '')::numeric,
      due_day = NULLIF(p_loan ->> 'due_day', '')::integer,
      start_date = NULLIF(p_loan ->> 'start_date', '')::date,
      notes = COALESCE(p_loan ->> 'notes', ''),
      status = CASE WHEN COALESCE(p_loan ->> 'status', status) = 'paid_off' THEN 'paid_off' ELSE 'active' END,
      updated_at = now()
    WHERE id = v_id
    RETURNING * INTO v_row;

    IF v_row.id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Loan not found.');
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true, 'loan', to_jsonb(v_row));
END;
$$;

CREATE OR REPLACE FUNCTION public.personal_loans_delete_loan(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized: admin only');
  END IF;

  DELETE FROM public.personal_loans WHERE id = p_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Loan not found.');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.personal_loans_save_payment(p_payment jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_loan_id uuid;
  v_amount numeric(12,2);
  v_principal numeric(12,2);
  v_method text;
  v_apply boolean;
  v_row public.personal_loan_payments%ROWTYPE;
  v_loan public.personal_loans%ROWTYPE;
  v_old public.personal_loan_payments%ROWTYPE;
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized: admin only');
  END IF;

  BEGIN
    v_loan_id := (p_payment ->> 'loan_id')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN jsonb_build_object('success', false, 'error', 'Loan is required.');
  END;

  SELECT * INTO v_loan FROM public.personal_loans WHERE id = v_loan_id;
  IF v_loan.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Loan not found.');
  END IF;

  v_amount := COALESCE((p_payment ->> 'amount')::numeric, 0);
  IF v_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Payment amount must be more than zero.');
  END IF;

  v_principal := COALESCE(NULLIF(p_payment ->> 'principal_amount', '')::numeric, v_amount);
  v_method := COALESCE(NULLIF(p_payment ->> 'method', ''), 'other');
  IF v_method NOT IN ('cash', 'check', 'transfer', 'card', 'other') THEN
    v_method := 'other';
  END IF;
  v_apply := COALESCE((p_payment ->> 'apply_to_balance')::boolean, true);

  BEGIN
    v_id := NULLIF(p_payment ->> 'id', '')::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    v_id := NULL;
  END;

  IF v_id IS NULL THEN
    INSERT INTO public.personal_loan_payments (
      loan_id, paid_on, amount, principal_amount, interest_amount, method, notes
    ) VALUES (
      v_loan_id,
      COALESCE(NULLIF(p_payment ->> 'paid_on', '')::date, CURRENT_DATE),
      v_amount,
      v_principal,
      NULLIF(p_payment ->> 'interest_amount', '')::numeric,
      v_method,
      COALESCE(p_payment ->> 'notes', '')
    )
    RETURNING * INTO v_row;

    IF v_apply THEN
      UPDATE public.personal_loans SET
        current_balance = GREATEST(0, current_balance - v_principal),
        status = CASE WHEN GREATEST(0, current_balance - v_principal) = 0 THEN 'paid_off' ELSE status END,
        updated_at = now()
      WHERE id = v_loan_id
      RETURNING * INTO v_loan;
    END IF;
  ELSE
    SELECT * INTO v_old FROM public.personal_loan_payments WHERE id = v_id AND loan_id = v_loan_id;
    IF v_old.id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Payment not found.');
    END IF;

    UPDATE public.personal_loan_payments SET
      paid_on = COALESCE(NULLIF(p_payment ->> 'paid_on', '')::date, paid_on),
      amount = v_amount,
      principal_amount = v_principal,
      interest_amount = NULLIF(p_payment ->> 'interest_amount', '')::numeric,
      method = v_method,
      notes = COALESCE(p_payment ->> 'notes', ''),
      updated_at = now()
    WHERE id = v_id
    RETURNING * INTO v_row;
  END IF;

  RETURN jsonb_build_object('success', true, 'payment', to_jsonb(v_row), 'loan', to_jsonb(v_loan));
END;
$$;

CREATE OR REPLACE FUNCTION public.personal_loans_delete_payment(p_id uuid, p_restore_balance boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.personal_loan_payments%ROWTYPE;
  v_loan public.personal_loans%ROWTYPE;
  v_restore numeric(12,2);
BEGIN
  IF NOT public.hub_caller_is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authorized: admin only');
  END IF;

  SELECT * INTO v_row FROM public.personal_loan_payments WHERE id = p_id;
  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Payment not found.');
  END IF;

  DELETE FROM public.personal_loan_payments WHERE id = p_id;

  IF COALESCE(p_restore_balance, true) THEN
    v_restore := COALESCE(v_row.principal_amount, v_row.amount);
    UPDATE public.personal_loans SET
      current_balance = current_balance + v_restore,
      status = 'active',
      updated_at = now()
    WHERE id = v_row.loan_id
    RETURNING * INTO v_loan;
  ELSE
    SELECT * INTO v_loan FROM public.personal_loans WHERE id = v_row.loan_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'loan', to_jsonb(v_loan));
END;
$$;

REVOKE ALL ON FUNCTION public.personal_loans_list() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.personal_loans_save_loan(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.personal_loans_delete_loan(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.personal_loans_save_payment(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.personal_loans_delete_payment(uuid, boolean) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.personal_loans_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.personal_loans_save_loan(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.personal_loans_delete_loan(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.personal_loans_save_payment(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.personal_loans_delete_payment(uuid, boolean) TO authenticated;
