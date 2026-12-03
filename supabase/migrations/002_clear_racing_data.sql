-- 清除所有賽事資料，保留資料表結構與 markets 初始設定
-- 在 Supabase SQL Editor 執行此檔案即可還原到「空資料庫、schema 完整」的初始狀態

TRUNCATE TABLE dividends CASCADE;
TRUNCATE TABLE race_entries CASCADE;
TRUNCATE TABLE sync_logs CASCADE;
TRUNCATE TABLE races CASCADE;
TRUNCATE TABLE horses CASCADE;
TRUNCATE TABLE jockeys CASCADE;
TRUNCATE TABLE trainers CASCADE;

-- 確認 markets 初始資料存在（若已存在則略過）
INSERT INTO markets (code, name_en, name_zh, enabled, collector_type, data_completeness) VALUES
  ('HK', 'Hong Kong', '香港', true, 'hkjc', 'full'),
  ('JP', 'Japan', '日本', false, 'netkeiba', 'partial'),
  ('UK', 'United Kingdom', '英國', false, 'racingpost', 'partial'),
  ('IE', 'Ireland', '愛爾蘭', false, 'racingpost', 'partial'),
  ('US', 'United States', '美國', false, 'equibase', 'partial'),
  ('AU', 'Australia', '澳洲', false, 'racingcom', 'partial'),
  ('AE', 'UAE', '阿聯酋', false, 'meydan', 'limited'),
  ('TR', 'Turkey', '土耳其', false, 'tjk', 'limited')
ON CONFLICT (code) DO UPDATE SET
  last_synced_at = NULL,
  enabled = EXCLUDED.enabled,
  collector_type = EXCLUDED.collector_type,
  data_completeness = EXCLUDED.data_completeness;
