-- listing-billing: non-card payment rails, prepaid mode, account credit, EFT reconciliation and
-- the billing holiday (FR-MONET-10..12, FR-ADM-10; billing LLD §13). Idempotent: every statement
-- is safe to re-run, as the migrate script applies every file on each run.

-- Charging a saved Paystack authorization needs the customer's email. Cards saved before this
-- migration were authorized with the owner's account email, so backfill from it.
ALTER TABLE listing_billing.listing
  ADD COLUMN IF NOT EXISTS psp_customer_email text;
UPDATE listing_billing.listing l
  SET psp_customer_email = u.email::text
  FROM provider_profile.provider_profile p
  JOIN identity_and_access."user" u ON u.id = p.owner_id
  WHERE p.id = l.provider_profile_id
    AND l.psp_authorization_code IS NOT NULL
    AND l.psp_customer_email IS NULL
    AND u.email IS NOT NULL;

-- Invoices: an open ('pending') invoice is what every rail pays; 'void' closes an unpaid one.
ALTER TABLE listing_billing.invoice
  ADD COLUMN IF NOT EXISTS rail text,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS amount_paid_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS refunded_cents integer NOT NULL DEFAULT 0,
  -- When the current rail attempt began (PSP checkout, card charge, EFT reference issued).
  ADD COLUMN IF NOT EXISTS attempt_started_at timestamptz;
UPDATE listing_billing.invoice
  SET amount_paid_cents = amount_cents, rail = COALESCE(rail, 'card')
  WHERE status IN ('paid', 'refunded') AND amount_paid_cents = 0;
UPDATE listing_billing.invoice
  SET refunded_cents = amount_cents
  WHERE status = 'refunded' AND refunded_cents = 0;
