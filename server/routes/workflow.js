import express from 'express'
import { db, logActivity, POLICY_VERSION } from '../db.js'
import { computeExpiryDate, generateId, isValidDuration } from '../auth.js'
import { consumeRateLimit, getClientIp, requireAuth, requireRole } from '../middleware.js'
import {
  buildWorkspaceForUser,
  CONSENT_LABELS_BY_TYPE,
  fetchAuditLogForUser,
  hasActiveConsents,
  isCandidateVisibleToEmployers,
  REQUIRED_CONSENTS_BY_ROLE,
} from '../hydrate.js'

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
  if (!(await hasActiveConsents(req.user.id, 'company'))) {
    return res.status(403).json({
      error: 'Employer consent is withdrawn. Restore consent before requesting candidate documents.',
    })
  }

  const { personId, documentIds, checklistKeys, purpose, duration } = req.body || {}
  if (!personId) {
    return res.status(400).json({ error: 'Candidate is required' })
  }
  const chosenDuration = duration === undefined || duration === null || duration === '' ? '90 days' : duration
  if (!isValidDuration(chosenDuration)) {
    return res.status(400).json({
      error: 'Invalid sharing duration. Allowed values: 7 days, 30 days, 90 days, 1 year, Until revoked',
    })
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
      chosenDuration,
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
  const chosenDuration =
    duration === undefined || duration === null || duration === ''
      ? existing.requested_duration || '90 days'
      : duration
  if (!isValidDuration(chosenDuration)) {
    return res.status(400).json({
      error: 'Invalid sharing duration. Allowed values: 7 days, 30 days, 90 days, 1 year, Until revoked',
    })
  }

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
    prof?.full_name || 'Ex-Serviceman',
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
    prof?.full_name || 'Ex-Serviceman',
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
      prof?.full_name || 'Ex-Serviceman',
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
      prof?.full_name || 'Ex-Serviceman',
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

  const dur = duration === undefined || duration === null || duration === '' ? '90 days' : duration
  if (!isValidDuration(dur)) {
    return res.status(400).json({
      error: 'Invalid sharing duration. Allowed values: 7 days, 30 days, 90 days, 1 year, Until revoked',
    })
  }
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
    prof?.full_name || 'Ex-Serviceman',
    `Shared ${documentIds.length} document${documentIds.length === 1 ? '' : 's'} with ${comp.name}`,
    'approve',
  )
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

// Agniveer applies to a job post
router.post('/jobs/:id/apply', requireRole('agniveer'), async (req, res) => {
  const role = await db.prepare('SELECT * FROM job_posts WHERE id = ?').get(req.params.id)
  if (!role) return res.status(404).json({ error: 'Job post not found' })
  const comp = await db
    .prepare('SELECT name, trust_tier, owner_user_id FROM companies WHERE id = ?')
    .get(role.company_id)
  if (
    !comp ||
    comp.trust_tier === 'Pending review' ||
    !comp.owner_user_id ||
    !(await hasActiveConsents(comp.owner_user_id, 'company'))
  ) {
    return res.status(403).json({
      error: 'This company is pending verification or has withdrawn consent and is not accepting applications.',
    })
  }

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

  const prof = await db.prepare('SELECT full_name FROM agniveer_profiles WHERE user_id = ?').get(req.user.id)
  await logActivity(
    req.user.id,
    prof?.full_name || 'Ex-Serviceman',
    `Applied for ${role.title} at ${comp?.name || 'employer'}`,
    'request',
  )
  res.status(201).json(await buildWorkspaceForUser(req.user))
})

// Update application stage / dual-side joining confirmation
const ALLOWED_APP_STATUSES = new Set(['Applied', 'Interview', 'Offer accepted', 'Joined', 'Closed'])
const ALLOWED_COMPANY_TRANSITIONS = {
  Applied: new Set(['Interview', 'Closed']),
  Interview: new Set(['Offer accepted', 'Closed']),
  'Offer accepted': new Set(['Closed']),
}

