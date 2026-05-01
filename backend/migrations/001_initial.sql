-- Uni-Care initial schema migration
-- Run against PostgreSQL (Supabase)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- users
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name  TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('caregiver','family','patient')),
  push_subscription JSONB,
  is_active     BOOLEAN DEFAULT TRUE,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- patients
CREATE TABLE IF NOT EXISTS patients (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name        TEXT NOT NULL,
  birth_year          INT,
  primary_caregiver_id UUID REFERENCES users(id),
  daily_sodium_mg     INT NOT NULL DEFAULT 1500,
  daily_potassium_mg  INT,
  daily_phosphorus_mg INT,
  daily_water_ml      INT,
  daily_calories_kcal INT,
  bp_systolic_max     INT DEFAULT 140,
  bp_diastolic_max    INT DEFAULT 90,
  weight_alert_kg     NUMERIC(4,1) DEFAULT 1.0,
  food_restrictions   TEXT[],
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

-- patient_members
CREATE TABLE IF NOT EXISTS patient_members (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id           UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  user_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  relation             TEXT,
  is_secondary_contact BOOLEAN DEFAULT FALSE,
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (patient_id, user_id)
);

-- food_records
CREATE TABLE IF NOT EXISTS food_records (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id     UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  recorded_by    UUID NOT NULL REFERENCES users(id),
  meal_type      TEXT CHECK (meal_type IN ('breakfast','lunch','dinner','snack')),
  recorded_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source         TEXT NOT NULL CHECK (source IN ('text','ocr','manual')),
  raw_input      TEXT,
  is_confirmed   BOOLEAN DEFAULT FALSE,
  calories_kcal  NUMERIC(7,1),
  sodium_mg      NUMERIC(7,1),
  potassium_mg   NUMERIC(7,1),
  phosphorus_mg  NUMERIC(7,1),
  water_ml       NUMERIC(7,1),
  protein_g      NUMERIC(6,1),
  fat_g          NUMERIC(6,1),
  carbs_g        NUMERIC(6,1),
  llm_confidence TEXT CHECK (llm_confidence IN ('high','medium','low')),
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_food_records_patient_date ON food_records(patient_id, recorded_at);

-- food_record_items
CREATE TABLE IF NOT EXISTS food_record_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  food_record_id UUID NOT NULL REFERENCES food_records(id) ON DELETE CASCADE,
  food_name      TEXT NOT NULL,
  quantity_desc  TEXT,
  quantity_g     NUMERIC(6,1),
  calories_kcal  NUMERIC(6,1),
  sodium_mg      NUMERIC(6,1),
  potassium_mg   NUMERIC(6,1),
  phosphorus_mg  NUMERIC(6,1),
  water_ml       NUMERIC(6,1),
  is_flagged     BOOLEAN DEFAULT FALSE
);

-- nutrient_daily_totals
CREATE TABLE IF NOT EXISTS nutrient_daily_totals (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id    UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  date          DATE NOT NULL,
  calories_kcal NUMERIC(7,1) DEFAULT 0,
  sodium_mg     NUMERIC(7,1) DEFAULT 0,
  potassium_mg  NUMERIC(7,1) DEFAULT 0,
  phosphorus_mg NUMERIC(7,1) DEFAULT 0,
  water_ml      NUMERIC(7,1) DEFAULT 0,
  protein_g     NUMERIC(6,1) DEFAULT 0,
  fat_g         NUMERIC(6,1) DEFAULT 0,
  carbs_g       NUMERIC(6,1) DEFAULT 0,
  updated_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (patient_id, date)
);

-- medical_orders
CREATE TABLE IF NOT EXISTS medical_orders (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id  UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  created_by  UUID NOT NULL REFERENCES users(id),
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,
  valid_from  DATE NOT NULL,
  valid_to    DATE,
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- medications
CREATE TABLE IF NOT EXISTS medications (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id       UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  dosage_desc      TEXT,
  schedule_times   TIME[] NOT NULL,
  stock_count      INT NOT NULL DEFAULT 0,
  doses_per_day    INT NOT NULL DEFAULT 1,
  alert_days_before INT DEFAULT 5,
  is_active        BOOLEAN DEFAULT TRUE,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
);

-- medication_logs
CREATE TABLE IF NOT EXISTS medication_logs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  medication_id UUID NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  patient_id    UUID NOT NULL REFERENCES patients(id),
  scheduled_at  TIMESTAMPTZ NOT NULL,
  confirmed_at  TIMESTAMPTZ,
  confirmed_by  UUID REFERENCES users(id),
  status        TEXT DEFAULT 'pending' CHECK (status IN ('pending','confirmed','missed'))
);
CREATE INDEX IF NOT EXISTS idx_medication_logs_scheduled ON medication_logs(patient_id, scheduled_at);

-- health_records
CREATE TABLE IF NOT EXISTS health_records (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id   UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  recorded_by  UUID NOT NULL REFERENCES users(id),
  date         DATE NOT NULL,
  systolic_bp  INT,
  diastolic_bp INT,
  weight_kg    NUMERIC(4,1),
  mood_score   INT CHECK (mood_score BETWEEN 1 AND 5),
  symptoms     TEXT[],
  notes        TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (patient_id, date)
);
CREATE INDEX IF NOT EXISTS idx_health_records_patient_date ON health_records(patient_id, date);

-- alerts
CREATE TABLE IF NOT EXISTS alerts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id   UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  type         TEXT NOT NULL,
  severity     TEXT NOT NULL CHECK (severity IN ('low','medium','high')),
  message      TEXT NOT NULL,
  metadata     JSONB,
  is_read      BOOLEAN DEFAULT FALSE,
  triggered_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_alerts_patient_unread ON alerts(patient_id, is_read, triggered_at DESC);

-- encouragements
CREATE TABLE IF NOT EXISTS encouragements (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id     UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  sent_by        UUID NOT NULL REFERENCES users(id),
  message        TEXT NOT NULL,
  scheduled_date DATE NOT NULL,
  sent_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- rehab_checkins
CREATE TABLE IF NOT EXISTS rehab_checkins (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  checked_at TIMESTAMPTZ DEFAULT NOW(),
  notes      TEXT
);

-- ocr_usage
CREATE TABLE IF NOT EXISTS ocr_usage (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year_month  CHAR(7) NOT NULL UNIQUE,
  usage_count INT NOT NULL DEFAULT 0,
  is_blocked  BOOLEAN DEFAULT FALSE,
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- offline_periods
CREATE TABLE IF NOT EXISTS offline_periods (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  caregiver_id         UUID NOT NULL REFERENCES users(id),
  patient_id           UUID NOT NULL REFERENCES patients(id),
  start_time           TIMESTAMPTZ NOT NULL,
  end_time             TIMESTAMPTZ NOT NULL,
  secondary_contact_id UUID REFERENCES users(id),
  created_at           TIMESTAMPTZ DEFAULT NOW()
);
