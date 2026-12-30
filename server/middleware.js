import multer from 'multer'
import { db } from './db.js'
import { parseCookies, SESSION_COOKIE, verifySessionToken } from './auth.js'
import { findActiveSession } from './sessions.js'

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 // 4 MB total including form data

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
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 8,
    fields: 30,
    fieldSize: 256 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || ALLOWED_MIMES.has(file.mimetype.toLowerCase())) {
      cb(null, true)
    } else {
      const err = new Error('Only PDF, PNG, JPG, and WEBP files are allowed')
      err.status = 400
      cb(err)
    }
  },
})

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 8,
    fields: 30,
    fieldSize: 256 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || ALLOWED_IMAGE_MIMES.has(file.mimetype.toLowerCase())) {
      cb(null, true)
    } else {
      const err = new Error('Only PNG, JPG, and WEBP image files are allowed (max 4 MB total)')
      err.status = 400
      cb(err)
    }
  },
})

const UPLOAD_LIMIT_ERROR =
  'Upload exceeds the 4 MB total size limit (including form data). Please upload smaller or fewer files.'

export function enforceUploadSizeLimit(req, res, next) {
  const lenHeader = req.headers?.['content-length']
  if (lenHeader !== undefined) {
    const contentLen = Number(lenHeader)
    if (Number.isFinite(contentLen) && contentLen > MAX_UPLOAD_BYTES) {
      return res.status(413).json({ error: UPLOAD_LIMIT_ERROR })
    }
  }
  return next()
}

export function enforceTotalMultipartSize(req, res, next) {
  const contentLen = Number(req.headers?.['content-length'])
  if (Number.isFinite(contentLen) && contentLen > MAX_UPLOAD_BYTES) {
    return res.status(413).json({ error: UPLOAD_LIMIT_ERROR })
  }

  let totalBytes = 0
  if (req.file) {
    totalBytes += Number(req.file.size || req.file.buffer?.length || 0) + 128
  }
  if (Array.isArray(req.files)) {
    for (const f of req.files) {
      totalBytes += Number(f.size || f.buffer?.length || 0) + 128
    }
  }
  if (req.body && typeof req.body === 'object') {
    for (const [k, v] of Object.entries(req.body)) {
      totalBytes += Buffer.byteLength(String(k), 'utf8') + Buffer.byteLength(String(v ?? ''), 'utf8') + 64
    }
  }
  if (totalBytes > MAX_UPLOAD_BYTES) {
    return res.status(413).json({ error: UPLOAD_LIMIT_ERROR })
  }
  return next()
}

const AADHAAR_REGEX = /(?<!\d)\d{4}[\s-]?\d{4}[\s-]?\d{4}(?!\d)/
const SKIP_AADHAAR_KEYS = new Set(['password', 'currentPassword', 'newPassword'])

export function hasAadhaarNumber(value) {
  if (typeof value !== 'string') return false
  return AADHAAR_REGEX.test(value)
}

function findAadhaarInValue(value, keyName = '') {
  if (SKIP_AADHAAR_KEYS.has(keyName)) return false
  if (typeof value === 'string') return hasAadhaarNumber(value)
  if (Array.isArray(value)) {
    return value.some((item) => findAadhaarInValue(item, keyName))
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).some(([k, v]) => findAadhaarInValue(v, k))
  }
  return false
}

export function rejectAadhaarInBody(req, res, next) {
  if (req.body && findAadhaarInValue(req.body)) {
    return res.status(400).json({
      error: 'Full 12-digit Aadhaar numbers are prohibited in every text field under the Aadhaar Act, 2016. Use Masked Aadhaar (last 4 digits only).',
    })
  }
  return next()
}

export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob: https://www.googletagmanager.com https://*.google-analytics.com https://*.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://www.googletagmanager.com https://googletagmanager.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://*.googletagmanager.com; connect-src 'self' https://www.googletagmanager.com https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  )
  next()
}

export function enforceSameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const origin = req.headers?.origin
  if (!origin) return next()
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host
  if (!host) return next()
  try {
    const parsed = new URL(origin)
    if (parsed.host === host) return next()
    // Allow local Vite proxy (5173 -> 3001)
    if (
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
      (host.startsWith('localhost:') || host.startsWith('127.0.0.1:'))
    ) {
      return next()
    }
  } catch {}
  return res.status(403).json({ error: 'Cross-origin request blocked' })
}

export function getClientIp(req) {
  return (
    req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown'
  )
}

export async function consumeRateLimit(bucketKey, maxAttempts, windowMs) {
  const now = Date.now()
  const row = await db.prepare('SELECT count, reset_at FROM rate_limits WHERE bucket_key = ?').get(bucketKey)
  if (!row || Number(row.reset_at) <= now) {
    await db
      .prepare(`
        INSERT INTO rate_limits (bucket_key, count, reset_at)
        VALUES (?, 1, ?)
        ON CONFLICT (bucket_key) DO UPDATE SET count = 1, reset_at = EXCLUDED.reset_at
      `)
      .run(bucketKey, now + windowMs)
    return { allowed: true, remaining: maxAttempts - 1 }
  }
  const nextCount = Number(row.count) + 1
  if (nextCount > maxAttempts) {
    return { allowed: false, retryAfterSec: Math.ceil((Number(row.reset_at) - now) / 1000) }
  }
  await db.prepare('UPDATE rate_limits SET count = ? WHERE bucket_key = ?').run(nextCount, bucketKey)
  return { allowed: true, remaining: maxAttempts - nextCount }
}

export async function resetRateLimit(bucketKey) {
  await db.prepare('DELETE FROM rate_limits WHERE bucket_key = ?').run(bucketKey)
}

export async function attachUser(req, _res, next) {
  const cookies = parseCookies(req)
  const token = cookies[SESSION_COOKIE]
  const payload = verifySessionToken(token)
  if (!payload) {
    req.user = null
    req.sessionId = null
    return next()
  }
  const activeSession = await findActiveSession(payload.sid, payload.userId)
  if (!activeSession) {
    req.user = null
    req.sessionId = null
    return next()
  }
  const user = await db
    .prepare('SELECT id, role, email, phone, language, created_at FROM users WHERE id = ?')
    .get(payload.userId)
  req.user = user || null
  req.sessionId = user ? activeSession.id : null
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
