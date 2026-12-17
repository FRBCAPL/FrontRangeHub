-- Home for ladder credit balances and the payment records that explain them.
-- Run in Supabase → SQL Editor. Safe to run more than once.
-- The pay screens still use the old server until the balances are copied.
-- These tables are locked to the public app key so a player cannot set their own balance.

CREATE TABLE IF NOT EXISTS public.ladder_credit_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_email text NOT NULL,
  balance numeric(12,2) NOT NULL DEFAULT 0,
  total_purchased numeric(12,2) NOT NULL DEFAULT 0,
  total_used numeric(12,2) NOT NULL DEFAULT 0,
  last_purchase_at timestamptz,
  last_used_at timestamptz,
  legacy_mongo_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ladder_credit_balances_balance_ok CHECK (balance >= 0),
  CONSTRAINT ladder_credit_balances_purchased_ok CHECK (total_purchased >= 0),
  CONSTRAINT ladder_credit_balances_used_ok CHECK (total_used >= 0)
);

DO $$
BEGIN
  ALTER TABLE public.ladder_credit_balances
    ADD CONSTRAINT ladder_credit_balances_email_key UNIQUE (player_email);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.ladder_payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_mongo_id text NOT NULL,
  player_email text NOT NULL,
  amount numeric(12,2) NOT NULL DEFAULT 0,
  payment_method text NOT NULL,
  description text NOT NULL DEFAULT '',
  payment_type text NOT NULL,
  status text NOT NULL,
  requires_verification boolean NOT NULL DEFAULT false,
  verified_by text,
  verification_notes text,
  verified_at timestamptz,
  match_id text,
  tournament_registration_id text,
  notes text,
  external_payment_id text,
  external_transaction_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ladder_payment_records_amount_ok CHECK (amount >= 0)
);

DO $$
BEGIN
  ALTER TABLE public.ladder_payment_records
    ADD CONSTRAINT ladder_payment_records_legacy_key UNIQUE (legacy_mongo_id);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS ladder_payment_records_email_created_idx
  ON public.ladder_payment_records (player_email, created_at DESC);

CREATE INDEX IF NOT EXISTS ladder_payment_records_status_created_idx
  ON public.ladder_payment_records (status, created_at DESC);

ALTER TABLE public.ladder_credit_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ladder_payment_records ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ladder_credit_balances FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.ladder_payment_records FROM PUBLIC, anon, authenticated;
