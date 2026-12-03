-- 足球 Phase 2：分析快照與賽後覆盤（與賽馬表分開）

CREATE TABLE IF NOT EXISTS football_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL,
  match_date DATE,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  tournament TEXT,
  analyzed_at TIMESTAMPTZ NOT NULL,
  fb_config JSONB NOT NULL DEFAULT '{}',
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_football_analyses_match_id
  ON football_analyses (match_id);

CREATE INDEX IF NOT EXISTS idx_football_analyses_date
  ON football_analyses (match_date DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS football_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL UNIQUE,
  analysis_id UUID REFERENCES football_analyses (id) ON DELETE SET NULL,
  actual_home_score INTEGER,
  actual_away_score INTEGER,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_football_reviews_created
  ON football_reviews (created_at DESC);