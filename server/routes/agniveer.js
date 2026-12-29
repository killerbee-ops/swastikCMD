import fs from 'node:fs'
import path from 'node:path'
import express from 'express'
import { db, logActivity, UPLOADS_DIR } from '../db.js'
import { clearSessionCookie, generateId, maskIdentifier } from '../auth.js'
import { requireAuth, requireRole, upload } from '../middleware.js'
import { buildWorkspaceForUser, canCompanyAccessDoc } from '../hydrate.js'

const router = express.Router()

router.put('/profile', requireRole('agniveer'), (req, res) => {
  const b = req.body || {}
  const current = db.prepare('SELECT * FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  if (!current) return res.status(404).json({ error: 'Profile not found' })

  db.prepare(`
    UPDATE agniveer_profiles SET
      full_name = ?,
      wing = ?,
      tenure = ?,
      trade = ?,
      batch_year = ?,
      exit_status = ?,
      conduct = ?,
      location = ?,
      date_of_birth = ?,
      hide_dob = ?,
      height_weight = ?,
      languages = ?,
      medical_category = ?,
      education_credit = ?,
      open_to_work = ?,
      availability = ?,
      bio = ?,
      nominee_name = ?,
      nominee_contact = ?,
      training_json = ?,
      job_preferences_json = ?
    WHERE user_id = ?
  `).run(
    b.fullName ?? current.full_name,
    b.wing ?? current.wing,
    b.tenure ?? current.tenure,
    b.trade ?? current.trade,
    b.batchYear ?? current.batch_year,
    b.exitStatus ?? current.exit_status,
    b.conduct ?? current.conduct,
    b.location ?? current.location,
    b.dateOfBirth ?? current.date_of_birth,
    b.hideDob === undefined ? current.hide_dob : b.hideDob ? 1 : 0,
    b.heightWeight ?? current.height_weight,
    b.languages ?? current.languages,
    b.medicalCategory ?? current.medical_category,
    b.educationCredit ?? current.education_credit,
    b.openToWork === undefined ? current.open_to_work : b.openToWork ? 1 : 0,
    b.availability ?? current.availability,
    b.bio ?? current.bio,
    b.nomineeName ?? current.nominee_name,
    b.nomineeContact ?? current.nominee_contact,
    b.trainingCompleted !== undefined ? JSON.stringify(b.trainingCompleted) : current.training_json,
    b.jobPreferences !== undefined ? JSON.stringify(b.jobPreferences) : current.job_preferences_json,
    req.user.id,
  )

  logActivity(req.user.id, b.fullName ?? current.full_name, 'Updated service profile details', 'profile')
  res.json(buildWorkspaceForUser(req.user))
})

// Habits
router.post('/habits', requireRole('agniveer'), (req, res) => {
  const b = req.body || {}
  if (!b.title || !String(b.title).trim()) {
    return res.status(400).json({ error: 'Habit title is required' })
  }
  const id = generateId('hab')
  db.prepare(
    'INSERT INTO habits (id, user_id, title, category, frequency, consistency, note, visible, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    id,
    req.user.id,
    String(b.title).trim(),
    b.category || 'Discipline',
    b.frequency || 'Daily',
    String(b.consistency || '').trim(),
    String(b.note || '').trim(),
    b.visible === false ? 0 : 1,
    new Date().toISOString(),
  )
  res.status(201).json(buildWorkspaceForUser(req.user))
})

router.put('/habits/:id', requireRole('agniveer'), (req, res) => {
  const b = req.body || {}
  const existing = db.prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Habit not found' })

  db.prepare(
    'UPDATE habits SET title = ?, category = ?, frequency = ?, consistency = ?, note = ?, visible = ? WHERE id = ? AND user_id = ?',
  ).run(
    b.title !== undefined ? String(b.title).trim() : existing.title,
    b.category ?? existing.category,
    b.frequency ?? existing.frequency,
    b.consistency ?? existing.consistency,
    b.note ?? existing.note,
    b.visible === undefined ? existing.visible : b.visible ? 1 : 0,
    req.params.id,
    req.user.id,
  )
  res.json(buildWorkspaceForUser(req.user))
})

router.patch('/habits/:id/visibility', requireRole('agniveer'), (req, res) => {
  const existing = db.prepare('SELECT visible FROM habits WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Habit not found' })
  db.prepare('UPDATE habits SET visible = ? WHERE id = ? AND user_id = ?').run(
    existing.visible ? 0 : 1,
    req.params.id,
    req.user.id,
  )
  res.json(buildWorkspaceForUser(req.user))
})

