import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { DB_MODE, ensureDbReady } from './db.js'
import { STORAGE_MODE } from './storage.js'
import { attachUser, enforceSameOrigin, securityHeaders } from './middleware.js'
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
app.use('/api', enforceSameOrigin)

app.use(async (_req, _res, next) => {
  await ensureDbReady()
  next()
})

app.use(attachUser)

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'swastik-cmd-api', db: DB_MODE, storage: STORAGE_MODE })
})

app.use('/api/auth', authRoutes)
app.use('/api/agniveer', agniveerRoutes)
app.use('/api/company', companyRoutes)
app.use('/api', workflowRoutes)
app.use('/api/admin', adminRoutes)

// Error handler (including multer upload errors)
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err?.message || err)
  res.status(err?.status || 400).json({ error: err?.message || 'Request failed' })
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
