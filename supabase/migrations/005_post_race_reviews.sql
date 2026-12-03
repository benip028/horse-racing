-- Post-race review & adjustment recommendations

CREATE TABLE IF NOT EXISTS race_post_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  race_id UUID REFERENCES races(id) ON DELETE CASCADE,
  analysis_id UUID REFERENCES race_analyses(id) ON DELETE SET NULL,
  race_key TEXT NOT NULL,
  actual_top4 INTEGER[] NOT NULL DEFAULT '{}',
  pool_results JSONB NOT NULL DEFAULT '[]',
  accuracy JSONB NOT NULL DEFAULT '{}',
  adjustments JSONB NOT NULL DEFAULT '[]',
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (race_key)
);

CREATE INDEX IF NOT EXISTS idx_race_post_reviews_date ON race_post_reviews (created_at DESC);
