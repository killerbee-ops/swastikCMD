import crypto from 'node:crypto'
import express from 'express'
import { db, logActivity, logAuditEvent, recordConsent } from '../db.js'
import {
  clearSessionCookie,
  generateId,
  hashOtpCode,
  hashPassword,
  verifyPassword,
} from '../auth.js'
import { issueUserSession, revokeOtherUserSessions, revokeSessionById } from '../sessions.js'
import { buildPublicCatalog, buildWorkspaceForUser } from '../hydrate.js'
import { consumeRateLimit, getClientIp, requireAuth, resetRateLimit } from '../middleware.js'

const router = express.Router()

const STANDARD_CHECKLIST_META = {
  discharge: { title: 'Discharge certificate', category: 'From Service', type: 'Service Record' },
  skill: { title: 'Agniveer skill certificate', category: 'From Service', type: 'Skill Proficiency' },
  class12_eq: { title: 'Class 12 equivalence', category: 'From Service', type: 'Education Equivalence' },
  gov_id: { title: 'Government ID (Aadhaar / PAN)', category: 'Identity & Education', type: 'National ID' },
  marksheet: { title: 'Class 10 or 12 marksheet', category: 'Identity & Education', type: 'Education' },
  police_ver: { title: 'Police verification', category: 'For Security Jobs', type: 'Verification' },
  medical_fit: { title: 'Medical fitness', category: 'For Security Jobs', type: 'Medical Record' },
  psara_train: { title: 'Security training (PSARA)', category: 'For Security Jobs', type: 'Training' },
  driving_lic: { title: 'Driving licence', category: 'For Security Jobs', type: 'License' },
  arms_lic: { title: 'Arms licence', category: 'For Security Jobs', type: 'License' },
  pcc: { title: 'Police clearance certificate', category: 'Clearance & Other Certificates', type: 'Clearance' },
  other_cert: { title: 'Other certificates', category: 'Clearance & Other Certificates', type: 'Certificate' },
}

const COMPANY_DOC_TITLES = {
  reg_cert: 'Registration certificate',
  gst_cert: 'GST certificate',
  psara_lic: 'PSARA licence',
  pan_company: 'PAN of company',
  epf_reg: 'EPF registration',
  esic_reg: 'ESIC registration',
}

function normalizeIndianMobile(value = '') {
  const digits = String(value).replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1)
  return digits
}

function isValidIndianMobile(value = '') {
  return /^[6-9]\d{9}$/.test(normalizeIndianMobile(value))
}

function isValidEmail(value = '') {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value).trim())
}

function isValidIdentifier(value = '') {
  const v = String(value || '').trim()
  return isValidIndianMobile(v) || isValidEmail(v)
}

function isValidDob(value = '') {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(value || '').trim())
  if (!m) return false
  const day = Number(m[1])
  const month = Number(m[2])
  const year = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const d = new Date(year, month - 1, day)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return false
  }
  const age = new Date().getFullYear() - year
  return age >= 17 && age <= 55
}

function isValidGstin(value = '') {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(
    String(value || '').trim().toUpperCase(),
  )
}

