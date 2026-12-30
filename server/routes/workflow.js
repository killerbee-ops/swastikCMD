import express from 'express'
import { db, logActivity } from '../db.js'
import { computeExpiryDate, generateId } from '../auth.js'
import { requireAuth, requireRole } from '../middleware.js'
import { buildWorkspaceForUser, isCandidateVisibleToEmployers } from '../hydrate.js'

const router = express.Router()

async function getOwnedCompany(userId) {
  return db.prepare('SELECT * FROM companies WHERE owner_user_id = ?').get(userId)
}

// Company sends consent request to an Agniveer
router.post('/requests', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })
  if (company.trust_tier === 'Pending review') {
    return res.status(403).json({
      error: 'Your company compliance filings are Pending review. Wait for Verification Desk approval before requesting candidate documents.',
    })
  }

  const { personId, documentIds, checklistKeys, purpose, duration } = req.body || {}
  if (!personId) {
    return res.status(400).json({ error: 'Candidate is required' })
  }

  const cand = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(personId)
  if (!cand) return res.status(404).json({ error: 'Candidate not found' })

  if (!(await isCandidateVisibleToEmployers(personId))) {
    return res.status(403).json({ error: 'Candidate is not open to work or has withdrawn consent' })
  }

  let resolvedIds = []
  if (Array.isArray(documentIds) && documentIds.length > 0) {
    const ownedDocs = await db
      .prepare('SELECT id FROM documents WHERE user_id = ?')
      .all(personId)
    const ownedSet = new Set(ownedDocs.map((d) => d.id))
    resolvedIds = documentIds.filter((id) => ownedSet.has(id))
  } else if (Array.isArray(checklistKeys) && checklistKeys.length > 0) {
    const candidateDocs = await db
      .prepare('SELECT id, checklist_key FROM documents WHERE user_id = ?')
      .all(personId)
    const keySet = new Set(checklistKeys.map((k) => String(k).trim()).filter(Boolean))
    resolvedIds = candidateDocs
      .filter((d) => d.checklist_key && keySet.has(d.checklist_key))
      .map((d) => d.id)
    if (resolvedIds.length === 0) {
      resolvedIds = Array.from(keySet).map((k) => `checklist:${k}`)
    }
  }

  if (resolvedIds.length === 0) {
    return res.status(400).json({ error: 'Select at least one document or category to request' })
  }

  const reqId = generateId('req')
  await db
    .prepare(`
      INSERT INTO consent_requests (
        id, company_id, person_id, direction, document_ids_json, purpose,
        requested_duration, status, created_at
      ) VALUES (?, ?, ?, 'company_to_user', ?, ?, ?, 'Pending', ?)
    `)
    .run(
      reqId,
      company.id,
      personId,
      JSON.stringify(resolvedIds),
      String(purpose || '').trim() || 'Document verification for hiring shortlist.',
      duration || '90 days',
      new Date().toISOString(),
    )

  await logActivity(
    personId,
    company.name,
    `Requested access to ${resolvedIds.length} document${resolvedIds.length === 1 ? '' : 's'} from ${cand.full_name}`,
    'request',
  )
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

// Agniveer approves request with selected documents & duration
router.post('/requests/:id/approve', requireRole('agniveer'), async (req, res) => {
  const existing = await db
    .prepare('SELECT * FROM consent_requests WHERE id = ? AND person_id = ?')
    .get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Request not found' })

  const { selectedDocIds, duration } = req.body || {}
  const originalDocs = JSON.parse(existing.document_ids_json || '[]')
  const docsToGrant =
    Array.isArray(selectedDocIds) && selectedDocIds.length ? selectedDocIds : originalDocs
  const chosenDuration = duration || existing.requested_duration || '90 days'

  await db
    .prepare(`
      UPDATE consent_requests SET
        document_ids_json = ?,
        requested_duration = ?,
        status = 'Approved',
        responded_at = ?,
        expires_at = ?
      WHERE id = ?
    `)
    .run(
      JSON.stringify(docsToGrant),
      chosenDuration,
      new Date().toISOString(),
      computeExpiryDate(chosenDuration),
      existing.id,
    )

  const comp = await db.prepare('SELECT name FROM companies WHERE id = ?').get(existing.company_id)
  const prof = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  await logActivity(
    req.user.id,
    prof?.full_name || 'Agniveer',
    `Approved ${comp?.name || 'employer'} access to ${docsToGrant.length} document${docsToGrant.length === 1 ? '' : 's'} (${chosenDuration})`,
    'approve',
  )
  res.json(await buildWorkspaceForUser(req.user))
})

