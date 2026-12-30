import express from 'express'
import { db, logActivity, logAuditEvent } from '../db.js'
import { archiveDeletedUserAndPurgeLive } from '../retention.js'
import { clearSessionCookie, generateId, maskIdentifier } from '../auth.js'
import {
  enforceTotalMultipartSize,
  enforceUploadSizeLimit,
  rejectAadhaarInBody,
  requireAuth,
  requireRole,
  upload,
  uploadImage,
} from '../middleware.js'
import { deleteStoredFile, readStoredFile, saveUploadedFile } from '../storage.js'
import {
  buildAgniveerExport,
  buildWorkspaceForUser,
  canCompanyAccessDoc,
  hasActiveConsents,
  hasActiveEmployerApproval,
  isCandidateVisibleToEmployers,
} from '../hydrate.js'

const router = express.Router()

const FORBIDDEN_VERIFIED_PROFILE_FIELDS = [
  'identityLevel',
  'identity_level',
  'serviceCode',
  'service_code',
  'medicalCategory',
  'medical_category',
  'exitStatus',
  'exit_status',
  'conduct',
]

router.put('/profile', requireRole('agniveer'), async (req, res) => {
  const b = req.body || {}
  for (const field of FORBIDDEN_VERIFIED_PROFILE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(b, field)) {
      return res.status(403).json({
        error: 'Verified service fields (identity level, service number, medical category, exit status, conduct) can only be set by Verification Desk',
      })
    }
  }

  const current = await db.prepare('SELECT * FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  if (!current) return res.status(404).json({ error: 'Profile not found' })

  await db
    .prepare(`
      UPDATE agniveer_profiles SET
        full_name = ?,
        wing = ?,
        tenure = ?,
        trade = ?,
        batch_year = ?,
        location = ?,
        date_of_birth = ?,
        hide_dob = ?,
        height_weight = ?,
        languages = ?,
        education_credit = ?,
        open_to_work = ?,
        availability = ?,
        bio = ?,
        nominee_name = ?,
        nominee_contact = ?,
        training_json = ?,
        job_preferences_json = ?
      WHERE user_id = ?
    `)
    .run(
      b.fullName ?? current.full_name,
      b.wing ?? current.wing,
      b.tenure ?? current.tenure,
      b.trade ?? current.trade,
      b.batchYear ?? current.batch_year,
      b.location ?? current.location,
      b.dateOfBirth ?? current.date_of_birth,
      b.hideDob === undefined ? current.hide_dob : b.hideDob ? 1 : 0,
      b.heightWeight ?? current.height_weight,
      b.languages ?? current.languages,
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

  await logActivity(req.user.id, b.fullName ?? current.full_name, 'Updated service profile details', 'profile')
  res.json(await buildWorkspaceForUser(req.user))
})

// Profile Photo upload, delete & authenticated view
router.post(
  '/photo',
  requireRole('agniveer'),
  enforceUploadSizeLimit,
  uploadImage.single('photo'),
  enforceTotalMultipartSize,
  rejectAadhaarInBody,
  async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please select an image file (PNG, JPG, or WEBP)' })
  }
  const current = await db
    .prepare('SELECT full_name, photo_storage_path FROM agniveer_profiles WHERE user_id = ?')
    .get(req.user.id)
  if (!current) return res.status(404).json({ error: 'Profile not found' })

  const nextPath = await saveUploadedFile(req.file)
  if (current.photo_storage_path) {
    await deleteStoredFile(current.photo_storage_path)
  }

  await db
    .prepare('UPDATE agniveer_profiles SET photo_storage_path = ? WHERE user_id = ?')
    .run(nextPath, req.user.id)

  await logActivity(req.user.id, current.full_name || 'Agniveer', 'Updated profile photograph', 'profile')
  res.json(await buildWorkspaceForUser(req.user))
})

