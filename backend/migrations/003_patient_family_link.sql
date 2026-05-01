-- Link each family (QR group) to exactly one patient
ALTER TABLE families ADD COLUMN IF NOT EXISTS patient_id UUID UNIQUE REFERENCES patients(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_families_patient_id ON families(patient_id);
