import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import http from 'node:http'

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const TINY_PDF = Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n', 'utf8')

function randomStrongPassword(prefix = 'Aln') {
  return `${prefix}!9${crypto.randomBytes(6).toString('hex')}Az`
}

describe('Legal claims alignment, consent withdrawal/re-grant, job hiding, DOB/openToWork defaults & configurable retention', () => {
  let tmpDir
  let server
  let baseUrl
  let dbRef
  let runRetentionCleanupRef

  const adminPassword = randomStrongPassword('Adm')
  const agnPassword = randomStrongPassword('Agn')
  const compPassword = randomStrongPassword('Comp')

  let adminCookie
  let agnCookie
  let agnId
  let agnDocId
  let compCookie
  let compId
  let jobId

  async function api(route, { method = 'GET', cookie = null, json = null, form = null, headers: extra = {} } = {}) {
    const headers = { ...extra }
    if (cookie) headers.Cookie = cookie
    let body
    if (form) {
      body = form
    } else if (json !== null) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(json)
    }
    const res = await fetch(`${baseUrl}${route}`, { method, headers, body })
    const setCookie = res.headers.get('set-cookie')?.split(';')[0] || null
    const ct = res.headers.get('content-type') || ''
    const data = ct.includes('application/json') ? await res.json() : await res.arrayBuffer()
    return { status: res.status, ok: res.ok, cookie: setCookie, data }
  }

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swastik-align-'))
    delete process.env.POSTGRES_URL
    delete process.env.POSTGRES_URL_NON_POOLING
    delete process.env.DATABASE_URL
    delete process.env.SUPABASE_DB_URL
    delete process.env.POSTGRES_PRISMA_URL
    delete process.env.SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    delete process.env.SUPABASE_SECRET_KEY
    delete process.env.VERCEL

    process.env.SWASTIK_DATA_DIR = tmpDir
    process.env.SWASTIK_UPLOADS_DIR = path.join(tmpDir, 'uploads')
    process.env.SWASTIK_NO_LISTEN = '1'
    process.env.SWASTIK_ADMIN_PASSWORD = adminPassword

    const dbMod = await import('../server/db.js')
    dbRef = dbMod.db
    await dbMod.ensureDbReady()

    const retMod = await import('../server/retention.js')
    runRetentionCleanupRef = retMod.runRetentionCleanup

    const { default: app } = await import('../server/index.js')
    server = http.createServer(app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${server.address().port}`

    const adm = await api('/api/auth/login', {
      method: 'POST',
      json: { identifier: 'admin@swastikcmd.in', password: adminPassword, portal: 'admin' },
    })
    assert.equal(adm.status, 200)
    adminCookie = adm.cookie

    // Register Agniveer with selectedDocs passed & no openToWork flag
    const agn = await api('/api/auth/register/agniveer', {
      method: 'POST',
      json: {
        fullName: 'Rohan Chauhan',
        phone: '9876540001',
        email: 'rohan@example.in',
        password: agnPassword,
        location: 'Jaipur, Rajasthan',
        trade: 'Signals',
        dateOfBirth: '22/03/2001',
        bio: 'Signals operator trained in radio discipline.',
        selectedDocs: ['discharge', 'gov_id'],
        agreed: true,
        opsecConfirmed: true,
      },
    })
    assert.equal(agn.status, 201)
    agnCookie = agn.cookie
    agnId = agn.data.profile.id

    // Register Company without acceptedFee (fee checkbox & claim removed)
    const comp = await api('/api/auth/register/company', {
      method: 'POST',
      json: {
        name: 'Vanguard Logistics Ltd',
        email: 'hr@vanguard.in',
        phone: '9811140002',
        password: compPassword,
        industry: 'Logistics & Fleet',
        address: 'Jaipur, Rajasthan',
        cin: 'U60231RJ2022PTC004002',
        gstin: '08AABCV1234F1Z2',
        about: 'Fleet & depot operations.',
        acceptedDpdp: true,
        acceptedFairHiring: true,
      },
    })
    assert.equal(comp.status, 201)
    compCookie = comp.cookie
    compId = comp.data.company.id
  })

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve))
    if (dbRef) await dbRef.close()
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      } catch {}
    }
  })

  it('Item 15 & 16: sign-up defaults openToWork to false, creates no fileless doc rows, and company needs no fee checkbox', async () => {
    const agnMe = await api('/api/auth/me', { cookie: agnCookie })
    assert.equal(agnMe.data.profile.openToWork, false)
    assert.equal(agnMe.data.documents.length, 0)

    const compMe = await api('/api/auth/me', { cookie: compCookie })
    assert.equal(compMe.data.company.complianceDocs.length, 0)
    assert.equal(compMe.data.company.trustTier, 'Pending review')
  })

  it('Item 12: unverified companies cannot post jobs, and existing jobs hide immediately when returning to Pending review', async () => {
    // Pending review company cannot publish jobs
    const blockedPost = await api('/api/company/jobs', {
      method: 'POST',
      cookie: compCookie,
      json: { title: 'Blocked Guard Post', location: 'Jaipur', openings: 1 },
    })
    assert.equal(blockedPost.status, 403)

    // Verify all 3 required docs
    for (const key of ['reg_cert', 'gst_cert', 'pan_company']) {
      const fd = new FormData()
      fd.append('docKey', key)
      fd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), `${key}.pdf`)
      const up = await api('/api/company/compliance-docs', { method: 'POST', cookie: compCookie, form: fd })
      const docId = up.data.company.complianceDocs.find((d) => d.docKey === key).id
      await api(`/api/admin/company-docs/${docId}/verify`, {
        method: 'POST',
        cookie: adminCookie,
        json: { decision: 'Verified' },
      })
    }

    const postOk = await api('/api/company/jobs', {
      method: 'POST',
      cookie: compCookie,
      json: { title: 'Fleet Coordinator', location: 'Jaipur', openings: 2 },
    })
    assert.equal(postOk.status, 201)
    jobId = postOk.data.company.openRoles[0].id

    let catalog = await api('/api/auth/catalog')
    assert.equal(catalog.data.companies.find((c) => c.id === compId).openRoles.length, 1)

    // Trigger reset back to Pending review via identity edit -> jobs must hide immediately and applying blocked
    await api('/api/company/profile', {
      method: 'PUT',
      cookie: compCookie,
      json: { cin: 'U60231RJ2022PTC009999' },
    })
    catalog = await api('/api/auth/catalog')
    assert.deepEqual(catalog.data.companies.find((c) => c.id === compId).openRoles, [])

    const agnMe = await api('/api/auth/me', { cookie: agnCookie })
    assert.deepEqual(agnMe.data.companies.find((c) => c.id === compId).openRoles, [])

    const applyWhilePending = await api(`/api/jobs/${jobId}/apply`, { method: 'POST', cookie: agnCookie })
    assert.equal(applyWhilePending.status, 403)

    // Re-verify company docs for remaining tests
    const meC = await api('/api/auth/me', { cookie: compCookie })
    for (const d of meC.data.company.complianceDocs) {
      await api(`/api/admin/company-docs/${d.id}/verify`, {
        method: 'POST',
        cookie: adminCookie,
        json: { decision: 'Verified' },
      })
    }
  })

  it('Item 14 & 7: hides DOB and serviceCode even if hide_dob=0 in old rows until approval; Agniveer export excludes public companies', async () => {
    // Simulate legacy DB row with hide_dob=0 and pre-existing service_code, and turn openToWork on
    await api('/api/agniveer/profile', {
      method: 'PUT',
      cookie: agnCookie,
      json: { openToWork: true },
    })
    await dbRef
      .prepare("UPDATE agniveer_profiles SET hide_dob = 0, service_code = 'AGN-OLD1' WHERE user_id = ?")
      .run(agnId)

    // Upload a real Agniveer document & photo
    const docFd = new FormData()
    docFd.append('title', 'Discharge certificate')
    docFd.append('checklistKey', 'discharge')
    docFd.append('issuer', 'Army Records')
    docFd.append('idNumber', '1122')
    docFd.append('opsecConfirmed', 'true')
    docFd.append('maskedConfirmed', 'true')
    docFd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'discharge.pdf')
    const up = await api('/api/agniveer/documents', { method: 'POST', cookie: agnCookie, form: docFd })
    agnDocId = up.data.documents[0].id

    const phFd = new FormData()
    phFd.append('photo', new Blob([TINY_PNG], { type: 'image/png' }), 'rohan.png')
    await api('/api/agniveer/photo', { method: 'POST', cookie: agnCookie, form: phFd })

    const beforeApp = await api('/api/auth/me', { cookie: compCookie })
    assert.equal(beforeApp.data.candidates.length, 1)
    assert.equal(beforeApp.data.candidates[0].dateOfBirth, null)
    assert.equal(beforeApp.data.candidates[0].serviceCode, null)
    assert.equal(beforeApp.data.candidates[0].photoUrl, null)

    // Agniveer JSON export omits public companies catalog
    const exp = await api('/api/agniveer/export', { cookie: agnCookie })
    assert.equal(exp.status, 200)
    assert.equal(Object.prototype.hasOwnProperty.call(exp.data, 'companies'), false)
    assert.equal(exp.data.profile.id, agnId)
  })

  it('Item 5 & 9: withdrawal by either side cuts server roster/jobs/file access, supports re-grant, and expired grants cut access', async () => {
    // Send request and approve
    const reqRes = await api('/api/requests', {
      method: 'POST',
      cookie: compCookie,
      json: { personId: agnId, checklistKeys: ['discharge'], purpose: 'Check', duration: '7 days' },
    })
    assert.equal(reqRes.status, 201)
    const reqId = reqRes.data.requests[0].id
    await api(`/api/requests/${reqId}/approve`, {
      method: 'POST',
      cookie: agnCookie,
      json: { selectedDocIds: [agnDocId], duration: '7 days' },
    })

    // Confirmed access works
    assert.equal((await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compCookie })).status, 200)

    // Create a second Pending request to verify withdrawal cancels Pending requests too
    const reqPending = await api('/api/requests', {
      method: 'POST',
      cookie: compCookie,
      json: { personId: agnId, checklistKeys: ['discharge'], purpose: 'Second', duration: '7 days' },
    })
    const pendingId = reqPending.data.requests[0].id

    // Agniveer withdraws consent -> cuts file download, photo, roster, and cancels pending request
    const agnMe = await api('/api/auth/me', { cookie: agnCookie })
    const dpdpId = agnMe.data.consents.find((c) => c.consentType === 'dpdp_privacy_notice').id
    await api(`/api/agniveer/consents/${dpdpId}/withdraw`, { method: 'POST', cookie: agnCookie })

    assert.equal((await api('/api/auth/me', { cookie: compCookie })).data.candidates.length, 0)
    assert.equal((await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compCookie })).status, 403)
    assert.equal((await api(`/api/agniveer/photo/${agnId}`, { cookie: compCookie })).status, 403)
    const agnAfterWithdraw = await api('/api/auth/me', { cookie: agnCookie })
    assert.equal(agnAfterWithdraw.data.consentActive, false)
    assert.equal(agnAfterWithdraw.data.requests.find((r) => r.id === pendingId).status, 'Cancelled')

    // Agniveer re-grants consent -> discoverable again on roster (old share remains Revoked until re-approved)
    const regrantAgn = await api('/api/consents/regrant', {
      method: 'POST',
      cookie: agnCookie,
      json: { consentType: 'dpdp_privacy_notice' },
    })
    assert.equal(regrantAgn.status, 200)
    assert.equal(regrantAgn.data.consentActive, true)
    assert.equal((await api('/api/auth/me', { cookie: compCookie })).data.candidates.length, 1)
    assert.equal((await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compCookie })).status, 403)

    // Re-approve fresh access, then test COMPANY withdrawal!
    const r2 = await api('/api/requests', {
      method: 'POST',
      cookie: compCookie,
      json: { personId: agnId, checklistKeys: ['discharge'], purpose: 'Fresh', duration: '7 days' },
    })
    const r2Id = r2.data.requests[0].id
    await api(`/api/requests/${r2Id}/approve`, {
      method: 'POST',
      cookie: agnCookie,
      json: { selectedDocIds: [agnDocId], duration: '7 days' },
    })
    assert.equal((await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compCookie })).status, 200)

    const compMe = await api('/api/auth/me', { cookie: compCookie })
    const compConsentId = compMe.data.consents[0].id
    await api(`/api/agniveer/consents/${compConsentId}/withdraw`, { method: 'POST', cookie: compCookie })

    // Company withdrawal cuts roster, file download, photo, jobs, requests, catalog roles
    const compAfterW = await api('/api/auth/me', { cookie: compCookie })
    assert.equal(compAfterW.data.consentActive, false)
    assert.deepEqual(compAfterW.data.candidates, [])
    assert.equal((await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compCookie })).status, 403)
    assert.equal((await api(`/api/agniveer/photo/${agnId}`, { cookie: compCookie })).status, 403)
    assert.equal(
      (await api('/api/company/jobs', { method: 'POST', cookie: compCookie, json: { title: 'Blocked' } })).status,
      403,
    )
    assert.deepEqual((await api('/api/auth/catalog')).data.companies.find((c) => c.id === compId).openRoles, [])

    // Company re-grants consent -> restored
    const regrantComp = await api('/api/consents/regrant', {
      method: 'POST',
      cookie: compCookie,
      json: { consentType: compMe.data.consents[0].consentType },
    })
    assert.equal(regrantComp.data.consentActive, true)
    assert.equal((await api('/api/auth/catalog')).data.companies.find((c) => c.id === compId).openRoles.length, 1)

    // Test Item 5: elapsed Approved consent expires cleanly
    const r3 = await api('/api/requests', {
      method: 'POST',
      cookie: compCookie,
      json: { personId: agnId, checklistKeys: ['discharge'], purpose: 'Expiry test', duration: '7 days' },
    })
    const r3Id = r3.data.requests[0].id
    await api(`/api/requests/${r3Id}/approve`, {
      method: 'POST',
      cookie: agnCookie,
      json: { selectedDocIds: [agnDocId], duration: '7 days' },
    })
    await dbRef.prepare("UPDATE consent_requests SET expires_at = '2020-01-01' WHERE id = ?").run(r3Id)
    const afterExp = await api('/api/auth/me', { cookie: agnCookie })
    assert.equal(afterExp.data.requests.find((r) => r.id === r3Id).status, 'Expired')
    assert.equal((await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compCookie })).status, 403)
  })

  it('Item 3 & Configurable Retention: deleted accounts retain unreadable registration/consents/logs for 400 days and retention cleanup honors all windows', async () => {
    // Seed an inactive account (> 400 days since last_login_at) to prove it is NOT auto-deleted without a warning provider
    await dbRef
      .prepare(
        "INSERT INTO users (id, role, email, phone, password_hash, language, last_login_at, created_at) VALUES ('inactive_1', 'agniveer', 'old@example.in', '9800000001', 'h', 'English', '2024-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z')",
      )
      .run()

    // Delete Agniveer account via API -> live records vanish, no route sees retained rows, archive holds 400d data
    const delAgn = await api('/api/agniveer/account', { method: 'DELETE', cookie: agnCookie })
    assert.equal(delAgn.status, 200)

    assert.equal((await api('/api/auth/me', { cookie: agnCookie })).data.authenticated, false)
    assert.equal(
      (await dbRef.prepare('SELECT COUNT(*) AS c FROM agniveer_profiles WHERE user_id = ?').get(agnId)).c,
      0,
    )
    assert.equal(
      (await dbRef.prepare('SELECT COUNT(*) AS c FROM documents WHERE user_id = ?').get(agnId)).c,
      0,
    )
    assert.equal(
      (await dbRef.prepare('SELECT COUNT(*) AS c FROM activity_log WHERE user_id = ?').get(agnId)).c,
      0,
    )
    assert.equal(
      (
        await dbRef
          .prepare('SELECT COUNT(*) AS c FROM audit_log WHERE actor_user_id = ? OR target_user_id = ?')
          .get(agnId, agnId)
      ).c,
      0,
    )

    // Verify Admin API route returns ZERO entries referencing deleted user
    const admMe = await api('/api/auth/me', { cookie: adminCookie })
    assert.equal(JSON.stringify(admMe.data).includes(agnId), false)
    assert.equal(JSON.stringify(admMe.data).includes('Rohan Chauhan'), false)

    // Verify access-restricted retention archive tables actually captured registration, consents, and logs
    assert.equal(
      (await dbRef.prepare('SELECT COUNT(*) AS c FROM deleted_account_retentions WHERE original_user_id = ?').get(agnId)).c,
      1,
    )
    assert.ok(
      (await dbRef.prepare('SELECT COUNT(*) AS c FROM retained_consents WHERE original_user_id = ?').get(agnId)).c >= 2,
    )
    assert.ok(
      (await dbRef.prepare('SELECT COUNT(*) AS c FROM retained_logs WHERE original_user_id = ?').get(agnId)).c >= 1,
    )

    // Seed retention test records anchored at fixed timestamp T0
    const T0 = Date.parse('2026-06-01T00:00:00.000Z')
    const isoT0 = new Date(T0).toISOString()
    await dbRef
      .prepare(
        "INSERT INTO sessions (id, user_id, role, expires_at, revoked_at, created_at) VALUES ('ses_old', 'inactive_1', 'agniveer', ?, ?, ?)",
      )
      .run(T0 + 86400000, isoT0, isoT0)
    await dbRef
      .prepare(
        "INSERT INTO otp_codes (id, identifier, role, code, expires_at, attempts, used, created_at) VALUES ('otp_old', 'old@example.in', 'agniveer', 'h', ?, 0, 1, ?)",
      )
      .run(T0 + 60000, isoT0)
    await dbRef
      .prepare(
        "INSERT INTO grievances (id, user_id, name, contact, category, description, status, resolution_note, created_at, resolved_at) VALUES ('grv_old', NULL, 'User', '9800000001', 'DPDP', 'Issue', 'Resolved', 'Done', ?, ?)",
      )
      .run(isoT0, isoT0)
    await dbRef
      .prepare(
        "INSERT INTO audit_log (id, event_type, actor_user_id, actor_role, actor_label, target_user_id, details, created_at) VALUES ('aud_old', 'login', 'inactive_1', 'agniveer', 'old', 'inactive_1', 'Signed in', ?)",
      )
      .run(isoT0)
    await dbRef
      .prepare(
        "INSERT INTO activity_log (id, user_id, actor, action, type, timestamp) VALUES ('act_old', 'inactive_1', 'old', 'Action', 'profile', ?)",
      )
      .run(isoT0)

    const DAY = 24 * 60 * 60 * 1000

    // +2 days: used OTP (1 day) purged; revoked session (30 days) kept
    const resDay2 = await runRetentionCleanupRef({ now: T0 + 2 * DAY })
    assert.ok(resDay2.otpsDeleted >= 1)
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM otp_codes WHERE id = 'otp_old'").get()).c, 0)
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM sessions WHERE id = 'ses_old'").get()).c, 1)

    // +31 days: revoked session (30 days) purged; 400-day logs & resolved grievance kept
    const resDay31 = await runRetentionCleanupRef({ now: T0 + 31 * DAY })
    assert.ok(resDay31.sessionsDeleted >= 1)
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM sessions WHERE id = 'ses_old'").get()).c, 0)
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM audit_log WHERE id = 'aud_old'").get()).c, 1)

    // +401 days (from deletion/T0): logs, expired/cancelled requests, deleted account/consent/log archives purged; 3-yr grievance kept; inactive account NOT deleted
    const resDay401 = await runRetentionCleanupRef({ now: Date.now() + 401 * DAY })
    assert.equal(resDay401.inactiveAccountsDeleted, 0)
    assert.ok(await dbRef.prepare("SELECT id FROM users WHERE id = 'inactive_1'").get())
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM audit_log WHERE id = 'aud_old'").get()).c, 0)
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM activity_log WHERE id = 'act_old'").get()).c, 0)
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM consent_requests WHERE status IN ('Expired','Cancelled','Revoked','Declined')").get()).c, 0)
    assert.equal((await dbRef.prepare('SELECT COUNT(*) AS c FROM deleted_account_retentions WHERE original_user_id = ?').get(agnId)).c, 0)
    assert.equal((await dbRef.prepare('SELECT COUNT(*) AS c FROM retained_consents WHERE original_user_id = ?').get(agnId)).c, 0)
    assert.equal((await dbRef.prepare('SELECT COUNT(*) AS c FROM retained_logs WHERE original_user_id = ?').get(agnId)).c, 0)
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM grievances WHERE id = 'grv_old'").get()).c, 1)

    // +1096 days (3 years): resolved grievance purged
    const resYear3 = await runRetentionCleanupRef({ now: T0 + 1096 * DAY })
    assert.ok(resYear3.grievancesDeleted >= 1)
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM grievances WHERE id = 'grv_old'").get()).c, 0)

    // Configurability override test: 5-day custom log retention
    await dbRef
      .prepare(
        "INSERT INTO audit_log (id, event_type, actor_user_id, actor_role, actor_label, target_user_id, details, created_at) VALUES ('aud_cfg', 'login', 'inactive_1', 'agniveer', 'old', 'inactive_1', 'Cfg', ?)",
      )
      .run(isoT0)
    await runRetentionCleanupRef({ now: T0 + 6 * DAY, overrides: { logDays: 5 } })
    assert.equal((await dbRef.prepare("SELECT COUNT(*) AS c FROM audit_log WHERE id = 'aud_cfg'").get()).c, 0)
  })

  it('Item 1, 2, 16: LegalComplianceView and OnboardingView contain no placeholder officer, SLA, or hiring-fee claim', () => {
    const legalSrc = fs.readFileSync(path.resolve('src/components/LegalComplianceView.jsx'), 'utf8')
    const onbSrc = fs.readFileSync(path.resolve('src/components/OnboardingView.jsx'), 'utf8')

    assert.equal(legalSrc.includes('grievance@swastikcmd.in'), false)
    assert.equal(legalSrc.includes('Compliance Desk'), false)
    assert.equal(legalSrc.includes('Acknowledge in 24 hrs'), false)
    assert.equal(legalSrc.includes('Resolve within 15 days'), false)
    assert.equal(onbSrc.includes('acceptedFee'), false)
    assert.equal(onbSrc.includes('platform hiring fee'), false)
  })
})
