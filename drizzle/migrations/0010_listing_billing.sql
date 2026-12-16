-- listing-billing: the listing lifecycle (building → free period → paid, grace, lapse),
-- payment-method references, invoices, the featuring add-on, webhook and dunning ledgers.

CREATE TABLE IF NOT EXISTS listing_billing.listing (
  provider_profile_id    uuid PRIMARY KEY
    REFERENCES provider_profile.provider_profile (id) ON DELETE CASCADE,
  state                  text NOT NULL DEFAULT 'building',
  updated_at             timestamptz NOT NULL DEFAULT now(),
  -- The free period starts at first publish, not at registration.
  trial_started_at       timestamptz,
  trial_ends_at          timestamptz,
  -- Links to identity_and_access.phone_registry_history: one free period per phone.
  phone_history_ref      text,
  grace_ends_at          timestamptz,
  billing_continuity     text NOT NULL DEFAULT 'new',
  psp_customer_ref       text,
  psp_authorization_code text,
  card_last4             text,
  card_brand             text,
  cancel_at_period_end   boolean NOT NULL DEFAULT false,
  current_period_ends_at timestamptz
);
CREATE INDEX IF NOT EXISTS listing_phone_history_ref_idx
  ON listing_billing.listing (phone_history_ref)
  WHERE phone_history_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS listing_grace_due_idx
  ON listing_billing.listing (grace_ends_at)
  WHERE state = 'grace';
CREATE INDEX IF NOT EXISTS listing_trial_due_idx
  ON listing_billing.listing (trial_ends_at)
  WHERE state = 'free_listed';
CREATE INDEX IF NOT EXISTS listing_renewal_due_idx
  ON listing_billing.listing (current_period_ends_at)
  WHERE state = 'paid_listed';

CREATE TABLE IF NOT EXISTS listing_billing.invoice (
  id                  uuid PRIMARY KEY,
  provider_profile_id uuid NOT NULL
    REFERENCES listing_billing.listing (provider_profile_id) ON DELETE CASCADE,
  line_item           text NOT NULL CHECK (line_item IN ('listing', 'featuring')),
  amount_cents        integer NOT NULL,
  currency            text NOT NULL DEFAULT 'ZAR' CHECK (currency = 'ZAR'),
  status              text NOT NULL CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  psp_invoice_ref     text,
  issued_at           timestamptz NOT NULL DEFAULT now(),
  paid_at             timestamptz
);
CREATE INDEX IF NOT EXISTS invoice_provider_idx
  ON listing_billing.invoice (provider_profile_id, issued_at DESC);

CREATE TABLE IF NOT EXISTS listing_billing.featuring_addon (
  id                     uuid PRIMARY KEY,
  provider_profile_id    uuid NOT NULL
    REFERENCES listing_billing.listing (provider_profile_id) ON DELETE CASCADE,
  state                  text NOT NULL,
  current_period_ends_at timestamptz,
  cancel_at_period_end   boolean NOT NULL DEFAULT false,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT featuring_state_chk CHECK (state IN ('active', 'lapsed'))
);
CREATE UNIQUE INDEX IF NOT EXISTS featuring_one_active_idx
  ON listing_billing.featuring_addon (provider_profile_id)
  WHERE state = 'active';
CREATE INDEX IF NOT EXISTS featuring_renewal_due_idx
  ON listing_billing.featuring_addon (current_period_ends_at)
  WHERE state = 'active';

-- Payment-provider webhook idempotency.
CREATE TABLE IF NOT EXISTS listing_billing.processed_webhooks (
  psp_event_id text PRIMARY KEY,
  processed_at timestamptz NOT NULL DEFAULT now()
);

-- One grace-period reminder per listing per day.
CREATE TABLE IF NOT EXISTS listing_billing.dunning_dispatches (
  provider_profile_id uuid NOT NULL
    REFERENCES listing_billing.listing (provider_profile_id) ON DELETE CASCADE,
  day_in_grace        integer NOT NULL,
  dispatched_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider_profile_id, day_in_grace)
);
