-- 005_care_nursing.sql

-- wound_records table
CREATE TABLE IF NOT EXISTS wound_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    recorded_by UUID NOT NULL REFERENCES users(id),
    date DATE NOT NULL,
    care_type VARCHAR(50) NOT NULL,
    wound_location VARCHAR(100),
    notes TEXT,
    photo_url VARCHAR(500),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wound_records_patient ON wound_records(patient_id, date DESC);

-- Add photo_url to medications
ALTER TABLE medications ADD COLUMN IF NOT EXISTS photo_url VARCHAR(500);
