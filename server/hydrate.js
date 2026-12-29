import { db, POLICY_VERSION } from './db.js'

const parseJson = (str, fallback) => {
  try {
    return str ? JSON.parse(str) : fallback
  } catch {
    return fallback
  }
}

function isRequestActive(reqRow) {
  if (reqRow.status !== 'Approved') return false
  if (!reqRow.expires_at) return true
  return reqRow.expires_at >= new Date().toISOString().slice(0, 10)
}

function formatCompanyRow(c) {
  const roles = db
    .prepare('SELECT * FROM job_posts WHERE company_id = ? ORDER BY created_at DESC')
    .all(c.id)
    .map((r) => ({
      id: r.id,
      title: r.title,
      openings: r.openings,
      location: r.location,
      siteAddress: r.site_address,
      salaryFrom: r.salary_from,
      salaryTo: r.salary_to,
      shifts: parseJson(r.shifts_json, ['Day']),
      dutyHours: r.duty_hours,
      weeklyOff: r.weekly_off,
      facilities: parseJson(r.facilities_json, []),
      jobType: r.job_type,
      armedRole: r.armed_role,
      fitnessReq: r.fitness_req,
      joiningDate: r.joining_date,
      tenurePref: r.tenure_pref,
    }))

  const compDocs = db
    .prepare('SELECT * FROM company_compliance_docs WHERE company_id = ? ORDER BY uploaded_at DESC')
    .all(c.id)

  const docsStatus = {}
  const complianceDocs = compDocs.map((d) => {
    docsStatus[d.doc_key] = d.status
    return {
      id: d.id,
      docKey: d.doc_key,
      title: d.title,
      status: d.status,
      rejectionReason: d.rejection_reason || '',
      fileName: d.file_name || '',
      hasFile: Boolean(d.storage_path),
      uploadedAt: d.uploaded_at,
    }
  })

  return {
    id: c.id,
    ownerUserId: c.owner_user_id,
    name: c.name,
    industry: c.industry,
    location: c.location,
    trustTier: c.trust_tier,
    accent: c.accent,
    initials: c.initials,
    description: c.description,
    employees: c.employees,
    contactEmail: c.contact_email,
    cin: c.cin,
    gstin: c.gstin,
    psaraNumber: c.psara_number,
    psaraValidUntil: c.psara_valid_until,
    lookingFor: parseJson(c.looking_for_json, []),
    docsStatus,
    complianceDocs,
    openRoles: roles,
  }
}

function formatRequestRow(r) {
  return {
    id: r.id,
    companyId: r.company_id,
    personId: r.person_id,
    direction: r.direction,
    documentIds: parseJson(r.document_ids_json, []),
    purpose: r.purpose,
    requestedDuration: r.requested_duration,
    status: r.status,
    createdAt: r.created_at,
    respondedAt: r.responded_at,
    expiresAt: r.expires_at,
  }
}

function formatAppRow(a) {
  return {
    id: a.id,
    roleId: a.role_id,
    companyId: a.company_id,
    personId: a.person_id,
    roleTitle: a.role_title,
    location: a.location,
    status: a.status,
    appliedAt: a.applied_at,
    candidateConfirmedJoin: Boolean(a.candidate_confirmed_join),
    employerConfirmedJoin: Boolean(a.employer_confirmed_join),
  }
}

export function buildPublicCatalog() {
  const companies = db
    .prepare('SELECT * FROM companies ORDER BY created_at DESC')
    .all()
    .map(formatCompanyRow)

  const agnCount = db
    .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'agniveer'")
    .get().count

  return {
    companies,
    agniveerCount: agnCount,
  }
}

