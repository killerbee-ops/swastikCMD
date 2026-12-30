import multer from 'multer'
import { db } from './db.js'
import { parseCookies, SESSION_COOKIE, verifySessionToken } from './auth.js'

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
])

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
])

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || ALLOWED_MIMES.has(file.mimetype.toLowerCase())) {
      cb(null, true)
    } else {
      cb(new Error('Only PDF, PNG, JPG, and WEBP files are allowed'))
    }
  },
})

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || ALLOWED_IMAGE_MIMES.has(file.mimetype.toLowerCase())) {
      cb(null, true)
    } else {
      cb(new Error('Only PNG, JPG, and WEBP image files are allowed (max 5 MB)'))
    }
  },
})

export async function attachUser(req, _res, next) {
  const cookies = parseCookies(req)
  const token = cookies[SESSION_COOKIE]
  const payload = verifySessionToken(token)
  if (!payload) {
    req.user = null
    return next()
  }
  const user = await db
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
