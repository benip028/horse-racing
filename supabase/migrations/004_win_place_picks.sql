-- Win / Place / Quinella / QP strategy storage

ALTER TABLE race_analyses ADD COLUMN IF NOT EXISTS win_place_picks JSONB;
