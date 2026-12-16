-- discovery-search: the event-fed search projection (one row per discoverable provider),
-- its block mirror and suggestion vocabulary.

CREATE TABLE IF NOT EXISTS discovery_search.search_projection (
  provider_profile_id     uuid PRIMARY KEY,
  owner_id                uuid NOT NULL,
  display_name            text NOT NULL,
  search_text             text NOT NULL DEFAULT '',
  intro_tsvector          tsvector
    GENERATED ALWAYS AS (to_tsvector('english', coalesce(search_text, ''))) STORED,
  service_tag_ids         uuid[] NOT NULL DEFAULT '{}',
  language_codes          text[] NOT NULL DEFAULT '{}',
  area_id                 uuid NOT NULL REFERENCES platform_configuration.area (id),
  price_min_cents         integer,
  price_max_cents         integer,
  availability_state      text NOT NULL DEFAULT 'not_available',
  availability_set_at     timestamptz,
  rating_average          numeric(2,1),
  rating_count            integer NOT NULL DEFAULT 0,
  badge_identity_verified boolean NOT NULL DEFAULT false,
  badge_active_this_week  boolean NOT NULL DEFAULT false,
  is_featured             boolean NOT NULL DEFAULT false,
  featured_since          timestamptz,
  last_activity_at        timestamptz,
  photo_primary_url       text,
  published_at            timestamptz NOT NULL,
  updated_at              timestamptz NOT NULL DEFAULT now(),
  intro_extract           text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS search_projection_tsv_idx
  ON discovery_search.search_projection USING gin (intro_tsvector);
CREATE INDEX IF NOT EXISTS search_projection_trgm_idx
  ON discovery_search.search_projection USING gin (search_text gin_trgm_ops);
CREATE INDEX IF NOT EXISTS search_projection_tags_idx
  ON discovery_search.search_projection USING gin (service_tag_ids);
CREATE INDEX IF NOT EXISTS search_projection_lang_idx
  ON discovery_search.search_projection USING gin (language_codes);
CREATE INDEX IF NOT EXISTS search_projection_area_idx
  ON discovery_search.search_projection (area_id);
CREATE INDEX IF NOT EXISTS search_projection_owner_idx
  ON discovery_search.search_projection (owner_id);
CREATE INDEX IF NOT EXISTS search_projection_rank_idx
  ON discovery_search.search_projection
  ((availability_state = 'available') DESC, availability_set_at DESC, is_featured DESC);

CREATE TABLE IF NOT EXISTS discovery_search.blocked_pair (
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS discovery_search.suggest_term (
  term      text NOT NULL,
  kind      text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (term, kind)
);
CREATE INDEX IF NOT EXISTS suggest_term_trgm_idx
  ON discovery_search.suggest_term USING gin (term gin_trgm_ops);
