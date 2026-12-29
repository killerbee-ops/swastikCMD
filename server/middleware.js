import path from 'node:path'
import multer from 'multer'
import { db, UPLOADS_DIR } from './db.js'
import { parseCookies, SESSION_COOKIE, verifySessionToken, generateId } from './auth.js'

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
])

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR)
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.bin'
    const safeExt = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.bin'
    cb(null, `${generateId('file')}${safeExt}`)
  },
})

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || ALLOWED_MIMES.has(file.mimetype.toLowerCase())) {
      cb(null, true)
    } else {
      cb(new Error('Only PDF, PNG, JPG, and WEBP files are allowed'))
    }
  },
})

export function attachUser(req, _res, next) {
  const cookies = parseCookies(req)
  const token = cookies[SESSION_COOKIE]
  const payload = verifySessionToken(token)
  if (!payload) {
    req.user = null
    return next()
  }
  const user = db
    .prepare('SELECT id, role, email, phone, language, created_at FROM users WHERE id = ?')
    .get(payload.userId)
  req.user = user || null
  next()
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' })
  }
  next()
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' })
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this portal' })
    }
    next()
  }
}
