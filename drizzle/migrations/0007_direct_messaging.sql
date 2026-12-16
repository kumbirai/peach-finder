-- direct-messaging: one thread per seeker–provider pair, messages, messages held until the
-- seeker verifies their email, presence and the block mirror.

CREATE TABLE IF NOT EXISTS direct_messaging.thread (
  id                  uuid PRIMARY KEY,
  seeker_id           uuid NOT NULL REFERENCES identity_and_access."user" (id),
  provider_profile_id uuid NOT NULL,
  created_at          timestamptz NOT NULL,
  last_activity_at    timestamptz NOT NULL,
  UNIQUE (seeker_id, provider_profile_id)
);
CREATE INDEX IF NOT EXISTS thread_seeker_activity_idx
  ON direct_messaging.thread (seeker_id, last_activity_at DESC);
CREATE INDEX IF NOT EXISTS thread_provider_activity_idx
  ON direct_messaging.thread (provider_profile_id, last_activity_at DESC);

CREATE TABLE IF NOT EXISTS direct_messaging.message (
  id                        uuid PRIMARY KEY,
  thread_id                 uuid NOT NULL REFERENCES direct_messaging.thread (id),
  sender_id                 uuid NOT NULL REFERENCES identity_and_access."user" (id),
  body                      text NOT NULL,
  sent_at                   timestamptz NOT NULL,
  delivered_at              timestamptz,
  read_at                   timestamptz,
  is_deleted_sender_account boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS message_thread_sent_idx
  ON direct_messaging.message (thread_id, sent_at);
CREATE INDEX IF NOT EXISTS message_unread_idx
  ON direct_messaging.message (thread_id) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS message_sender_sent_idx
  ON direct_messaging.message (sender_id, sent_at DESC);

CREATE TABLE IF NOT EXISTS direct_messaging.pending_message (
  id                  uuid PRIMARY KEY,
  seeker_id           uuid NOT NULL REFERENCES identity_and_access."user" (id),
  provider_profile_id uuid NOT NULL,
  body                text NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  released_at         timestamptz
);
CREATE INDEX IF NOT EXISTS pending_message_seeker_idx
  ON direct_messaging.pending_message (seeker_id) WHERE released_at IS NULL;

-- Coarse last-seen heartbeat; losing it on a crash is harmless.
CREATE UNLOGGED TABLE IF NOT EXISTS direct_messaging.presence (
  user_id           uuid PRIMARY KEY REFERENCES identity_and_access."user" (id),
  last_heartbeat_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS direct_messaging.block_cache (
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE INDEX IF NOT EXISTS block_cache_blocked_idx ON direct_messaging.block_cache (blocked_id);
