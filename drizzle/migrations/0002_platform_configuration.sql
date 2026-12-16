-- platform-configuration: service areas, runtime settings and the search lexicon.
-- Reference rows (areas, default settings, lexicon terms) are seeded by `seedPlatform`.

CREATE TABLE IF NOT EXISTS platform_configuration.area (
  id             uuid PRIMARY KEY,
  name           text NOT NULL,
  slug           text NOT NULL UNIQUE,
  parent_area_id uuid REFERENCES platform_configuration.area (id),
  centroid_lat   double precision NOT NULL,
  centroid_lng   double precision NOT NULL,
  is_active      boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS area_parent_idx ON platform_configuration.area (parent_area_id);
CREATE INDEX IF NOT EXISTS area_name_trgm_idx
  ON platform_configuration.area USING gin (name gin_trgm_ops);

CREATE TABLE IF NOT EXISTS platform_configuration.config (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES identity_and_access."user" (id)
);

CREATE TABLE IF NOT EXISTS platform_configuration.lexicon_entry (
  id         uuid PRIMARY KEY,
  term       text NOT NULL,
  entry_type text NOT NULL,
  maps_to    jsonb NOT NULL,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS lexicon_term_type_uq
  ON platform_configuration.lexicon_entry (lower(term), entry_type) WHERE is_active;
CREATE INDEX IF NOT EXISTS lexicon_term_trgm_idx
  ON platform_configuration.lexicon_entry USING gin (term gin_trgm_ops);
