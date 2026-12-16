-- provider-reviews: one review per seeker–provider pair, the provider's single public reply,
-- and the rating aggregate.

CREATE TABLE IF NOT EXISTS provider_reviews.review (
  id                  uuid PRIMARY KEY,
  provider_profile_id uuid NOT NULL
    REFERENCES provider_profile.provider_profile (id) ON DELETE CASCADE,
  reviewer_id         uuid NOT NULL REFERENCES identity_and_access."user" (id),
  rating              smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body                text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  is_edited           boolean NOT NULL DEFAULT false,
  edited_at           timestamptz,
  reply_body          text,
  replied_at          timestamptz,
  CONSTRAINT review_body_len CHECK (body IS NULL OR char_length(body) <= 1000),
  CONSTRAINT review_reply_body_len CHECK (reply_body IS NULL OR char_length(reply_body) <= 1000),
  CONSTRAINT one_review_per_pair UNIQUE (provider_profile_id, reviewer_id)
);
CREATE INDEX IF NOT EXISTS review_profile_idx
  ON provider_reviews.review (provider_profile_id, created_at DESC);

CREATE TABLE IF NOT EXISTS provider_reviews.rating_aggregate (
  provider_profile_id uuid PRIMARY KEY,
  average             numeric(2,1),
  count               integer NOT NULL DEFAULT 0,
  updated_at          timestamptz NOT NULL DEFAULT now()
);
