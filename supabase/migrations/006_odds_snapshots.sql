-- Odds snapshots: pre-race live odds history vs final result odds

COMMENT ON COLUMN race_entries.win_odds IS 'Final win odds from HKJC results (post-race)';

ALTER TABLE race_entries ADD COLUMN IF NOT EXISTS win_odds_snapshot NUMERIC(10, 2);
ALTER TABLE race_entries ADD COLUMN IF NOT EXISTS odds_captured_at TIMESTAMPTZ;

COMMENT ON COLUMN race_entries.win_odds_snapshot IS 'Latest pre-race live win odds snapshot';
COMMENT ON COLUMN race_entries.odds_captured_at IS 'When win_odds_snapshot was last captured';

CREATE TABLE IF NOT EXISTS odds_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  race_id UUID NOT NULL REFERENCES races(id) ON DELETE CASCADE,
  horse_no INTEGER NOT NULL,
  win_odds NUMERIC(10, 2) NOT NULL,
  source TEXT NOT NULL DEFAULT 'hkjc_win_odds',
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_odds_snapshots_race_time
  ON odds_snapshots (race_id, captured_at DESC);

CREATE INDEX IF NOT EXISTS idx_odds_snapshots_race_horse
  ON odds_snapshots (race_id, horse_no, captured_at DESC);

ALTER TABLE race_analyses ADD COLUMN IF NOT EXISTS odds_captured_at TIMESTAMPTZ;
ALTER TABLE race_analyses ADD COLUMN IF NOT EXISTS odds_snapshot JSONB DEFAULT '[]';
ALTER TABLE race_analyses ADD COLUMN IF NOT EXISTS odds_source TEXT;
