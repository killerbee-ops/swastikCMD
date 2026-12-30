import { db } from './db.js'
import { generateId, SESSION_TTL_MS, setSessionCookie, signSessionToken } from './auth.js'

export async function issueUserSession(res, user) {
  const sid = generateId('ses')
  const now = new Date().toISOString()
  const expiresAt = Date.now() + SESSION_TTL_MS
  await db
    .prepare(
      'INSERT INTO sessions (id, user_id, role, expires_at, revoked_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)',
    )
    .run(sid, user.id, user.role, expiresAt, now)

  const token = signSessionToken({ sid, userId: user.id, role: user.role })
  setSessionCookie(res, token)
  return sid
}

export async function findActiveSession(sid, userId) {
  if (!sid || !userId) return null
  return db
    .prepare(
      'SELECT * FROM sessions WHERE id = ? AND user_id = ? AND revoked_at IS NULL AND expires_at > ?',
    )
    .get(sid, userId, Date.now())
}

export async function revokeSessionById(sid) {
  if (!sid) return
  await db
    .prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
    .run(new Date().toISOString(), sid)
}

export async function revokeOtherUserSessions(userId, exceptSid = null) {
  if (!userId) return
  const now = new Date().toISOString()
  if (exceptSid) {
    await db
      .prepare(
        'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL',
      )
      .run(now, userId, exceptSid)
  } else {
    await db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .run(now, userId)
  }
}
