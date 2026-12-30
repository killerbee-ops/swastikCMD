import express from 'express'
import { db, logActivity, logAuditEvent } from '../db.js'
import { clearSessionCookie, generateId } from '../auth.js'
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
import { buildCompanyExport, buildWorkspaceForUser } from '../hydrate.js'

const router = express.Router()

const COMPANY_DOC_TITLES = {
  reg_cert: 'Registration certificate',
  gst_cert: 'GST certificate',
  psara_lic: 'PSARA licence',
  pan_company: 'PAN of company',
  epf_reg: 'EPF registration',
  esic_reg: 'ESIC registration',
}

async function getOwnedCompany(userId) {
  return db.prepare('SELECT * FROM companies WHERE owner_user_id = ?').get(userId)
}

router.put('/profile', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company profile not found' })

  const b = req.body || {}
  const nextName = b.name !== undefined ? String(b.name).trim() : company.name
  const nextIndustry = b.industry !== undefined ? String(b.industry).trim() : company.industry
  const nextLocation = b.location !== undefined ? String(b.location).trim() : company.location
  const nextEmployees = b.employees !== undefined ? String(b.employees).trim() : company.employees
  const nextContactEmail = b.contactEmail !== undefined ? String(b.contactEmail).trim().toLowerCase() : company.contact_email
  const nextCin = b.cin !== undefined ? String(b.cin).trim().toUpperCase() : (company.cin || '')
  const nextGstin = b.gstin !== undefined ? String(b.gstin).trim().toUpperCase() : (company.gstin || '')
  const nextPsaraNumber = b.psaraNumber !== undefined ? String(b.psaraNumber).trim() : (company.psara_number || '')
  const nextPsaraValidUntil = b.psaraValidUntil !== undefined ? String(b.psaraValidUntil).trim() : (company.psara_valid_until || '')
  const nextDescription = b.description !== undefined ? String(b.description).trim() : company.description

  if (!nextName || nextName.length < 3) {
    return res.status(400).json({ error: 'Valid registered company name is required' })
  }
  if (nextGstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(nextGstin)) {
    return res.status(400).json({ error: 'Enter a valid 15-character GSTIN' })
  }

  const identityChanged =
    nextName !== company.name ||
    nextCin !== (company.cin || '') ||
    nextGstin !== (company.gstin || '') ||
    nextPsaraNumber !== (company.psara_number || '') ||
    nextPsaraValidUntil !== (company.psara_valid_until || '')

  const nextTrustTier = identityChanged ? 'Pending review' : company.trust_tier

  await db
    .prepare(`
      UPDATE companies SET
        name = ?,
        industry = ?,
        location = ?,
        employees = ?,
        contact_email = ?,
        cin = ?,
        gstin = ?,
        psara_number = ?,
        psara_valid_until = ?,
        description = ?,
        trust_tier = ?
      WHERE id = ?
    `)
    .run(
      nextName,
      nextIndustry,
      nextLocation,
      nextEmployees,
      nextContactEmail,
      nextCin,
      nextGstin,
      nextPsaraNumber,
      nextPsaraValidUntil,
      nextDescription,
      nextTrustTier,
      company.id,
    )

  if (identityChanged) {
    await db
      .prepare(`
        UPDATE company_compliance_docs SET
          status = 'Pending',
          rejection_reason = '',
          verified_by = NULL,
          verified_at = NULL
        WHERE company_id = ?
      `)
      .run(company.id)
  }

  await logActivity(
    req.user.id,
    nextName,
    identityChanged
      ? 'Updated company identity/licence identifiers — verification reset to Pending review'
      : 'Updated company profile details',
    'profile',
  )
  res.json(await buildWorkspaceForUser(req.user))
})

// Company Logo upload, delete & view
router.post(
  '/logo',
  requireRole('company'),
  enforceUploadSizeLimit,
  uploadImage.single('logo'),
  enforceTotalMultipartSize,
  rejectAadhaarInBody,
  async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })
  if (!req.file) return res.status(400).json({ error: 'Please select a logo image (PNG, JPG, WEBP)' })

  const nextPath = await saveUploadedFile(req.file)
  if (company.logo_storage_path) {
    await deleteStoredFile(company.logo_storage_path)
  }
  await db.prepare('UPDATE companies SET logo_storage_path = ? WHERE id = ?').run(nextPath, company.id)
  await logActivity(req.user.id, company.name, 'Updated company logo', 'profile')
  res.json(await buildWorkspaceForUser(req.user))
})

router.delete('/logo', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })
  if (company.logo_storage_path) {
    await deleteStoredFile(company.logo_storage_path)
  }
  await db.prepare('UPDATE companies SET logo_storage_path = NULL WHERE id = ?').run(company.id)
  res.json(await buildWorkspaceForUser(req.user))
})

