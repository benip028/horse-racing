-- 足球 Phase B：賽果庫（戰績、主客、H2H 計算用）

CREATE TABLE IF NOT EXISTS football_match_results (
  match_id TEXT PRIMARY KEY,
  match_date DATE NOT NULL,
  tournament TEXT,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  home_score INTEGER NOT NULL,
  away_score INTEGER NOT NULL,
  status TEXT,
  source TEXT NOT NULL DEFAULT 'hkjc',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_football_match_results_date
  ON football_match_results (match_date DESC);

CREATE INDEX IF NOT EXISTS idx_football_match_results_home
  ON football_match_results (home_team, match_date DESC);

CREATE INDEX IF NOT EXISTS idx_football_match_results_away
  ON football_match_results (away_team, match_date DESC);