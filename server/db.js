import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import pg from 'pg'
import { hashPassword, generateId } from './auth.js'

const { Pool } = pg
const __dirname = path.dirname(fileURLToPath(import.meta.url))

export const POLICY_VERSION = '2026.1-IN'
export const DATA_DIR = process.env.VERCEL
  ? '/tmp/swastik-data'
  : path.join(__dirname, 'data')
export const UPLOADS_DIR = process.env.VERCEL
  ? '/tmp/swastik-uploads'
  : path.join(__dirname, 'uploads')

const RAW_PG_URL =
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.DATABASE_URL ||
  process.env.SUPABASE_DB_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  ''

export const DB_MODE = RAW_PG_URL ? 'postgres' : 'sqlite'

function buildPgPoolConfig(connStr) {
  try {
    const parsed = new URL(connStr)
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
    parsed.searchParams.delete('sslmode')
    parsed.searchParams.delete('supa')
    return {
      connectionString: parsed.toString(),
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    }
  } catch {
    return {
      connectionString: connStr,
      max: 5,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      ssl: { rejectUnauthorized: false },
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
}

const PG_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('agniveer', 'company', 'admin')),
    email TEXT UNIQUE,
    phone TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'English',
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
    service_code TEXT NOT NULL,
    batch_year TEXT NOT NULL,
    exit_status TEXT NOT NULL DEFAULT 'Completed tenure',
    conduct TEXT NOT NULL DEFAULT 'As on certificate',
    location TEXT NOT NULL,
    date_of_birth TEXT NOT NULL DEFAULT '',
    hide_dob INTEGER NOT NULL DEFAULT 1,
    height_weight TEXT NOT NULL DEFAULT '',
    languages TEXT NOT NULL DEFAULT 'Hindi, English',
    medical_category TEXT NOT NULL DEFAULT 'SHAPE-1',
    education_credit TEXT NOT NULL DEFAULT '',
    open_to_work INTEGER NOT NULL DEFAULT 1,
    availability TEXT NOT NULL DEFAULT 'Immediate joining',
    bio TEXT NOT NULL DEFAULT '',
    identity_level TEXT NOT NULL DEFAULT 'Verified',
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
    looking_for_json TEXT NOT NULL DEFAULT '[]',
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
`

const PG_INDEXES_AND_RLS_SQL = `
  CREATE INDEX IF NOT EXISTS idx_otp_lookup ON otp_codes (identifier, role, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_documents_user ON documents (user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_habits_user ON habits (user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_abilities_user ON abilities (user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_companies_owner ON companies (owner_user_id);
  CREATE INDEX IF NOT EXISTS idx_company_docs_company ON company_compliance_docs (company_id, uploaded_at DESC);
  CREATE INDEX IF NOT EXISTS idx_job_posts_company ON job_posts (company_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_requests_company ON consent_requests (company_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_requests_person ON consent_requests (person_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_apps_person ON applications (person_id, applied_at DESC);
  CREATE INDEX IF NOT EXISTS idx_apps_company ON applications (company_id, applied_at DESC);
  CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log (user_id, timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_consent_user ON consent_ledger (user_id, accepted_at DESC);
  CREATE INDEX IF NOT EXISTS idx_grievances_user ON grievances (user_id, created_at DESC);

  ALTER TABLE users ENABLE ROW LEVEL SECURITY;
  ALTER TABLE otp_codes ENABLE ROW LEVEL SECURITY;
  ALTER TABLE agniveer_profiles ENABLE ROW LEVEL SECURITY;
  ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
  ALTER TABLE habits ENABLE ROW LEVEL SECURITY;
  ALTER TABLE abilities ENABLE ROW LEVEL SECURITY;
  ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
  ALTER TABLE company_compliance_docs ENABLE ROW LEVEL SECURITY;
  ALTER TABLE job_posts ENABLE ROW LEVEL SECURITY;
  ALTER TABLE shortlists ENABLE ROW LEVEL SECURITY;
  ALTER TABLE consent_requests ENABLE ROW LEVEL SECURITY;
  ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
  ALTER TABLE job_reports ENABLE ROW LEVEL SECURITY;
  ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;
  ALTER TABLE consent_ledger ENABLE ROW LEVEL SECURITY;
  ALTER TABLE grievances ENABLE ROW LEVEL SECURITY;
  ALTER TABLE file_blobs ENABLE ROW LEVEL SECURITY;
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

const daysAgoIso = (days) => {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString()
}

const hoursAgoIso = (hours) => {
  const d = new Date()
  d.setHours(d.getHours() - hours)
  return d.toISOString()
}

const futureDate = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

async function seedIfEmpty() {
  const row = await db.prepare('SELECT COUNT(*) AS count FROM users').get()
  if (Number(row?.count || 0) > 0) return

  const insertUser = db.prepare(
    'INSERT INTO users (id, role, email, phone, password_hash, language, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
  )
  const insertProfile = db.prepare(`
    INSERT INTO agniveer_profiles (
      user_id, full_name, wing, tenure, trade, service_code, batch_year,
      exit_status, conduct, location, date_of_birth, hide_dob, height_weight,
      languages, medical_category, education_credit, open_to_work, availability,
      bio, identity_level, training_json, job_preferences_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id) DO NOTHING
  `)
  const insertDoc = db.prepare(`
    INSERT INTO documents (
      id, user_id, checklist_key, title, type, category, issuer, masked_number,
      status, issued_at, expires_at, file_name, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `)
  const insertHabit = db.prepare(
    'INSERT INTO habits (id, user_id, title, category, frequency, consistency, note, visible, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
  )
  const insertAbility = db.prepare(
    'INSERT INTO abilities (id, user_id, title, category, level, note, linked_doc_id, visible, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
  )
  const insertCompany = db.prepare(`
    INSERT INTO companies (
      id, owner_user_id, name, industry, location, trust_tier, accent, initials,
      description, employees, contact_email, cin, gstin, psara_number, psara_valid_until,
      looking_for_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `)
  const insertCompDoc = db.prepare(`
    INSERT INTO company_compliance_docs (
      id, company_id, doc_key, title, status, uploaded_at
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `)
  const insertJob = db.prepare(`
    INSERT INTO job_posts (
      id, company_id, title, openings, location, site_address, salary_from, salary_to,
      shifts_json, duty_hours, weekly_off, facilities_json, job_type, armed_role,
      fitness_req, joining_date, tenure_pref, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `)

  const defaultAgnPass = hashPassword('Swastik@2026')
  const defaultCompPass = hashPassword('Swastik@2026')
  const defaultAdminPass = hashPassword('Admin@2026')
  const now = new Date().toISOString()

  await insertUser.run('admin_root', 'admin', 'admin@swastikcmd.in', '9000000000', defaultAdminPass, 'English', now)

  await insertUser.run('agn_vikram', 'agniveer', 'vikram.rathore@mail.in', '9829000412', defaultAgnPass, 'English', daysAgoIso(30))
  await insertProfile.run(
    'agn_vikram',
    'Vikram Singh Rathore',
    'Indian Army',
    '4 years',
    'Driver MT & Logistics',
    'AGN-•••• 4192',
    '2022–2026',
    'Completed tenure',
    'As on certificate',
    'Jaipur, Rajasthan',
    '14/08/2003',
    1,
    '175 cm, 70 kg',
    'Hindi, English, Marwari',
    'SHAPE-1',
    '12th + IGNOU Credits (Logistics)',
    1,
    'Immediate joining',
    'Completed 4-year tenure in the Indian Army transport & supply unit. Experienced in heavy vehicle fleet operations, convoy discipline, material accounting, and basic vehicle maintenance.',
    'Verified',
    JSON.stringify([
      'Basic military training',
      'Heavy vehicle & convoy operations',
      'Guard & access control',
      'First aid & fire safety',
    ]),
    JSON.stringify({
      role: 'Fleet Supervisor, Security Guard, Driver',
      preferredCity: 'Jaipur',
      secondCity: 'Delhi',
      minSalary: '22000',
      expectedSalary: '30000',
      shifts: ['Day', 'Rotating'],
      dutyHours: '8 hours',
      weeklyOff: '1 a week',
      facilities: ['Food', 'PF', 'ESIC', 'Uniform'],
      jobTypes: ['Permanent'],
      armedRole: 'Unarmed',
      canJoinFrom: 'Within 15 days',
      willingToRelocate: true,
    }),
  )

  const vikramDocs = [
    ['doc_discharge', 'discharge', 'Discharge certificate', 'Service Record', 'From Service', 'Service records office', 'AGN-•••• 4192', 'Verified', '2026-09-30', null, 'army_discharge_cert.pdf', 'Confirms completion of 4-year Agniveer tenure.'],
    ['doc_skill', 'skill', 'Agniveer skill certificate', 'Skill Proficiency', 'From Service', 'Ministry of Defence', 'ASC-•••• 8814', 'In review', '2026-09-30', null, 'agniveer_skill_mt_logistics.pdf', 'Certifies MT driving, convoy logistics, inventory logging, and field repairs.'],
    ['doc_aadhaar', 'gov_id', 'Government ID (Aadhaar / PAN)', 'National ID', 'Identity & Education', 'UIDAI / Income Tax Dept.', '•••• •••• 7304', 'Verified', '2021-02-14', null, 'aadhaar_masked.pdf', 'Masked identity reference. Only last 4 digits stored.'],
    ['doc_edu', 'marksheet', 'Class 10 or 12 marksheet', 'Education', 'Identity & Education', 'RBSE / IGNOU', 'EDU-•••• 6641', 'Verified', '2025-07-12', null, 'edu_credits_2025.pdf', 'Class 12 marksheet & skill-mapped credits earned during service.'],
    ['doc_hmv', 'driving_lic', 'Driving licence (HMV & LMV)', 'License', 'For Security Jobs', 'RTO Jaipur', 'RJ14 •••• 5029', 'Expiring Soon', '2021-12-20', futureDate(32), 'hmv_license_rj14.pdf', 'Heavy & light motor vehicle commercial endorsement.'],
    ['doc_medical', 'medical_fit', 'Medical fitness (SHAPE-1)', 'Medical Record', 'For Security Jobs', 'Military Hospital', 'MED-•••• 3108', 'Verified', '2026-09-10', futureDate(280), 'medical_shape1_exit.pdf', 'Exit medical clearance confirming full physical fitness.'],
    ['doc_sevanidhi', 'other_cert', 'Seva Nidhi Settlement Statement', 'Financial Record', 'Clearance & Other Certificates', 'Agniveer Corpus Fund', 'SN-•••• 2190', 'Verified', '2026-10-15', null, 'seva_nidhi_statement.pdf', 'Exit settlement summary (exempt from income tax).'],
  ]
  for (const d of vikramDocs) {
    await insertDoc.run(d[0], 'agn_vikram', d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8], d[9], d[10], d[11], daysAgoIso(10))
  }

  const vikramHabits = [
    ['hab_1', '05:30 AM PT & 5 km endurance run', 'Fitness', 'Daily', 'Maintained post-service', 'Consistent physical readiness aligned with SHAPE-1 exit record.', 1],
    ['hab_2', 'Reports 15 minutes before shift start', 'Discipline', 'Always', 'Zero late marks in 4 yrs', '', 1],
    ['hab_3', 'Pre-trip vehicle & safety inspection log', 'Safety', 'Daily', 'Before every dispatch', 'Brakes, load balance, emergency kit, and logbook.', 1],
    ['hab_4', 'Written handover report at end of shift', 'Communication', 'Daily', 'Hindi & English', '', 1],
    ['hab_5', 'Evening study for B.A. / supervisor exam', 'Learning', 'Daily', '90 min / day', '', 0],
  ]
  for (const h of vikramHabits) {
    await insertHabit.run(h[0], 'agn_vikram', h[1], h[2], h[3], h[4], h[5], h[6], daysAgoIso(10))
  }

  const vikramAbilities = [
    ['ab_1', 'Heavy vehicle & convoy driving (HMV/LMV)', 'Operations', 'Expert', '4 years of highway, night, and rough-terrain driving.', 'doc_hmv', 1],
    ['ab_2', 'Supply inventory & dispatch logging', 'Operations', 'Advanced', 'Stores accounting, fuel logs, gate passes, and route scheduling.', 'doc_skill', 1],
    ['ab_3', 'Basic diesel engine & tyre field repair', 'Technical', 'Advanced', 'Fault isolation, roadside recovery, and preventive maintenance.', 'doc_skill', 1],
    ['ab_4', 'Access control, patrol & emergency response', 'Security', 'Expert', 'Perimeter checks, fire drill readiness, and first aid.', 'doc_discharge', 1],
    ['ab_5', 'Hindi, English & Marwari', 'Languages', 'Advanced', 'Clear radio and written communication.', null, 1],
  ]
  for (const a of vikramAbilities) {
    await insertAbility.run(a[0], 'agn_vikram', a[1], a[2], a[3], a[4], a[5], a[6], daysAgoIso(10))
  }

  const others = [
    {
      id: 'agn_rohit',
      email: 'rohit.yadav@mail.in',
      phone: '9839011223',
      fullName: 'Rohit Kumar Yadav',
      wing: 'Indian Army',
      tenure: '6 years',
      trade: 'Signals & Radio Operator',
      serviceCode: 'AGN-•••• 7721',
      batchYear: '2020–2026',
      location: 'Lucknow, Uttar Pradesh',
      edu: '12th + Diploma (Electronics)',
      avail: 'Available in 15 days',
      bio: 'Completed extended 6-year service in Corps of Signals. Experienced with VHF/UHF networks, power backups, tower diagnostics, and shift logging.',
      docs: [
        ['d_r1', 'discharge', 'Service & Discharge Certificate', 'Service Record', 'From Service', 'Indian Army Records', 'AGN-•••• 7721', 'Verified'],
        ['d_r2', 'skill', 'Agniveer Skill Certificate (Signals)', 'Skill Proficiency', 'From Service', 'Ministry of Defence', 'ASC-•••• 3190', 'Verified'],
        ['d_r3', 'gov_id', 'Aadhaar Card', 'National ID', 'Identity & Education', 'UIDAI', '•••• •••• 1184', 'Verified'],
        ['d_r4', 'marksheet', 'Diploma in Electronics', 'Education', 'Identity & Education', 'IGNOU / NCVT', 'EDU-•••• 5502', 'Verified'],
      ],
      habits: [
        ['rh_1', 'Daily comms & uptime diagnostic check', 'Discipline', 'Daily', 'Every shift'],
        ['rh_2', 'Weekly cable & tower safety checklist', 'Safety', 'Weekly', 'Saturdays'],
      ],
      abilities: [
        ['ra_1', 'VHF/UHF & fiber field troubleshooting', 'Technical', 'Expert'],
        ['ra_2', 'DG set & UPS backup maintenance', 'Technical', 'Advanced'],
        ['ra_3', 'Hindi & English', 'Languages', 'Advanced'],
      ],
    },
    {
      id: 'agn_kavita',
      email: 'kavita.deshmukh@mail.in',
      phone: '9849022334',
      fullName: 'Kavita Deshmukh',
      wing: 'Indian Navy',
      tenure: '4 years',
      trade: 'Electrical & Marine Systems',
      serviceCode: 'NAV-•••• 2940',
      batchYear: '2022–2026',
      location: 'Visakhapatnam, Andhra Pradesh',
      edu: '12th + ITI Electrical',
      avail: 'Immediate joining',
      bio: 'Served 4 years in Indian Navy engineering branch. Handled electrical panels, firefighting drills, shipboard safety compliance, and team scheduling.',
      docs: [
        ['d_k1', 'discharge', 'Service & Discharge Certificate', 'Service Record', 'From Service', 'Indian Navy Records', 'NAV-•••• 2940', 'Verified'],
        ['d_k2', 'skill', 'Agniveer Skill Certificate (Electrical)', 'Skill Proficiency', 'From Service', 'Ministry of Defence', 'ASC-•••• 6042', 'Verified'],
        ['d_k3', 'other_cert', 'Firefighting & First Aid Cert', 'Certificate', 'Clearance & Other Certificates', 'INS Training School', 'SFT-•••• 8810', 'Verified'],
      ],
      habits: [
        ['kh_1', 'Follows lockout-tagout on every panel check', 'Safety', 'Always', 'Zero incidents'],
        ['kh_2', '45 min morning strength & running routine', 'Fitness', 'Daily', '6x weekly'],
      ],
      abilities: [
        ['ka_1', 'Industrial electrical & switchgear maint.', 'Technical', 'Expert'],
        ['ka_2', 'Fire safety & emergency evacuation', 'Security', 'Advanced'],
        ['ka_3', 'Marathi, Hindi & English', 'Languages', 'Expert'],
      ],
    },
    {
      id: 'agn_arjun',
      email: 'arjun.nair@mail.in',
      phone: '9847033445',
      fullName: 'Arjun Nair',
      wing: 'Indian Air Force',
      tenure: '6 years',
      trade: 'Airfield Ground & Safety Ops',
      serviceCode: 'IAF-•••• 5508',
      batchYear: '2020–2026',
      location: 'Kochi, Kerala',
      edu: '12th + B.Sc. Credits (Aviation Ops)',
      avail: 'Open to relocation',
      bio: '6 years in Air Force ground operations. Strong track record in apron discipline, marshalling, perimeter security, and incident documentation.',
      docs: [
        ['d_a1', 'discharge', 'Service & Discharge Certificate', 'Service Record', 'From Service', 'Air Force Record Office', 'IAF-•••• 5508', 'Verified'],
        ['d_a2', 'skill', 'Agniveer Skill Certificate (Ground Ops)', 'Skill Proficiency', 'From Service', 'Ministry of Defence', 'ASC-•••• 1933', 'Verified'],
        ['d_a3', 'medical_fit', 'Medical Fitness (SHAPE-1)', 'Medical Record', 'For Security Jobs', 'Air Force Hospital', 'MED-•••• 4412', 'Verified'],
      ],
      habits: [
        ['ah_1', 'Zero-defect tarmac & gear inspection', 'Safety', 'Daily', 'Every rotation'],
        ['ah_2', 'Concise shift handover briefings', 'Communication', 'Daily', ''],
      ],
      abilities: [
        ['aa_1', 'Airport ramp & ground safety coordination', 'Operations', 'Expert'],
        ['aa_2', 'Access control & CCTV command desk', 'Security', 'Advanced'],
        ['aa_3', 'Malayalam, English & Hindi', 'Languages', 'Expert'],
      ],
    },
    {
      id: 'agn_sandeep',
      email: 'sandeep.gill@mail.in',
      phone: '9815044556',
      fullName: 'Sandeep Singh Gill',
      wing: 'Indian Army',
      tenure: '4 years',
      trade: 'General Duty & Physical Security',
      serviceCode: 'AGN-•••• 8315',
      batchYear: '2022–2026',
      location: 'Amritsar, Punjab',
      edu: '12th Pass (NIOS)',
      avail: 'Immediate joining',
      bio: '4-year infantry tenure focused on perimeter security, weapon discipline, disaster relief support, and leading small guard detachments.',
      docs: [
        ['d_s1', 'discharge', 'Service & Discharge Certificate', 'Service Record', 'From Service', 'Indian Army Records', 'AGN-•••• 8315', 'Verified'],
        ['d_s2', 'skill', 'Agniveer Skill Certificate', 'Skill Proficiency', 'From Service', 'Ministry of Defence', 'ASC-•••• 7219', 'Verified'],
        ['d_s3', 'gov_id', 'Aadhaar Card', 'National ID', 'Identity & Education', 'UIDAI', '•••• •••• 9901', 'In review'],
      ],
      habits: [
        ['sh_1', 'Runs 5 km every morning at 05:00 AM', 'Fitness', 'Daily', 'Consistent'],
        ['sh_2', 'Gate & visitor log audit before shift end', 'Discipline', 'Daily', ''],
      ],
      abilities: [
        ['sa_1', 'Plant & site security supervision', 'Security', 'Expert'],
        ['sa_2', 'First aid & crisis response', 'Operations', 'Advanced'],
        ['sa_3', 'Punjabi, Hindi & basic English', 'Languages', 'Advanced'],
      ],
    },
  ]

  for (const c of others) {
    await insertUser.run(c.id, 'agniveer', c.email, c.phone, defaultAgnPass, 'English', daysAgoIso(20))
    await insertProfile.run(
      c.id, c.fullName, c.wing, c.tenure, c.trade, c.serviceCode, c.batchYear,
      'Completed tenure', 'As on certificate', c.location, '', 1, '176 cm, 72 kg',
      'Hindi, English', 'SHAPE-1', c.edu, 1, c.avail, c.bio, 'Verified', '[]', '{}',
    )
    for (const d of c.docs) {
      await insertDoc.run(d[0], c.id, d[1], d[2], d[3], d[4], d[5], d[6], d[7], '2026-09-30', null, `${d[0]}.pdf`, '', daysAgoIso(15))
    }
    for (const h of c.habits) {
      await insertHabit.run(h[0], c.id, h[1], h[2], h[3], h[4], '', 1, daysAgoIso(15))
    }
    for (const a of c.abilities) {
      await insertAbility.run(a[0], c.id, a[1], a[2], a[3], '', null, 1, daysAgoIso(15))
    }
  }

  const companySeeds = [
    {
      id: 'comp_bharatfreight',
      ownerId: 'emp_bharatfreight',
      phone: '9829090001',
      name: 'Bharat Freight Carriers',
      industry: 'Logistics & Fleet',
      location: 'Jaipur / Gurugram',
      trustTier: 'Licence checked',
      accent: 'bg-[#2d3a2e]',
      initials: 'BF',
      description: 'National cold-chain and highway freight operator with dedicated ex-Agniveer fleet supervisor and HMV roles.',
      employees: '3,400',
      email: 'hiring@bharatfreight.in',
      cin: 'U60231RJ2014PTC045120',
      gstin: '08AABCB4419K1Z5',
      psaraNumber: 'N/A (Logistics)',
      psaraValidUntil: '',
      lookingFor: ['HMV License', 'Fleet Logistics', '4–6 yr Agniveers'],
      docsStatus: { reg_cert: 'Verified', gst_cert: 'Verified', pan_company: 'Verified', epf_reg: 'Verified', esic_reg: 'Pending' },
      roles: [
        ['role_bf1', 'Regional Fleet Supervisor', 4, 'Jaipur', 'Transport Nagar Hub, NH-48', '28000', '36000', ['Day', 'Night'], '8 hours', '1 a week', ['Accommodation', 'Food', 'PF', 'ESIC'], 'Permanent', 'Unarmed', 'HMV licence & clean driving record', futureDate(14), '4 or 6 years'],
        ['role_bf2', 'Heavy Vehicle Driver (Night Express)', 6, 'Gurugram', 'Bilaspur Freight Terminal', '26000', '34000', ['Night'], '8 hours', '1 a week', ['Food', 'Transport', 'PF', 'Insurance'], 'Permanent', 'Unarmed', 'Valid HMV & SHAPE-1 preferred', futureDate(20), '4 years+'],
      ],
    },
    {
      id: 'comp_skyguard',
      ownerId: 'emp_skyguard',
      phone: '9811090002',
      name: 'SkyGuard Aviation Services',
      industry: 'Airport Security & Ground Ops',
      location: 'Delhi / Hyderabad',
      trustTier: 'Licence checked',
      accent: 'bg-zinc-800',
      initials: 'SG',
      description: 'Contracted ground safety, ramp coordination, and perimeter security operations across Tier-1 airports.',
      employees: '2,100',
      email: 'ops.careers@skyguard.in',
      cin: 'U74999DL2017PTC318842',
      gstin: '07AAECS9920M1Z8',
      psaraNumber: 'DL/PSARA/2023/0841',
      psaraValidUntil: futureDate(420),
      lookingFor: ['SHAPE-1', 'Discipline Record', 'Access Control'],
      docsStatus: { reg_cert: 'Verified', gst_cert: 'Verified', psara_lic: 'Verified', pan_company: 'Verified', epf_reg: 'Verified', esic_reg: 'Verified' },
      roles: [
        ['role_sg1', 'Need 10 security guards', 10, 'Chandigarh', 'Shaheed Bhagat Singh Intl. Terminal', '22000', '29000', ['Day', 'Night'], '8 hours', '1 a week', ['Food', 'Uniform', 'PF', 'ESIC'], 'Permanent', 'Unarmed', 'Min 170 cm height, SHAPE-1', futureDate(10), '4 or 6 years'],
        ['role_sg2', 'Need 2 ramp supervisors', 2, 'Delhi', 'IGI Cargo Apron Gate 4', '32000', '42000', ['Day'], '8 hours', '1 a week', ['Transport', 'Uniform', 'PF', 'ESIC', 'Insurance'], 'Permanent', 'Unarmed', '6 yr service or Air Force preferred', futureDate(25), '6 years'],
      ],
    },
    {
      id: 'comp_deccan',
      ownerId: 'emp_deccan',
      phone: '9822090003',
      name: 'Deccan Infra & EPC',
      industry: 'Infrastructure & Construction',
      location: 'Pune / Ahmedabad',
      trustTier: 'Licence checked',
      accent: 'bg-stone-700',
      initials: 'DI',
      description: 'Highway, metro, and industrial EPC firm hiring site safety officers, store managers, and equipment supervisors.',
      employees: '4,800',
      email: 'careers@deccaninfra.in',
      cin: 'U45200MH2011PTC219034',
      gstin: '27AABCD3012Q1Z1',
      psaraNumber: '',
      psaraValidUntil: '',
      lookingFor: ['Site Safety', 'Stores Inventory', 'Field Repairs'],
      docsStatus: { reg_cert: 'Verified', gst_cert: 'Verified', pan_company: 'Verified', epf_reg: 'Verified' },
      roles: [
        ['role_di1', 'Site Store & Dispatch Officer', 3, 'Pune', 'Chakan Industrial Corridor Phase II', '25000', '33000', ['Day'], '8 hours', '1 a week', ['Accommodation', 'Food', 'PF', 'ESIC'], 'Permanent', 'Unarmed', 'Basic computer / inventory logs', futureDate(18), '4 years+'],
      ],
    },
    {
      id: 'comp_kaveri',
      ownerId: 'emp_kaveri',
      phone: '9845090004',
      name: 'Kaveri Telecom & Power',
      industry: 'Telecom & Field Engineering',
      location: 'Bengaluru / Chennai',
      trustTier: 'Registered Employer',
      accent: 'bg-zinc-700',
      initials: 'KT',
      description: 'Tower maintenance, substation security, and fiber field teams valuing Signal Corps, Navy, and Air Force trades.',
      employees: '1,900',
      email: 'field.hr@kaveritelecom.in',
      cin: 'U64200KA2016PTC094218',
      gstin: '29AABCK7741R1Z4',
      psaraNumber: '',
      psaraValidUntil: '',
      lookingFor: ['Radio / Signals', 'Electrical Maint.', 'Field Ops'],
      docsStatus: { reg_cert: 'Verified', gst_cert: 'Verified', pan_company: 'Pending' },
      roles: [
        ['role_kt1', 'Field Telecom Technician', 8, 'Bengaluru', 'Peenya & Whitefield zones', '27000', '38000', ['Day', 'Rotating'], '8 hours', '1 a week', ['Transport', 'PF', 'ESIC', 'Insurance'], 'Permanent', 'Unarmed', 'Signals / Electrical trade certificate', futureDate(12), '4 or 6 years'],
      ],
    },
    {
      id: 'comp_maharana',
      ownerId: 'emp_maharana',
      phone: '9810090005',
      name: 'Satpura Industrial Security',
      industry: 'Corporate & Plant Security',
      location: 'Noida / Mumbai / Indore',
      trustTier: 'Licence checked',
      accent: 'bg-[#2d3a2e]',
      initials: 'SI',
      description: 'Plant security, fire-response, and shift-command teams for manufacturing facilities and data centres.',
      employees: '5,200',
      email: 'recruitment@satpurasecurity.in',
      cin: 'U74920UP2013PTC056781',
      gstin: '09AABCS6612N1Z9',
      psaraNumber: 'UP/PSARA/2024/1190',
      psaraValidUntil: futureDate(680),
      lookingFor: ['Discharge Cert', 'Fire & First Aid', 'Shift Lead'],
      docsStatus: { reg_cert: 'Verified', gst_cert: 'Verified', psara_lic: 'Pending', pan_company: 'Verified', epf_reg: 'Verified', esic_reg: 'Verified' },
      roles: [
        ['role_si1', 'Plant Shift Security Lead', 2, 'Noida', 'Sector 62 Manufacturing Park', '30000', '38000', ['Day', 'Night'], '8 hours', '1 a week', ['Accommodation', 'Food', 'Uniform', 'PF', 'ESIC'], 'Permanent', 'Unarmed', '6 yr service, SHAPE-1', futureDate(15), '6 years'],
        ['role_si2', 'Need 5 armed guards', 5, 'Mumbai', 'Navi Mumbai Logistics Vault', '34000', '44000', ['Night'], '12 hours', '1 a week', ['Accommodation', 'Uniform', 'PF', 'Insurance'], 'Permanent', 'Armed, licence needed', 'Valid Arms Licence required', futureDate(21), '4 years+'],
      ],
    },
  ]

  const docTitles = {
    reg_cert: 'Registration certificate',
    gst_cert: 'GST certificate',
    psara_lic: 'PSARA licence',
    pan_company: 'PAN of company',
    epf_reg: 'EPF registration',
    esic_reg: 'ESIC registration',
  }

  for (const c of companySeeds) {
    await insertUser.run(c.ownerId, 'company', c.email, c.phone, defaultCompPass, 'English', daysAgoIso(25))
    await insertCompany.run(
      c.id, c.ownerId, c.name, c.industry, c.location, c.trustTier, c.accent, c.initials,
      c.description, c.employees, c.email, c.cin, c.gstin, c.psaraNumber, c.psaraValidUntil,
      JSON.stringify(c.lookingFor), daysAgoIso(25),
    )
    for (const [key, status] of Object.entries(c.docsStatus)) {
      await insertCompDoc.run(generateId('cdoc'), c.id, key, docTitles[key] || key, status, daysAgoIso(20))
    }
    for (const r of c.roles) {
      await insertJob.run(
        r[0], c.id, r[1], r[2], r[3], r[4], r[5], r[6], JSON.stringify(r[7]), r[8], r[9],
        JSON.stringify(r[10]), r[11], r[12], r[13], r[14], r[15], daysAgoIso(7),
      )
    }
  }

  await db
    .prepare('INSERT INTO shortlists (company_id, person_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
    .run('comp_bharatfreight', 'agn_vikram', daysAgoIso(10))

  const insertReq = db.prepare(`
    INSERT INTO consent_requests (
      id, company_id, person_id, direction, document_ids_json, purpose,
      requested_duration, status, created_at, responded_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `)
  await insertReq.run('req_1', 'comp_bharatfreight', 'agn_vikram', 'company_to_user', JSON.stringify(['doc_skill', 'doc_hmv']), 'Shortlist check for Regional Fleet Supervisor (Jaipur hub).', '1 year', 'Approved', daysAgoIso(12), daysAgoIso(11), futureDate(354))
  await insertReq.run('req_2', 'comp_skyguard', 'agn_vikram', 'company_to_user', JSON.stringify(['doc_discharge', 'doc_medical']), 'Physical & service verification for Airport Ground Safety role (IGI Delhi).', '90 days', 'Pending', hoursAgoIso(6), null, null)
  await insertReq.run('req_3', 'comp_deccan', 'agn_vikram', 'company_to_user', JSON.stringify(['doc_aadhaar', 'doc_edu']), 'Identity and education credit check for Site Store Officer position.', '30 days', 'Pending', hoursAgoIso(19), null, null)

  const insertApp = db.prepare(`
    INSERT INTO applications (
      id, role_id, company_id, person_id, role_title, location, status, applied_at,
      candidate_confirmed_join, employer_confirmed_join
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO NOTHING
  `)
  await insertApp.run('app_1', 'role_bf1', 'comp_bharatfreight', 'agn_vikram', 'Regional Fleet Supervisor', 'Jaipur', 'Interview', daysAgoIso(12), 0, 0)
  await insertApp.run('app_2', 'role_si2', 'comp_maharana', 'agn_vikram', 'Need 5 armed guards', 'Mumbai', 'Applied', daysAgoIso(3), 0, 0)
  await insertApp.run('app_3', 'role_sg2', 'comp_skyguard', 'agn_arjun', 'Need 2 ramp supervisors', 'Delhi', 'Offer accepted', daysAgoIso(8), 0, 0)

  await db
    .prepare(`
      INSERT INTO job_reports (id, role_id, company_id, role_title, reason, details, reported_by, created_at, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO NOTHING
    `)
    .run(
      'rep_1',
      'role_si2',
      'comp_maharana',
      'Need 5 armed guards',
      'Wrong salary or location',
      'Site allowance and overtime terms were not listed in base salary.',
      'Registered Applicant',
      daysAgoIso(2),
      'Pending',
    )

  await logActivity('agn_vikram', 'SkyGuard Aviation Services', 'Requested Service & Discharge Certificate and Medical Fitness (SHAPE-1)', 'request')
  await logActivity('agn_vikram', 'Deccan Infra & EPC', 'Requested Aadhaar Card and Class 10 or 12 marksheet', 'request')
  await logActivity('agn_vikram', 'Vikram Singh Rathore', 'Approved Bharat Freight Carriers access to Skill Certificate & HMV License', 'approve')

  await recordConsent('agn_vikram', 'agniveer', 'dpdp_privacy_notice', 'DPDP Act 2023 Itemised Notice & Consent for Employment Verification')
  await recordConsent('agn_vikram', 'agniveer', 'opsec_and_masked_id', 'Official Secrets Act (Unclassified Service Records Only) & Masked Aadhaar Declaration')
  for (const c of companySeeds) {
    await recordConsent(c.ownerId, 'company', 'employer_fiduciary_dpdp', 'DPDP Act 2023 Data Fiduciary & Purpose-Limitation Undertaking')
    await recordConsent(c.ownerId, 'company', 'psara_fair_hiring', 'PSARA 2005, Minimum Wages, EPF/ESIC & Zero-Recruitment-Fee Undertaking')
  }
}

let initPromise = null

export function ensureDbReady() {
  if (!initPromise) {
    initPromise = (async () => {
      await db.exec(PG_SCHEMA_SQL)
      if (DB_MODE === 'postgres') {
        await db.exec(PG_INDEXES_AND_RLS_SQL)
      } else {
        try {
          await db.exec("ALTER TABLE agniveer_profiles ADD COLUMN nominee_name TEXT NOT NULL DEFAULT '';")
        } catch {}
        try {
          await db.exec("ALTER TABLE agniveer_profiles ADD COLUMN nominee_contact TEXT NOT NULL DEFAULT '';")
        } catch {}
      }

      await seedIfEmpty()

      const consentRow = await db.prepare('SELECT COUNT(*) AS count FROM consent_ledger').get()
      if (Number(consentRow?.count || 0) === 0) {
        const agnUsers = await db.prepare("SELECT id FROM users WHERE role = 'agniveer'").all()
        for (const u of agnUsers) {
          await recordConsent(u.id, 'agniveer', 'dpdp_privacy_notice', 'DPDP Act 2023 Itemised Notice & Consent for Employment Verification')
          await recordConsent(u.id, 'agniveer', 'opsec_and_masked_id', 'Official Secrets Act (Unclassified Service Records Only) & Masked Aadhaar Declaration')
        }
        const compUsers = await db.prepare("SELECT id FROM users WHERE role = 'company'").all()
        for (const u of compUsers) {
          await recordConsent(u.id, 'company', 'employer_fiduciary_dpdp', 'DPDP Act 2023 Data Fiduciary & Purpose-Limitation Undertaking')
          await recordConsent(u.id, 'company', 'psara_fair_hiring', 'PSARA 2005, Minimum Wages, EPF/ESIC & Zero-Recruitment-Fee Undertaking')
        }
      }
    })().catch((err) => {
      initPromise = null
      throw err
    })
  }
  return initPromise
}
