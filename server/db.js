import fs from 'node:fs'
import path from 'node:path'
import tls from 'node:tls'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import pg from 'pg'
import { hashPassword, generateId } from './auth.js'

const { Pool } = pg
const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const POLICY_VERSION = '2026.1-IN'
export const DATA_DIR =
  process.env.SWASTIK_DATA_DIR ||
  (process.env.VERCEL ? '/tmp/swastik-data' : path.join(__dirname, 'data'))
export const UPLOADS_DIR =
  process.env.SWASTIK_UPLOADS_DIR ||
  (process.env.VERCEL ? '/tmp/swastik-uploads' : path.join(__dirname, 'uploads'))

const RAW_PG_URL =
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.DATABASE_URL ||
  process.env.SUPABASE_DB_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  ''

export const DB_MODE = RAW_PG_URL ? 'postgres' : 'sqlite'

export function normalizePemCertificates(text) {
  const blocks = []
  const regex = /-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g
  let m
  while ((m = regex.exec(text)) !== null) {
    const cleanBody = m[1].replace(/\s+/g, '')
    if (cleanBody) {
      const wrapped = cleanBody.match(/.{1,64}/g)?.join('\n') || cleanBody
      blocks.push(`-----BEGIN CERTIFICATE-----\n${wrapped}\n-----END CERTIFICATE-----`)
    }
  }
  return blocks.length > 0 ? blocks.join('\n') : text.trim()
}

export function isValidPemCert(pem) {
  if (!pem || typeof pem !== 'string' || !pem.includes('BEGIN CERTIFICATE')) return false
  try {
    new crypto.X509Certificate(pem)
    return true
  } catch {
    return false
  }
}

export function resolveDbCaCert() {
  let raw = String(
    process.env.SWASTIK_DB_CA_CERT ||
      process.env.POSTGRES_CA_CERT ||
      process.env.PG_CA_CERT ||
      process.env.SUPABASE_DB_CA ||
      process.env.PGSSLROOTCERT ||
      '',
  ).trim()
  if (!raw) return undefined
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    raw = raw.slice(1, -1).trim()
  }
  const normalized = raw.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').trim()
  if (normalized.includes('BEGIN CERTIFICATE')) {
    return normalizePemCertificates(normalized)
  }
  if (fs.existsSync(raw)) {
    return normalizePemCertificates(fs.readFileSync(raw, 'utf8').trim())
  }
  try {
    const decoded = Buffer.from(raw, 'base64').toString('utf8').trim()
    if (decoded.includes('BEGIN CERTIFICATE')) {
      return normalizePemCertificates(decoded)
    }
  } catch {}
  return undefined
}

export function buildPgPoolConfig(connStr) {
  const ca = resolveDbCaCert()
  const sslConfig = {
    rejectUnauthorized: true,
    ...(ca ? { ca: [ca, ...tls.rootCertificates] } : {}),
  }
  try {
    const parsed = new URL(connStr)
    const isLocal =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1'
    parsed.searchParams.delete('sslmode')
    parsed.searchParams.delete('supa')
    parsed.searchParams.delete('sslrootcert')
    parsed.searchParams.delete('sslcert')
    parsed.searchParams.delete('sslkey')
    return {
      connectionString: parsed.toString(),
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? false : sslConfig,
    }
  } catch {
    return {
      connectionString: connStr,
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      ssl: sslConfig,
    }
  }
}

function toPgPlaceholders(sql) {
  let idx = 0
  return sql.replace(/\?/g, () => `$${++idx}`)
}

let pool = null
let sqliteDb = null

if (DB_MODE === 'postgres') {
  pool = new Pool(buildPgPoolConfig(RAW_PG_URL))
} else {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  sqliteDb = new DatabaseSync(path.join(DATA_DIR, 'swastik.db'))
  sqliteDb.exec('PRAGMA journal_mode = WAL;')
  sqliteDb.exec('PRAGMA foreign_keys = ON;')
}

export const db = {
  prepare(sql) {
    if (DB_MODE === 'postgres') {
      const pgSql = toPgPlaceholders(sql)
      return {
        async get(...params) {
          const res = await pool.query(pgSql, params)
          return res.rows[0]
        },
        async all(...params) {
          const res = await pool.query(pgSql, params)
          return res.rows
        },
        async run(...params) {
          const res = await pool.query(pgSql, params)
          return { changes: res.rowCount ?? 0 }
        },
      }
    }
    const stmt = sqliteDb.prepare(sql)
    return {
      async get(...params) {
        return stmt.get(...params)
      },
      async all(...params) {
        return stmt.all(...params)
      },
      async run(...params) {
        return stmt.run(...params)
      },
    }
  },
  async exec(sql) {
    if (DB_MODE === 'postgres') {
      await pool.query(sql)
    } else {
      sqliteDb.exec(sql)
    }
  },
  async close() {
    if (DB_MODE === 'postgres' && pool) {
      await pool.end()
    } else if (sqliteDb) {
      sqliteDb.close()
    }
  },
}

