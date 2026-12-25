-- At most one in-flight voucher redemption per invoice, so two concurrent PIN submissions
-- cannot both reach the issuer (billing LLD §13.5). Idempotent: safe to re-run.

CREATE UNIQUE INDEX IF NOT EXISTS voucher_redemption_one_unknown_idx
  ON listing_billing.voucher_redemption (invoice_id)
  WHERE status = 'unknown';
