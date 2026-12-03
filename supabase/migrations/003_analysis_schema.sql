-- Analysis & racecard support

ALTER TABLE races ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed'
  CHECK (status IN ('upcoming', 'completed'));

CREATE TABLE IF NOT EXISTS race_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  race_id UUID REFERENCES races(id) ON DELETE CASCADE,
  race_key TEXT NOT NULL,
  race_date DATE NOT NULL,
  venue TEXT NOT NULL,
  race_no INTEGER NOT NULL,
  pace_forecast TEXT,
  track_bias TEXT,
  distance_class TEXT,
  field_size INTEGER,
  horse_scores JSONB NOT NULL DEFAULT '[]',
  tierce_primary TEXT,
  tierce_backup TEXT,
  trio_pick TEXT,
  quartet_combos JSONB,
  v38_checks JSONB,
  ai_narrative TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (race_key)
);

CREATE INDEX IF NOT EXISTS idx_race_analyses_date ON race_analyses (race_date DESC, race_no);