UPDATE listing_billing.invoice SET rail = 'card' WHERE status = 'failed' AND rail IS NULL;
ALTER TABLE listing_billing.invoice DROP CONSTRAINT IF EXISTS invoice_status_check;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_status_chk') THEN
    ALTER TABLE listing_billing.invoice
      ADD CONSTRAINT invoice_status_chk
      CHECK (status IN ('pending', 'paid', 'failed', 'refunded', 'void'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_rail_chk') THEN
    ALTER TABLE listing_billing.invoice
      ADD CONSTRAINT invoice_rail_chk
      CHECK (rail IS NULL OR rail IN
        ('card', 'paystack_eft', 'open_banking', 'voucher', 'manual_eft', 'credit'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_amounts_chk') THEN
    ALTER TABLE listing_billing.invoice
      ADD CONSTRAINT invoice_amounts_chk
      CHECK (amount_paid_cents >= 0 AND refunded_cents >= 0 AND refunded_cents <= amount_paid_cents);
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS invoice_payment_reference_idx
  ON listing_billing.invoice (payment_reference)
  WHERE payment_reference IS NOT NULL;
-- At most one open invoice per line item: it is the lock that stops a second charge or top-up.
CREATE UNIQUE INDEX IF NOT EXISTS invoice_one_open_idx
  ON listing_billing.invoice (provider_profile_id, line_item)
  WHERE status = 'pending';

-- Payment idempotency for every source (Paystack, open banking, vouchers, statement lines, credit).
CREATE TABLE IF NOT EXISTS listing_billing.processed_payment_events (
  source       text NOT NULL,
  external_id  text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, external_id),
  CONSTRAINT processed_payment_source_chk
    CHECK (source IN ('paystack', 'open_banking', 'voucher', 'manual_eft', 'credit'))
);
DO $$
BEGIN
  IF to_regclass('listing_billing.processed_webhooks') IS NOT NULL THEN
    INSERT INTO listing_billing.processed_payment_events (source, external_id, processed_at)
      SELECT 'paystack', psp_event_id, processed_at FROM listing_billing.processed_webhooks
      ON CONFLICT DO NOTHING;
    DROP TABLE listing_billing.processed_webhooks;
  END IF;
END $$;

-- Account credit (FR-MONET-11): append-only; the balance is the sum.
CREATE TABLE IF NOT EXISTS listing_billing.credit_entry (
  id                  uuid PRIMARY KEY,
  provider_profile_id uuid NOT NULL
    REFERENCES listing_billing.listing (provider_profile_id) ON DELETE CASCADE,
  amount_cents        integer NOT NULL CHECK (amount_cents <> 0),
  reason              text NOT NULL CHECK (reason IN
    ('overpayment', 'unapplied_payment', 'applied_to_invoice', 'refunded_to_credit', 'paid_out')),
  source_ref          text NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reason, source_ref)
);
CREATE INDEX IF NOT EXISTS credit_entry_provider_idx
  ON listing_billing.credit_entry (provider_profile_id);

-- Bank-statement lines for manual-EFT reconciliation (FR-ADM-10).
CREATE TABLE IF NOT EXISTS listing_billing.eft_statement_line (
  id              uuid PRIMARY KEY,
  bank_line_key   text NOT NULL UNIQUE,
  posted_on       date NOT NULL,
  amount_cents    integer NOT NULL CHECK (amount_cents > 0),
  description     text NOT NULL,
  state           text NOT NULL DEFAULT 'unmatched'
    CHECK (state IN ('unmatched', 'suggested', 'applied', 'dismissed')),
  match_note      text,
  invoice_id      uuid REFERENCES listing_billing.invoice (id) ON DELETE SET NULL,
  provider_profile_id uuid
    REFERENCES listing_billing.listing (provider_profile_id) ON DELETE SET NULL,
  resolved_by     uuid,
  resolution_note text,
  resolved_at     timestamptz,
  imported_by     uuid,
  imported_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS eft_statement_line_state_idx
  ON listing_billing.eft_statement_line (state, posted_on DESC);

-- Voucher redemptions: the record that lets an unknown outcome (timeout) be resolved before any
-- retry, so a voucher is never redeemed twice. The PIN itself is never stored.
CREATE TABLE IF NOT EXISTS listing_billing.voucher_redemption (
  id              uuid PRIMARY KEY,
  invoice_id      uuid NOT NULL REFERENCES listing_billing.invoice (id) ON DELETE CASCADE,
  issuer          text NOT NULL CHECK (issuer IN ('1voucher', 'ott', 'bluvoucher')),
  merchant_ref    text NOT NULL UNIQUE,
  pin_last4       text NOT NULL,
  status          text NOT NULL CHECK (status IN ('unknown', 'redeemed', 'rejected')),
  issuer_txn_ref  text,
  redeemed_cents  integer,
  created_at      timestamptz NOT NULL DEFAULT now(),
  resolved_at     timestamptz
);
CREATE INDEX IF NOT EXISTS voucher_redemption_unknown_idx
  ON listing_billing.voucher_redemption (invoice_id)
  WHERE status = 'unknown';

-- Billing holiday (FR-MONET-12): at most one open pause.
CREATE TABLE IF NOT EXISTS listing_billing.lapse_pause (
  id         uuid PRIMARY KEY,
  started_at timestamptz NOT NULL,
  ended_at   timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS lapse_pause_one_open_idx
  ON listing_billing.lapse_pause ((true))
  WHERE ended_at IS NULL;

-- One top-up reminder per line item per period end (prepaid mode).
CREATE TABLE IF NOT EXISTS listing_billing.top_up_reminder (
  provider_profile_id uuid NOT NULL
    REFERENCES listing_billing.listing (provider_profile_id) ON DELETE CASCADE,
  line_item           text NOT NULL CHECK (line_item IN ('listing', 'featuring')),
  due_at              timestamptz NOT NULL,
  dispatched_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider_profile_id, line_item, due_at)
);

-- Dunning is once per day of *each* grace period, not once per day ever: key on grace_ends_at so
-- a provider who enters grace a second time (or has grace re-armed) is reminded again.
ALTER TABLE listing_billing.dunning_dispatches
  ADD COLUMN IF NOT EXISTS grace_ends_at timestamptz;
UPDATE listing_billing.dunning_dispatches d
  SET grace_ends_at = COALESCE(l.grace_ends_at, d.dispatched_at)
  FROM listing_billing.listing l
  WHERE d.grace_ends_at IS NULL AND l.provider_profile_id = d.provider_profile_id;
UPDATE listing_billing.dunning_dispatches
  SET grace_ends_at = dispatched_at
  WHERE grace_ends_at IS NULL;
ALTER TABLE listing_billing.dunning_dispatches ALTER COLUMN grace_ends_at SET NOT NULL;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'dunning_dispatches_pkey'
      AND array_length(conkey, 1) = 2
  ) THEN
    ALTER TABLE listing_billing.dunning_dispatches DROP CONSTRAINT dunning_dispatches_pkey;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'dunning_dispatches_pkey') THEN
    ALTER TABLE listing_billing.dunning_dispatches
      ADD CONSTRAINT dunning_dispatches_pkey
      PRIMARY KEY (provider_profile_id, grace_ends_at, day_in_grace);
  END IF;
END $$;

-- Runtime settings for the rails (platform-configuration LLD §4). Defaults only; never overwrites.
INSERT INTO platform_configuration.config (key, value) VALUES
  ('listing-billing.enabled_rails', '["card", "paystack_eft"]'),
  ('listing-billing.voucher_issuers', '[]'),
  ('listing-billing.eft_bank_name', '""'),
  ('listing-billing.eft_account_name', '""'),
  ('listing-billing.eft_account_number', '""'),
  ('listing-billing.eft_branch_code', '""'),
  ('listing-billing.eft_account_type', '"current"'),
  ('listing-billing.eft_reference_validity_days', '14'),
  ('listing-billing.top_up_reminder_days', '3'),
  ('listing-billing.voucher_max_attempts_per_hour', '5'),
  ('listing-billing.lapse_paused', 'false')
ON CONFLICT (key) DO NOTHING;