const PG_SCHEMA_SQL = `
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
    data ${DB_MODE === 'postgres' ? 'BYTEA' : 'BLOB'} NOT NULL,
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
`

const PG_INDEXES_AND_RLS_SQL = `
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
`

export async function recordConsent(userId, role, consentType, consentLabel, req = null) {
  const ip =
    req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
    req?.socket?.remoteAddress ||
    'local'
  const ua = String(req?.headers?.['user-agent'] || '').slice(0, 160)
  await db
    .prepare(`
      INSERT INTO consent_ledger (
        id, user_id, role, consent_type, consent_label, policy_version, status, accepted_at, ip_address, user_agent
      ) VALUES (?, ?, ?, ?, ?, ?, 'granted', ?, ?, ?)
      ON CONFLICT (id) DO NOTHING
    `)
    .run(
      generateId('cns'),
      userId,
      role,
      consentType,
      consentLabel,
      POLICY_VERSION,
      new Date().toISOString(),
      ip,
      ua,
    )
}

export async function logActivity(userId, actor, action, type) {
  await db
    .prepare(
      'INSERT INTO activity_log (id, user_id, actor, action, type, timestamp) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
    )
    .run(generateId('act'), userId || null, actor, action, type, new Date().toISOString())
}

export async function logAuditEvent({
  eventType,
  actorUserId = null,
  actorRole = '',
  actorLabel = '',
  targetUserId = null,
  resourceType = '',
  resourceId = '',
  details = '',
  req = null,
}) {
  const ip =
    req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
    req?.socket?.remoteAddress ||
    'local'
  const ua = String(req?.headers?.['user-agent'] || '').slice(0, 160)
  await db
    .prepare(`
      INSERT INTO audit_log (
        id, event_type, actor_user_id, actor_role, actor_label,
        target_user_id, resource_type, resource_id, details, ip_address, user_agent, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO NOTHING
    `)
    .run(
      generateId('aud'),
      String(eventType || 'event'),
      actorUserId || null,
      String(actorRole || ''),
      String(actorLabel || ''),
      targetUserId || null,
      String(resourceType || ''),
      String(resourceId || ''),
      String(details || ''),
      ip,
      ua,
      new Date().toISOString(),
    )
}

async function seedIfEmpty() {
  const row = await db.prepare('SELECT COUNT(*) AS count FROM users').get()
  if (Number(row?.count || 0) > 0) return

  const adminPassword = String(process.env.SWASTIK_ADMIN_PASSWORD || '')
  if (adminPassword.length < 12) {
    return
  }

  const now = new Date().toISOString()
  await db
    .prepare(
      'INSERT INTO users (id, role, email, phone, password_hash, language, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
    )
    .run('admin_root', 'admin', 'admin@swastikcmd.in', null, hashPassword(adminPassword), 'English', now)
}

let initPromise = null

export function ensureDbReady() {
  if (!initPromise) {
    initPromise = (async () => {
      await db.exec(PG_SCHEMA_SQL)
      if (DB_MODE === 'postgres') {
        await db.exec('ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TEXT;')
        await db.exec('ALTER TABLE agniveer_profiles ADD COLUMN IF NOT EXISTS photo_storage_path TEXT;')
        await db.exec('ALTER TABLE companies ADD COLUMN IF NOT EXISTS logo_storage_path TEXT;')
        await db.exec(PG_INDEXES_AND_RLS_SQL)
      } else {
        try {
          await db.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT;')
        } catch {}
        try {
          await db.exec("ALTER TABLE agniveer_profiles ADD COLUMN nominee_name TEXT NOT NULL DEFAULT '';")
        } catch {}
        try {
          await db.exec("ALTER TABLE agniveer_profiles ADD COLUMN nominee_contact TEXT NOT NULL DEFAULT '';")
        } catch {}
        try {
          await db.exec('ALTER TABLE agniveer_profiles ADD COLUMN photo_storage_path TEXT;')
        } catch {}
        try {
          await db.exec('ALTER TABLE companies ADD COLUMN logo_storage_path TEXT;')
        } catch {}
      }

      await seedIfEmpty()
      await import('./storage.js').then((m) => m.ensurePrivateBucket()).catch(() => {})
    })().catch((err) => {
      initPromise = null
      throw err
    })
  }
  return initPromise
}
