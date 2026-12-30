import express from 'express'
import { db, logActivity } from '../db.js'
import { requireRole } from '../middleware.js'
import { buildAdminQueue, buildWorkspaceForUser } from '../hydrate.js'

const router = express.Router()

export function getRequiredCompanyDocKeys(company) {
  const keys = ['reg_cert', 'gst_cert', 'pan_company']
  const psaraNum = String(company?.psara_number || '').trim()
  const hasPsaraNum = Boolean(psaraNum) && !/^n\/?a$/i.test(psaraNum)
  const isSecurityIndustry = /security|guard/i.test(String(company?.industry || ''))
  if (hasPsaraNum || isSecurityIndustry) {
    keys.push('psara_lic')
  }
  return keys
}

export async function recomputeCompanyVerification(companyId) {
  const company = await db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId)
  if (!company) return 'Pending review'

  const allDocs = await db
    .prepare('SELECT doc_key, status, storage_path FROM company_compliance_docs WHERE company_id = ?')
    .all(companyId)

  if (allDocs.some((d) => d.status === 'Rejected')) {
    await db.prepare('UPDATE companies SET trust_tier = ? WHERE id = ?').run('Pending review', companyId)
    return 'Pending review'
  }

  const requiredKeys = getRequiredCompanyDocKeys(company)
  const docByKey = new Map(allDocs.map((d) => [d.doc_key, d]))
  const allRequiredVerifiedWithFiles = requiredKeys.every((key) => {
    const doc = docByKey.get(key)
    return Boolean(doc && doc.status === 'Verified' && doc.storage_path)
  })

  if (!allRequiredVerifiedWithFiles) {
    await db.prepare('UPDATE companies SET trust_tier = ? WHERE id = ?').run('Pending review', companyId)
    return 'Pending review'
  }

  const psaraDoc = docByKey.get('psara_lic')
  const nextTier =
    psaraDoc && psaraDoc.status === 'Verified' && psaraDoc.storage_path
      ? 'Licence checked'
      : 'Registered Employer'

  await db.prepare('UPDATE companies SET trust_tier = ? WHERE id = ?').run(nextTier, companyId)
  return nextTier
}

router.get('/queue', requireRole('admin'), async (_req, res) => {
  res.json(await buildAdminQueue())
})

// Confirm or reject an Agniveer document
router.post('/documents/:id/verify', requireRole('admin'), async (req, res) => {
  const doc = await db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id)
  if (!doc) return res.status(404).json({ error: 'Document not found' })

  const { decision, reason, serviceCode, medicalCategory, exitStatus, conduct } = req.body || {}
  if (!['Verified', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Verified or Rejected' })
  }

  if (decision === 'Verified' && !doc.storage_path) {
    return res.status(400).json({ error: 'Cannot verify a document without an uploaded file' })
  }

  const now = new Date().toISOString()
  await db
    .prepare(`
      UPDATE documents SET
        status = ?,
        rejection_reason = ?,
        verified_by = ?,
        verified_at = ?
      WHERE id = ?
    `)
    .run(
      decision,
      decision === 'Rejected' ? String(reason || '').trim() : '',
      req.user.id,
      now,
      doc.id,
    )

  if (doc.checklist_key === 'discharge') {
    if (decision === 'Verified') {
      const profile = await db
        .prepare('SELECT * FROM agniveer_profiles WHERE user_id = ?')
        .get(doc.user_id)
      if (profile) {
        await db
          .prepare(`
            UPDATE agniveer_profiles SET
              identity_level = 'Verified',
              service_code = ?,
              medical_category = ?,
              exit_status = ?,
              conduct = ?
            WHERE user_id = ?
          `)
          .run(
            serviceCode !== undefined ? String(serviceCode).trim() : profile.service_code,
            medicalCategory !== undefined ? String(medicalCategory).trim() : profile.medical_category,
            exitStatus !== undefined ? String(exitStatus).trim() : profile.exit_status,
            conduct !== undefined ? String(conduct).trim() : profile.conduct,
            doc.user_id,
          )
      }
    } else if (decision === 'Rejected') {
      await db
        .prepare("UPDATE agniveer_profiles SET identity_level = 'Self-declared' WHERE user_id = ?")
        .run(doc.user_id)
    }
  } else if (decision === 'Verified' && doc.checklist_key === 'medical_fit' && medicalCategory !== undefined) {
    await db
      .prepare('UPDATE agniveer_profiles SET medical_category = ? WHERE user_id = ?')
      .run(String(medicalCategory).trim(), doc.user_id)
  }

  await logActivity(doc.user_id, 'Verification Desk', `${decision} document: ${doc.title}`, decision === 'Verified' ? 'approve' : 'revoke')
  res.json(await buildWorkspaceForUser(req.user))
})

