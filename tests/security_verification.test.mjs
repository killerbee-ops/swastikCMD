import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import http from 'node:http'
import { execFileSync } from 'node:child_process'

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const TINY_PDF = Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n', 'utf8')

function randomStrongPassword(prefix = 'Test') {
  return `${prefix}!9${crypto.randomBytes(6).toString('hex')}Az`
}

function cleanSqliteEnv(dir, extraEnv = {}) {
  const env = { ...process.env }
  delete env.POSTGRES_URL
  delete env.POSTGRES_URL_NON_POOLING
  delete env.DATABASE_URL
  delete env.SUPABASE_DB_URL
  delete env.POSTGRES_PRISMA_URL
  delete env.SUPABASE_URL
  delete env.NEXT_PUBLIC_SUPABASE_URL
  delete env.SUPABASE_SERVICE_ROLE_KEY
  delete env.SUPABASE_SECRET_KEY
  delete env.VERCEL
  return {
    ...env,
    SWASTIK_DATA_DIR: dir,
    SWASTIK_UPLOADS_DIR: path.join(dir, 'uploads'),
    SWASTIK_NO_LISTEN: '1',
    ...extraEnv,
  }
}

describe('Fix 1: No demo seeds or hardcoded passwords & admin creation gated by 12+ char SWASTIK_ADMIN_PASSWORD', () => {
  it('leaves DB completely empty when SWASTIK_ADMIN_PASSWORD is unset or under 12 chars', () => {
    const tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), 'swastik-empty-none-'))
    const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'swastik-empty-short-'))
    try {
      const script = `
        import { db, ensureDbReady } from './server/db.js';
        await ensureDbReady();
        const counts = {
          users: (await db.prepare('SELECT COUNT(*) AS c FROM users').get()).c,
          companies: (await db.prepare('SELECT COUNT(*) AS c FROM companies').get()).c,
          jobs: (await db.prepare('SELECT COUNT(*) AS c FROM job_posts').get()).c,
          docs: (await db.prepare('SELECT COUNT(*) AS c FROM documents').get()).c,
        };
        console.log(JSON.stringify(counts));
      `
      const out1 = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
        env: cleanSqliteEnv(tmp1, { SWASTIK_ADMIN_PASSWORD: '' }),
        encoding: 'utf8',
      })
      assert.deepEqual(JSON.parse(out1.trim()), { users: 0, companies: 0, jobs: 0, docs: 0 })

      const out2 = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
        env: cleanSqliteEnv(tmp2, { SWASTIK_ADMIN_PASSWORD: 'short' }),
        encoding: 'utf8',
      })
      assert.deepEqual(JSON.parse(out2.trim()), { users: 0, companies: 0, jobs: 0, docs: 0 })
    } finally {
      fs.rmSync(tmp1, { recursive: true, force: true })
      fs.rmSync(tmp2, { recursive: true, force: true })
    }
  })

  it('creates only the admin account (and zero demo data) when 12+ char SWASTIK_ADMIN_PASSWORD is set', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'swastik-admin-only-'))
    try {
      const adminPw = randomStrongPassword('Adm')
      const script = `
        import { db, ensureDbReady } from './server/db.js';
        await ensureDbReady();
        const users = await db.prepare('SELECT id, role, email FROM users').all();
        const companies = (await db.prepare('SELECT COUNT(*) AS c FROM companies').get()).c;
        const jobs = (await db.prepare('SELECT COUNT(*) AS c FROM job_posts').get()).c;
        const docs = (await db.prepare('SELECT COUNT(*) AS c FROM documents').get()).c;
        console.log(JSON.stringify({ users, companies, jobs, docs }));
      `
      const out = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
        env: cleanSqliteEnv(tmp, { SWASTIK_ADMIN_PASSWORD: adminPw }),
        encoding: 'utf8',
      })
      const parsed = JSON.parse(out.trim())
      assert.equal(parsed.users.length, 1)
      assert.equal(parsed.users[0].role, 'admin')
      assert.equal(parsed.users[0].email, 'admin@swastikcmd.in')
      assert.equal(parsed.companies, 0)
      assert.equal(parsed.jobs, 0)
      assert.equal(parsed.docs, 0)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})