router.patch('/applications/:id/stage', requireAuth, async (req, res) => {
  const app = await db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id)
  if (!app) return res.status(404).json({ error: 'Application not found' })

  if (app.status === 'Joined' || app.status === 'Closed') {
    return res.status(400).json({ error: `Application is already ${app.status} and cannot be changed` })
  }

  const { status, confirmSide } = req.body || {}
  if (status !== undefined && !ALLOWED_APP_STATUSES.has(status)) {
    return res.status(400).json({ error: 'Invalid application status' })
  }
  if (status === 'Joined') {
    return res.status(400).json({
      error: 'Joined status requires both candidate and employer confirmation after Offer accepted',
    })
  }

  let candidateConfirmed = Number(app.candidate_confirmed_join) ? 1 : 0
  let employerConfirmed = Number(app.employer_confirmed_join) ? 1 : 0
  let nextStatus = app.status

  if (req.user.role === 'agniveer') {
    if (app.person_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' })
    if (confirmSide !== 'candidate') {
      return res.status(403).json({
        error: 'Candidates can only confirm joining once an offer is accepted',
      })
    }
    if (status !== undefined && status !== 'Offer accepted') {
      return res.status(403).json({ error: 'Candidates cannot set this application status' })
    }
    if (app.status !== 'Offer accepted') {
      return res.status(400).json({ error: 'Joining can only be confirmed after Offer accepted' })
    }
    candidateConfirmed = 1
  } else if (req.user.role === 'company') {
    const comp = await getOwnedCompany(req.user.id)
    if (!comp || app.company_id !== comp.id) return res.status(403).json({ error: 'Forbidden' })
    if (confirmSide && confirmSide !== 'employer') {
      return res.status(403).json({ error: 'Employers cannot confirm on behalf of the candidate' })
    }
    if (confirmSide === 'employer') {
      if (app.status !== 'Offer accepted') {
        return res.status(400).json({ error: 'Joining can only be confirmed after Offer accepted' })
      }
      if (status !== undefined && status !== 'Offer accepted') {
        return res.status(400).json({ error: 'Invalid status alongside employer join confirmation' })
      }
      employerConfirmed = 1
    } else {
      if (!status) {
        return res.status(400).json({ error: 'Target status or confirmation side is required' })
      }
      const allowedNext = ALLOWED_COMPANY_TRANSITIONS[app.status]
      if (!allowedNext || !allowedNext.has(status)) {
        return res.status(400).json({
          error: `Transition from ${app.status} to ${status} is not allowed`,
        })
      }
      nextStatus = status
    }
  } else {
    return res.status(403).json({ error: 'Forbidden' })
  }

  if (nextStatus === 'Offer accepted' && candidateConfirmed && employerConfirmed) {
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
  const clientIp = getClientIp(req)
  const quota = await consumeRateLimit(`grievance-ip:${clientIp}`, 5, 15 * 60 * 1000)
  if (!quota.allowed) {
    return res.status(429).json({
      error: `Too many grievance submissions. Try again in ${quota.retryAfterSec}s.`,
    })
  }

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

router.post('/consents/regrant', requireRole('agniveer', 'company'), async (req, res) => {
  const consentType = String(req.body?.consentType || '').trim()
  const allowed = REQUIRED_CONSENTS_BY_ROLE[req.user.role] || []
  if (!allowed.includes(consentType)) {
    return res.status(400).json({ error: 'Invalid consent type for this portal' })
  }

  const label = CONSENT_LABELS_BY_TYPE[consentType] || consentType
  const latest = await db
    .prepare(
      'SELECT accepted_at FROM consent_ledger WHERE user_id = ? AND consent_type = ? ORDER BY accepted_at DESC LIMIT 1',
    )
    .get(req.user.id, consentType)

  let tsMs = Date.now()
  if (latest?.accepted_at) {
    const prevMs = new Date(latest.accepted_at).getTime()
    if (Number.isFinite(prevMs) && tsMs <= prevMs) {
      tsMs = prevMs + 1
    }
  }
  const nowIso = new Date(tsMs).toISOString()
  const ip =
    req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'local'
  const ua = String(req.headers?.['user-agent'] || '').slice(0, 160)

  await db
    .prepare(`
      INSERT INTO consent_ledger (
        id, user_id, role, consent_type, consent_label, policy_version, status, accepted_at, ip_address, user_agent
      ) VALUES (?, ?, ?, ?, ?, ?, 'granted', ?, ?, ?)
    `)
    .run(
      generateId('cns'),
      req.user.id,
      req.user.role,
      consentType,
      label,
      POLICY_VERSION,
      nowIso,
      ip,
      ua,
    )

  await logActivity(req.user.id, req.user.email || req.user.phone || 'User', `Granted consent: ${label}`, 'approve')
  res.json(await buildWorkspaceForUser(req.user))
})

router.get('/audit-log', requireAuth, async (req, res) => {
  res.json({ auditLog: await fetchAuditLogForUser(req.user) })
})

export default router