router.delete('/habits/:id', requireRole('agniveer'), (req, res) => {
  db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id)
  res.json(buildWorkspaceForUser(req.user))
})

// Abilities
router.post('/abilities', requireRole('agniveer'), (req, res) => {
  const b = req.body || {}
  if (!b.title || !String(b.title).trim()) {
    return res.status(400).json({ error: 'Ability title is required' })
  }
  const id = generateId('ab')
  db.prepare(
    'INSERT INTO abilities (id, user_id, title, category, level, note, linked_doc_id, visible, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    id,
    req.user.id,
    String(b.title).trim(),
    b.category || 'Operations',
    b.level || 'Intermediate',
    String(b.note || '').trim(),
    b.linkedDocId || null,
    b.visible === false ? 0 : 1,
    new Date().toISOString(),
  )
  res.status(201).json(buildWorkspaceForUser(req.user))
})

router.put('/abilities/:id', requireRole('agniveer'), (req, res) => {
  const b = req.body || {}
  const existing = db.prepare('SELECT * FROM abilities WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Ability not found' })

  db.prepare(
    'UPDATE abilities SET title = ?, category = ?, level = ?, note = ?, linked_doc_id = ?, visible = ? WHERE id = ? AND user_id = ?',
  ).run(
    b.title !== undefined ? String(b.title).trim() : existing.title,
    b.category ?? existing.category,
    b.level ?? existing.level,
    b.note ?? existing.note,
    b.linkedDocId === undefined ? existing.linked_doc_id : b.linkedDocId || null,
    b.visible === undefined ? existing.visible : b.visible ? 1 : 0,
    req.params.id,
    req.user.id,
  )
  res.json(buildWorkspaceForUser(req.user))
})

router.patch('/abilities/:id/visibility', requireRole('agniveer'), (req, res) => {
  const existing = db.prepare('SELECT visible FROM abilities WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Ability not found' })
  db.prepare('UPDATE abilities SET visible = ? WHERE id = ? AND user_id = ?').run(
    existing.visible ? 0 : 1,
    req.params.id,
    req.user.id,
  )
  res.json(buildWorkspaceForUser(req.user))
})

