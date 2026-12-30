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

export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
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
