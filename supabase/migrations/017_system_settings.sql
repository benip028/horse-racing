-- 全站運行參數（V3.8 / 足球等），僅後端 service role 讀寫；一般會員不可改

CREATE TABLE IF NOT EXISTS app_system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE app_system_settings ENABLE ROW LEVEL SECURITY;

-- 依 12/13 爆冷覆盤方向：略提高冷門／外檔保底與防冷權重
INSERT INTO app_system_settings (key, value)
VALUES (
  'v38_config',
  '{
    "formWeight": 0.47,
    "longshotMin": 0.08,
    "longshotMinLong": 0.12,
    "minOuterSprint": 0.14,
    "minOuterMile": 0.10,
    "tierceUpsetWeight": 0.52
  }'::jsonb
)
ON CONFLICT (key) DO UPDATE
SET
  value = EXCLUDED.value,
  updated_at = now();

INSERT INTO app_system_settings (key, value)
VALUES ('fb_config', '{}'::jsonb)
ON CONFLICT (key) DO NOTHING;