router.delete('/abilities/:id', requireRole('agniveer'), (req, res) => {
  db.prepare('DELETE FROM abilities WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id)
  res.json(buildWorkspaceForUser(req.user))
})

// Documents (supports real multipart file upload OR JSON metadata)
router.post('/documents', requireRole('agniveer'), upload.single('file'), (req, res) => {
  const b = req.body || {}
  if (!b.title || !String(b.title).trim() || !b.issuer || !String(b.issuer).trim()) {
    return res.status(400).json({ error: 'Document title and issuer are required' })
  }

  const opsecOk = b.opsecConfirmed === true || b.opsecConfirmed === 'true'
  const maskedOk = b.maskedConfirmed === true || b.maskedConfirmed === 'true'
  if (!opsecOk || !maskedOk) {
    return res.status(400).json({
      error: 'Please confirm that this document contains no classified defence/unit info and that any Aadhaar/Government ID is masked',
    })
  }

  // Guard against raw 12-digit Aadhaar numbers pasted into title or notes
  const aadhaarPattern = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/
  if (aadhaarPattern.test(String(b.title)) || aadhaarPattern.test(String(b.notes || ''))) {
    return res.status(400).json({
      error: 'Do not enter a full 12-digit Aadhaar number in title or notes. Only masked last-4 digits are allowed.',
    })
  }

  const id = generateId('doc')
  const now = new Date().toISOString()
  const fileName = req.file?.originalname || b.fileName || `${String(b.title).toLowerCase().replace(/\s+/g, '_')}.pdf`
  const storagePath = req.file?.filename || null
  const mimeType = req.file?.mimetype || null
  const fileSize = req.file?.size || 0

  db.prepare(`
    INSERT INTO documents (
      id, user_id, checklist_key, title, type, category, issuer, masked_number,
      status, issued_at, expires_at, file_name, storage_path, mime_type, file_size,
      notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.user.id,
    b.checklistKey || null,
    String(b.title).trim(),
    String(b.type || 'Certificate').trim(),
    b.category || 'From Service',
    String(b.issuer).trim(),
    maskIdentifier(b.idNumber),
    'In review',
    b.issuedAt || now.slice(0, 10),
    b.expiresAt || null,
    fileName,
    storagePath,
    mimeType,
    fileSize,
    String(b.notes || '').trim() || 'Uploaded for verification.',
    now,
  )

  const profile = db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  logActivity(req.user.id, profile?.full_name || 'Agniveer', `Uploaded ${b.title.trim()} (queued for verification)`, 'upload')
  res.status(201).json(buildWorkspaceForUser(req.user))
})

// Authenticated document file download (owner, admin, or consented company)
router.get('/documents/:id/file', requireAuth, (req, res) => {
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id)
  if (!doc) return res.status(404).json({ error: 'Document not found' })

  let allowed = false
  if (req.user.role === 'admin' || doc.user_id === req.user.id) {
    allowed = true
  } else if (req.user.role === 'company') {
    const comp = db.prepare('SELECT id FROM companies WHERE owner_user_id = ?').get(req.user.id)
    if (comp && canCompanyAccessDoc(comp.id, doc.user_id, doc.id)) {
      allowed = true
    }
  }

  if (!allowed) {
    return res.status(403).json({ error: 'Document access not approved' })
  }

  if (!doc.storage_path) {
    return res.status(404).json({ error: 'No binary file attached to this record' })
  }

  const absPath = path.join(UPLOADS_DIR, path.basename(doc.storage_path))
  if (!fs.existsSync(absPath)) {
    return res.status(404).json({ error: 'Uploaded file not found on server' })
  }

  res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream')
  res.setHeader('Content-Disposition', `inline; filename="${doc.file_name || 'document'}"`)
  res.sendFile(absPath)
})

router.delete('/documents/:id', requireRole('agniveer'), (req, res) => {
  const doc = db.prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!doc) return res.status(404).json({ error: 'Document not found' })

  if (doc.storage_path) {
    const absPath = path.join(UPLOADS_DIR, path.basename(doc.storage_path))
    if (fs.existsSync(absPath)) fs.unlinkSync(absPath)
  }

  db.prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id)
  const profile = db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  logActivity(req.user.id, profile?.full_name || 'Agniveer', `Removed document: ${doc.title}`, 'revoke')
  res.json(buildWorkspaceForUser(req.user))
})

router.put('/settings/language', requireRole('agniveer', 'company', 'admin'), (req, res) => {
  const lang = req.body?.language === 'Hindi' ? 'Hindi' : 'English'
  db.prepare('UPDATE users SET language = ? WHERE id = ?').run(lang, req.user.id)
  res.json(buildWorkspaceForUser({ ...req.user, language: lang }))
})

router.post('/consents/:id/withdraw', requireRole('agniveer', 'company'), (req, res) => {
  const row = db
    .prepare('SELECT * FROM consent_ledger WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id)
  if (!row) return res.status(404).json({ error: 'Consent record not found' })

  const now = new Date().toISOString()
  db.prepare("UPDATE consent_ledger SET status = 'withdrawn', withdrawn_at = ? WHERE id = ?").run(
    now,
    row.id,
  )

  // If an Agniveer withdraws sharing/processing consent, immediately revoke all active employer shares
  if (req.user.role === 'agniveer') {
    db.prepare(
      "UPDATE consent_requests SET status = 'Revoked', responded_at = ? WHERE person_id = ? AND status = 'Approved'",
    ).run(now, req.user.id)
  }

  logActivity(req.user.id, req.user.email || req.user.phone || 'User', `Withdrew consent: ${row.consent_label}`, 'revoke')
  res.json(buildWorkspaceForUser(req.user))
})

router.get('/export', requireRole('agniveer'), (req, res) => {
  const data = buildWorkspaceForUser(req.user)
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Content-Disposition', `attachment; filename="swastik_cmd_${req.user.id}.json"`)
  res.send(JSON.stringify(data, null, 2))
})

router.delete('/account', requireRole('agniveer'), (req, res) => {
  const docs = db.prepare('SELECT storage_path FROM documents WHERE user_id = ?').all(req.user.id)
  for (const d of docs) {
    if (d.storage_path) {
      const absPath = path.join(UPLOADS_DIR, path.basename(d.storage_path))
      if (fs.existsSync(absPath)) fs.unlinkSync(absPath)
    }
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id)
  clearSessionCookie(res)
  res.json({ ok: true })
})

export default router
