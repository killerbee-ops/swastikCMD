import express from 'express'
import { db, logActivity } from '../db.js'
import { generateId } from '../auth.js'
import { requireAuth, requireRole, upload } from '../middleware.js'
import { deleteStoredFile, readStoredFile, saveUploadedFile } from '../storage.js'
import { buildWorkspaceForUser } from '../hydrate.js'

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
        description = ?
      WHERE id = ?
    `)
    .run(
      b.name ?? company.name,
      b.industry ?? company.industry,
      b.location ?? company.location,
      b.employees ?? company.employees,
      b.contactEmail ?? company.contact_email,
      b.cin ?? company.cin,
      b.gstin ?? company.gstin,
      b.psaraNumber ?? company.psara_number,
      b.psaraValidUntil ?? company.psara_valid_until,
      b.description ?? company.description,
      company.id,
    )

  await logActivity(req.user.id, b.name ?? company.name, 'Updated company profile & compliance identifiers', 'profile')
  res.json(await buildWorkspaceForUser(req.user))
})

router.post('/compliance-docs', requireRole('company'), upload.single('file'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })

  const docKey = String(req.body?.docKey || '').trim()
  if (!docKey || !COMPANY_DOC_TITLES[docKey]) {
    return res.status(400).json({ error: 'Valid compliance document key is required' })
  }

  const now = new Date().toISOString()
  const existing = await db
    .prepare('SELECT * FROM company_compliance_docs WHERE company_id = ? AND doc_key = ?')
    .get(company.id, docKey)

  const newStoragePath = req.file ? await saveUploadedFile(req.file) : null

  if (existing) {
    if (existing.storage_path && newStoragePath) {
      await deleteStoredFile(existing.storage_path)
    }
    await db
      .prepare(`
        UPDATE company_compliance_docs SET
          status = 'Pending',
          rejection_reason = '',
          file_name = ?,
          storage_path = ?,
          mime_type = ?,
          file_size = ?,
          uploaded_at = ?
        WHERE id = ?
      `)
      .run(
        req.file?.originalname || req.body?.fileName || existing.file_name || `${docKey}.pdf`,
        newStoragePath || existing.storage_path,
        req.file?.mimetype || existing.mime_type,
        req.file?.size || existing.file_size || 0,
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
        req.file?.originalname || req.body?.fileName || `${docKey}.pdf`,
        newStoragePath,
        req.file?.mimetype || null,
        req.file?.size || 0,
        now,
      )
  }

  await logActivity(req.user.id, company.name, `Uploaded ${COMPANY_DOC_TITLES[docKey]} for verification`, 'upload')
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

router.get('/compliance-docs/:id/file', requireAuth, async (req, res) => {
  const doc = await db.prepare('SELECT * FROM company_compliance_docs WHERE id = ?').get(req.params.id)
  if (!doc) return res.status(404).json({ error: 'Compliance document not found' })

  let allowed = req.user.role === 'admin'
  if (!allowed && req.user.role === 'company') {
    const comp = await getOwnedCompany(req.user.id)
    if (comp && comp.id === doc.company_id) allowed = true
  }
  if (!allowed) return res.status(403).json({ error: 'Access denied' })

  if (!doc.storage_path) return res.status(404).json({ error: 'No binary file attached' })
  const fileBuf = await readStoredFile(doc.storage_path)
  if (!fileBuf) return res.status(404).json({ error: 'File not found in storage' })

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

export default router
