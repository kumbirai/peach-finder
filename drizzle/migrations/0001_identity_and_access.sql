-- identity-and-access: accounts, sessions, sign-in methods, verification tokens, admin TOTP
-- and legal-document acceptance.

CREATE TABLE IF NOT EXISTS identity_and_access."user" (
  id                 uuid PRIMARY KEY,
  is_admin           boolean NOT NULL DEFAULT false,
  email              citext UNIQUE,
  email_verified_at  timestamptz,
  phone              text,
  phone_verified_at  timestamptz,
  password_hash      text,
  display_name       text NOT NULL,
  status             text NOT NULL DEFAULT 'active',
  created_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz,
  anonymized_at      timestamptz,
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_status_chk CHECK (status IN ('active', 'suspended', 'deleted'))
);
CREATE UNIQUE INDEX IF NOT EXISTS user_active_phone_idx
  ON identity_and_access."user" (phone)
  WHERE phone IS NOT NULL AND status = 'active';
CREATE INDEX IF NOT EXISTS user_phone_idx
  ON identity_and_access."user" (phone) WHERE phone IS NOT NULL;

CREATE TABLE IF NOT EXISTS identity_and_access.session (
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES identity_and_access."user" (id),
  token_hash   text NOT NULL UNIQUE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  reauth_at    timestamptz,
  ip_address   inet NOT NULL,
  user_agent   text
);
CREATE INDEX IF NOT EXISTS session_user_idx
  ON identity_and_access.session (user_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS session_expiry_idx
  ON identity_and_access.session (expires_at) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS identity_and_access.oauth_link (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES identity_and_access."user" (id) ON DELETE CASCADE,
  provider         text NOT NULL,
  provider_subject text NOT NULL,
  email_at_link    citext,
  linked_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT oauth_provider_chk CHECK (provider IN ('google', 'apple')),
  UNIQUE (provider, provider_subject)
);
CREATE INDEX IF NOT EXISTS oauth_link_user_idx ON identity_and_access.oauth_link (user_id);

CREATE TABLE IF NOT EXISTS identity_and_access.email_verification_token (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES identity_and_access."user" (id) ON DELETE CASCADE,
  email       citext NOT NULL,
  token_hash  text NOT NULL UNIQUE,
  purpose     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  CONSTRAINT evt_purpose_chk CHECK (purpose IN ('register', 'email_change'))
);
CREATE INDEX IF NOT EXISTS evt_user_idx
  ON identity_and_access.email_verification_token (user_id) WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS evt_expiry_idx
  ON identity_and_access.email_verification_token (expires_at) WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS identity_and_access.password_reset_token (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES identity_and_access."user" (id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz
);
CREATE INDEX IF NOT EXISTS prt_user_idx
  ON identity_and_access.password_reset_token (user_id) WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS prt_expiry_idx
  ON identity_and_access.password_reset_token (expires_at) WHERE consumed_at IS NULL;

-- Provider registration: SMS one-time codes.
CREATE TABLE IF NOT EXISTS identity_and_access.phone_otp (
  id            uuid PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES identity_and_access."user" (id) ON DELETE CASCADE,
  phone         text NOT NULL,
  code_hash     text NOT NULL,
  purpose       text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0,
  consumed_at   timestamptz,
  CONSTRAINT otp_purpose_chk CHECK (purpose IN ('register', 'phone_change'))
);
CREATE INDEX IF NOT EXISTS phone_otp_user_idx
  ON identity_and_access.phone_otp (user_id) WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS phone_otp_expiry_idx
  ON identity_and_access.phone_otp (expires_at) WHERE consumed_at IS NULL;

-- Durable, hashed record of every phone ever registered: one free listing period per phone.
CREATE TABLE IF NOT EXISTS identity_and_access.phone_registry_history (
  phone_hash          text PRIMARY KEY,
  first_registered_at timestamptz NOT NULL DEFAULT now(),
  last_registered_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS prh_first_seen_idx
  ON identity_and_access.phone_registry_history (first_registered_at);

CREATE TABLE IF NOT EXISTS identity_and_access.admin_totp (
  user_id           uuid PRIMARY KEY REFERENCES identity_and_access."user" (id) ON DELETE CASCADE,
  secret_encrypted  bytea NOT NULL,
  enrolled_at       timestamptz NOT NULL DEFAULT now(),
  backup_codes_hash text[] NOT NULL
);

-- Which version of each legal document a user accepted at registration.
CREATE TABLE IF NOT EXISTS identity_and_access.terms_acceptance (
  id               uuid PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES identity_and_access."user" (id) ON DELETE CASCADE,
  document_slug    text NOT NULL,
  document_version text NOT NULL,
  accepted_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT terms_acceptance_slug_chk CHECK (
    document_slug IN ('privacy-policy', 'terms-of-service')
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS terms_acceptance_user_doc_uq
  ON identity_and_access.terms_acceptance (user_id, document_slug);
CREATE INDEX IF NOT EXISTS terms_acceptance_user_idx
  ON identity_and_access.terms_acceptance (user_id);