router.delete('/photo', requireRole('agniveer'), async (req, res) => {
  const current = await db
    .prepare('SELECT full_name, photo_storage_path FROM agniveer_profiles WHERE user_id = ?')
    .get(req.user.id)
  if (!current) return res.status(404).json({ error: 'Profile not found' })

  if (current.photo_storage_path) {
    await deleteStoredFile(current.photo_storage_path)
  }
  await db
    .prepare('UPDATE agniveer_profiles SET photo_storage_path = NULL WHERE user_id = ?')
    .run(req.user.id)

  await logActivity(req.user.id, current.full_name || 'Agniveer', 'Removed profile photograph', 'profile')
  res.json(await buildWorkspaceForUser(req.user))
})

router.get('/photo/:userId', requireAuth, async (req, res) => {
  if (req.user.role === 'agniveer' && req.user.id !== req.params.userId) {
    return res.status(403).json({ error: 'Access denied' })
  }
  if (req.user.role === 'company') {
    const comp = await db
      .prepare('SELECT id, trust_tier FROM companies WHERE owner_user_id = ?')
      .get(req.user.id)
    if (!comp || comp.trust_tier === 'Pending review') {
      return res.status(403).json({ error: 'Employer verification pending before viewing candidate photos' })
    }
    if (!(await hasActiveConsents(req.user.id, 'company'))) {
      return res.status(403).json({ error: 'Employer consent is withdrawn; restore consent to access candidate photos' })
    }
    const visible = await isCandidateVisibleToEmployers(req.params.userId)
    if (!visible) {
      return res.status(403).json({ error: 'Candidate profile is not visible to employers' })
    }
    const approved = await hasActiveEmployerApproval(comp.id, req.params.userId)
    if (!approved) {
      return res.status(403).json({ error: 'Candidate photo is hidden until access is approved' })
    }
  }
  const row = await db
    .prepare('SELECT photo_storage_path FROM agniveer_profiles WHERE user_id = ?')
    .get(req.params.userId)
  if (!row?.photo_storage_path) {
    return res.status(404).json({ error: 'Profile photo not found' })
  }
  const buf = await readStoredFile(row.photo_storage_path)
  if (!buf) return res.status(404).json({ error: 'Profile photo missing from storage' })

  const ext = row.photo_storage_path.split('.').pop()?.toLowerCase()
  const mime =
    ext === 'png'
      ? 'image/png'
      : ext === 'webp'
        ? 'image/webp'
        : 'image/jpeg'
  res.setHeader('Content-Type', mime)
  res.setHeader('Cache-Control', 'private, max-age=300')
  res.send(buf)
})

// Habits
router.post('/habits', requireRole('agniveer'), async (req, res) => {
  const b = req.body || {}
  if (!b.title || !String(b.title).trim()) {
    return res.status(400).json({ error: 'Habit title is required' })
  }
  const id = generateId('hab')
  await db
    .prepare(
      'INSERT INTO habits (id, user_id, title, category, frequency, consistency, note, visible, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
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
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

router.put('/habits/:id', requireRole('agniveer'), async (req, res) => {
  const b = req.body || {}
  const existing = await db
    .prepare('SELECT * FROM habits WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Habit not found' })

  await db
    .prepare(
      'UPDATE habits SET title = ?, category = ?, frequency = ?, consistency = ?, note = ?, visible = ? WHERE id = ? AND user_id = ?',
    )
    .run(
      b.title !== undefined ? String(b.title).trim() : existing.title,
      b.category ?? existing.category,
      b.frequency ?? existing.frequency,
      b.consistency ?? existing.consistency,
      b.note ?? existing.note,
      b.visible === undefined ? existing.visible : b.visible ? 1 : 0,
      req.params.id,
      req.user.id,
    )
  res.json(await buildWorkspaceForUser(req.user))
})

router.patch('/habits/:id/visibility', requireRole('agniveer'), async (req, res) => {
  const existing = await db
    .prepare('SELECT visible FROM habits WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Habit not found' })
  await db
    .prepare('UPDATE habits SET visible = ? WHERE id = ? AND user_id = ?')
    .run(existing.visible ? 0 : 1, req.params.id, req.user.id)
  res.json(await buildWorkspaceForUser(req.user))
})

router.delete('/habits/:id', requireRole('agniveer'), async (req, res) => {
  await db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id)
  res.json(await buildWorkspaceForUser(req.user))
})