function validatePersonName(value = '') {
  const clean = String(value || '').trim().replace(/\s+/g, ' ')
  if (!clean) return 'Enter your full name as printed on your discharge certificate'
  if (/\d/.test(clean) || !/^[A-Za-z]+(?:[\s.'-]+[A-Za-z]+)*\.?$/.test(clean)) {
    return 'Full name can contain only letters, spaces, dots, hyphens, or apostrophes (no numbers or symbols)'
  }
  const lettersOnly = clean.replace(/[^A-Za-z]/g, '')
  if (lettersOnly.length < 4) return 'Enter your full name (at least 4 letters)'
  if (/(.)\1{2,}/i.test(lettersOnly)) return 'Enter a real full name without repeated identical characters'
  const words = clean.split(/\s+/).filter(Boolean)
  if (words.length < 2) return 'Enter both your first and last name (as on your discharge certificate)'
  const maxWordLetters = Math.max(...words.map((w) => w.replace(/[^A-Za-z]/g, '').length))
  if (maxWordLetters < 2) return 'Enter your full name with a valid surname or first name'
  const junk = new Set(['asdf', 'qwerty', 'zxcv', 'test', 'demo', 'user', 'admin', 'name', 'none', 'null', 'fake', 'abc', 'xyz', 'unknown'])
  const lowerWords = words.map((w) => w.replace(/[^A-Za-z]/g, '').toLowerCase())
  if (junk.has(clean.toLowerCase()) || lowerWords.every((w) => junk.has(w)) || (words.length >= 2 && lowerWords.every((w) => w === lowerWords[0]))) {
    return 'Please enter your genuine full name'
  }
  return ''
}

function validateCompanyName(value = '') {
  const clean = String(value || '').trim().replace(/\s+/g, ' ')
  if (clean.length < 3 || !/^[A-Za-z0-9][A-Za-z0-9\s&.,'()/-]{2,99}$/.test(clean)) {
    return 'Enter a valid registered company name (at least 3 characters)'
  }
  const lettersOnly = clean.replace(/[^A-Za-z]/g, '')
  if (lettersOnly.length < 3 || /(.)\1{2,}/i.test(lettersOnly)) {
    return 'Enter a real registered company name'
  }
  return ''
}

function validateStrongPassword(password = '') {
  const pw = String(password || '')
  if (pw.length < 8) return 'Password must be at least 8 characters long'
  if (pw.length > 128) return 'Password must be 128 characters or fewer'
  if (/\s/.test(pw)) return 'Password cannot contain spaces'
  if (!/[A-Z]/.test(pw)) return 'Include at least 1 uppercase letter (A–Z) in your password'
  if (!/[a-z]/.test(pw)) return 'Include at least 1 lowercase letter (a–z) in your password'
  if (!/\d/.test(pw)) return 'Include at least 1 number (0–9) in your password'
  if (!/[^A-Za-z0-9\s]/.test(pw)) return 'Include at least 1 special character (e.g., @, #, $, %, !, &) in your password'
  if (/(.)\1{3,}/.test(pw)) return 'Password is too weak (avoid repeating the same character 4+ times)'
  return ''
}

function normalizeIdentifier(value = '') {
  const clean = String(value || '').trim()
  if (isValidEmail(clean)) return clean.toLowerCase()
  if (isValidIndianMobile(clean)) return normalizeIndianMobile(clean)
  return clean.toLowerCase()
}

async function findUserByIdentifier(identifier, role = null) {
  const clean = String(identifier || '').trim()
  if (!clean) return null
  const lower = clean.toLowerCase()
  const digits = clean.replace(/[\s\-+]/g, '')
  const normMobile = isValidIndianMobile(clean) ? normalizeIndianMobile(clean) : digits
  if (role) {
    return db
      .prepare(
        "SELECT * FROM users WHERE role = ? AND (LOWER(email) = ? OR REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', '') IN (?, ?))",
      )
      .get(role, lower, digits, normMobile)
  }
  return db
    .prepare(
      "SELECT * FROM users WHERE LOWER(email) = ? OR REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', '') IN (?, ?)",
    )
    .get(lower, digits, normMobile)
}

function isOtpProviderConfigured() {
  return Boolean(process.env.SWASTIK_SMS_KEY)
}

router.get('/catalog', async (_req, res) => {
  res.json(await buildPublicCatalog())
})

router.get('/me', async (req, res) => {
  if (!req.user) {
    return res.json({
      authenticated: false,
      user: null,
      otpEnabled: isOtpProviderConfigured(),
      catalog: await buildPublicCatalog(),
    })
  }
  return res.json({ authenticated: true, ...(await buildWorkspaceForUser(req.user)) })
})

router.post('/login', async (req, res) => {
  const { identifier, password, portal } = req.body || {}
  if (!identifier || !password) {
    return res.status(400).json({ error: 'Mobile/email and password are required' })
  }
  if (!isValidIdentifier(identifier)) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number or email address' })
  }
  if (String(password).length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' })
  }

  const clientIp = getClientIp(req)
  const cleanId = normalizeIdentifier(identifier)
  const ipQuota = await consumeRateLimit(`login-ip:${clientIp}`, 40, 15 * 60 * 1000)
  if (!ipQuota.allowed) {
    return res.status(429).json({
      error: `Too many login attempts from this network. Try again in ${ipQuota.retryAfterSec}s.`,
    })
  }
  const accountQuota = await consumeRateLimit(`login:${clientIp}:${cleanId}`, 10, 15 * 60 * 1000)
  if (!accountQuota.allowed) {
    return res.status(429).json({
      error: `Too many failed attempts for this account. Try again in ${accountQuota.retryAfterSec}s.`,
    })
  }

  const user = await findUserByIdentifier(identifier, portal || null)
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials for this portal' })
  }

  await resetRateLimit(`login:${clientIp}:${cleanId}`)
  await issueUserSession(res, user)
  await logAuditEvent({
    eventType: 'login',
    actorUserId: user.id,
    actorRole: user.role,
    actorLabel: user.email || user.phone || user.id,
    targetUserId: user.id,
    resourceType: 'session',
    details: 'Signed in with password',
    req,
  })
  return res.json({ authenticated: true, ...(await buildWorkspaceForUser(user)) })
})

router.post('/otp/request', async (req, res) => {
  if (!isOtpProviderConfigured()) {
    return res.status(503).json({
      error: 'OTP login is unavailable until an SMS/Email provider is configured. Please sign in using your password.',
    })
  }

  const { identifier, portal } = req.body || {}
  if (!identifier || !String(identifier).trim()) {
    return res.status(400).json({ error: 'Mobile number or email is required' })
  }
  if (!isValidIdentifier(identifier)) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number or email address' })
  }

  const clientIp = getClientIp(req)
  const cleanId = normalizeIdentifier(identifier)
  const otpReqQuota = await consumeRateLimit(`otp-req:${clientIp}:${cleanId}`, 5, 15 * 60 * 1000)
  if (!otpReqQuota.allowed) {
    return res.status(429).json({
      error: `Too many OTP requests. Try again in ${otpReqQuota.retryAfterSec}s.`,
    })
  }

  const user = await findUserByIdentifier(identifier, portal || null)
  if (!user) {
    return res.status(404).json({ error: 'No registered account found for this mobile or email' })
  }

  const code = String(crypto.randomInt(100000, 999999))
  const codeHash = hashOtpCode(code)
  const expiresAt = Date.now() + 10 * 60 * 1000

  await db
    .prepare(
      'INSERT INTO otp_codes (id, identifier, role, code, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .run(generateId('otp'), cleanId, user.role, codeHash, expiresAt, new Date().toISOString())

  return res.json({
    sent: true,
    expiresInMinutes: 10,
  })
})

router.post('/otp/verify', async (req, res) => {
  if (!isOtpProviderConfigured()) {
    return res.status(503).json({
      error: 'OTP login is unavailable until an SMS/Email provider is configured.',
    })
  }

  const { identifier, otp, portal } = req.body || {}
  if (!identifier || !otp) {
    return res.status(400).json({ error: 'Identifier and OTP are required' })
  }
  if (!isValidIdentifier(identifier)) {
    return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number or email address' })
  }
  if (!/^\d{6}$/.test(String(otp).trim())) {
    return res.status(400).json({ error: 'Enter the 6-digit OTP code' })
  }

  const clientIp = getClientIp(req)
  const cleanId = normalizeIdentifier(identifier)
  const otpVerifyQuota = await consumeRateLimit(`otp-ver:${clientIp}:${cleanId}`, 10, 15 * 60 * 1000)
  if (!otpVerifyQuota.allowed) {
    return res.status(429).json({
      error: `Too many OTP verification attempts. Try again in ${otpVerifyQuota.retryAfterSec}s.`,
    })
  }

  const user = await findUserByIdentifier(identifier, portal || null)
  if (!user) {
    return res.status(404).json({ error: 'Account not found' })
  }

  const otpRow = await db
    .prepare(
      'SELECT * FROM otp_codes WHERE identifier = ? AND role = ? AND used = 0 ORDER BY created_at DESC LIMIT 1',
    )
    .get(cleanId, user.role)

  if (!otpRow || Number(otpRow.expires_at) < Date.now()) {
    return res.status(400).json({ error: 'OTP expired or not requested' })
  }
  if (Number(otpRow.attempts) >= 5) {
    return res.status(429).json({ error: 'Too many invalid attempts. Request a new OTP.' })
  }

  if (otpRow.code !== hashOtpCode(otp)) {
    await db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(otpRow.id)
    return res.status(401).json({ error: 'Incorrect OTP code' })
  }

  await db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRow.id)
  await resetRateLimit(`otp-ver:${clientIp}:${cleanId}`)
  await issueUserSession(res, user)
  await logAuditEvent({
    eventType: 'login',
    actorUserId: user.id,
    actorRole: user.role,
    actorLabel: user.email || user.phone || user.id,
    targetUserId: user.id,
    resourceType: 'session',
    details: 'Signed in with OTP',
    req,
  })
  return res.json({ authenticated: true, ...(await buildWorkspaceForUser(user)) })
})

