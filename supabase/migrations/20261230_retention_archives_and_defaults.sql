-- Additive migration for access-restricted deletion retention archives, last_login_at tracking,
-- and off-by-default open_to_work on new registrations. (Do not run against live DB until scheduled.)

ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TEXT;
ALTER TABLE agniveer_profiles ALTER COLUMN open_to_work SET DEFAULT 0;

CREATE TABLE IF NOT EXISTS deleted_account_retentions (
  id TEXT PRIMARY KEY,
  original_user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  identifier_summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  purge_after TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS retained_consents (
  id TEXT PRIMARY KEY,
  original_user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  consent_type TEXT NOT NULL,
  consent_label TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  status TEXT NOT NULL,
  accepted_at TEXT NOT NULL,
  withdrawn_at TEXT,
  deleted_at TEXT NOT NULL,
  purge_after TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS retained_logs (
  id TEXT PRIMARY KEY,
  log_source TEXT NOT NULL,
  original_user_id TEXT,
  actor TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  purge_after TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_deleted_ret_purge ON deleted_account_retentions (purge_after);
CREATE INDEX IF NOT EXISTS idx_retained_consents_purge ON retained_consents (purge_after);
CREATE INDEX IF NOT EXISTS idx_retained_logs_purge ON retained_logs (purge_after);

ALTER TABLE deleted_account_retentions ENABLE ROW LEVEL SECURITY;
ALTER TABLE retained_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE retained_logs ENABLE ROW LEVEL SECURITY;
