-- Horse Racing Analysis System - Initial Schema
-- Supports 7 markets with unified canonical model

CREATE TYPE market_code AS ENUM ('HK', 'JP', 'UK', 'IE', 'US', 'AU', 'AE', 'TR');
CREATE TYPE race_surface AS ENUM ('turf', 'dirt', 'synthetic', 'all_weather', 'unknown');
CREATE TYPE race_type AS ENUM ('flat', 'hurdle', 'chase', 'nh_flat', 'unknown');
CREATE TYPE breed_type AS ENUM ('thoroughbred', 'arabian', 'unknown');

CREATE TABLE markets (
  code market_code PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_zh TEXT,
  enabled BOOLEAN NOT NULL DEFAULT false,
  collector_type TEXT,
  last_synced_at TIMESTAMPTZ,
  data_completeness TEXT DEFAULT 'limited'
);

INSERT INTO markets (code, name_en, name_zh, enabled, collector_type, data_completeness) VALUES
  ('HK', 'Hong Kong', '香港', true, 'hkjc', 'full'),
  ('JP', 'Japan', '日本', false, 'netkeiba', 'partial'),
  ('UK', 'United Kingdom', '英國', false, 'racingpost', 'partial'),
  ('IE', 'Ireland', '愛爾蘭', false, 'racingpost', 'partial'),
  ('US', 'United States', '美國', false, 'equibase', 'partial'),
  ('AU', 'Australia', '澳洲', false, 'racingcom', 'partial'),
  ('AE', 'UAE', '阿聯酋', false, 'meydan', 'limited'),
  ('TR', 'Turkey', '土耳其', false, 'tjk', 'limited');

CREATE TABLE races (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market market_code NOT NULL REFERENCES markets(code),
  external_id TEXT NOT NULL,
  race_date DATE NOT NULL,
  venue TEXT NOT NULL,
  race_no INTEGER NOT NULL,
  race_name TEXT,
  race_class TEXT,
  distance_m INTEGER,
  surface race_surface NOT NULL DEFAULT 'unknown',
  going TEXT,
  course TEXT,
  race_type race_type NOT NULL DEFAULT 'flat',
  breed breed_type NOT NULL DEFAULT 'thoroughbred',
  purse TEXT,
  sectional_times JSONB,
  winning_time TEXT,
  raw_metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (market, external_id)
);

CREATE INDEX idx_races_market_date ON races (market, race_date DESC);
CREATE INDEX idx_races_venue ON races (venue);

CREATE TABLE horses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market market_code NOT NULL,
  external_id TEXT NOT NULL,
  name TEXT NOT NULL,
  name_zh TEXT,
  sire TEXT,
  dam TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (market, external_id)
);

CREATE TABLE jockeys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market market_code NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (market, name)
);

CREATE TABLE trainers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market market_code NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (market, name)
);

CREATE TABLE race_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  race_id UUID NOT NULL REFERENCES races(id) ON DELETE CASCADE,
  horse_id UUID REFERENCES horses(id),
  jockey_id UUID REFERENCES jockeys(id),
  trainer_id UUID REFERENCES trainers(id),
  horse_no INTEGER NOT NULL,
  finish_placing INTEGER,
  draw INTEGER,
  actual_weight INTEGER,
  declared_weight INTEGER,
  lbw TEXT,
  finish_time TEXT,
  win_odds NUMERIC(10, 2),
  running_position TEXT,
  incident TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (race_id, horse_no)
);

CREATE INDEX idx_race_entries_race ON race_entries (race_id);
CREATE INDEX idx_race_entries_horse ON race_entries (horse_id);

CREATE TABLE dividends (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  race_id UUID NOT NULL REFERENCES races(id) ON DELETE CASCADE,
  pool TEXT NOT NULL,
  winning_combination TEXT,
  dividend NUMERIC(12, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (race_id, pool, winning_combination)
);

CREATE TABLE sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market market_code NOT NULL REFERENCES markets(code),
  status TEXT NOT NULL CHECK (status IN ('running', 'success', 'failed')),
  records_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_sync_logs_market ON sync_logs (market, started_at DESC);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER races_updated_at
  BEFORE UPDATE ON races
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