router.post('/register/agniveer', async (req, res) => {
  const clientIp = getClientIp(req)
  const regQuota = await consumeRateLimit(`register-ip:${clientIp}`, 5, 15 * 60 * 1000)
  if (!regQuota.allowed) {
    return res.status(429).json({
      error: `Too many registration attempts from this network. Try again in ${regQuota.retryAfterSec}s.`,
    })
  }
  const body = req.body || {}
  const fullName = String(body.fullName || '').trim()
  const rawPhone = String(body.phone || '').trim()
  const phone = normalizeIndianMobile(rawPhone)
  const email = body.email ? String(body.email).trim().toLowerCase() : null
  const password = String(body.password || '')
  const location = String(body.location || '').trim()
  const trade = String(body.trade || '').trim()
  const dateOfBirth = String(body.dateOfBirth || '').trim()
  const bio = String(body.bio || '').trim()

  const nameErr = validatePersonName(fullName)
  if (nameErr) {
    return res.status(400).json({ error: nameErr })
  }
  if (!isValidIndianMobile(rawPhone)) {
    return res.status(400).json({
      error: 'Valid 10-digit Indian mobile number (starting with 6–9) is required',
    })
  }
  const pwErr = validateStrongPassword(password)
  if (pwErr) {
    return res.status(400).json({ error: pwErr })
  }
  if (email && !isValidEmail(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' })
  }
  if (location.length < 2 || trade.length < 2 || !isValidDob(dateOfBirth) || bio.length < 5) {
    return res.status(400).json({
      error: 'Required profile details missing or invalid (city/state, trade, valid DD/MM/YYYY date of birth, and brief background)',
    })
  }
  if (!body.agreed || !body.opsecConfirmed) {
    return res.status(400).json({
      error: 'You must accept the DPDP Act 2023 Privacy Notice and the Non-Classified Service Records (OpSec) declaration',
    })
  }

  const existing = await db
    .prepare(
      "SELECT id FROM users WHERE REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', '') IN (?, ?) OR (email IS NOT NULL AND LOWER(email) = ?)",
    )
    .get(phone, `91${phone}`, email || '')
  if (existing) {
    return res.status(409).json({ error: 'An account with this mobile number or email already exists' })
  }

  const userId = generateId('agn')
  const now = new Date().toISOString()
  const pwHash = hashPassword(password)

  await db
    .prepare(
      'INSERT INTO users (id, role, email, phone, password_hash, language, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(userId, 'agniveer', email, phone, pwHash, 'English', now)

  const prefs = {
    role: body.jobRole || '',
    preferredCity: body.preferredCity || '',
    secondCity: body.secondCity || '',
    minSalary: body.minSalary || '',
    expectedSalary: body.expectedSalary || '',
    shifts: Array.isArray(body.shifts) ? body.shifts : ['Day'],
    dutyHours: body.dutyHours || '8 hours',
    weeklyOff: body.weeklyOff || '1 a week',
    facilities: Array.isArray(body.facilities) ? body.facilities : [],
    jobTypes: Array.isArray(body.jobTypes) ? body.jobTypes : ['Permanent'],
    armedRole: body.armedRole || 'Unarmed',
    canJoinFrom: body.canJoinFrom || 'Within 15 days',
    willingToRelocate: Boolean(body.willingToRelocate),
  }

  await db
    .prepare(`
      INSERT INTO agniveer_profiles (
        user_id, full_name, wing, tenure, trade, service_code, batch_year,
        exit_status, conduct, location, date_of_birth, height_weight, languages,
        medical_category, open_to_work, availability, bio, identity_level,
        training_json, job_preferences_json
      ) VALUES (?, ?, ?, ?, ?, '', ?, '', '', ?, ?, ?, ?, '', ?, ?, ?, 'Self-declared', ?, ?)
    `)
    .run(
      userId,
      fullName,
      body.wing || 'Indian Army',
      body.tenure || '4 years',
      trade,
      body.tenure === '6 years' ? '2020–2026' : '2022–2026',
      location,
      dateOfBirth,
      body.heightWeight || '',
      body.languages || 'Hindi, English',
      body.openToWork === false ? 0 : 1,
      body.canJoinFrom || 'Immediate joining',
      bio,
      JSON.stringify(['Basic military training']),
      JSON.stringify(prefs),
    )

  if (body.habitsText && String(body.habitsText).trim()) {
    for (const h of String(body.habitsText).split(',').map((s) => s.trim()).filter(Boolean)) {
      await db
        .prepare(
          'INSERT INTO habits (id, user_id, title, category, frequency, consistency, visible, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        )
        .run(generateId('hab'), userId, h, 'Discipline', 'Daily', 'Added at registration', 1, now)
    }
  }

  if (body.skillsText && String(body.skillsText).trim()) {
    for (const s of String(body.skillsText).split(',').map((x) => x.trim()).filter(Boolean)) {
      await db
        .prepare(
          'INSERT INTO abilities (id, user_id, title, category, level, visible, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(generateId('ab'), userId, s, 'Security', 'Intermediate', 1, now)
    }
  }

  if (Array.isArray(body.selectedDocs)) {
    for (const key of body.selectedDocs) {
      const meta = STANDARD_CHECKLIST_META[key]
      if (!meta) continue
      await db
        .prepare(`
          INSERT INTO documents (
            id, user_id, checklist_key, title, type, category, issuer, masked_number, status, issued_at, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          generateId('doc'),
          userId,
          key,
          meta.title,
          meta.type,
          meta.category,
          'Pending upload',
          '••••',
          'In review',
          now.slice(0, 10),
          'Declared during registration — attach file for verification.',
          now,
        )
    }
  }

  await recordConsent(
    userId,
    'agniveer',
    'dpdp_privacy_notice',
    'DPDP Act 2023 Itemised Notice & Consent for Employment Verification',
    req,
  )
  await recordConsent(
    userId,
    'agniveer',
    'opsec_and_masked_id',
    'Official Secrets Act (Unclassified Service Records Only) & Masked Aadhaar Declaration',
    req,
  )

  await logActivity(userId, fullName, 'Registered new Agniveer profile with DPDP & OpSec consent', 'profile')

  const user = await db.prepare('SELECT id, role, email, phone, language, created_at FROM users WHERE id = ?').get(userId)
  await issueUserSession(res, user)
  return res.status(201).json({ authenticated: true, ...(await buildWorkspaceForUser(user)) })
})

router.post('/register/company', async (req, res) => {
  const clientIp = getClientIp(req)
  const regQuota = await consumeRateLimit(`register-ip:${clientIp}`, 5, 15 * 60 * 1000)
  if (!regQuota.allowed) {
    return res.status(429).json({
      error: `Too many registration attempts from this network. Try again in ${regQuota.retryAfterSec}s.`,
    })
  }
  const body = req.body || {}
  const name = String(body.name || '').trim()
  const email = String(body.email || '').trim().toLowerCase()
  const rawPhone = String(body.phone || '').trim()
  const phone = normalizeIndianMobile(rawPhone)
  const password = String(body.password || '')
  const address = String(body.address || '').trim()
  const cin = String(body.cin || '').trim().toUpperCase()
  const gstin = String(body.gstin || '').trim().toUpperCase()
  const about = String(body.about || '').trim()

  const compNameErr = validateCompanyName(name)
  if (compNameErr) {
    return res.status(400).json({ error: compNameErr })
  }
  if (!isValidEmail(email) || !isValidIndianMobile(rawPhone)) {
    return res.status(400).json({
      error: 'Valid work email and 10-digit Indian mobile number are required',
    })
  }
  const pwErr = validateStrongPassword(password)
  if (pwErr) {
    return res.status(400).json({ error: pwErr })
  }
  if (address.length < 5 || cin.length < 6 || !isValidGstin(gstin) || about.length < 5) {
    return res.status(400).json({
      error: 'Required company profile details missing or invalid (office address, CIN/reg no., valid 15-char GSTIN, and company overview)',
    })
  }
  if (!body.acceptedFee || !body.acceptedDpdp || !body.acceptedFairHiring) {
    return res.status(400).json({
      error: 'Employer must accept the DPDP Act 2023 Data Fiduciary undertaking, PSARA/Fair-Hiring compliance, and hiring fee terms',
    })
  }

  const existing = await db
    .prepare(
      "SELECT id FROM users WHERE LOWER(email) = ? OR REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', '') IN (?, ?)",
    )
    .get(email, phone, `91${phone}`)
  if (existing) {
    return res.status(409).json({ error: 'An account with this work email or mobile already exists' })
  }

  const userId = generateId('emp')
  const companyId = generateId('comp')
  const now = new Date().toISOString()
  const pwHash = hashPassword(password)
  const compInitials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')

  await db
    .prepare(
      'INSERT INTO users (id, role, email, phone, password_hash, language, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(userId, 'company', email, phone, pwHash, 'English', now)

  await db
    .prepare(`
      INSERT INTO companies (
        id, owner_user_id, name, industry, location, trust_tier, accent, initials,
        description, employees, contact_email, cin, gstin, psara_number, psara_valid_until,
        looking_for_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      companyId,
      userId,
      name,
      body.industry || 'Security Services',
      address,
      'Pending review',
      'bg-[#1f262c]',
      compInitials || 'CO',
      about,
      '—',
      email,
      cin,
      gstin,
      body.psaraNumber || '',
      body.psaraValidUntil || '',
      JSON.stringify(['Ex-Agniveers', '4–6 yr tenure']),
      now,
    )

  // Compliance documents require real file uploads via POST /api/company/compliance-docs;
  // do not insert empty fileless compliance_docs rows at registration.

  await recordConsent(
    userId,
    'company',
    'employer_fiduciary_dpdp',
    'DPDP Act 2023 Data Fiduciary & Purpose-Limitation Undertaking',
    req,
  )
  await recordConsent(
    userId,
    'company',
    'psara_fair_hiring',
    'PSARA 2005, Minimum Wages, EPF/ESIC & Zero-Recruitment-Fee Undertaking',
    req,
  )

  await logActivity(userId, name, 'Registered company and executed DPDP/PSARA compliance undertakings', 'profile')

  const user = await db.prepare('SELECT id, role, email, phone, language, created_at FROM users WHERE id = ?').get(userId)
  await issueUserSession(res, user)
  return res.status(201).json({ authenticated: true, ...(await buildWorkspaceForUser(user)) })
})

router.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {}
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current password and new password are required' })
  }

  const userRow = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' })
  }

  const pwErr = validateStrongPassword(newPassword)
  if (pwErr) {
    return res.status(400).json({ error: pwErr })
  }
  if (String(newPassword) === String(currentPassword)) {
    return res.status(400).json({ error: 'New password must be different from your current password' })
  }

  await db
    .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(hashPassword(newPassword), req.user.id)
  await revokeOtherUserSessions(req.user.id, req.sessionId)
  await logActivity(req.user.id, req.user.email || req.user.phone || 'User', 'Changed account password', 'profile')
  await logAuditEvent({
    eventType: 'password_change',
    actorUserId: req.user.id,
    actorRole: req.user.role,
    actorLabel: req.user.email || req.user.phone || req.user.id,
    targetUserId: req.user.id,
    resourceType: 'user',
    resourceId: req.user.id,
    details: 'Password changed and other active sessions revoked',
    req,
  })

  return res.json({ ok: true, ...(await buildWorkspaceForUser(req.user)) })
})

router.post('/logout', async (req, res) => {
  if (req.sessionId) {
    await revokeSessionById(req.sessionId)
  }
  clearSessionCookie(res)
  res.json({ ok: true })
})

export default router
