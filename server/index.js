import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { DB_MODE, ensureDbReady, isValidPemCert, resolveDbCaCert } from './db.js'
import { STORAGE_MODE } from './storage.js'
import { attachUser, enforceSameOrigin, rejectAadhaarInBody, securityHeaders } from './middleware.js'
import authRoutes from './routes/auth.js'
import agniveerRoutes from './routes/agniveer.js'
import companyRoutes from './routes/company.js'
import workflowRoutes from './routes/workflow.js'
import adminRoutes from './routes/admin.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const DIST_DIR = path.join(ROOT_DIR, 'dist')

const app = express()
const PORT = Number(process.env.PORT) || 3001

app.disable('x-powered-by')
app.use(securityHeaders)
app.use(express.json({ limit: '2mb' }))
app.use('/api', rejectAadhaarInBody)
app.use('/api', enforceSameOrigin)

app.get('/api/health', async (_req, res) => {
  const ca = resolveDbCaCert()
  try {
    await ensureDbReady()
    return res.json({
      ok: true,
      service: 'swastik-cmd-api',
      db: DB_MODE,
      storage: STORAGE_MODE,
      caConfigured: Boolean(ca),
      caValidPem: ca ? isValidPemCert(ca) : false,
    })
  } catch (err) {
    console.error('[Health DB Error]', err)
    return res.status(503).json({
      ok: false,
      service: 'swastik-cmd-api',
      db: DB_MODE,
      storage: STORAGE_MODE,
      caConfigured: Boolean(ca),
      caValidPem: ca ? isValidPemCert(ca) : false,
      errorCode: err?.code || 'ERR_DB_INIT',
    })
  }
})

app.use('/api', async (_req, _res, next) => {
  await ensureDbReady()
  next()
})

app.use('/api', attachUser)

app.use('/api/auth', authRoutes)
app.use('/api/agniveer', agniveerRoutes)
app.use('/api/company', companyRoutes)
app.use('/api', workflowRoutes)
app.use('/api/admin', adminRoutes)

// Error handler (sanitized server errors + clear 4 MB upload limit errors)
app.use((err, _req, res, _next) => {
  if (
    err?.code === 'LIMIT_FILE_SIZE' ||
    err?.code === 'LIMIT_FIELD_VALUE' ||
    err?.code === 'LIMIT_PART_COUNT'
  ) {
    return res.status(413).json({
      error: 'Upload exceeds the 4 MB total size limit (including form data). Please upload smaller or fewer files.',
    })
  }
  if (err?.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ error: 'Unexpected file upload field.' })
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload is too large.' })
  }
  if (err instanceof SyntaxError && err?.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON request body.' })
  }
  const status = Number(err?.status || err?.statusCode || 0)
  if (status >= 400 && status < 500) {
    return res.status(status).json({ error: err?.message || 'Request failed' })
  }
  console.error('[API Error]', err)
  return res.status(status >= 500 ? status : 500).json({
    error: 'An internal server error occurred. Please try again later.',
  })
})

if (!process.env.VERCEL && process.env.SWASTIK_NO_LISTEN !== '1') {
  if (process.env.NODE_ENV === 'production' && fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR))
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'))
    })
  }

  ensureDbReady()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`SWASTIK CMD API listening on http://localhost:${PORT} [${DB_MODE} / ${STORAGE_MODE}]`)
      })
    })
    .catch((err) => {
      console.error('Failed to initialize database:', err)
      process.exit(1)
    })
}

export default app
