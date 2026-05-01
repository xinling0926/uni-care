-- Family account system migration

CREATE TABLE IF NOT EXISTS families (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                 TEXT NOT NULL,
  qr_token             UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  pin_hash             TEXT NOT NULL,
  pin_failed_attempts  INT NOT NULL DEFAULT 0,
  pin_locked_until     TIMESTAMPTZ,
  admin_user_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  updated_at           TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS family_members (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'caregiver', 'patient')),
  display_name  TEXT NOT NULL,
  avatar_emoji  TEXT NOT NULL DEFAULT '👤',
  patient_id    UUID REFERENCES patients(id) ON DELETE SET NULL,
  user_id       UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_families_qr_token ON families(qr_token);
CREATE INDEX IF NOT EXISTS idx_family_members_family ON family_members(family_id);
