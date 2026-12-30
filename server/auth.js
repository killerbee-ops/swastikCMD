import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function resolveSessionSecret() {
  if (process.env.SWASTIK_SESSION_SECRET && process.env.SWASTIK_SESSION_SECRET.length >= 16) {
    return process.env.SWASTIK_SESSION_SECRET
  }
  const serverAnchor =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL ||
    ''
  if (serverAnchor) {
    return crypto
      .createHmac('sha256', 'swastik-cmd-derived-session-key')
      .update(serverAnchor)
      .digest('hex')
  }
  const localSecretDir = process.env.VERCEL ? '/tmp/swastik-data' : path.join(__dirname, 'data')
  const localSecretFile = path.join(localSecretDir, '.session_secret')
  try {
    fs.mkdirSync(localSecretDir, { recursive: true })
    if (fs.existsSync(localSecretFile)) {
      const existing = fs.readFileSync(localSecretFile, 'utf8').trim()
      if (existing.length >= 32) return existing
    }
    const generated = crypto.randomBytes(32).toString('hex')
    fs.writeFileSync(localSecretFile, generated, { mode: 0o600 })
    return generated
  } catch {
    return crypto.randomBytes(32).toString('hex')
  }
}

const SESSION_SECRET = resolveSessionSecret()

export const SESSION_COOKIE = 'swastik_session'
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days
export const ALLOWED_DURATIONS = new Set(['7 days', '30 days', '90 days', '1 year', 'Until revoked'])

export function isValidDuration(duration) {
  return typeof duration === 'string' && ALLOWED_DURATIONS.has(duration)
}

export function hashOtpCode(code) {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`otp:${String(code).trim()}`)
    .digest('hex')
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false
  const [salt, keyHex] = storedHash.split(':')
  const keyBuf = Buffer.from(keyHex, 'hex')
  const derivedBuf = crypto.scryptSync(String(password), salt, 64)
  if (keyBuf.length !== derivedBuf.length) return false
  return crypto.timingSafeEqual(keyBuf, derivedBuf)
}

export function signSessionToken(payload) {
  const data = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS,
  }
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url')
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url')
  return `${encoded}.${sig}`
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null
  const [encoded, sig] = token.split('.')
  if (!encoded || !sig) return null
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url')
  const sigBuf = Buffer.from(sig)
  const expBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    if (!parsed || !parsed.userId || !parsed.sid || !parsed.exp || parsed.exp < Date.now()) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function parseCookies(req) {
  const header = req.headers?.cookie || ''
  const out = {}
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=')
    if (idx === -1) return
    const key = part.slice(0, idx).trim()
    const val = decodeURIComponent(part.slice(idx + 1).trim())
    if (key) out[key] = val
  })
  return out
}

export function setSessionCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ]
  if (isProd) parts.push('Secure')
  res.setHeader('Set-Cookie', parts.join('; '))
}

export function clearSessionCookie(res) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)
  const parts = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ]
  if (isProd) parts.push('Secure')
  res.setHeader('Set-Cookie', parts.join('; '))
}

export function maskIdentifier(value = '') {
  const cleaned = String(value).replace(/\s+/g, '').trim()
  if (!cleaned) return '••••'
  if (cleaned.length <= 4) return '••••'
  return `•••• ${cleaned.slice(-4)}`
}

export function computeExpiryDate(duration) {
  const d = new Date()
  if (duration === '7 days') {
    d.setDate(d.getDate() + 7)
    return d.toISOString().slice(0, 10)
  }
  if (duration === '30 days') {
    d.setDate(d.getDate() + 30)
    return d.toISOString().slice(0, 10)
  }
  if (duration === '90 days') {
    d.setDate(d.getDate() + 90)
    return d.toISOString().slice(0, 10)
  }
  if (duration === '1 year') {
    d.setFullYear(d.getFullYear() + 1)
    return d.toISOString().slice(0, 10)
  }
  return null
}

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`
}
