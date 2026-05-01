-- Add recorded_at to health_records and remove unique-per-day constraint
-- This allows multiple BP/weight readings per day with timestamps

ALTER TABLE health_records ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ;
UPDATE health_records SET recorded_at = created_at WHERE recorded_at IS NULL;
ALTER TABLE health_records ALTER COLUMN recorded_at SET DEFAULT NOW();

ALTER TABLE health_records DROP CONSTRAINT IF EXISTS health_records_patient_id_date_key;

CREATE INDEX IF NOT EXISTS idx_health_records_recorded_at ON health_records(patient_id, recorded_at);
