-- listing-billing: refunds for the R1 Paystack charge that saves a card (billing LLD §13.8).
-- A row is queued when the card is saved and retried by the billing tick until Paystack accepts it;
-- the refund.processed webhook closes it. Idempotent: safe to re-run.

CREATE TABLE IF NOT EXISTS listing_billing.card_authorization_refund (
  id                    uuid PRIMARY KEY,
  provider_profile_id   uuid
    REFERENCES listing_billing.listing (provider_profile_id) ON DELETE SET NULL,
  -- The Paystack reference of the R1 authorization transaction being refunded.
  transaction_reference text NOT NULL UNIQUE,
  -- Our refund reference, sent to Paystack so a retry after a lost response finds the same refund.
  refund_reference      text NOT NULL UNIQUE,
  amount_cents          integer NOT NULL CHECK (amount_cents > 0),
  status                text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'requested', 'processed', 'failed')),
  attempts              integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error            text,
  next_attempt_at       timestamptz NOT NULL DEFAULT now(),
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS card_authorization_refund_due_idx
  ON listing_billing.card_authorization_refund (next_attempt_at)
  WHERE status = 'pending';
