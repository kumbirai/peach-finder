-- Foundation: extensions, one schema per bounded context, the application role, and the
-- shared kernel (outbox, processed events, audit log, rate limits, idempotency).
--
-- The migration runner re-applies every file on each run, so every statement in this
-- directory is idempotent.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE SCHEMA IF NOT EXISTS shared;
CREATE SCHEMA IF NOT EXISTS identity_and_access;
CREATE SCHEMA IF NOT EXISTS platform_configuration;
CREATE SCHEMA IF NOT EXISTS provider_profile;
CREATE SCHEMA IF NOT EXISTS provider_availability;
CREATE SCHEMA IF NOT EXISTS discovery_search;
CREATE SCHEMA IF NOT EXISTS direct_messaging;
CREATE SCHEMA IF NOT EXISTS provider_reviews;
CREATE SCHEMA IF NOT EXISTS trust_and_safety;
CREATE SCHEMA IF NOT EXISTS listing_billing;
CREATE SCHEMA IF NOT EXISTS provider_analytics;
CREATE SCHEMA IF NOT EXISTS user_notifications;
CREATE SCHEMA IF NOT EXISTS media_processing;

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'peach_app') THEN
    CREATE ROLE peach_app LOGIN PASSWORD 'secret';
  END IF;
END
$$;

-- Transactional outbox: domain events written in the same transaction as the change.
CREATE TABLE IF NOT EXISTS shared.outbox (
  event_id        uuid PRIMARY KEY,
  event_name      text NOT NULL,
  version         smallint NOT NULL DEFAULT 1,
  occurred_at     timestamptz NOT NULL,
  correlation_id  text NOT NULL,
  payload         jsonb NOT NULL,
  published_at    timestamptz NOT NULL DEFAULT now(),
  dispatched_at   timestamptz,
  attempt_count   integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS outbox_undispatched_idx
  ON shared.outbox (published_at) WHERE dispatched_at IS NULL;

CREATE TABLE IF NOT EXISTS shared.outbox_dead_letter (
  event_id         uuid NOT NULL,
  event_name       text NOT NULL,
  version          smallint NOT NULL DEFAULT 1,
  occurred_at      timestamptz NOT NULL,
  correlation_id   text NOT NULL,
  payload          jsonb NOT NULL,
  published_at     timestamptz NOT NULL,
  subscriber       text NOT NULL,
  failed_reason    text NOT NULL,
  dead_lettered_at timestamptz NOT NULL DEFAULT now()
);

-- Subscriber-side idempotency: one row per (event, subscriber) once handled.
CREATE TABLE IF NOT EXISTS shared.processed_events (
  event_id     uuid NOT NULL,
  subscriber   text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, subscriber)
);

-- Append-only: the application role may insert and read, never change (see 0013_grants).
CREATE TABLE IF NOT EXISTS shared.audit_log (
  id             uuid PRIMARY KEY,
  occurred_at    timestamptz NOT NULL DEFAULT now(),
  actor_id       uuid,
  actor_role     text NOT NULL,
  action         text NOT NULL,
  target_type    text NOT NULL,
  target_id      uuid NOT NULL,
  reason         text,
  metadata       jsonb NOT NULL DEFAULT '{}',
  correlation_id text NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_log_target_idx ON shared.audit_log (target_type, target_id);
CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON shared.audit_log (actor_id);

CREATE UNLOGGED TABLE IF NOT EXISTS shared.rate_limit_bucket (
  bucket_key   text NOT NULL,
  window_start timestamptz NOT NULL,
  count        integer NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket_key, window_start)
);

CREATE TABLE IF NOT EXISTS shared.idempotency_ledger (
  key        text PRIMARY KEY,
  status     integer NOT NULL,
  body       jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
