-- 合併重複賽事列、加上自然鍵唯一索引，並清理完全相同的足球盤口快照

ALTER TABLE races ADD COLUMN IF NOT EXISTS venue_code TEXT;

UPDATE races
SET venue_code = split_part(external_id, '_', 3)
WHERE venue_code IS NULL
  AND external_id ~ '^[A-Z]{2}_[0-9]{4}-[0-9]{2}-[0-9]{2}_[^_]+_[0-9]+$';

UPDATE races
SET venue_code = CASE
  WHEN venue IN ('Happy Valley', 'HV') OR venue LIKE '%跑馬%' THEN 'HV'
  WHEN venue IN ('Sha Tin', 'ST') OR venue LIKE '%沙田%' THEN 'ST'
  ELSE venue_code
END
WHERE market = 'HK' AND (venue_code IS NULL OR venue_code IN ('Sha Tin', 'Happy Valley'));

-- 合併同一 (market, race_date, race_no, venue_code) 的多列賽事
DO $$
DECLARE
  grp RECORD;
  keeper_id UUID;
  loser_id UUID;
  i INT;
BEGIN
  FOR grp IN
    SELECT
      market,
      race_date,
      race_no,
      venue_code,
      array_agg(id ORDER BY updated_at DESC NULLS LAST, created_at DESC) AS ids
    FROM races
    WHERE venue_code IS NOT NULL AND venue_code <> ''
    GROUP BY market, race_date, race_no, venue_code
    HAVING COUNT(*) > 1
  LOOP
    keeper_id := grp.ids[1];
    FOR i IN 2..array_length(grp.ids, 1) LOOP
      loser_id := grp.ids[i];

      DELETE FROM race_entries loser
      WHERE loser.race_id = loser_id
        AND EXISTS (
          SELECT 1 FROM race_entries k
          WHERE k.race_id = keeper_id AND k.horse_no = loser.horse_no
        );

      UPDATE race_entries SET race_id = keeper_id WHERE race_id = loser_id;

      UPDATE odds_snapshots SET race_id = keeper_id WHERE race_id = loser_id;
      UPDATE dividends SET race_id = keeper_id WHERE race_id = loser_id;
      DELETE FROM race_analyses WHERE race_id = loser_id;
      DELETE FROM race_post_reviews WHERE race_id = loser_id;

      DELETE FROM races WHERE id = loser_id;
    END LOOP;

    UPDATE races
    SET external_id = market::text || '_' || race_date::text || '_' || venue_code || '_' || race_no::text
    WHERE id = keeper_id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_races_natural_key
  ON races (market, race_date, race_no, venue_code)
  WHERE venue_code IS NOT NULL AND venue_code <> '';

-- 刪除連續完全相同的足球盤口 payload（保留較新一筆）
DELETE FROM football_odds_snapshots a
USING football_odds_snapshots b
WHERE a.match_id = b.match_id
  AND a.id < b.id
  AND a.payload IS NOT DISTINCT FROM b.payload;