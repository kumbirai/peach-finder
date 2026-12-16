-- user-notifications: the notification log (in-app inbox and sent email/push), batching
-- windows, per-channel preferences and the block mirror.

CREATE TABLE IF NOT EXISTS user_notifications.notification_log (
  id                  uuid PRIMARY KEY,
  user_id             uuid NOT NULL REFERENCES identity_and_access."user" (id),
  category            text NOT NULL,
  channel             text NOT NULL,
  status              text NOT NULL,
  title               text,
  body                text,
  deep_link_path      text,
  related_entity_type text,
  related_entity_id   uuid,
  read_at             timestamptz,
  dispatched_at       timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  correlation_id      text NOT NULL
);
CREATE INDEX IF NOT EXISTS notif_inapp_inbox_idx
  ON user_notifications.notification_log (user_id, created_at DESC)
  WHERE channel = 'in_app';
CREATE INDEX IF NOT EXISTS notif_inapp_unread_idx
  ON user_notifications.notification_log (user_id)
  WHERE channel = 'in_app' AND read_at IS NULL;

-- Collapses a burst of messages into one notification per window.
CREATE TABLE IF NOT EXISTS user_notifications.notification_batch_window (
  user_id                uuid NOT NULL REFERENCES identity_and_access."user" (id),
  category               text NOT NULL,
  source_key             text NOT NULL,
  opened_at              timestamptz NOT NULL,
  flush_after            timestamptz NOT NULL,
  message_count          integer NOT NULL DEFAULT 1,
  last_message_id        uuid,
  in_app_notification_id uuid,
  status                 text NOT NULL DEFAULT 'open',
  PRIMARY KEY (user_id, category, source_key)
);
CREATE INDEX IF NOT EXISTS batch_window_flush_idx
  ON user_notifications.notification_batch_window (flush_after)
  WHERE status = 'open';

-- Opt-outs only: essential categories are never stored here.
CREATE TABLE IF NOT EXISTS user_notifications.notification_preference (
  user_id  uuid NOT NULL REFERENCES identity_and_access."user" (id),
  category text NOT NULL,
  channel  text NOT NULL,
  enabled  boolean NOT NULL DEFAULT true,
  PRIMARY KEY (user_id, category, channel)
);

CREATE TABLE IF NOT EXISTS user_notifications.block_cache (
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE INDEX IF NOT EXISTS notif_block_blocked_idx ON user_notifications.block_cache (blocked_id);
