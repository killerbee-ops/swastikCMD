-- Migration for existing rows (DO NOT auto-execute against production).
-- Resets unverified / self-reported Agniveer service fields to blank & 'Self-declared'
-- unless the Agniveer has an Admin-verified discharge document with an uploaded file.

BEGIN;

ALTER TABLE agniveer_profiles
  ALTER COLUMN service_code SET DEFAULT '',
  ALTER COLUMN batch_year SET DEFAULT '',
  ALTER COLUMN exit_status SET DEFAULT '',
  ALTER COLUMN conduct SET DEFAULT '',
  ALTER COLUMN medical_category SET DEFAULT '',
  ALTER COLUMN identity_level SET DEFAULT 'Self-declared';

UPDATE agniveer_profiles AS ap
SET
  identity_level = 'Self-declared',
  medical_category = '',
  exit_status = '',
  conduct = '',
  service_code = ''
WHERE NOT EXISTS (
  SELECT 1
  FROM documents AS d
  WHERE d.user_id = ap.user_id
    AND d.checklist_key = 'discharge'
    AND d.status = 'Verified'
    AND d.storage_path IS NOT NULL
    AND d.verified_by IS NOT NULL
);

COMMIT;
