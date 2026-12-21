CREATE TABLE IF NOT EXISTS discovery_search.unmatched_query_daily (
  day date NOT NULL,
  query text NOT NULL CHECK (length(query) BETWEEN 2 AND 120),
  searches integer NOT NULL DEFAULT 1 CHECK (searches > 0),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, query)
);

CREATE INDEX IF NOT EXISTS unmatched_query_daily_recent_idx
  ON discovery_search.unmatched_query_daily (day DESC, searches DESC);