export function buildWorkspaceForUser(user) {
  const allCompanies = db
    .prepare('SELECT * FROM companies ORDER BY created_at DESC')
    .all()
    .map(formatCompanyRow)

  if (user.role === 'agniveer') {
    const p = db.prepare('SELECT * FROM agniveer_profiles WHERE user_id = ?').get(user.id)
    const docs = db
      .prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id)
      .map((d) => ({
        id: d.id,
        checklistKey: d.checklist_key,
        title: d.title,
        type: d.type,
        category: d.category,
        issuer: d.issuer,
        maskedNumber: d.masked_number,
        status: d.status,
        rejectionReason: d.rejection_reason || '',
        issuedAt: d.issued_at,
        expiresAt: d.expires_at,
        fileName: d.file_name,
        hasFile: Boolean(d.storage_path),
        notes: d.notes,
      }))

    const habits = db
      .prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id)
      .map((h) => ({
        id: h.id,
        title: h.title,
        category: h.category,
        frequency: h.frequency,
        consistency: h.consistency,
        note: h.note,
        visible: Boolean(h.visible),
      }))

    const abilities = db
      .prepare('SELECT * FROM abilities WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id)
      .map((a) => ({
        id: a.id,
        title: a.title,
        category: a.category,
        level: a.level,
        note: a.note,
        linkedDocId: a.linked_doc_id,
        visible: Boolean(a.visible),
      }))

    const requests = db
      .prepare('SELECT * FROM consent_requests WHERE person_id = ? ORDER BY created_at DESC')
      .all(user.id)
      .map(formatRequestRow)

    const applications = db
      .prepare('SELECT * FROM applications WHERE person_id = ? ORDER BY applied_at DESC')
      .all(user.id)
      .map(formatAppRow)

    const activityLog = db
      .prepare('SELECT * FROM activity_log WHERE user_id = ? OR user_id IS NULL ORDER BY timestamp DESC LIMIT 50')
      .all(user.id)

    const consents = db
      .prepare('SELECT id, consent_type AS consentType, consent_label AS consentLabel, policy_version AS policyVersion, status, accepted_at AS acceptedAt, withdrawn_at AS withdrawnAt FROM consent_ledger WHERE user_id = ? ORDER BY accepted_at DESC')
      .all(user.id)

    const grievances = db
      .prepare('SELECT id, category, description, status, resolution_note AS resolutionNote, created_at AS createdAt, resolved_at AS resolvedAt FROM grievances WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id)

    return {
      user: { id: user.id, role: user.role, email: user.email, phone: user.phone },
      language: user.language,
      policyVersion: POLICY_VERSION,
      profile: p
        ? {
            id: p.user_id,
            fullName: p.full_name,
            wing: p.wing,
            tenure: p.tenure,
            trade: p.trade,
            serviceCode: p.service_code,
            batchYear: p.batch_year,
            exitStatus: p.exit_status,
            conduct: p.conduct,
            location: p.location,
            email: user.email || '',
            phone: user.phone || '',
            dateOfBirth: p.date_of_birth,
            hideDob: Boolean(p.hide_dob),
            heightWeight: p.height_weight,
            languages: p.languages,
            medicalCategory: p.medical_category,
            educationCredit: p.education_credit,
            openToWork: Boolean(p.open_to_work),
            availability: p.availability,
            bio: p.bio,
            identityLevel: p.identity_level,
            nomineeName: p.nominee_name || '',
            nomineeContact: p.nominee_contact || '',
            trainingCompleted: parseJson(p.training_json, []),
            jobPreferences: parseJson(p.job_preferences_json, {}),
          }
        : null,
      documents: docs,
      habits,
      abilities,
      companies: allCompanies,
      requests,
      applications,
      activityLog,
      consents,
      grievances,
    }
  }

  if (user.role === 'company') {
    const ownedCompany =
      allCompanies.find((c) => c.ownerUserId === user.id) || allCompanies[0] || null
    const companyId = ownedCompany?.id || ''

    const companyRequests = db
      .prepare('SELECT * FROM consent_requests WHERE company_id = ? ORDER BY created_at DESC')
      .all(companyId)
      .map(formatRequestRow)

    const approvedMap = new Map()
    for (const r of companyRequests) {
      if (r.status === 'Approved' && (!r.expiresAt || r.expiresAt >= new Date().toISOString().slice(0, 10))) {
        if (!approvedMap.has(r.personId)) approvedMap.set(r.personId, new Set())
        r.documentIds.forEach((id) => approvedMap.get(r.personId).add(id))
      }
    }

    const candidates = db
      .prepare(`
        SELECT p.*, u.email, u.phone
        FROM agniveer_profiles p
        JOIN users u ON u.id = p.user_id
        ORDER BY p.full_name ASC
      `)
      .all()
      .map((p) => {
        const unlockedSet = approvedMap.get(p.user_id) || new Set()
        const docs = db
          .prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC')
          .all(p.user_id)
          .map((d) => {
            const unlocked = unlockedSet.has(d.id)
            return {
              id: d.id,
              title: d.title,
              category: d.category,
              status: d.status,
              unlocked,
              issuer: unlocked ? d.issuer : null,
              maskedNumber: unlocked ? d.masked_number : null,
              hasFile: unlocked ? Boolean(d.storage_path) : false,
            }
          })

        const visibleHabits = db
          .prepare('SELECT * FROM habits WHERE user_id = ? AND visible = 1 ORDER BY created_at DESC')
          .all(p.user_id)
          .map((h) => ({
            id: h.id,
            title: h.title,
            category: h.category,
            frequency: h.frequency,
            consistency: h.consistency,
          }))

        const visibleAbilities = db
          .prepare('SELECT * FROM abilities WHERE user_id = ? AND visible = 1 ORDER BY created_at DESC')
          .all(p.user_id)
          .map((a) => ({
            id: a.id,
            title: a.title,
            category: a.category,
            level: a.level,
          }))

        const prefs = parseJson(p.job_preferences_json, {})

        return {
          id: p.user_id,
          fullName: p.full_name,
          wing: p.wing,
          tenure: p.tenure,
          trade: p.trade,
          serviceCode: p.service_code,
          batchYear: p.batch_year,
          location: p.location,
          medicalCategory: p.medical_category,
          educationCredit: p.education_credit,
          availability: p.availability,
          openToWork: Boolean(p.open_to_work),
          dateOfBirth: p.hide_dob && unlockedSet.size === 0 ? 'Hidden until approved' : p.date_of_birth,
          shifts: prefs.shifts || ['Day'],
          bio: p.bio,
          documents: docs,
          habits: visibleHabits,
          abilities: visibleAbilities,
        }
      })

    const shortlistedIds = db
      .prepare('SELECT person_id FROM shortlists WHERE company_id = ?')
      .all(companyId)
      .map((s) => s.person_id)

    const companyApps = db
      .prepare('SELECT * FROM applications WHERE company_id = ? ORDER BY applied_at DESC')
      .all(companyId)
      .map(formatAppRow)

    const consents = db
      .prepare('SELECT id, consent_type AS consentType, consent_label AS consentLabel, policy_version AS policyVersion, status, accepted_at AS acceptedAt, withdrawn_at AS withdrawnAt FROM consent_ledger WHERE user_id = ? ORDER BY accepted_at DESC')
      .all(user.id)

    const grievances = db
      .prepare('SELECT id, category, description, status, resolution_note AS resolutionNote, created_at AS createdAt, resolved_at AS resolvedAt FROM grievances WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id)

    return {
      user: { id: user.id, role: user.role, email: user.email, phone: user.phone },
      policyVersion: POLICY_VERSION,
      activeCompanyId: companyId,
      company: ownedCompany,
      companies: allCompanies,
      candidates,
      shortlists: { [companyId]: shortlistedIds },
      requests: companyRequests,
      applications: companyApps,
      consents,
      grievances,
    }
  }

  // Admin role
  return {
    user: { id: user.id, role: user.role, email: user.email, phone: user.phone },
    companies: allCompanies,
    ...buildAdminQueue(),
  }
}

export function buildAdminQueue() {
  const agniveerDocs = db
    .prepare(`
      SELECT d.*, p.full_name AS owner_name, p.wing, p.tenure
      FROM documents d
      JOIN agniveer_profiles p ON p.user_id = d.user_id
      ORDER BY CASE WHEN d.status IN ('In review', 'Pending') THEN 0 ELSE 1 END, d.created_at DESC
    `)
    .all()
    .map((d) => ({
      id: d.id,
      kind: 'agniveer_doc',
      ownerName: d.owner_name,
      meta: `${d.wing} · ${d.tenure}`,
      title: d.title,
      issuer: d.issuer,
      maskedNumber: d.masked_number,
      fileName: d.file_name,
      hasFile: Boolean(d.storage_path),
      status: d.status,
      rejectionReason: d.rejection_reason || '',
      createdAt: d.created_at,
    }))

  const companyDocs = db
    .prepare(`
      SELECT cd.*, c.name AS company_name, c.cin, c.gstin, c.psara_number
      FROM company_compliance_docs cd
      JOIN companies c ON c.id = cd.company_id
      ORDER BY CASE WHEN cd.status = 'Pending' THEN 0 ELSE 1 END, cd.uploaded_at DESC
    `)
    .all()
    .map((d) => ({
      id: d.id,
      kind: 'company_doc',
      companyId: d.company_id,
      companyName: d.company_name,
      cin: d.cin,
      gstin: d.gstin,
      psaraNumber: d.psara_number,
      docKey: d.doc_key,
      title: d.title,
      fileName: d.file_name || '',
      hasFile: Boolean(d.storage_path),
      status: d.status,
      rejectionReason: d.rejection_reason || '',
      uploadedAt: d.uploaded_at,
    }))

  const reports = db
    .prepare(`
      SELECT r.*, c.name AS company_name
      FROM job_reports r
      JOIN companies c ON c.id = r.company_id
      ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.created_at DESC
    `)
    .all()
    .map((r) => ({
      id: r.id,
      roleId: r.role_id,
      companyId: r.company_id,
      companyName: r.company_name,
      roleTitle: r.role_title,
      reason: r.reason,
      details: r.details,
      reportedBy: r.reported_by,
      createdAt: r.created_at,
      status: r.status,
    }))

  const grievances = db
    .prepare('SELECT id, user_id AS userId, name, contact, category, description, status, resolution_note AS resolutionNote, created_at AS createdAt, resolved_at AS resolvedAt FROM grievances ORDER BY CASE WHEN status = \'Open\' THEN 0 ELSE 1 END, created_at DESC')
    .all()

  return { agniveerDocs, companyDocs, reports, grievances }
}

export function canCompanyAccessDoc(companyId, personId, docId) {
  const reqs = db
    .prepare('SELECT * FROM consent_requests WHERE company_id = ? AND person_id = ? AND status = ?')
    .all(companyId, personId, 'Approved')
  for (const r of reqs) {
    if (!isRequestActive(r)) continue
    const ids = parseJson(r.document_ids_json, [])
    if (ids.includes(docId)) return true
  }
  return false
}