// Confirm or reject a company compliance document
router.post('/company-docs/:id/verify', requireRole('admin'), async (req, res) => {
  const doc = await db.prepare('SELECT * FROM company_compliance_docs WHERE id = ?').get(req.params.id)
  if (!doc) return res.status(404).json({ error: 'Compliance document not found' })

  const { decision, reason } = req.body || {}
  if (!['Verified', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Verified or Rejected' })
  }

  if (decision === 'Verified' && !doc.storage_path) {
    return res.status(400).json({ error: 'Cannot verify a compliance document without an uploaded file' })
  }

  const now = new Date().toISOString()
  await db
    .prepare(`
      UPDATE company_compliance_docs SET
        status = ?,
        rejection_reason = ?,
        verified_by = ?,
        verified_at = ?
      WHERE id = ?
    `)
    .run(
      decision,
      decision === 'Rejected' ? String(reason || '').trim() : '',
      req.user.id,
      now,
      doc.id,
    )

  await recomputeCompanyVerification(doc.company_id)

  const comp = await db
    .prepare('SELECT name, owner_user_id FROM companies WHERE id = ?')
    .get(doc.company_id)
  await logActivity(
    comp?.owner_user_id || null,
    'Verification Desk',
    `${decision} ${doc.title} for ${comp?.name || 'company'}`,
    decision === 'Verified' ? 'approve' : 'revoke',
  )
  res.json(await buildWorkspaceForUser(req.user))
})

// Resolve a reported job post
router.post('/reports/:id/resolve', requireRole('admin'), async (req, res) => {
  const rep = await db.prepare('SELECT * FROM job_reports WHERE id = ?').get(req.params.id)
  if (!rep) return res.status(404).json({ error: 'Report not found' })

  const { decision } = req.body || {}
  if (!['Removed', 'Dismissed'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Removed or Dismissed' })
  }

  await db.prepare('UPDATE job_reports SET status = ? WHERE id = ?').run(decision, rep.id)
  if (decision === 'Removed') {
    await db.prepare('DELETE FROM job_posts WHERE id = ?').run(rep.role_id)
  }

  res.json(await buildWorkspaceForUser(req.user))
})

// Resolve DPDP / IT Rules Grievance ticket
router.post('/grievances/:id/resolve', requireRole('admin'), async (req, res) => {
  const grv = await db.prepare('SELECT * FROM grievances WHERE id = ?').get(req.params.id)
  if (!grv) return res.status(404).json({ error: 'Grievance not found' })

  const { status, resolutionNote } = req.body || {}
  const nextStatus = status === 'In Progress' ? 'In Progress' : 'Resolved'
  await db
    .prepare('UPDATE grievances SET status = ?, resolution_note = ?, resolved_at = ? WHERE id = ?')
    .run(
      nextStatus,
      String(resolutionNote || '').trim(),
      nextStatus === 'Resolved' ? new Date().toISOString() : null,
      grv.id,
    )

  res.json(await buildWorkspaceForUser(req.user))
})

export default router
