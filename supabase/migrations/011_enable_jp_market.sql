-- 啟用日本海外轉播市場（馬會 GraphQL S1 等）
UPDATE markets
SET
  enabled = true,
  data_completeness = 'partial',
  collector_type = 'hkjc_overseas'
WHERE code = 'JP';