describe('Fixes 2–6: End-to-end API behavior against isolated SQLite DB', () => {
  let tmpDir
  let server
  let baseUrl
  const adminPassword = randomStrongPassword('RootAdm')
  const agnPassword = randomStrongPassword('Agn')
  const compAPassword = randomStrongPassword('CompA')
  const compBPassword = randomStrongPassword('CompB')

  let adminCookie
  let agnCookie
  let agnId
  let agnDocId
  let compACookie
  let compAId
  let compBCookie
  let compBId

  async function api(route, { method = 'GET', cookie = null, json = null, form = null } = {}) {
    const headers = {}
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
    return { status: res.status, ok: res.ok, cookie: setCookie, data, headers: res.headers }
  }

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swastik-e2e-'))
    const env = cleanSqliteEnv(tmpDir, { SWASTIK_ADMIN_PASSWORD: adminPassword })
    Object.assign(process.env, env)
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

    const { ensureDbReady } = await import('../server/db.js')
    const { default: app } = await import('../server/index.js')
    await ensureDbReady()

    server = http.createServer(app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address()
    baseUrl = `http://127.0.0.1:${addr.port}`

    // Sign in as admin
    const admRes = await api('/api/auth/login', {
      method: 'POST',
      json: { identifier: 'admin@swastikcmd.in', password: adminPassword, portal: 'admin' },
    })
    assert.equal(admRes.status, 200)
    adminCookie = admRes.cookie

    // Register Agniveer (attempting to pass verified fields on registration)
    const agnRes = await api('/api/auth/register/agniveer', {
      method: 'POST',
      json: {
        fullName: 'Karanveer Singh',
        phone: '9876543210',
        email: 'karanveer@example.in',
        password: agnPassword,
        location: 'Jaipur, Rajasthan',
        trade: 'Infantry (GD)',
        dateOfBirth: '15/08/2002',
        bio: 'Trained in perimeter guard, access logs, and convoy safety.',
        identityLevel: 'Verified',
        medicalCategory: 'SHAPE-1',
        exitStatus: 'Completed tenure',
        conduct: 'Exemplary',
        serviceCode: 'AGN-9999',
        agreed: true,
        opsecConfirmed: true,
      },
    })
    assert.equal(agnRes.status, 201)
    agnCookie = agnRes.cookie
    agnId = agnRes.data.profile.id

    // Register Company A (Logistics, non-PSARA -> required docs: reg_cert, gst_cert, pan_company)
    const compARes = await api('/api/auth/register/company', {
      method: 'POST',
      json: {
        name: 'Alpha Freight Logistics',
        email: 'hr@alphafreight.example.in',
        phone: '9811100001',
        password: compAPassword,
        industry: 'Logistics & Fleet',
        address: 'Jaipur, Rajasthan',
        cin: 'U60231RJ2022PTC080001',
        gstin: '08AABCA1234B1Z5',
        psaraNumber: '',
        about: 'Interstate logistics operator.',
        acceptedDpdp: true,
        acceptedFairHiring: true,
        acceptedFee: true,
        docsStatus: { reg_cert: 'Pending', gst_cert: 'Pending' }, // must be ignored!
      },
    })
    assert.equal(compARes.status, 201)
    compACookie = compARes.cookie
    compAId = compARes.data.company.id

    // Register Company B (to verify isolation of company private metadata)
    const compBRes = await api('/api/auth/register/company', {
      method: 'POST',
      json: {
        name: 'Bravo Security Force',
        email: 'ops@bravosecurity.example.in',
        phone: '9811100002',
        password: compBPassword,
        industry: 'Security Services',
        address: 'Gurugram, Haryana',
        cin: 'U74999HR2023PTC090002',
        gstin: '06AABCB5678C1Z2',
        psaraNumber: 'HR/PSARA/2024/0199',
        about: 'Licensed industrial guard agency.',
        acceptedDpdp: true,
        acceptedFairHiring: true,
        acceptedFee: true,
      },
    })
    assert.equal(compBRes.status, 201)
    compBCookie = compBRes.cookie
    compBId = compBRes.data.company.id
  })

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve))
    }
    try {
      const { db } = await import('../server/db.js')
      await db.close()
    } catch {}
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      } catch {}
    }
  })

  it('Fix 4: new Agniveer defaults to Self-declared, blank medical/exit/conduct/serviceCode, cannot self-set verified fields, and unexecuted migration exists', async () => {
    const me = await api('/api/auth/me', { cookie: agnCookie })
    assert.equal(me.status, 200)
    assert.equal(me.data.profile.identityLevel, 'Self-declared')
    assert.equal(me.data.profile.medicalCategory, '')
    assert.equal(me.data.profile.exitStatus, '')
    assert.equal(me.data.profile.conduct, '')
    assert.equal(me.data.profile.serviceCode, '')
    assert.equal(me.data.profile.openToWork, false)

    for (const [key, val] of [
      ['identityLevel', 'Verified'],
      ['medicalCategory', 'SHAPE-1'],
      ['exitStatus', 'Completed tenure'],
      ['conduct', 'Exemplary'],
      ['serviceCode', 'AGN-1234'],
    ]) {
      const attempt = await api('/api/agniveer/profile', {
        method: 'PUT',
        cookie: agnCookie,
        json: { [key]: val },
      })
      assert.equal(attempt.status, 403, `Expected 403 when user tries to set ${key}`)
    }

    const migrationSql = fs.readFileSync(
      path.resolve('supabase/migrations/20261230_reset_unverified_agniveer_fields.sql'),
      'utf8',
    )
    assert.match(migrationSql, /identity_level = 'Self-declared'/)
    assert.match(migrationSql, /medical_category = ''/)
  })

  it('Fix 2: company stays Pending review until all required docs have files and are Verified; refuses verifying without file; rejection or re-upload returns to Pending review', async () => {
    // 1. Metadata-only compliance upload (no file) is refused with 400
    const noFileUpload = await api('/api/company/compliance-docs', {
      method: 'POST',
      cookie: compACookie,
      form: (() => {
        const fd = new FormData()
        fd.append('docKey', 'reg_cert')
        return fd
      })(),
    })
    assert.equal(noFileUpload.status, 400)

    // 2. Also an Agniveer document without a binary file cannot be Verified by Admin
    const agnNoFileDoc = await api('/api/agniveer/documents', {
      method: 'POST',
      cookie: agnCookie,
      json: {
        title: 'Discharge certificate',
        checklistKey: 'discharge',
        issuer: 'Army Records',
        idNumber: '4192',
        opsecConfirmed: true,
        maskedConfirmed: true,
      },
    })
    assert.equal(agnNoFileDoc.status, 201)
    const filelessDocId = agnNoFileDoc.data.documents[0].id
    const verifyFileless = await api(`/api/admin/documents/${filelessDocId}/verify`, {
      method: 'POST',
      cookie: adminCookie,
      json: { decision: 'Verified' },
    })
    assert.equal(verifyFileless.status, 400)

    // Clean up fileless doc and upload a real PDF discharge cert + photo for later tests
    await api(`/api/agniveer/documents/${filelessDocId}`, { method: 'DELETE', cookie: agnCookie })

    const realDocFd = new FormData()
    realDocFd.append('title', 'Discharge certificate')
    realDocFd.append('checklistKey', 'discharge')
    realDocFd.append('type', 'Service Record')
    realDocFd.append('category', 'From Service')
    realDocFd.append('issuer', 'Army Records')
    realDocFd.append('idNumber', '4192')
    realDocFd.append('opsecConfirmed', 'true')
    realDocFd.append('maskedConfirmed', 'true')
    realDocFd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'discharge.pdf')
    const realDocRes = await api('/api/agniveer/documents', {
      method: 'POST',
      cookie: agnCookie,
      form: realDocFd,
    })
    assert.equal(realDocRes.status, 201)
    agnDocId = realDocRes.data.documents[0].id

    const photoFd = new FormData()
    photoFd.append('photo', new Blob([TINY_PNG], { type: 'image/png' }), 'karan.png')
    const photoUp = await api('/api/agniveer/photo', { method: 'POST', cookie: agnCookie, form: photoFd })
    assert.equal(photoUp.status, 200)

    // Admin verifies discharge cert -> Agniveer becomes Verified + Admin sets verified medicalCategory
    const verAgn = await api(`/api/admin/documents/${agnDocId}/verify`, {
      method: 'POST',
      cookie: adminCookie,
      json: { decision: 'Verified', medicalCategory: 'SHAPE-1', exitStatus: 'Completed tenure', conduct: 'Exemplary', serviceCode: 'AGN-4192' },
    })
    assert.equal(verAgn.status, 200)

    // 3. Upload & verify only 2 of 3 required docs for Company A -> still Pending review!
    const docIdsA = {}
    for (const key of ['reg_cert', 'gst_cert']) {
      const fd = new FormData()
      fd.append('docKey', key)
      fd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), `${key}.pdf`)
      const up = await api('/api/company/compliance-docs', { method: 'POST', cookie: compACookie, form: fd })
      assert.equal(up.status, 201)
      const doc = up.data.company.complianceDocs.find((d) => d.docKey === key)
      docIdsA[key] = doc.id
      const ver = await api(`/api/admin/company-docs/${doc.id}/verify`, {
        method: 'POST',
        cookie: adminCookie,
        json: { decision: 'Verified' },
      })
      assert.equal(ver.status, 200)
    }

    let meA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(meA.data.company.trustTier, 'Pending review')

    // 4. Upload & verify 3rd required doc (pan_company) -> leaves Pending review!
    const panFd = new FormData()
    panFd.append('docKey', 'pan_company')
    panFd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'pan.pdf')
    const panUp = await api('/api/company/compliance-docs', { method: 'POST', cookie: compACookie, form: panFd })
    docIdsA.pan_company = panUp.data.company.complianceDocs.find((d) => d.docKey === 'pan_company').id
    await api(`/api/admin/company-docs/${docIdsA.pan_company}/verify`, {
      method: 'POST',
      cookie: adminCookie,
      json: { decision: 'Verified' },
    })

    meA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(meA.data.company.trustTier, 'Registered Employer')

    // 5. Rejecting an optional doc (epf_reg) returns Company A to Pending review
    const epfFd = new FormData()
    epfFd.append('docKey', 'epf_reg')
    epfFd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'epf.pdf')
    const epfUp = await api('/api/company/compliance-docs', { method: 'POST', cookie: compACookie, form: epfFd })
    const epfId = epfUp.data.company.complianceDocs.find((d) => d.docKey === 'epf_reg').id
    await api(`/api/admin/company-docs/${epfId}/verify`, {
      method: 'POST',
      cookie: adminCookie,
      json: { decision: 'Rejected', reason: 'Mismatch on EPF code' },
    })
    meA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(meA.data.company.trustTier, 'Pending review')

    // 6. Re-upload epf_reg and verify it -> verified; then re-upload pan_company -> returns to Pending review!
    const epfFd2 = new FormData()
    epfFd2.append('docKey', 'epf_reg')
    epfFd2.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'epf2.pdf')
    await api('/api/company/compliance-docs', { method: 'POST', cookie: compACookie, form: epfFd2 })
    await api(`/api/admin/company-docs/${epfId}/verify`, {
      method: 'POST',
      cookie: adminCookie,
      json: { decision: 'Verified' },
    })
    meA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(meA.data.company.trustTier, 'Registered Employer')

    const panReup = new FormData()
    panReup.append('docKey', 'pan_company')
    panReup.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'pan2.pdf')
    await api('/api/company/compliance-docs', { method: 'POST', cookie: compACookie, form: panReup })
    meA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(meA.data.company.trustTier, 'Pending review')

    // Re-verify pan_company so Company A is verified for Tests 3, 5, 6
    await api(`/api/admin/company-docs/${docIdsA.pan_company}/verify`, {
      method: 'POST',
      cookie: adminCookie,
      json: { decision: 'Verified' },
    })
    meA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(meA.data.company.trustTier, 'Registered Employer')
  })

  it('Fix 3: changing company name, CIN, GSTIN or PSARA resets verification to Pending review', async () => {
    for (const patch of [
      { name: 'Alpha Freight Renamed' },
      { cin: 'U60231RJ2022PTC089999' },
      { gstin: '08AABCA9999B1Z5' },
      { psaraNumber: 'RJ/PSARA/2025/0044' },
    ]) {
      const upd = await api('/api/company/profile', {
        method: 'PUT',
        cookie: compACookie,
        json: patch,
      })
      assert.equal(upd.status, 200)
      assert.equal(upd.data.company.trustTier, 'Pending review')
      assert.ok(
        upd.data.company.complianceDocs.every((d) => d.status === 'Pending'),
        'All compliance docs must reset to Pending on identity/licence edit',
      )
    }

    // Re-clear PSARA number (non-security logistics) and re-verify required 3 docs for Test 5
    await api('/api/company/profile', {
      method: 'PUT',
      cookie: compACookie,
      json: { psaraNumber: '' },
    })
    const meA = await api('/api/auth/me', { cookie: compACookie })
    for (const doc of meA.data.company.complianceDocs) {
      if (['reg_cert', 'gst_cert', 'pan_company', 'epf_reg'].includes(doc.docKey)) {
        await api(`/api/admin/company-docs/${doc.id}/verify`, {
          method: 'POST',
          cookie: adminCookie,
          json: { decision: 'Verified' },
        })
      }
    }
    const verifiedA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(verifiedA.data.company.trustTier, 'Registered Employer')
  })

  it('Fix 6: /api/auth/catalog, Agniveer, and other-company responses hide GSTIN, CIN, email, ownerId, complianceDocs and rejectionReason', async () => {
    // Give Company B a rejected compliance doc with a rejection reason
    const bDocFd = new FormData()
    bDocFd.append('docKey', 'reg_cert')
    bDocFd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'b_reg.pdf')
    const bUp = await api('/api/company/compliance-docs', { method: 'POST', cookie: compBCookie, form: bDocFd })
    const bDocId = bUp.data.company.complianceDocs[0].id
    await api(`/api/admin/company-docs/${bDocId}/verify`, {
      method: 'POST',
      cookie: adminCookie,
      json: { decision: 'Rejected', reason: 'Confidential internal rejection note' },
    })

    const assertNoPrivateFields = (compObj, label) => {
      for (const forbidden of [
        'gstin',
        'cin',
        'contactEmail',
        'ownerUserId',
        'complianceDocs',
        'docsStatus',
        'rejectionReason',
      ]) {
        assert.equal(
          Object.prototype.hasOwnProperty.call(compObj, forbidden),
          false,
          `${label} must not expose ${forbidden}`,
        )
      }
      assert.equal(JSON.stringify(compObj).includes('Confidential internal rejection note'), false)
    }

    const catalog = await api('/api/auth/catalog')
    assert.equal(catalog.status, 200)
    assert.ok(catalog.data.companies.length >= 2)
    catalog.data.companies.forEach((c) => assertNoPrivateFields(c, 'catalog'))

    const unauthMe = await api('/api/auth/me')
    unauthMe.data.catalog.companies.forEach((c) => assertNoPrivateFields(c, 'unauthMe'))

    const agnMe = await api('/api/auth/me', { cookie: agnCookie })
    agnMe.data.companies.forEach((c) => assertNoPrivateFields(c, 'agnMe'))

    // Company A sees its own private compliance details, but NOT Company B's
    const compAMe = await api('/api/auth/me', { cookie: compACookie })
    assert.ok(compAMe.data.company.gstin)
    const companyBInAList = compAMe.data.companies.find((c) => c.id === compBId)
    assert.ok(companyBInAList)
    assertNoPrivateFields(companyBInAList, 'otherCompanyInEmployerWorkspace')
  })

  it('Fix 5: employers only see open_to_work + active consent candidates; hides medical/photo/DOB/bio/documents before approval', async () => {
    // Enable openToWork (off by default on registration)
    await api('/api/agniveer/profile', {
      method: 'PUT',
      cookie: agnCookie,
      json: { openToWork: true },
    })

    // 1. Before approval: verified Company A sees Karanveer, but sensitive fields & docs are redacted
    let meA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(meA.data.candidates.length, 1)
    let cand = meA.data.candidates[0]
    assert.equal(cand.id, agnId)
    assert.equal(cand.medicalCategory, null)
    assert.equal(cand.photoUrl, null)
    assert.equal(cand.dateOfBirth, null)
    assert.equal(cand.bio, null)
    assert.deepEqual(cand.documents, [])

    const prePhoto = await api(`/api/agniveer/photo/${agnId}`, { cookie: compACookie })
    assert.equal(prePhoto.status, 403)
    const preDocFile = await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compACookie })
    assert.equal(preDocFile.status, 403)

    // 2. Employer sends request by checklistKeys; Agniveer approves; fields & approved docs unlock
    const reqRes = await api('/api/requests', {
      method: 'POST',
      cookie: compACookie,
      json: {
        personId: agnId,
        checklistKeys: ['discharge'],
        purpose: 'Verify service record',
        duration: '30 days',
      },
    })
    assert.equal(reqRes.status, 201)
    const createdReq = reqRes.data.requests[0]
    assert.deepEqual(createdReq.documentIds, [], 'Pending request must not leak documentIds to employer')

    const appRes = await api(`/api/requests/${createdReq.id}/approve`, {
      method: 'POST',
      cookie: agnCookie,
      json: { selectedDocIds: [agnDocId], duration: '30 days' },
    })
    assert.equal(appRes.status, 200)

    meA = await api('/api/auth/me', { cookie: compACookie })
    cand = meA.data.candidates[0]
    assert.equal(cand.medicalCategory, 'SHAPE-1')
    assert.ok(cand.photoUrl && cand.photoUrl.includes(`/api/agniveer/photo/${agnId}`))
    assert.equal(cand.dateOfBirth, '15/08/2002')
    assert.match(cand.bio, /perimeter guard/)
    assert.equal(cand.documents.length, 1)
    assert.equal(cand.documents[0].id, agnDocId)

    const postPhoto = await api(`/api/agniveer/photo/${agnId}`, { cookie: compACookie })
    assert.equal(postPhoto.status, 200)
    const postDocFile = await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compACookie })
    assert.equal(postDocFile.status, 200)

    // 3. When open_to_work is false -> hidden from roster and photo/requests rejected
    await api('/api/agniveer/profile', {
      method: 'PUT',
      cookie: agnCookie,
      json: { openToWork: false },
    })
    meA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(meA.data.candidates.length, 0)
    const photoHidden = await api(`/api/agniveer/photo/${agnId}`, { cookie: compACookie })
    assert.equal(photoHidden.status, 403)

    // Restore openToWork = true, then withdraw DPDP consent -> hidden from roster & photo/doc blocked
    await api('/api/agniveer/profile', {
      method: 'PUT',
      cookie: agnCookie,
      json: { openToWork: true },
    })
    const agnMe = await api('/api/auth/me', { cookie: agnCookie })
    const dpdpConsentId = agnMe.data.consents[0].id
    await api(`/api/agniveer/consents/${dpdpConsentId}/withdraw`, {
      method: 'POST',
      cookie: agnCookie,
    })

    meA = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(meA.data.candidates.length, 0)
    const docAfterWithdraw = await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compACookie })
    assert.equal(docAfterWithdraw.status, 403)
  })
})
