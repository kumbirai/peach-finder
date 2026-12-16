-- provider-profile: the provider's listing — profile, services, search tags, languages and
-- gallery — plus tag proposals.

DO $$ BEGIN
  CREATE TYPE provider_profile.publish_state AS ENUM ('draft', 'published', 'unpublished');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE provider_profile.unpublish_reason AS ENUM ('owner', 'admin', 'billing_lapse');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE provider_profile.photo_status AS ENUM ('pending', 'ready', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE provider_profile.proposal_status AS ENUM ('pending', 'accepted', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS provider_profile.service_tag (
  id         uuid PRIMARY KEY,
  name       text NOT NULL,
  slug       text NOT NULL UNIQUE,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS service_tag_active_idx
  ON provider_profile.service_tag (is_active) WHERE is_active;

CREATE TABLE IF NOT EXISTS provider_profile.provider_profile (
  id                 uuid PRIMARY KEY,
  owner_id           uuid NOT NULL UNIQUE REFERENCES identity_and_access."user" (id),
  area_id            uuid REFERENCES platform_configuration.area (id),
  intro              text,
  publish_state      provider_profile.publish_state NOT NULL DEFAULT 'draft',
  unpublish_reason   provider_profile.unpublish_reason,
  phone_visible      boolean NOT NULL DEFAULT false,
  first_published_at timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT unpublish_reason_consistency CHECK (
    (publish_state = 'unpublished') = (unpublish_reason IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS provider_profile_area_idx ON provider_profile.provider_profile (area_id);
CREATE INDEX IF NOT EXISTS provider_profile_state_idx
  ON provider_profile.provider_profile (publish_state);

CREATE TABLE IF NOT EXISTS provider_profile.service (
  id                  uuid PRIMARY KEY,
  provider_profile_id uuid NOT NULL
    REFERENCES provider_profile.provider_profile (id) ON DELETE CASCADE,
  name                text NOT NULL,
  description         text,
  duration_minutes    integer NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 600),
  price_cents         integer NOT NULL CHECK (price_cents >= 0),
  sort_order          integer NOT NULL DEFAULT 0,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS service_profile_idx
  ON provider_profile.service (provider_profile_id, sort_order);

-- The tags search filters on. Saving a service links the tag its name stands for.
CREATE TABLE IF NOT EXISTS provider_profile.provider_service_tag (
  provider_profile_id uuid NOT NULL
    REFERENCES provider_profile.provider_profile (id) ON DELETE CASCADE,
  service_tag_id      uuid NOT NULL REFERENCES provider_profile.service_tag (id),
  PRIMARY KEY (provider_profile_id, service_tag_id)
);

CREATE TABLE IF NOT EXISTS provider_profile.language (
  code       text PRIMARY KEY,
  name       text NOT NULL,
  is_active  boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS provider_profile.provider_language (
  provider_profile_id uuid NOT NULL
    REFERENCES provider_profile.provider_profile (id) ON DELETE CASCADE,
  language_code       text NOT NULL REFERENCES provider_profile.language (code),
  PRIMARY KEY (provider_profile_id, language_code)
);

-- Gallery membership; the image itself lives in media_processing.photo.
CREATE TABLE IF NOT EXISTS provider_profile.provider_photo (
  id                  uuid PRIMARY KEY,
  provider_profile_id uuid NOT NULL
    REFERENCES provider_profile.provider_profile (id) ON DELETE CASCADE,
  photo_id            uuid NOT NULL,
  status              provider_profile.photo_status NOT NULL DEFAULT 'pending',
  sort_order          integer NOT NULL DEFAULT 0,
  is_primary          boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_profile_id, photo_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS provider_photo_one_primary_idx
  ON provider_profile.provider_photo (provider_profile_id) WHERE is_primary;

CREATE TABLE IF NOT EXISTS provider_profile.service_tag_proposal (
  id          uuid PRIMARY KEY,
  proposed_by uuid NOT NULL REFERENCES identity_and_access."user" (id),
  name        text NOT NULL,
  status      provider_profile.proposal_status NOT NULL DEFAULT 'pending',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS service_tag_proposal_status_idx
  ON provider_profile.service_tag_proposal (status, created_at)
  WHERE status = 'pending';
