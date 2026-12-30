-- SWASTIK CMD — Supabase Postgres Schema, Indexes, Private Storage & RLS
-- Safe to run repeatedly (idempotent) in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('agniveer', 'company', 'admin')),
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'English',
  last_login_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  role TEXT NOT NULL,
  code TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agniveer_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  wing TEXT NOT NULL,
  tenure TEXT NOT NULL,
  trade TEXT NOT NULL,
  service_code TEXT NOT NULL DEFAULT '',
  batch_year TEXT NOT NULL DEFAULT '',
  exit_status TEXT NOT NULL DEFAULT '',
  conduct TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL,
  date_of_birth TEXT NOT NULL DEFAULT '',
  hide_dob INTEGER NOT NULL DEFAULT 1,
  height_weight TEXT NOT NULL DEFAULT '',
  languages TEXT NOT NULL DEFAULT 'Hindi, English',
  medical_category TEXT NOT NULL DEFAULT '',
  education_credit TEXT NOT NULL DEFAULT '',
  open_to_work INTEGER NOT NULL DEFAULT 0,
  availability TEXT NOT NULL DEFAULT 'Immediate joining',
  bio TEXT NOT NULL DEFAULT '',
  identity_level TEXT NOT NULL DEFAULT 'Self-declared',
  photo_storage_path TEXT,
  nominee_name TEXT NOT NULL DEFAULT '',
  nominee_contact TEXT NOT NULL DEFAULT '',
  training_json TEXT NOT NULL DEFAULT '[]',
  job_preferences_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  checklist_key TEXT,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  issuer TEXT NOT NULL,
  masked_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'In review',
  rejection_reason TEXT NOT NULL DEFAULT '',
  issued_at TEXT,
  expires_at TEXT,
  file_name TEXT,
  storage_path TEXT,
  mime_type TEXT,
  file_size INTEGER DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  verified_by TEXT,
  verified_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  frequency TEXT NOT NULL,
  consistency TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS abilities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  level TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  linked_doc_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
  visible INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  industry TEXT NOT NULL,
  location TEXT NOT NULL,
  trust_tier TEXT NOT NULL DEFAULT 'Pending review',
  accent TEXT NOT NULL DEFAULT 'bg-[#1f262c]',
  initials TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  employees TEXT NOT NULL DEFAULT '—',
  contact_email TEXT NOT NULL DEFAULT '',
  cin TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  psara_number TEXT NOT NULL DEFAULT '',
  psara_valid_until TEXT NOT NULL DEFAULT '',
  logo_storage_path TEXT,
  looking_for_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS company_images (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  caption TEXT NOT NULL DEFAULT '',
  file_name TEXT,
  storage_path TEXT NOT NULL,
  mime_type TEXT,
  file_size INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS company_compliance_docs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  doc_key TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  rejection_reason TEXT NOT NULL DEFAULT '',
  file_name TEXT,
  storage_path TEXT,
  mime_type TEXT,
  file_size INTEGER DEFAULT 0,
  verified_by TEXT,
  verified_at TEXT,
  uploaded_at TEXT NOT NULL,
  UNIQUE(company_id, doc_key)
);

CREATE TABLE IF NOT EXISTS job_posts (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  openings INTEGER NOT NULL DEFAULT 1,
  location TEXT NOT NULL,
  site_address TEXT NOT NULL DEFAULT '',
  salary_from TEXT NOT NULL DEFAULT '',
  salary_to TEXT NOT NULL DEFAULT '',
  shifts_json TEXT NOT NULL DEFAULT '["Day"]',
  duty_hours TEXT NOT NULL DEFAULT '8 hours',
  weekly_off TEXT NOT NULL DEFAULT '1 a week',
  facilities_json TEXT NOT NULL DEFAULT '[]',
  job_type TEXT NOT NULL DEFAULT 'Permanent',
  armed_role TEXT NOT NULL DEFAULT 'Unarmed',
  fitness_req TEXT NOT NULL DEFAULT '',
  joining_date TEXT NOT NULL DEFAULT '',
  tenure_pref TEXT NOT NULL DEFAULT '4 or 6 years',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shortlists (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (company_id, person_id)
);

CREATE TABLE IF NOT EXISTS consent_requests (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  direction TEXT NOT NULL DEFAULT 'company_to_user',
  document_ids_json TEXT NOT NULL DEFAULT '[]',
  purpose TEXT NOT NULL DEFAULT '',
  requested_duration TEXT NOT NULL DEFAULT '90 days',
  status TEXT NOT NULL DEFAULT 'Pending',
  created_at TEXT NOT NULL,
  responded_at TEXT,
  expires_at TEXT
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  role_id TEXT NOT NULL REFERENCES job_posts(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_title TEXT NOT NULL,
  location TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Applied',
  applied_at TEXT NOT NULL,
  candidate_confirmed_join INTEGER NOT NULL DEFAULT 0,
  employer_confirmed_join INTEGER NOT NULL DEFAULT 0,
  UNIQUE(role_id, person_id)
);

CREATE TABLE IF NOT EXISTS job_reports (
  id TEXT PRIMARY KEY,
  role_id TEXT NOT NULL,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  role_title TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  reported_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending'
);

CREATE TABLE IF NOT EXISTS activity_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  type TEXT NOT NULL,
  timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS consent_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  consent_type TEXT NOT NULL,
  consent_label TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'granted',
  accepted_at TEXT NOT NULL,
  withdrawn_at TEXT,
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS grievances (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',
  resolution_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS file_blobs (
  storage_path TEXT PRIMARY KEY,
  mime_type TEXT,
  data BYTEA NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  actor_user_id TEXT,
  actor_role TEXT NOT NULL DEFAULT '',
  actor_label TEXT NOT NULL DEFAULT '',
  target_user_id TEXT,
  resource_type TEXT NOT NULL DEFAULT '',
  resource_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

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

-- Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_otp_lookup ON otp_codes (identifier, role, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_user ON documents (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_habits_user ON habits (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_abilities_user ON abilities (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_companies_owner ON companies (owner_user_id);
CREATE INDEX IF NOT EXISTS idx_company_docs_company ON company_compliance_docs (company_id, uploaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_company_images_company ON company_images (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_posts_company ON job_posts (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_company ON consent_requests (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_person ON consent_requests (person_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_apps_person ON applications (person_id, applied_at DESC);
CREATE INDEX IF NOT EXISTS idx_apps_company ON applications (company_id, applied_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log (user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_consent_user ON consent_ledger (user_id, accepted_at DESC);
CREATE INDEX IF NOT EXISTS idx_grievances_user ON grievances (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_log (target_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_log (actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_deleted_ret_purge ON deleted_account_retentions (purge_after);
CREATE INDEX IF NOT EXISTS idx_retained_consents_purge ON retained_consents (purge_after);
CREATE INDEX IF NOT EXISTS idx_retained_logs_purge ON retained_logs (purge_after);

-- Enable Row-Level Security on every exposed public table (all access goes through Express backend)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE agniveer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE abilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_compliance_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE shortlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE grievances ENABLE ROW LEVEL SECURITY;
ALTER TABLE file_blobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE deleted_account_retentions ENABLE ROW LEVEL SECURITY;
ALTER TABLE retained_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE retained_logs ENABLE ROW LEVEL SECURITY;
