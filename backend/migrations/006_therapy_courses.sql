-- 006_therapy_courses.sql

CREATE TABLE IF NOT EXISTS therapy_courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    start_date DATE,
    end_date DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_therapy_courses_patient ON therapy_courses(patient_id);

ALTER TABLE medications ADD COLUMN IF NOT EXISTS therapy_course_id UUID REFERENCES therapy_courses(id) ON DELETE SET NULL;
ALTER TABLE wound_records ADD COLUMN IF NOT EXISTS therapy_course_id UUID REFERENCES therapy_courses(id) ON DELETE SET NULL;