// Agniveer declines request
router.post('/requests/:id/decline', requireRole('agniveer'), async (req, res) => {
  const existing = await db
    .prepare('SELECT * FROM consent_requests WHERE id = ? AND person_id = ?')
    .get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Request not found' })

  await db
    .prepare("UPDATE consent_requests SET status = 'Declined', responded_at = ? WHERE id = ?")
    .run(new Date().toISOString(), existing.id)

  const comp = await db.prepare('SELECT name FROM companies WHERE id = ?').get(existing.company_id)
  const prof = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  await logActivity(
    req.user.id,
    prof?.full_name || 'Agniveer',
    `Declined verification request from ${comp?.name || 'employer'}`,
    'revoke',
  )
  res.json(await buildWorkspaceForUser(req.user))
})

// Agniveer revokes whole request or a single document
router.post('/requests/:id/revoke', requireRole('agniveer'), async (req, res) => {
  const existing = await db
    .prepare('SELECT * FROM consent_requests WHERE id = ? AND person_id = ?')
    .get(req.params.id, req.user.id)
  if (!existing) return res.status(404).json({ error: 'Request not found' })

  const docId = req.body?.docId || null
  const currentDocs = JSON.parse(existing.document_ids_json || '[]')
  const comp = await db.prepare('SELECT name FROM companies WHERE id = ?').get(existing.company_id)
  const prof = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)

  if (!docId || currentDocs.length <= 1) {
    await db
      .prepare("UPDATE consent_requests SET status = 'Revoked', responded_at = ? WHERE id = ?")
      .run(new Date().toISOString(), existing.id)
    await logActivity(
      req.user.id,
      prof?.full_name || 'Agniveer',
      `Revoked all access for ${comp?.name || 'employer'}`,
      'revoke',
    )
  } else {
    const nextDocs = currentDocs.filter((id) => id !== docId)
    await db
      .prepare('UPDATE consent_requests SET document_ids_json = ? WHERE id = ?')
      .run(JSON.stringify(nextDocs), existing.id)
    await logActivity(
      req.user.id,
      prof?.full_name || 'Agniveer',
      `Revoked ${comp?.name || 'employer'} access to 1 document`,
      'revoke',
    )
  }

  res.json(await buildWorkspaceForUser(req.user))
})

// Company cancels its own pending request
router.post('/requests/:id/cancel', requireRole('company'), async (req, res) => {
  const company = await getOwnedCompany(req.user.id)
  if (!company) return res.status(404).json({ error: 'Company not found' })

  const existing = await db
    .prepare('SELECT * FROM consent_requests WHERE id = ? AND company_id = ?')
    .get(req.params.id, company.id)
  if (!existing) return res.status(404).json({ error: 'Request not found' })

  await db
    .prepare("UPDATE consent_requests SET status = 'Cancelled', responded_at = ? WHERE id = ?")
    .run(new Date().toISOString(), existing.id)
  res.json(await buildWorkspaceForUser(req.user))
})

