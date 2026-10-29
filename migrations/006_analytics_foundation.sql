-- Sprint 6: upgrade the tables created in 001; never recreate existing data.
-- Preflight existing duplicate/invalid periods before applying on a shared DB.
BEGIN;
ALTER TABLE watch_sessions ADD COLUMN IF NOT EXISTS session_watch_seconds NUMERIC(12,2);
ALTER TABLE watch_sessions ADD COLUMN IF NOT EXISTS tracking_started_at TIMESTAMPTZ;
ALTER TABLE analytics_snapshots ALTER COLUMN metric_value DROP NOT NULL;
ALTER TABLE analytics_snapshots ALTER COLUMN metric_value TYPE NUMERIC(20,2);
-- Legacy capture time is unknown. Set the default only for future inserts.
ALTER TABLE analytics_snapshots ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ;
ALTER TABLE analytics_snapshots ALTER COLUMN created_at SET DEFAULT clock_timestamp();
CREATE UNIQUE INDEX IF NOT EXISTS uq_analytics_snapshot_period
    ON analytics_snapshots(course_id,metric_type,period_start,period_end);
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_snapshot_period' AND conrelid='analytics_snapshots'::regclass) THEN
        ALTER TABLE analytics_snapshots ADD CONSTRAINT chk_snapshot_period CHECK(period_end>period_start);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='chk_watch_seconds' AND conrelid='watch_sessions'::regclass) THEN
        ALTER TABLE watch_sessions ADD CONSTRAINT chk_watch_seconds CHECK(session_watch_seconds>=0);
    END IF;
END $$;
COMMIT;
