-- Extended HK features for Phase 2 analysis

ALTER TABLE race_entries ADD COLUMN IF NOT EXISTS rating INTEGER;
ALTER TABLE race_entries ADD COLUMN IF NOT EXISTS class_change TEXT;

COMMENT ON COLUMN race_entries.rating IS 'HKJC rating at time of race';
COMMENT ON COLUMN race_entries.class_change IS 'Class up/down/same indicator';
