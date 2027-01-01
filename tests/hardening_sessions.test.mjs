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

function randomStrongPassword(prefix = 'Sec') {
  return `${prefix}!9${crypto.randomBytes(6).toString('hex')}Az`
}

describe('Session revocation, durations, app stage rules, rate limits, Aadhaar, TLS CA, 4MB limit, error sanitization, OTP, password/export/delete & audit log', () => {
  let tmpDir
  let server
  let baseUrl
  let appRef
  let dbRef
  let buildPgPoolConfigRef

  const adminPassword = randomStrongPassword('Adm')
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
  let compBDocId

  async function api(
    route,
    { method = 'GET', cookie = null, json = null, form = null, headers: extraHeaders = {} } = {},
  ) {
    const headers = { ...extraHeaders }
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
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swastik-hardening-'))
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
    delete process.env.SWASTIK_SMS_KEY

    process.env.SWASTIK_DATA_DIR = tmpDir
    process.env.SWASTIK_UPLOADS_DIR = path.join(tmpDir, 'uploads')
    process.env.SWASTIK_NO_LISTEN = '1'
    process.env.SWASTIK_ADMIN_PASSWORD = adminPassword

    const dbMod = await import('../server/db.js')
    dbRef = dbMod.db
    buildPgPoolConfigRef = dbMod.buildPgPoolConfig
    await dbMod.ensureDbReady()

    const idxMod = await import('../server/index.js')
    appRef = idxMod.default

    server = http.createServer(appRef)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address()
    baseUrl = `http://127.0.0.1:${addr.port}`

    const adm = await api('/api/auth/login', {
      method: 'POST',
      json: { identifier: 'admin@swastikcmd.in', password: adminPassword, portal: 'admin' },
    })
    assert.equal(adm.status, 200)
    adminCookie = adm.cookie

    const agn = await api('/api/auth/register/agniveer', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.1' },
      json: {
        fullName: 'Vikram Rathore',
        phone: '9876500011',
        email: 'vikram@example.in',
        password: agnPassword,
        location: 'Chandigarh',
        trade: 'Infantry',
        dateOfBirth: '10/05/2001',
        bio: 'Four years infantry discipline and access control.',
        openToWork: true,
        agreed: true,
        opsecConfirmed: true,
      },
    })
    assert.equal(agn.status, 201)
    agnCookie = agn.cookie
    agnId = agn.data.profile.id

    // Attach Agniveer document
    const docFd = new FormData()
    docFd.append('title', 'Discharge certificate')
    docFd.append('checklistKey', 'discharge')
    docFd.append('type', 'Service Record')
    docFd.append('category', 'From Service')
    docFd.append('issuer', 'Army Records')
    docFd.append('idNumber', '8821')
    docFd.append('opsecConfirmed', 'true')
    docFd.append('maskedConfirmed', 'true')
    docFd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'discharge.pdf')
    const docUp = await api('/api/agniveer/documents', {
      method: 'POST',
      cookie: agnCookie,
      form: docFd,
    })
    assert.equal(docUp.status, 201)
    agnDocId = docUp.data.documents[0].id

    // Register Company A and verify required docs
    const compA = await api('/api/auth/register/company', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.2' },
      json: {
        name: 'Shakti Logistics Ltd',
        email: 'hr@shaktilogistics.in',
        phone: '9811100021',
        password: compAPassword,
        industry: 'Logistics & Fleet',
        address: 'Chandigarh',
        cin: 'U60231CH2022PTC000011',
        gstin: '04AABCS1234D1Z9',
        about: 'Fleet logistics employer.',
        acceptedDpdp: true,
        acceptedFairHiring: true,
        acceptedFee: true,
      },
    })
    assert.equal(compA.status, 201)
    compACookie = compA.cookie
    compAId = compA.data.company.id

    for (const key of ['reg_cert', 'gst_cert', 'pan_company']) {
      const fd = new FormData()
      fd.append('docKey', key)
      fd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), `${key}.pdf`)
      const up = await api('/api/company/compliance-docs', { method: 'POST', cookie: compACookie, form: fd })
      const docId = up.data.company.complianceDocs.find((d) => d.docKey === key).id
      await api(`/api/admin/company-docs/${docId}/verify`, {
        method: 'POST',
        cookie: adminCookie,
        json: { decision: 'Verified' },
      })
    }

    // Register Company B with a compliance doc
    const compB = await api('/api/auth/register/company', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.3' },
      json: {
        name: 'SecretGuard Pvt Ltd',
        email: 'ops@secretguard.in',
        phone: '9811100022',
        password: compBPassword,
        industry: 'Logistics & Fleet',
        address: 'Pune, Maharashtra',
        cin: 'U74999MH2022PTC000022',
        gstin: '27AABCS5678E1Z1',
        about: 'Warehouse operations.',
        acceptedDpdp: true,
        acceptedFairHiring: true,
        acceptedFee: true,
      },
    })
    assert.equal(compB.status, 201)
    compBCookie = compB.cookie
    compBId = compB.data.company.id

    const bFd = new FormData()
    bFd.append('docKey', 'reg_cert')
    bFd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'b_reg.pdf')
    const bUp = await api('/api/company/compliance-docs', { method: 'POST', cookie: compBCookie, form: bFd })
    compBDocId = bUp.data.company.complianceDocs[0].id
    await api(`/api/admin/company-docs/${compBDocId}/verify`, {
      method: 'POST',
      cookie: adminCookie,
      json: { decision: 'Verified' },
    })
  })

  after(async () => {
    delete process.env.SWASTIK_SMS_KEY
    delete process.env.SWASTIK_DB_CA_CERT
    if (server) {
      await new Promise((resolve) => server.close(resolve))
    }
    if (dbRef) {
      await dbRef.close()
    }
    if (tmpDir) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      } catch {}
    }
  })

  it('1. Server-side sessions are revoked on logout and old cookie cannot be replayed', async () => {
    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      json: { identifier: 'vikram@example.in', password: agnPassword, portal: 'agniveer' },
    })
    assert.equal(loginRes.status, 200)
    const replayCookie = loginRes.cookie
    assert.ok(replayCookie)

    const beforeLogout = await api('/api/auth/me', { cookie: replayCookie })
    assert.equal(beforeLogout.data.authenticated, true)

    const logoutRes = await api('/api/auth/logout', { method: 'POST', cookie: replayCookie })
    assert.equal(logoutRes.status, 200)

    const afterLogoutMe = await api('/api/auth/me', { cookie: replayCookie })
    assert.equal(afterLogoutMe.data.authenticated, false)

    const replayPut = await api('/api/agniveer/profile', {
      method: 'PUT',
      cookie: replayCookie,
      json: { location: 'Delhi' },
    })
    assert.equal(replayPut.status, 401)
  })

  it('2. Accepts only known sharing durations (7 days, 30 days, 90 days, 1 year, Until revoked)', async () => {
    const badReq = await api('/api/requests', {
      method: 'POST',
      cookie: compACookie,
      json: {
        personId: agnId,
        checklistKeys: ['discharge'],
        purpose: 'Hiring check',
        duration: '500 years',
      },
    })
    assert.equal(badReq.status, 400)

    const badShare = await api('/api/share', {
      method: 'POST',
      cookie: agnCookie,
      json: {
        companyId: compAId,
        documentIds: [agnDocId],
        duration: 'forever',
      },
    })
    assert.equal(badShare.status, 400)

    const goodReq = await api('/api/requests', {
      method: 'POST',
      cookie: compACookie,
      json: {
        personId: agnId,
        checklistKeys: ['discharge'],
        purpose: 'Hiring check',
        duration: '30 days',
      },
    })
    assert.equal(goodReq.status, 201)
    const reqId = goodReq.data.requests[0].id

    const badApprove = await api(`/api/requests/${reqId}/approve`, {
      method: 'POST',
      cookie: agnCookie,
      json: { selectedDocIds: [agnDocId], duration: '2 hours' },
    })
    assert.equal(badApprove.status, 400)

    const goodApprove = await api(`/api/requests/${reqId}/approve`, {
      method: 'POST',
      cookie: agnCookie,
      json: { selectedDocIds: [agnDocId], duration: 'Until revoked' },
    })
    assert.equal(goodApprove.status, 200)
  })

  it('3. Enforces role-specific application transitions and requires both sides to reach Joined', async () => {
    const jobRes = await api('/api/company/jobs', {
      method: 'POST',
      cookie: compACookie,
      json: { title: 'Fleet Supervisor', location: 'Chandigarh', openings: 2 },
    })
    assert.equal(jobRes.status, 201)
    const roleId = jobRes.data.company.openRoles[0].id

    const applyRes = await api(`/api/jobs/${roleId}/apply`, {
      method: 'POST',
      cookie: agnCookie,
    })
    assert.equal(applyRes.status, 201)
    const appId = applyRes.data.applications[0].id
    assert.equal(applyRes.data.applications[0].status, 'Applied')

    // Candidate cannot force Interview, Offer accepted, Joined, or confirm early
    for (const body of [
      { status: 'Interview' },
      { status: 'Offer accepted' },
      { status: 'Joined' },
      { status: 'Closed' },
      { confirmSide: 'candidate' },
    ]) {
      const r = await api(`/api/applications/${appId}/stage`, {
        method: 'PATCH',
        cookie: agnCookie,
        json: body,
      })
      assert.ok(r.status === 400 || r.status === 403)
    }

    // Company cannot skip Applied -> Offer accepted or force Joined directly
    const skipAttempt = await api(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      cookie: compACookie,
      json: { status: 'Offer accepted' },
    })
    assert.equal(skipAttempt.status, 400)

    const directJoined = await api(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      cookie: compACookie,
      json: { status: 'Joined' },
    })
    assert.equal(directJoined.status, 400)

    // Company moves Applied -> Interview -> Offer accepted (cannot go backwards to Applied)
    const toInterview = await api(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      cookie: compACookie,
      json: { status: 'Interview' },
    })
    assert.equal(toInterview.status, 200)
    assert.equal(toInterview.data.applications[0].status, 'Interview')

    const backward = await api(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      cookie: compACookie,
      json: { status: 'Applied' },
    })
    assert.equal(backward.status, 400)

    const toOffer = await api(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      cookie: compACookie,
      json: { status: 'Offer accepted' },
    })
    assert.equal(toOffer.status, 200)

    // Employer confirms join first -> stays Offer accepted
    const empConfirm = await api(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      cookie: compACookie,
      json: { status: 'Offer accepted', confirmSide: 'employer' },
    })
    assert.equal(empConfirm.status, 200)
    assert.equal(empConfirm.data.applications[0].status, 'Offer accepted')
    assert.equal(empConfirm.data.applications[0].employerConfirmedJoin, true)

    // Candidate confirms join second -> transitions to Joined
    const candConfirm = await api(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      cookie: agnCookie,
      json: { status: 'Offer accepted', confirmSide: 'candidate' },
    })
    assert.equal(candConfirm.status, 200)
    assert.equal(candConfirm.data.applications[0].status, 'Joined')

    // Terminal state Joined cannot be altered
    const afterJoin = await api(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      cookie: compACookie,
      json: { status: 'Closed' },
    })
    assert.equal(afterJoin.status, 400)
  })

  it('4. Rate limits registration and grievances with 429', async () => {
    const regIp = { 'X-Forwarded-For': '203.0.113.50' }
    for (let i = 0; i < 5; i++) {
      const r = await api('/api/auth/register/agniveer', {
        method: 'POST',
        headers: regIp,
        json: { fullName: 'bad', phone: '123', password: 'weak' },
      })
      assert.equal(r.status, 400)
    }
    const sixthReg = await api('/api/auth/register/agniveer', {
      method: 'POST',
      headers: regIp,
      json: { fullName: 'bad', phone: '123', password: 'weak' },
    })
    assert.equal(sixthReg.status, 429)

    const grvIp = { 'X-Forwarded-For': '203.0.113.51' }
    for (let i = 0; i < 5; i++) {
      const r = await api('/api/grievances', {
        method: 'POST',
        headers: grvIp,
        json: { name: 'Tester', contact: '9876500099', description: `Grievance #${i}` },
      })
      assert.equal(r.status, 201)
    }
    const sixthGrv = await api('/api/grievances', {
      method: 'POST',
      headers: grvIp,
      json: { name: 'Tester', contact: '9876500099', description: 'Grievance #6' },
    })
    assert.equal(sixthGrv.status, 429)
  })

  it('5. Blocks 12-digit Aadhaar numbers in every listed text field (JSON and multipart)', async () => {
    const aadhaar = '2345 6789 0123'
    const regAgn = await api('/api/auth/register/agniveer', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '203.0.113.53' },
      json: { fullName: 'Aadhaar Test 234567890123', phone: '9876500111', password: agnPassword },
    })
    assert.equal(regAgn.status, 400)

    const regComp = await api('/api/auth/register/company', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '203.0.113.54' },
      json: { name: 'Co', about: `Info ${aadhaar}`, phone: '9876500112', email: 'c@x.in', password: compAPassword },
    })
    assert.equal(regComp.status, 400)

    const profRes = await api('/api/agniveer/profile', {
      method: 'PUT',
      cookie: agnCookie,
      json: { bio: `My UID is ${aadhaar} here` },
    })
    assert.equal(profRes.status, 400)

    const habRes = await api('/api/agniveer/habits', {
      method: 'POST',
      cookie: agnCookie,
      json: { title: 'PT run 2345-6789-0123' },
    })
    assert.equal(habRes.status, 400)

    const abRes = await api('/api/agniveer/abilities', {
      method: 'POST',
      cookie: agnCookie,
      json: { title: 'Skill 234567890123' },
    })
    assert.equal(abRes.status, 400)

    const compProfRes = await api('/api/company/profile', {
      method: 'PUT',
      cookie: compACookie,
      json: { description: `Company info ${aadhaar}` },
    })
    assert.equal(compProfRes.status, 400)

    const reqRes = await api('/api/requests', {
      method: 'POST',
      cookie: compACookie,
      json: { personId: agnId, checklistKeys: ['discharge'], purpose: `Verify ${aadhaar}`, duration: '7 days' },
    })
    assert.equal(reqRes.status, 400)

    const shareRes = await api('/api/share', {
      method: 'POST',
      cookie: agnCookie,
      json: { companyId: compAId, documentIds: [agnDocId], purpose: `Share ${aadhaar}`, duration: '7 days' },
    })
    assert.equal(shareRes.status, 400)

    const jobRes = await api('/api/company/jobs', {
      method: 'POST',
      cookie: compACookie,
      json: { title: 'Guard 234567890123' },
    })
    assert.equal(jobRes.status, 400)

    const repRes = await api('/api/jobs/role_dummy/report', {
      method: 'POST',
      cookie: agnCookie,
      json: { reason: 'Fake', details: `Report ${aadhaar}` },
    })
    assert.equal(repRes.status, 400)

    const grvRes = await api('/api/grievances', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '203.0.113.52' },
      json: { name: 'Applicant', contact: '9876500011', description: 'Ref 234567890123' },
    })
    assert.equal(grvRes.status, 400)

    // Multipart form field check (idNumber & caption)
    const docFd = new FormData()
    docFd.append('title', 'ID Card')
    docFd.append('issuer', 'UIDAI')
    docFd.append('idNumber', aadhaar)
    docFd.append('opsecConfirmed', 'true')
    docFd.append('maskedConfirmed', 'true')
    docFd.append('file', new Blob([TINY_PDF], { type: 'application/pdf' }), 'id.pdf')
    const docRes = await api('/api/agniveer/documents', {
      method: 'POST',
      cookie: agnCookie,
      form: docFd,
    })
    assert.equal(docRes.status, 400)

    const imgFd = new FormData()
    imgFd.append('caption', 'HQ 2345-6789-0123')
    imgFd.append('images', new Blob([TINY_PNG], { type: 'image/png' }), 'office.png')
    const imgRes = await api('/api/company/office-images', {
      method: 'POST',
      cookie: compACookie,
      form: imgFd,
    })
    assert.equal(imgRes.status, 400)
  })

  it('6. Does not show other companies admin events in Agniveer activityLog', async () => {
    const agnMe = await api('/api/auth/me', { cookie: agnCookie })
    const serialized = JSON.stringify(agnMe.data.activityLog)
    assert.equal(serialized.includes('SecretGuard Pvt Ltd'), false)
    assert.equal(serialized.includes('Verification Desk'), false)
  })

  it('7. vercel.json defines security headers and API responses emit them', async () => {
    const vercelCfg = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8'))
    assert.ok(Array.isArray(vercelCfg.headers) && vercelCfg.headers.length > 0)
    const headerNames = new Set(vercelCfg.headers[0].headers.map((h) => h.key))
    for (const required of [
      'X-Content-Type-Options',
      'X-Frame-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'Strict-Transport-Security',
      'Content-Security-Policy',
    ]) {
      assert.equal(headerNames.has(required), true, `Missing ${required} in vercel.json`)
    }

    const health = await api('/api/health')
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(health.headers.get('x-frame-options'), 'DENY')
    assert.ok(health.headers.get('content-security-policy'))
  })

  it('8. Database TLS config verifies certificates using CA from environment variable (including single-line pasted PEM)', () => {
    const testCa = '-----BEGIN CERTIFICATE-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END CERTIFICATE-----'
    process.env.SWASTIK_DB_CA_CERT = testCa.replace(/\n/g, '\\n')
    const prodCfg = buildPgPoolConfigRef('postgres://user:pw@db.supabase.co:5432/postgres?sslmode=require')
    assert.equal(prodCfg.ssl.rejectUnauthorized, true)
    assert.ok(Array.isArray(prodCfg.ssl.ca) && prodCfg.ssl.ca.includes(testCa))

    // Single-line space-collapsed + quoted PEM (as pasted in Vercel UI) must normalize back to multi-line PEM
    process.env.SWASTIK_DB_CA_CERT = `"${testCa.replace(/\n/g, ' ')}"`
    const spacedCfg = buildPgPoolConfigRef('postgres://user:pw@aws-0-ap-south-1.pooler.supabase.com:6543/postgres')
    assert.equal(spacedCfg.ssl.rejectUnauthorized, true)
    assert.ok(Array.isArray(spacedCfg.ssl.ca) && spacedCfg.ssl.ca.includes(testCa))

    const localCfg = buildPgPoolConfigRef('postgres://user:pw@localhost:5432/postgres')
    assert.equal(localCfg.ssl, false)
    delete process.env.SWASTIK_DB_CA_CERT
  })

  it('9. Limits uploads to 4 MB including form data with a clear 413 message', async () => {
    // 3.98 MB file + 60 KB form notes > 4 MB
    const nearLimitBuf = Buffer.concat([TINY_PDF, Buffer.alloc(3.98 * 1024 * 1024, 0x20)])
    const bigNotes = 'x'.repeat(60 * 1024)
    const fd = new FormData()
    fd.append('title', 'Large Certificate')
    fd.append('issuer', 'Board')
    fd.append('opsecConfirmed', 'true')
    fd.append('maskedConfirmed', 'true')
    fd.append('notes', bigNotes)
    fd.append('file', new Blob([nearLimitBuf], { type: 'application/pdf' }), 'large.pdf')

    const res = await api('/api/agniveer/documents', {
      method: 'POST',
      cookie: agnCookie,
      form: fd,
    })
    assert.equal(res.status, 413)
    assert.match(res.data.error, /4 MB/)
  })

  it('10. Returns generic error messages for unexpected server errors without leaking internals', async () => {
    const { default: express } = await import('express')
    const errTestApp = express()
    errTestApp.get('/boom', (_req, _res, next) => {
      next(new Error('FATAL_PG_SECRET_STACK_DETAIL'))
    })
    // Reuse the real error middleware from appRef._router/router stack (last middleware)
    const stack = appRef.router?.stack || appRef._router?.stack || []
    const errorLayer = stack.find((layer) => layer.handle && layer.handle.length === 4)
    assert.ok(errorLayer, 'Expected Express error-handling middleware')
    errTestApp.use(errorLayer.handle)

    const tmpSrv = http.createServer(errTestApp)
    await new Promise((resolve) => tmpSrv.listen(0, '127.0.0.1', resolve))
    try {
      const port = tmpSrv.address().port
      const r = await fetch(`http://127.0.0.1:${port}/boom`)
      assert.equal(r.status, 500)
      const json = await r.json()
      assert.equal(json.error.includes('FATAL_PG_SECRET_STACK_DETAIL'), false)
      assert.match(json.error, /internal server error/i)
    } finally {
      await new Promise((resolve) => tmpSrv.close(resolve))
    }
  })

  it('11. Removes OTP codes from logs and responses and disables OTP unless provider exists', async () => {
    const catOff = await api('/api/auth/catalog')
    assert.equal(catOff.data.otpEnabled, false)
    const meOff = await api('/api/auth/me')
    assert.equal(meOff.data.otpEnabled, false)

    const disabledReq = await api('/api/auth/otp/request', {
      method: 'POST',
      json: { identifier: 'vikram@example.in', portal: 'agniveer' },
    })
    assert.equal(disabledReq.status, 503)

    // Enable provider temporarily and verify no OTP code in response or console.log
    process.env.SWASTIK_SMS_KEY = 'sms-provider-configured'
    const logged = []
    const origLog = console.log
    console.log = (...args) => logged.push(args.join(' '))
    try {
      const catOn = await api('/api/auth/catalog')
      assert.equal(catOn.data.otpEnabled, true)

      const enabledReq = await api('/api/auth/otp/request', {
        method: 'POST',
        json: { identifier: 'vikram@example.in', portal: 'agniveer' },
      })
      assert.equal(enabledReq.status, 200)
      assert.equal(enabledReq.data.sent, true)
      assert.equal(enabledReq.data.otpPreview, undefined)
      assert.equal(logged.some((line) => /\[OTP\]/.test(line) || /\b\d{6}\b/.test(line)), false)
    } finally {
      console.log = origLog
      delete process.env.SWASTIK_SMS_KEY
    }
  })

  it('12. Supports password change (revoking other sessions), login/doc-view audit log, and company export & deletion', async () => {
    // 1. Audit log records logins and document views (scoped per user)
    const viewDoc = await api(`/api/agniveer/documents/${agnDocId}/file`, { cookie: compACookie })
    assert.equal(viewDoc.status, 200)

    const viewCompDoc = await api(`/api/company/compliance-docs/${compBDocId}/file`, {
      cookie: compBCookie,
    })
    assert.equal(viewCompDoc.status, 200)

    const agnAudit = await api('/api/audit-log', { cookie: agnCookie })
    assert.equal(agnAudit.status, 200)
    assert.ok(agnAudit.data.auditLog.some((e) => e.eventType === 'login'))
    assert.ok(
      agnAudit.data.auditLog.some(
        (e) => e.eventType === 'document_view' && e.resourceId === agnDocId,
      ),
    )
    assert.equal(
      agnAudit.data.auditLog.some((e) => e.resourceId === compBDocId),
      false,
      'Agniveer must not see Company B audit log entries',
    )

    // 2. Password change revokes other active sessions
    const secondLogin = await api('/api/auth/login', {
      method: 'POST',
      json: { identifier: 'hr@shaktilogistics.in', password: compAPassword, portal: 'company' },
    })
    assert.equal(secondLogin.status, 200)
    const otherSessionCookie = secondLogin.cookie

    const wrongPw = await api('/api/auth/change-password', {
      method: 'POST',
      cookie: compACookie,
      json: { currentPassword: 'Wrong!Password1', newPassword: randomStrongPassword('NewA') },
    })
    assert.equal(wrongPw.status, 401)

    const nextCompAPassword = randomStrongPassword('NextA')
    const changeOk = await api('/api/auth/change-password', {
      method: 'POST',
      cookie: compACookie,
      json: { currentPassword: compAPassword, newPassword: nextCompAPassword },
    })
    assert.equal(changeOk.status, 200)

    // Other session must now be revoked, while current session stays active
    const otherCheck = await api('/api/auth/me', { cookie: otherSessionCookie })
    assert.equal(otherCheck.data.authenticated, false)
    const selfCheck = await api('/api/auth/me', { cookie: compACookie })
    assert.equal(selfCheck.data.authenticated, true)

    // 3. Company export & account deletion
    const expRes = await api('/api/company/export', { cookie: compBCookie })
    assert.equal(expRes.status, 200)
    assert.equal(expRes.data.company.id, compBId)
    assert.ok(Array.isArray(expRes.data.auditLog))

    const delRes = await api('/api/company/account', {
      method: 'DELETE',
      cookie: compBCookie,
    })
    assert.equal(delRes.status, 200)
    assert.equal(delRes.data.ok, true)

    const postDelMe = await api('/api/auth/me', { cookie: compBCookie })
    assert.equal(postDelMe.data.authenticated, false)

    const postDelLogin = await api('/api/auth/login', {
      method: 'POST',
      json: { identifier: 'ops@secretguard.in', password: compBPassword, portal: 'company' },
    })
    assert.equal(postDelLogin.status, 401)
  })
})
