-- Run this ONLY if a previous migration attempt failed partway through.
-- Safe to run even when tables do not exist yet.
-- Then re-run 001_initial_schema.sql

DROP TABLE IF EXISTS sync_logs CASCADE;
DROP TABLE IF EXISTS dividends CASCADE;
DROP TABLE IF EXISTS race_entries CASCADE;
DROP TABLE IF EXISTS trainers CASCADE;
DROP TABLE IF EXISTS jockeys CASCADE;
DROP TABLE IF EXISTS horses CASCADE;
DROP TABLE IF EXISTS races CASCADE;
DROP TABLE IF EXISTS markets CASCADE;

DROP FUNCTION IF EXISTS update_updated_at() CASCADE;

DROP TYPE IF EXISTS breed_type CASCADE;
DROP TYPE IF EXISTS race_type CASCADE;
DROP TYPE IF EXISTS race_surface CASCADE;
DROP TYPE IF EXISTS market_code CASCADE;
