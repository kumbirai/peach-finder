-- trust-and-safety: badges, identity verification, blocks, reports and moderation.

-- Badge grant ledger; badge_state below is the authority the product reads.
CREATE TABLE IF NOT EXISTS trust_and_safety.provider_badge (
  provider_profile_id uuid NOT NULL
    REFERENCES provider_profile.provider_profile (id) ON DELETE CASCADE,
  badge               text NOT NULL,
  granted_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider_profile_id, badge)
);

CREATE TABLE IF NOT EXISTS trust_and_safety.badge_state (
  provider_profile_id     uuid PRIMARY KEY
    REFERENCES provider_profile.provider_profile (id) ON DELETE CASCADE,
  identity_verified       boolean NOT NULL DEFAULT false,
  identity_verified_since timestamptz,
  suppressed              boolean NOT NULL DEFAULT false,
  suppressed_reason       text,
  active_this_week        boolean NOT NULL DEFAULT false,
  active_this_week_since  timestamptz,
  updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trust_and_safety.verification_case (
  id                  uuid PRIMARY KEY,
  provider_profile_id uuid NOT NULL
    REFERENCES provider_profile.provider_profile (id) ON DELETE CASCADE,
  status              text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  submitted_at        timestamptz NOT NULL DEFAULT now(),
  decided_at          timestamptz,
  decided_by          uuid REFERENCES identity_and_access."user" (id),
  decision_reason     text,
  doc_photo_ids       uuid[] NOT NULL DEFAULT '{}',
  -- Identity documents are purged within 90 days of the decision (FR-PRIV-05).
  docs_purged_at      timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS verification_case_pending_idx
  ON trust_and_safety.verification_case (provider_profile_id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS verification_queue_idx
  ON trust_and_safety.verification_case (submitted_at)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS trust_and_safety.block (
  blocker_id uuid NOT NULL REFERENCES identity_and_access."user" (id),
  blocked_id uuid NOT NULL REFERENCES identity_and_access."user" (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT block_no_self_block CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS block_blocked_idx ON trust_and_safety.block (blocked_id);

CREATE TABLE IF NOT EXISTS trust_and_safety.report (
  id              uuid PRIMARY KEY,
  reporter_id     uuid NOT NULL REFERENCES identity_and_access."user" (id),
  target_type     text NOT NULL
    CHECK (target_type IN ('profile', 'review', 'photo', 'thread')),
  target_id       uuid NOT NULL,
  reason          text NOT NULL
    CHECK (reason IN ('safety_concern', 'fake_profile_photos', 'harassment', 'spam_scam', 'other')),
  free_text       text CHECK (free_text IS NULL OR char_length(free_text) <= 2000),
  status          text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'dismissed', 'acted')),
  resolved_at     timestamptz,
  resolved_by     uuid REFERENCES identity_and_access."user" (id),
  resolution_note text,
  metadata        jsonb NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT report_resolution_consistent CHECK (
    (status = 'open' AND resolved_at IS NULL) OR
    (status = 'dismissed' AND resolved_at IS NOT NULL AND resolved_by IS NOT NULL
      AND resolution_note IS NOT NULL) OR
    (status = 'acted' AND resolved_at IS NOT NULL AND resolved_by IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS report_queue_idx
  ON trust_and_safety.report (created_at)
  WHERE status = 'open';
CREATE INDEX IF NOT EXISTS report_target_history_idx
  ON trust_and_safety.report (target_type, target_id);

CREATE TABLE IF NOT EXISTS trust_and_safety.moderation_action (
  id          uuid PRIMARY KEY,
  admin_id    uuid NOT NULL REFERENCES identity_and_access."user" (id),
  action      text NOT NULL
    CHECK (action IN (
      'remove_photo', 'remove_review', 'unpublish', 'suspend', 'reinstate', 'revoke_badge'
    )),
  target_type text NOT NULL,
  target_id   uuid NOT NULL,
  reason      text NOT NULL,
  report_id   uuid REFERENCES trust_and_safety.report (id),
  metadata    jsonb NOT NULL DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS moderation_target_idx
  ON trust_and_safety.moderation_action (target_type, target_id);

-- Idempotency for admin decisions (approve, reject, act, dismiss).
CREATE TABLE IF NOT EXISTS trust_and_safety.processed_admin_action (
  idempotency_key text PRIMARY KEY,
  result_ref      uuid NOT NULL,
  processed_at    timestamptz NOT NULL DEFAULT now()
);
