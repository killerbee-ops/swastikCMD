import express from 'express'
import { db, logActivity } from '../db.js'
import { requireRole } from '../middleware.js'
import { buildAdminQueue, buildWorkspaceForUser } from '../hydrate.js'

const router = express.Router()

router.get('/queue', requireRole('admin'), async (_req, res) => {
  res.json(await buildAdminQueue())
})

// Confirm or reject an Agniveer document
router.post('/documents/:id/verify', requireRole('admin'), async (req, res) => {
  const doc = await db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id)
  if (!doc) return res.status(404).json({ error: 'Document not found' })

  const { decision, reason } = req.body || {}
  if (!['Verified', 'Rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be Verified or Rejected' })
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

  // Recompute company trust tier
  const allDocs = await db
    .prepare('SELECT doc_key, status FROM company_compliance_docs WHERE company_id = ?')
    .all(doc.company_id)
  const verifiedCount = allDocs.filter((d) => d.status === 'Verified').length
  const psara = allDocs.find((d) => d.doc_key === 'psara_lic')
  let nextTier = 'Registered Employer'
  if (psara?.status === 'Verified' || verifiedCount >= 3) {
    nextTier = 'Licence checked'
  }
  if (decision === 'Rejected' && doc.doc_key === 'psara_lic') {
    nextTier = 'Pending review'
  }
  await db.prepare('UPDATE companies SET trust_tier = ? WHERE id = ?').run(nextTier, doc.company_id)

  const comp = await db.prepare('SELECT name FROM companies WHERE id = ?').get(doc.company_id)
  await logActivity(null, 'Verification Desk', `${decision} ${doc.title} for ${comp?.name || 'company'}`, decision === 'Verified' ? 'approve' : 'revoke')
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