// Abilities
router.post('/abilities', requireRole('agniveer'), async (req, res) => {
  const b = req.body || {}
  if (!b.title || !String(b.title).trim()) {
    return res.status(400).json({ error: 'Ability title is required' })
  }
  const id = generateId('ab')
  await db
    .prepare(
      'INSERT INTO abilities (id, user_id, title, category, level, note, linked_doc_id, visible, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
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
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

router.put('/abilities/:id', requireRole('agniveer'), async (req, res) => {
  const b = req.body || {}
  const existing = await db
    .prepare('SELECT * FROM abilities WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Ability not found' })

  await db
    .prepare(
      'UPDATE abilities SET title = ?, category = ?, level = ?, note = ?, linked_doc_id = ?, visible = ? WHERE id = ? AND user_id = ?',
    )
    .run(
      b.title !== undefined ? String(b.title).trim() : existing.title,
      b.category ?? existing.category,
      b.level ?? existing.level,
      b.note ?? existing.note,
      b.linkedDocId === undefined ? existing.linked_doc_id : b.linkedDocId || null,
      b.visible === undefined ? existing.visible : b.visible ? 1 : 0,
      req.params.id,
      req.user.id,
    )
  res.json(await buildWorkspaceForUser(req.user))
})

router.patch('/abilities/:id/visibility', requireRole('agniveer'), async (req, res) => {
  const existing = await db
    .prepare('SELECT visible FROM abilities WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Ability not found' })
  await db
    .prepare('UPDATE abilities SET visible = ? WHERE id = ? AND user_id = ?')
    .run(existing.visible ? 0 : 1, req.params.id, req.user.id)
  res.json(await buildWorkspaceForUser(req.user))
})

router.delete('/abilities/:id', requireRole('agniveer'), async (req, res) => {
  await db.prepare('DELETE FROM abilities WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id)
  res.json(await buildWorkspaceForUser(req.user))
})

// Documents (supports real multipart file upload OR JSON metadata)
router.post(
  '/documents',
  requireRole('agniveer'),
  enforceUploadSizeLimit,
  upload.single('file'),
  enforceTotalMultipartSize,
  rejectAadhaarInBody,
  async (req, res) => {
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

  const aadhaarPattern = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/
  if (aadhaarPattern.test(String(b.title)) || aadhaarPattern.test(String(b.notes || ''))) {
    return res.status(400).json({
      error: 'Do not enter a full 12-digit Aadhaar number in title or notes. Only masked last-4 digits are allowed.',
    })
  }

  const id = generateId('doc')
  const now = new Date().toISOString()
  const fileName = req.file?.originalname || b.fileName || `${String(b.title).toLowerCase().replace(/\s+/g, '_')}.pdf`
  const storagePath = req.file ? await saveUploadedFile(req.file) : null
  const mimeType = req.file?.mimetype || null
  const fileSize = req.file?.size || 0

  await db
    .prepare(`
      INSERT INTO documents (
        id, user_id, checklist_key, title, type, category, issuer, masked_number,
        status, issued_at, expires_at, file_name, storage_path, mime_type, file_size,
        notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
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

  const profile = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  await logActivity(req.user.id, profile?.full_name || 'Agniveer', `Uploaded ${b.title.trim()} (queued for verification)`, 'upload')
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

// Authenticated document file download (owner, admin, or consented company)
router.get('/documents/:id/file', requireAuth, async (req, res) => {
  const doc = await db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id)
  if (!doc) return res.status(404).json({ error: 'Document not found' })

  let allowed = false
  let viewerLabel = req.user.email || req.user.phone || req.user.role
  if (req.user.role === 'admin' || doc.user_id === req.user.id) {
    allowed = true
  } else if (req.user.role === 'company') {
    const comp = await db.prepare('SELECT id, name FROM companies WHERE owner_user_id = ?').get(req.user.id)
    if (comp && (await canCompanyAccessDoc(comp.id, doc.user_id, doc.id))) {
      allowed = true
      viewerLabel = comp.name
    }
  }

  if (!allowed) {
    return res.status(403).json({ error: 'Document access not approved' })
  }

  if (!doc.storage_path) {
    return res.status(404).json({ error: 'No binary file attached to this record' })
  }

  const fileBuf = await readStoredFile(doc.storage_path)
  if (!fileBuf) {
    return res.status(404).json({ error: 'Uploaded file not found in storage' })
  }

  await logAuditEvent({
    eventType: 'document_view',
    actorUserId: req.user.id,
    actorRole: req.user.role,
    actorLabel: viewerLabel,
    targetUserId: doc.user_id,
    resourceType: 'agniveer_document',
    resourceId: doc.id,
    details: `Viewed document: ${doc.title}`,
    req,
  })

  res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream')
  res.setHeader('Content-Disposition', `inline; filename="${doc.file_name || 'document'}"`)
  res.send(fileBuf)
})

router.delete('/documents/:id', requireRole('agniveer'), async (req, res) => {
  const doc = await db
    .prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id)
  if (!doc) return res.status(404).json({ error: 'Document not found' })

  if (doc.storage_path) {
    await deleteStoredFile(doc.storage_path)
  }

  await db.prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id)
  const profile = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  await logActivity(req.user.id, profile?.full_name || 'Agniveer', `Removed document: ${doc.title}`, 'revoke')
  res.json(await buildWorkspaceForUser(req.user))
})

router.put('/settings/language', requireRole('agniveer', 'company', 'admin'), async (req, res) => {
  const lang = req.body?.language === 'Hindi' ? 'Hindi' : 'English'
  await db.prepare('UPDATE users SET language = ? WHERE id = ?').run(lang, req.user.id)
  res.json(await buildWorkspaceForUser({ ...req.user, language: lang }))
})

router.post('/consents/:id/withdraw', requireRole('agniveer', 'company'), async (req, res) => {
  const row = await db
    .prepare('SELECT * FROM consent_ledger WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user.id)
  if (!row) return res.status(404).json({ error: 'Consent record not found' })

  const now = new Date().toISOString()
  await db.prepare("UPDATE consent_ledger SET status = 'withdrawn', withdrawn_at = ? WHERE id = ?").run(
    now,
    row.id,
  )

  if (req.user.role === 'agniveer') {
    await db
      .prepare(
        "UPDATE consent_requests SET status = 'Revoked', responded_at = ? WHERE person_id = ? AND status = 'Approved'",
      )
      .run(now, req.user.id)
    await db
      .prepare(
        "UPDATE consent_requests SET status = 'Cancelled', responded_at = ? WHERE person_id = ? AND status = 'Pending'",
      )
      .run(now, req.user.id)
  } else if (req.user.role === 'company') {
    const comp = await db.prepare('SELECT id FROM companies WHERE owner_user_id = ?').get(req.user.id)
    if (comp) {
      await db
        .prepare(
          "UPDATE consent_requests SET status = 'Revoked', responded_at = ? WHERE company_id = ? AND status = 'Approved'",
        )
        .run(now, comp.id)
      await db
        .prepare(
          "UPDATE consent_requests SET status = 'Cancelled', responded_at = ? WHERE company_id = ? AND status = 'Pending'",
        )
        .run(now, comp.id)
    }
  }

  await logActivity(req.user.id, req.user.email || req.user.phone || 'User', `Withdrew consent: ${row.consent_label}`, 'revoke')
  res.json(await buildWorkspaceForUser(req.user))
})

router.get('/export', requireRole('agniveer'), async (req, res) => {
  const data = await buildAgniveerExport(req.user)
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Content-Disposition', `attachment; filename="swastik_cmd_${req.user.id}.json"`)
  res.send(JSON.stringify(data, null, 2))
})

router.delete('/account', requireRole('agniveer'), async (req, res) => {
  await archiveDeletedUserAndPurgeLive({ userId: req.user.id })
  clearSessionCookie(res)
  res.json({ ok: true })
})

export default router
