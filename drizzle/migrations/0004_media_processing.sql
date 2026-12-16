-- media-processing: uploaded images (deduplicated by content hash) and their encoded variants.

CREATE TABLE IF NOT EXISTS media_processing.photo (
  id            uuid PRIMARY KEY,
  owner_id      uuid NOT NULL REFERENCES identity_and_access."user" (id),
  status        text NOT NULL DEFAULT 'ready',
  created_at    timestamptz NOT NULL DEFAULT now(),
  bucket        text NOT NULL DEFAULT 'media',
  object_key    text,
  content_hash  text,
  mime_type     text,
  size_bytes    bigint,
  failed_reason text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS photo_owner_idx ON media_processing.photo (owner_id);
CREATE INDEX IF NOT EXISTS photo_status_idx
  ON media_processing.photo (status)
  WHERE status IN ('pending', 'processing');
CREATE UNIQUE INDEX IF NOT EXISTS photo_content_hash_idx
  ON media_processing.photo (bucket, content_hash)
  WHERE content_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS media_processing.photo_variant (
  photo_id uuid NOT NULL REFERENCES media_processing.photo (id) ON DELETE CASCADE,
  variant  text NOT NULL,
  url      text NOT NULL,
  width    integer NOT NULL,
  height   integer NOT NULL,
  PRIMARY KEY (photo_id, variant)
);
