-- 007_medication_notes.sql
-- Change schedule_times from TIME[] to TEXT[] to support descriptive labels (早上, 飯前, etc.)
-- Add notes column to medications

ALTER TABLE medications ALTER COLUMN schedule_times TYPE TEXT[] USING schedule_times::TEXT[];
ALTER TABLE medications ADD COLUMN IF NOT EXISTS notes VARCHAR(500);
