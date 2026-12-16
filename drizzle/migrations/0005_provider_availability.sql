-- provider-availability: the "Available now" status and its history.

DO $$ BEGIN
  CREATE TYPE provider_availability.state AS ENUM ('not_available', 'available', 'expiry_warned');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE provider_availability.history_event AS ENUM (
    'set', 'renewed', 'cleared', 'warned', 'expired'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS provider_availability.availability_status (
  provider_profile_id uuid PRIMARY KEY,
  state               provider_availability.state NOT NULL DEFAULT 'not_available',
  set_at              timestamptz,
  expires_at          timestamptz,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  warned_at           timestamptz
);
CREATE INDEX IF NOT EXISTS availability_status_expiry_idx
  ON provider_availability.availability_status (expires_at)
  WHERE state IN ('available', 'expiry_warned');
CREATE INDEX IF NOT EXISTS availability_status_warn_idx
  ON provider_availability.availability_status (expires_at)
  WHERE state = 'available' AND warned_at IS NULL;

CREATE TABLE IF NOT EXISTS provider_availability.availability_history (
  id                  uuid PRIMARY KEY,
  provider_profile_id uuid NOT NULL,
  event_type          provider_availability.history_event NOT NULL,
  occurred_at         timestamptz NOT NULL,
  set_at              timestamptz,
  correlation_id      text NOT NULL
);
CREATE INDEX IF NOT EXISTS availability_history_provider_idx
  ON provider_availability.availability_history (provider_profile_id, occurred_at);
CREATE INDEX IF NOT EXISTS availability_history_activity_idx
  ON provider_availability.availability_history (provider_profile_id, occurred_at)
  WHERE event_type IN ('set', 'renewed');