// Agniveer proactively shares docs with a company
router.post('/share', requireRole('agniveer'), async (req, res) => {
  const { companyId, documentIds, duration, purpose } = req.body || {}
  if (!companyId || !Array.isArray(documentIds) || documentIds.length === 0) {
    return res.status(400).json({ error: 'Company and at least one document are required' })
  }

  const comp = await db.prepare('SELECT name FROM companies WHERE id = ?').get(companyId)
  if (!comp) return res.status(404).json({ error: 'Company not found' })

  const dur = duration || '90 days'
  const now = new Date().toISOString()

  await db
    .prepare(`
      INSERT INTO consent_requests (
        id, company_id, person_id, direction, document_ids_json, purpose,
        requested_duration, status, created_at, responded_at, expires_at
      ) VALUES (?, ?, ?, 'user_to_company', ?, ?, ?, 'Approved', ?, ?, ?)
    `)
    .run(
      generateId('req'),
      companyId,
      req.user.id,
      JSON.stringify(documentIds),
      String(purpose || '').trim() || 'Proactive credential share.',
      dur,
      now,
      now,
      computeExpiryDate(dur),
    )

  const prof = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  await logActivity(
    req.user.id,
    prof?.full_name || 'Agniveer',
    `Shared ${documentIds.length} document${documentIds.length === 1 ? '' : 's'} with ${comp.name}`,
    'approve',
  )
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

// Agniveer applies to a job post
router.post('/jobs/:id/apply', requireRole('agniveer'), async (req, res) => {
  const role = await db.prepare('SELECT * FROM job_posts WHERE id = ?').get(req.params.id)
  if (!role) return res.status(404).json({ error: 'Job post not found' })

  const existing = await db
    .prepare('SELECT id FROM applications WHERE role_id = ? AND person_id = ?')
    .get(role.id, req.user.id)
  if (existing) {
    return res.json(await buildWorkspaceForUser(req.user))
  }

  await db
    .prepare(`
      INSERT INTO applications (
        id, role_id, company_id, person_id, role_title, location, status, applied_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Applied', ?)
    `)
    .run(generateId('app'), role.id, role.company_id, req.user.id, role.title, role.location, new Date().toISOString())

  const comp = await db.prepare('SELECT name FROM companies WHERE id = ?').get(role.company_id)
  const prof = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  await logActivity(
    req.user.id,
    prof?.full_name || 'Agniveer',
    `Applied for ${role.title} at ${comp?.name || 'employer'}`,
    'request',
  )
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

// Update application stage / dual-side joining confirmation
router.patch('/applications/:id/stage', requireAuth, async (req, res) => {
  const app = await db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id)
  if (!app) return res.status(404).json({ error: 'Application not found' })

  const { status, confirmSide } = req.body || {}
  let candidateConfirmed = app.candidate_confirmed_join
  let employerConfirmed = app.employer_confirmed_join
  let nextStatus = status || app.status

  if (req.user.role === 'agniveer') {
    if (app.person_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' })
    if (confirmSide === 'candidate') candidateConfirmed = 1
  } else if (req.user.role === 'company') {
    const comp = await getOwnedCompany(req.user.id)
    if (!comp || app.company_id !== comp.id) return res.status(403).json({ error: 'Forbidden' })
    if (confirmSide === 'employer') employerConfirmed = 1
  } else {
    return res.status(403).json({ error: 'Forbidden' })
  }

  if (candidateConfirmed && employerConfirmed) {
    nextStatus = 'Joined'
  }

  await db
    .prepare(`
      UPDATE applications SET
        status = ?,
        candidate_confirmed_join = ?,
        employer_confirmed_join = ?
      WHERE id = ?
    `)
    .run(nextStatus, candidateConfirmed, employerConfirmed, app.id)

  res.json(await buildWorkspaceForUser(req.user))
})

// Agniveer reports a job post
router.post('/jobs/:id/report', requireRole('agniveer'), async (req, res) => {
  const role = await db.prepare('SELECT * FROM job_posts WHERE id = ?').get(req.params.id)
  if (!role) return res.status(404).json({ error: 'Job post not found' })

  const { reason, details } = req.body || {}
  if (!reason) return res.status(400).json({ error: 'Reason is required' })

  const prof = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  await db
    .prepare(`
      INSERT INTO job_reports (
        id, role_id, company_id, role_title, reason, details, reported_by, created_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
    `)
    .run(
      generateId('rep'),
      role.id,
      role.company_id,
      role.title,
      reason,
      String(details || '').trim(),
      prof?.full_name || 'Registered Applicant',
      new Date().toISOString(),
    )

  res.status(201).json(await buildWorkspaceForUser(req.user))
})

// DPDP Act 2023 & IT Rules 2021 Grievance Submission
router.post('/grievances', async (req, res) => {
  const { name, contact, category, description } = req.body || {}
  if (!name || !String(name).trim() || !contact || !String(contact).trim() || !description || !String(description).trim()) {
    return res.status(400).json({ error: 'Name, contact details, and grievance description are required' })
  }

  const id = generateId('grv')
  await db
    .prepare(`
      INSERT INTO grievances (id, user_id, name, contact, category, description, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'Open', ?)
    `)
    .run(
      id,
      req.user?.id || null,
      String(name).trim(),
      String(contact).trim(),
      String(category || 'DPDP / Personal Data Rights'),
      String(description).trim(),
      new Date().toISOString(),
    )

  return res.status(201).json({
    ok: true,
    grievanceId: id,
    ...(req.user ? await buildWorkspaceForUser(req.user) : {}),
  })
})

export default router