router.get('/:companyId/logo', async (req, res) => {
  const comp = await db
    .prepare('SELECT logo_storage_path FROM companies WHERE id = ?')
    .get(req.params.companyId)
  if (!comp?.logo_storage_path) return res.status(404).json({ error: 'Logo not found' })
  const buf = await readStoredFile(comp.logo_storage_path)
  if (!buf) return res.status(404).json({ error: 'Logo file missing from storage' })
  const ext = comp.logo_storage_path.split('.').pop()?.toLowerCase()
  res.setHeader('Content-Type', ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg')
  res.setHeader('Cache-Control', 'public, max-age=300')
  res.send(buf)
})

// Company Office / Site Images upload, delete & view
router.post(
  '/office-images',
  requireRole('company'),
  enforceUploadSizeLimit,
  uploadImage.array('images', 8),
  enforceTotalMultipartSize,
  rejectAadhaarInBody,
  async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })

  const files = Array.isArray(req.files) ? req.files : []
  if (files.length === 0) {
    return res.status(400).json({ error: 'Select one or more office / site photos (PNG, JPG, WEBP)' })
  }

  const countRow = await db
    .prepare('SELECT COUNT(*) AS count FROM company_images WHERE company_id = ?')
    .get(company.id)
  if (Number(countRow?.count || 0) + files.length > 8) {
    return res.status(400).json({ error: 'Maximum 8 office/site images allowed per company' })
  }

  const caption = String(req.body?.caption || '').trim()
  const now = new Date().toISOString()

  for (const file of files) {
    const storagePath = await saveUploadedFile(file)
    await db
      .prepare(`
        INSERT INTO company_images (
          id, company_id, caption, file_name, storage_path, mime_type, file_size, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        generateId('cimg'),
        company.id,
        caption || file.originalname.replace(/\.[^.]+$/, ''),
        file.originalname || 'office.jpg',
        storagePath,
        file.mimetype || 'image/jpeg',
        file.size || 0,
        now,
      )
  }

  await logActivity(req.user.id, company.name, `Added ${files.length} company office photo${files.length === 1 ? '' : 's'}`, 'upload')
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

router.delete('/office-images/:imageId', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })

  const img = await db
    .prepare('SELECT * FROM company_images WHERE id = ? AND company_id = ?')
    .get(req.params.imageId, company.id)
  if (!img) return res.status(404).json({ error: 'Image not found' })

  if (img.storage_path) {
    await deleteStoredFile(img.storage_path)
  }
  await db.prepare('DELETE FROM company_images WHERE id = ? AND company_id = ?').run(img.id, company.id)
  res.json(await buildWorkspaceForUser(req.user))
})

router.get('/:companyId/office-images/:imageId', async (req, res) => {
  const img = await db
    .prepare('SELECT * FROM company_images WHERE id = ? AND company_id = ?')
    .get(req.params.imageId, req.params.companyId)
  if (!img?.storage_path) return res.status(404).json({ error: 'Office image not found' })

  const buf = await readStoredFile(img.storage_path)
  if (!buf) return res.status(404).json({ error: 'Image file missing from storage' })

  res.setHeader('Content-Type', img.mime_type || 'image/jpeg')
  res.setHeader('Cache-Control', 'public, max-age=300')
  res.send(buf)
})

router.post(
  '/compliance-docs',
  requireRole('company'),
  enforceUploadSizeLimit,
  upload.single('file'),
  enforceTotalMultipartSize,
  rejectAadhaarInBody,
  async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })

  const docKey = String(req.body?.docKey || '').trim()
  if (!docKey || !COMPANY_DOC_TITLES[docKey]) {
    return res.status(400).json({ error: 'Valid compliance document key is required' })
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Please attach a document file (PDF, PNG, JPG, WEBP)' })
  }

  const now = new Date().toISOString()
  const existing = await db
    .prepare('SELECT * FROM company_compliance_docs WHERE company_id = ? AND doc_key = ?')
    .get(company.id, docKey)

  const newStoragePath = await saveUploadedFile(req.file)

  if (existing) {
    if (existing.storage_path) {
      await deleteStoredFile(existing.storage_path)
    }
    await db
      .prepare(`
        UPDATE company_compliance_docs SET
          status = 'Pending',
          rejection_reason = '',
          verified_by = NULL,
          verified_at = NULL,
          file_name = ?,
          storage_path = ?,
          mime_type = ?,
          file_size = ?,
          uploaded_at = ?
        WHERE id = ?
      `)
      .run(
        req.file.originalname || `${docKey}.pdf`,
        newStoragePath,
        req.file.mimetype || 'application/pdf',
        req.file.size || 0,
        now,
        existing.id,
      )
  } else {
    await db
      .prepare(`
        INSERT INTO company_compliance_docs (
          id, company_id, doc_key, title, status, file_name, storage_path, mime_type, file_size, uploaded_at
        ) VALUES (?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?)
      `)
      .run(
        generateId('cdoc'),
        company.id,
        docKey,
        COMPANY_DOC_TITLES[docKey],
        req.file.originalname || `${docKey}.pdf`,
        newStoragePath,
        req.file.mimetype || 'application/pdf',
        req.file.size || 0,
        now,
      )
  }

  // Re-upload or new compliance upload resets company status to Pending review until verified
  await db.prepare('UPDATE companies SET trust_tier = ? WHERE id = ?').run('Pending review', company.id)

  await logActivity(req.user.id, company.name, `Uploaded ${COMPANY_DOC_TITLES[docKey]} for verification`, 'upload')
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

router.get('/compliance-docs/:id/file', requireAuth, async (req, res) => {
  const doc = await db.prepare('SELECT * FROM company_compliance_docs WHERE id = ?').get(req.params.id)
  if (!doc) return res.status(404).json({ error: 'Compliance document not found' })

  const docCompany = await db
    .prepare('SELECT id, name, owner_user_id FROM companies WHERE id = ?')
    .get(doc.company_id)

  let allowed = req.user.role === 'admin'
  if (!allowed && req.user.role === 'company') {
    const comp = await getOwnedCompany(req.user.id)
    if (comp && comp.id === doc.company_id) allowed = true
  }
  if (!allowed) return res.status(403).json({ error: 'Access denied' })

  if (!doc.storage_path) return res.status(404).json({ error: 'No binary file attached' })
  const fileBuf = await readStoredFile(doc.storage_path)
  if (!fileBuf) return res.status(404).json({ error: 'File not found in storage' })

  await logAuditEvent({
    eventType: 'document_view',
    actorUserId: req.user.id,
    actorRole: req.user.role,
    actorLabel: req.user.role === 'admin' ? 'Verification Desk' : docCompany?.name || 'Company',
    targetUserId: docCompany?.owner_user_id || null,
    resourceType: 'company_compliance_doc',
    resourceId: doc.id,
    details: `Viewed compliance document: ${doc.title}`,
    req,
  })

  res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream')
  res.setHeader('Content-Disposition', `inline; filename="${doc.file_name || 'compliance_doc'}"`)
  res.send(fileBuf)
})

router.post('/jobs', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })

  const b = req.body || {}
  if (!b.title || !String(b.title).trim()) {
    return res.status(400).json({ error: 'Job role title is required' })
  }

  await db
    .prepare(`
      INSERT INTO job_posts (
        id, company_id, title, openings, location, site_address, salary_from, salary_to,
        shifts_json, duty_hours, weekly_off, facilities_json, job_type, armed_role,
        fitness_req, joining_date, tenure_pref, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      generateId('role'),
      company.id,
      String(b.title).trim(),
      Number(b.openings) || 1,
      String(b.location || company.location).trim(),
      String(b.siteAddress || '').trim(),
      String(b.salaryFrom || ''),
      String(b.salaryTo || ''),
      JSON.stringify(Array.isArray(b.shifts) && b.shifts.length ? b.shifts : ['Day']),
      b.dutyHours || '8 hours',
      b.weeklyOff || '1 a week',
      JSON.stringify(Array.isArray(b.facilities) ? b.facilities : []),
      b.jobType || 'Permanent',
      b.armedRole || 'Unarmed',
      String(b.fitnessReq || '').trim(),
      String(b.joiningDate || ''),
      b.tenurePref || '4 or 6 years',
      new Date().toISOString(),
    )

  await logActivity(req.user.id, company.name, `Published job post: ${b.title.trim()}`, 'profile')
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

router.delete('/jobs/:id', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })

  await db.prepare('DELETE FROM job_posts WHERE id = ? AND company_id = ?').run(req.params.id, company.id)
  res.json(await buildWorkspaceForUser(req.user))
})

