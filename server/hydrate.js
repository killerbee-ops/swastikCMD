import { db, POLICY_VERSION } from './db.js'
import { expireElapsedConsentRequests } from './retention.js'

export const REQUIRED_CONSENTS_BY_ROLE = {
  agniveer: ['dpdp_privacy_notice', 'opsec_and_masked_id'],
  company: ['employer_fiduciary_dpdp', 'psara_fair_hiring'],
}

export const CONSENT_LABELS_BY_TYPE = {
  dpdp_privacy_notice: 'DPDP Act 2023 Itemised Notice & Consent for Employment Verification',
  opsec_and_masked_id: 'Official Secrets Act (Unclassified Service Records Only) & Masked Aadhaar Declaration',
  employer_fiduciary_dpdp: 'DPDP Act 2023 Data Fiduciary & Purpose-Limitation Undertaking',
  psara_fair_hiring: 'PSARA 2005, Minimum Wages, EPF/ESIC & Zero-Recruitment-Fee Undertaking',
}

export async function hasActiveConsents(userId, role) {
  const required = REQUIRED_CONSENTS_BY_ROLE[role] || []
  if (!userId || required.length === 0) return false
  const rows = await db
    .prepare(
      'SELECT consent_type, status, accepted_at FROM consent_ledger WHERE user_id = ? ORDER BY accepted_at DESC, id DESC',
    )
    .all(userId)
  const latestByType = new Map()
  for (const r of rows) {
    if (!latestByType.has(r.consent_type)) {
      latestByType.set(r.consent_type, r.status)
    }
  }
  return required.every((t) => latestByType.get(t) === 'granted')
}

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

