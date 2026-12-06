-- 足球 Phase A：盤口快照（初盤／臨場）、市場 vs 模型 edge

CREATE TABLE IF NOT EXISTS football_odds_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT NOT NULL,
  match_date DATE,
  home_team TEXT,
  away_team TEXT,
  tournament TEXT,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_opening BOOLEAN NOT NULL DEFAULT false,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_football_odds_snapshots_match_time
  ON football_odds_snapshots (match_id, captured_at DESC);

CREATE INDEX IF NOT EXISTS idx_football_odds_snapshots_opening
  ON football_odds_snapshots (match_id)
  WHERE is_opening = true;