router.post('/shortlist/:personId', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })

  const exists = await db
    .prepare('SELECT 1 FROM shortlists WHERE company_id = ? AND person_id = ?')
    .get(company.id, req.params.personId)

  if (exists) {
    await db
      .prepare('DELETE FROM shortlists WHERE company_id = ? AND person_id = ?')
      .run(company.id, req.params.personId)
  } else {
    await db
      .prepare('INSERT INTO shortlists (company_id, person_id, created_at) VALUES (?, ?, ?)')
      .run(company.id, req.params.personId, new Date().toISOString())
  }

  res.json(await buildWorkspaceForUser(req.user))
})

router.get('/export', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })
  const data = await buildCompanyExport(req.user)
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Content-Disposition', `attachment; filename="swastik_cmd_${company.id}.json"`)
  res.send(JSON.stringify(data, null, 2))
})

router.delete('/account', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (company) {
    if (company.logo_storage_path) {
      await deleteStoredFile(company.logo_storage_path)
    }
    const officeImgs = await db
      .prepare('SELECT storage_path FROM company_images WHERE company_id = ?')
      .all(company.id)
    for (const img of officeImgs) {
      if (img.storage_path) await deleteStoredFile(img.storage_path)
    }
    const compDocs = await db
      .prepare('SELECT storage_path FROM company_compliance_docs WHERE company_id = ?')
      .all(company.id)
    for (const d of compDocs) {
      if (d.storage_path) await deleteStoredFile(d.storage_path)
    }
    await db.prepare('DELETE FROM companies WHERE id = ?').run(company.id)
  }
  await db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id)
  clearSessionCookie(res)
  res.json({ ok: true })
})

export default router