async function fetchCompanyExtras(companyId) {
  const [rawRoles, compDocs, compImages] = await Promise.all([
    db.prepare('SELECT * FROM job_posts WHERE company_id = ? ORDER BY created_at DESC').all(companyId),
    db.prepare('SELECT * FROM company_compliance_docs WHERE company_id = ? ORDER BY uploaded_at DESC').all(companyId),
    db.prepare('SELECT * FROM company_images WHERE company_id = ? ORDER BY created_at DESC').all(companyId),
  ])

  const roles = rawRoles.map((r) => ({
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

  const officeImages = compImages.map((img) => ({
    id: img.id,
    caption: img.caption || '',
    fileName: img.file_name || '',
    url: `/api/company/${companyId}/office-images/${img.id}`,
    createdAt: img.created_at,
  }))

  return { roles, compDocs, officeImages }
}

async function formatCompanyPublic(c) {
  const [{ roles, officeImages }, ownerConsentActive] = await Promise.all([
    fetchCompanyExtras(c.id),
    c.owner_user_id ? hasActiveConsents(c.owner_user_id, 'company') : Promise.resolve(false),
  ])
  const jobsVisible = c.trust_tier !== 'Pending review' && ownerConsentActive
  return {
    id: c.id,
    name: c.name,
    industry: c.industry,
    location: c.location,
    trustTier: c.trust_tier,
    accent: c.accent,
    initials: c.initials,
    logoUrl: c.logo_storage_path
      ? `/api/company/${c.id}/logo?v=${encodeURIComponent(c.logo_storage_path)}`
      : null,
    officeImages,
    description: c.description,
    employees: c.employees,
    lookingFor: parseJson(c.looking_for_json, []),
    openRoles: jobsVisible ? roles : [],
  }
}

async function formatCompanyPrivate(c) {
  const { roles, compDocs, officeImages } = await fetchCompanyExtras(c.id)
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
    logoUrl: c.logo_storage_path
      ? `/api/company/${c.id}/logo?v=${encodeURIComponent(c.logo_storage_path)}`
      : null,
    officeImages,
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

function formatRequestRow(r, { maskPreApprovalDocs = false } = {}) {
  const docIds = parseJson(r.document_ids_json, [])
  const isApproved = r.status === 'Approved'
  return {
    id: r.id,
    companyId: r.company_id,
    personId: r.person_id,
    direction: r.direction,
    documentIds: maskPreApprovalDocs && !isApproved ? [] : docIds,
    requestedCount: docIds.length,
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

export async function isCandidateVisibleToEmployers(userId) {
  const row = await db
    .prepare('SELECT user_id FROM agniveer_profiles WHERE user_id = ? AND open_to_work = 1')
    .get(userId)
  if (!row) return false
  return hasActiveConsents(userId, 'agniveer')
}

export async function hasActiveEmployerApproval(companyId, personId) {
  if (!(await isCandidateVisibleToEmployers(personId))) return false
  const comp = await db.prepare('SELECT owner_user_id FROM companies WHERE id = ?').get(companyId)
  if (!comp?.owner_user_id || !(await hasActiveConsents(comp.owner_user_id, 'company'))) {
    return false
  }
  const reqs = await db
    .prepare('SELECT * FROM consent_requests WHERE company_id = ? AND person_id = ? AND status = ?')
    .all(companyId, personId, 'Approved')
  return reqs.some((r) => isRequestActive(r) && parseJson(r.document_ids_json, []).length > 0)
}

export async function fetchAuditLogForUser(user) {
  if (!user) return []
  const rows =
    user.role === 'admin'
      ? await db.prepare('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 100').all()
      : await db
          .prepare(
            'SELECT * FROM audit_log WHERE actor_user_id = ? OR target_user_id = ? ORDER BY created_at DESC LIMIT 50',
          )
          .all(user.id, user.id)

  return rows.map((r) => ({
    id: r.id,
    eventType: r.event_type,
    actorUserId: r.actor_user_id,
    actorRole: r.actor_role,
    actorLabel: r.actor_label,
    targetUserId: r.target_user_id,
    resourceType: r.resource_type,
    resourceId: r.resource_id,
    details: r.details,
    ipAddress: r.ip_address,
    createdAt: r.created_at,
  }))
}

export async function buildPublicCatalog() {
  const companyRows = await db.prepare('SELECT * FROM companies ORDER BY created_at DESC').all()
  const companies = await Promise.all(companyRows.map(formatCompanyPublic))

  const agnRow = await db
    .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'agniveer'")
    .get()

  return {
    companies,
    agniveerCount: Number(agnRow?.count || 0),
    otpEnabled: Boolean(process.env.SWASTIK_SMS_KEY),
  }
}

export async function buildWorkspaceForUser(user) {
  await expireElapsedConsentRequests()
  const companyRows = await db.prepare('SELECT * FROM companies ORDER BY created_at DESC').all()

  if (user.role === 'agniveer') {
    const publicCompanies = await Promise.all(companyRows.map(formatCompanyPublic))
    const consentActive = await hasActiveConsents(user.id, 'agniveer')
    const [p, rawDocs, rawHabits, rawAbilities, rawRequests, rawApps, activityLog, consents, grievances, auditLog] =
      await Promise.all([
        db.prepare('SELECT * FROM agniveer_profiles WHERE user_id = ?').get(user.id),
        db.prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC').all(user.id),
        db.prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY created_at DESC').all(user.id),
        db.prepare('SELECT * FROM abilities WHERE user_id = ? ORDER BY created_at DESC').all(user.id),
        db.prepare('SELECT * FROM consent_requests WHERE person_id = ? ORDER BY created_at DESC').all(user.id),
        db.prepare('SELECT * FROM applications WHERE person_id = ? ORDER BY applied_at DESC').all(user.id),
        db.prepare('SELECT * FROM activity_log WHERE user_id = ? ORDER BY timestamp DESC LIMIT 50').all(user.id),
        db
          .prepare(
            'SELECT id, consent_type AS "consentType", consent_label AS "consentLabel", policy_version AS "policyVersion", status, accepted_at AS "acceptedAt", withdrawn_at AS "withdrawnAt" FROM consent_ledger WHERE user_id = ? ORDER BY accepted_at DESC',
          )
          .all(user.id),
        db
          .prepare(
            'SELECT id, category, description, status, resolution_note AS "resolutionNote", created_at AS "createdAt", resolved_at AS "resolvedAt" FROM grievances WHERE user_id = ? ORDER BY created_at DESC',
          )
          .all(user.id),
        fetchAuditLogForUser(user),
      ])

    const docs = rawDocs.map((d) => ({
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

    const habits = rawHabits.map((h) => ({
      id: h.id,
      title: h.title,
      category: h.category,
      frequency: h.frequency,
      consistency: h.consistency,
      note: h.note,
      visible: Boolean(h.visible),
    }))

    const abilities = rawAbilities.map((a) => ({
      id: a.id,
      title: a.title,
      category: a.category,
      level: a.level,
      note: a.note,
      linkedDocId: a.linked_doc_id,
      visible: Boolean(a.visible),
    }))

    return {
      user: { id: user.id, role: user.role, email: user.email, phone: user.phone },
      language: user.language,
      policyVersion: POLICY_VERSION,
      otpEnabled: Boolean(process.env.SWASTIK_SMS_KEY),
      consentActive,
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
            photoUrl: p.photo_storage_path
              ? `/api/agniveer/photo/${p.user_id}?v=${encodeURIComponent(p.photo_storage_path)}`
              : null,
            nomineeName: p.nominee_name || '',
            nomineeContact: p.nominee_contact || '',
            trainingCompleted: parseJson(p.training_json, []),
            jobPreferences: parseJson(p.job_preferences_json, {}),
          }
        : null,
      documents: docs,
      habits,
      abilities,
      companies: publicCompanies,
      requests: rawRequests.map((r) => formatRequestRow(r)),
      applications: rawApps.map(formatAppRow),
      activityLog,
      auditLog,
      consents,
      grievances,
    }
  }

  if (user.role === 'company') {
    const ownedRow = companyRows.find((c) => c.owner_user_id === user.id) || null
    const ownedCompany = ownedRow ? await formatCompanyPrivate(ownedRow) : null
    const scopedCompanies = await Promise.all(
      companyRows.map((c) =>
        ownedRow && c.id === ownedRow.id ? formatCompanyPrivate(c) : formatCompanyPublic(c),
      ),
    )
    const companyId = ownedCompany?.id || ''
    const isVerifiedCompany = Boolean(ownedCompany && ownedCompany.trustTier !== 'Pending review')
    const consentActive = await hasActiveConsents(user.id, 'company')

    const [rawReqs, rawProfiles, shortlistRows, rawApps, consents, grievances, auditLog] = await Promise.all([
      db.prepare('SELECT * FROM consent_requests WHERE company_id = ? ORDER BY created_at DESC').all(companyId),
      isVerifiedCompany && consentActive
        ? db
            .prepare(`
              SELECT p.*, u.email, u.phone
              FROM agniveer_profiles p
              JOIN users u ON u.id = p.user_id
              WHERE p.open_to_work = 1
              ORDER BY p.full_name ASC
            `)
            .all()
        : Promise.resolve([]),
      db.prepare('SELECT person_id FROM shortlists WHERE company_id = ?').all(companyId),
      db.prepare('SELECT * FROM applications WHERE company_id = ? ORDER BY applied_at DESC').all(companyId),
      db
        .prepare(
          'SELECT id, consent_type AS "consentType", consent_label AS "consentLabel", policy_version AS "policyVersion", status, accepted_at AS "acceptedAt", withdrawn_at AS "withdrawnAt" FROM consent_ledger WHERE user_id = ? ORDER BY accepted_at DESC',
        )
        .all(user.id),
      db
        .prepare(
          'SELECT id, category, description, status, resolution_note AS "resolutionNote", created_at AS "createdAt", resolved_at AS "resolvedAt" FROM grievances WHERE user_id = ? ORDER BY created_at DESC',
        )
        .all(user.id),
      fetchAuditLogForUser(user),
    ])

    const companyRequests = rawReqs.map((r) => formatRequestRow(r, { maskPreApprovalDocs: true }))
    const approvedMap = new Map()
    for (const r of companyRequests) {
      if (r.status === 'Approved' && (!r.expiresAt || r.expiresAt >= new Date().toISOString().slice(0, 10))) {
        if (!approvedMap.has(r.personId)) approvedMap.set(r.personId, new Set())
        r.documentIds.forEach((id) => approvedMap.get(r.personId).add(id))
      }
    }

    const visibleProfiles = []
    for (const p of rawProfiles) {
      if (await isCandidateVisibleToEmployers(p.user_id)) {
        visibleProfiles.push(p)
      }
    }

    const candidates = await Promise.all(
      visibleProfiles.map(async (p) => {
        const unlockedSet = approvedMap.get(p.user_id) || new Set()
        const approved = unlockedSet.size > 0
        const [rawDocs, rawHabits, rawAbilities] = await Promise.all([
          approved
            ? db.prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC').all(p.user_id)
            : Promise.resolve([]),
          db.prepare('SELECT * FROM habits WHERE user_id = ? AND visible = 1 ORDER BY created_at DESC').all(p.user_id),
          db.prepare('SELECT * FROM abilities WHERE user_id = ? AND visible = 1 ORDER BY created_at DESC').all(p.user_id),
        ])

        const docs = rawDocs
          .filter((d) => unlockedSet.has(d.id))
          .map((d) => ({
            id: d.id,
            title: d.title,
            category: d.category,
            status: d.status,
            unlocked: true,
            issuer: d.issuer,
            maskedNumber: d.masked_number,
            hasFile: Boolean(d.storage_path),
          }))

        const visibleHabits = rawHabits.map((h) => ({
          id: h.id,
          title: h.title,
          category: h.category,
          frequency: h.frequency,
          consistency: h.consistency,
        }))

        const visibleAbilities = rawAbilities.map((a) => ({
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
          serviceCode: approved ? p.service_code : null,
          batchYear: p.batch_year,
          location: p.location,
          medicalCategory: approved ? p.medical_category : null,
          educationCredit: p.education_credit,
          availability: p.availability,
          openToWork: Boolean(p.open_to_work),
          dateOfBirth: approved ? p.date_of_birth : null,
          shifts: prefs.shifts || ['Day'],
          bio: approved ? p.bio : null,
          photoUrl:
            approved && p.photo_storage_path
              ? `/api/agniveer/photo/${p.user_id}?v=${encodeURIComponent(p.photo_storage_path)}`
              : null,
          approved,
          identityLevel: p.identity_level,
          documents: docs,
          habits: visibleHabits,
          abilities: visibleAbilities,
        }
      }),
    )

    return {
      user: { id: user.id, role: user.role, email: user.email, phone: user.phone },
      policyVersion: POLICY_VERSION,
      otpEnabled: Boolean(process.env.SWASTIK_SMS_KEY),
      consentActive,
      activeCompanyId: companyId,
      company: ownedCompany,
      companies: scopedCompanies,
      candidates,
      shortlists: { [companyId]: shortlistedIdsFrom(shortlistRows) },
      requests: companyRequests,
      applications: rawApps.map(formatAppRow),
      consents,
      grievances,
      auditLog,
    }
  }

  const [adminCompanies, queue, auditLog] = await Promise.all([
    Promise.all(companyRows.map(formatCompanyPrivate)),
    buildAdminQueue(),
    fetchAuditLogForUser(user),
  ])
  return {
    user: { id: user.id, role: user.role, email: user.email, phone: user.phone },
    otpEnabled: Boolean(process.env.SWASTIK_SMS_KEY),
    companies: adminCompanies,
    auditLog,
    ...queue,
  }
}

export async function buildCompanyExport(user) {
  const companyRow = await db.prepare('SELECT * FROM companies WHERE owner_user_id = ?').get(user.id)
  const ownedCompany = companyRow ? await formatCompanyPrivate(companyRow) : null
  const companyId = ownedCompany?.id || ''

  const [rawReqs, rawApps, consents, grievances, auditLog] = await Promise.all([
    db.prepare('SELECT * FROM consent_requests WHERE company_id = ? ORDER BY created_at DESC').all(companyId),
    db.prepare('SELECT * FROM applications WHERE company_id = ? ORDER BY applied_at DESC').all(companyId),
    db
      .prepare(
        'SELECT id, consent_type AS "consentType", consent_label AS "consentLabel", policy_version AS "policyVersion", status, accepted_at AS "acceptedAt", withdrawn_at AS "withdrawnAt" FROM consent_ledger WHERE user_id = ? ORDER BY accepted_at DESC',
      )
      .all(user.id),
    db
      .prepare(
        'SELECT id, category, description, status, resolution_note AS "resolutionNote", created_at AS "createdAt", resolved_at AS "resolvedAt" FROM grievances WHERE user_id = ? ORDER BY created_at DESC',
      )
      .all(user.id),
    fetchAuditLogForUser(user),
  ])

  return {
    exportedAt: new Date().toISOString(),
    policyVersion: POLICY_VERSION,
    user: { id: user.id, role: user.role, email: user.email, phone: user.phone, createdAt: user.created_at },
    company: ownedCompany,
    requests: rawReqs.map((r) => formatRequestRow(r, { maskPreApprovalDocs: true })),
    applications: rawApps.map(formatAppRow),
    consents,
    grievances,
    auditLog,
  }
}

function shortlistedIdsFrom(rows) {
  return rows.map((s) => s.person_id)
}

export async function buildAdminQueue() {
  const [rawAgnDocs, rawCompDocs, rawReports, grievances] = await Promise.all([
    db
      .prepare(`
        SELECT d.*, p.full_name AS owner_name, p.wing, p.tenure
        FROM documents d
        JOIN agniveer_profiles p ON p.user_id = d.user_id
        ORDER BY CASE WHEN d.status IN ('In review', 'Pending') THEN 0 ELSE 1 END, d.created_at DESC
      `)
      .all(),
    db
      .prepare(`
        SELECT cd.*, c.name AS company_name, c.cin, c.gstin, c.psara_number
        FROM company_compliance_docs cd
        JOIN companies c ON c.id = cd.company_id
        ORDER BY CASE WHEN cd.status = 'Pending' THEN 0 ELSE 1 END, cd.uploaded_at DESC
      `)
      .all(),
    db
      .prepare(`
        SELECT r.*, c.name AS company_name
        FROM job_reports r
        JOIN companies c ON c.id = r.company_id
        ORDER BY CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END, r.created_at DESC
      `)
      .all(),
    db
      .prepare(
        "SELECT id, user_id AS \"userId\", name, contact, category, description, status, resolution_note AS \"resolutionNote\", created_at AS \"createdAt\", resolved_at AS \"resolvedAt\" FROM grievances ORDER BY CASE WHEN status = 'Open' THEN 0 ELSE 1 END, created_at DESC",
      )
      .all(),
  ])

  const agniveerDocs = rawAgnDocs.map((d) => ({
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

  const companyDocs = rawCompDocs.map((d) => ({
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

  const reports = rawReports.map((r) => ({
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

  return { agniveerDocs, companyDocs, reports, grievances }
}

export async function buildAgniveerExport(user) {
  const ws = await buildWorkspaceForUser(user)
  const { companies: _publicCatalog, otpEnabled: _otp, ...personalData } = ws
  return {
    exportedAt: new Date().toISOString(),
    ...personalData,
  }
}

export async function canCompanyAccessDoc(companyId, personId, docId) {
  if (!(await isCandidateVisibleToEmployers(personId))) return false
  const comp = await db.prepare('SELECT owner_user_id FROM companies WHERE id = ?').get(companyId)
  if (!comp?.owner_user_id || !(await hasActiveConsents(comp.owner_user_id, 'company'))) {
    return false
  }
  const reqs = await db
    .prepare('SELECT * FROM consent_requests WHERE company_id = ? AND person_id = ? AND status = ?')
    .all(companyId, personId, 'Approved')
  for (const r of reqs) {
    if (!isRequestActive(r)) continue
    const ids = parseJson(r.document_ids_json, [])
    if (ids.includes(docId)) return true
  }
  return false
}
