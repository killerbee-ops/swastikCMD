import { db } from './db.js'
import { generateId, maskIdentifier } from './auth.js'
import { deleteStoredFile } from './storage.js'

const DAY_MS = 24 * 60 * 60 * 1000

function positiveDays(raw, fallback) {
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export function getRetentionConfig(overrides = {}) {
  return {
    deletedAccountDays: positiveDays(
      overrides.deletedAccountDays ?? process.env.SWASTIK_RETENTION_DELETED_ACCOUNT_DAYS,
      400,
    ),
    inactiveAccountDays: positiveDays(
      overrides.inactiveAccountDays ?? process.env.SWASTIK_RETENTION_INACTIVE_ACCOUNT_DAYS,
      365,
    ),
    sessionDays: positiveDays(
      overrides.sessionDays ?? process.env.SWASTIK_RETENTION_SESSION_DAYS,
      30,
    ),
    otpDays: positiveDays(
      overrides.otpDays ?? process.env.SWASTIK_RETENTION_OTP_DAYS,
      1,
    ),
    consentRequestDays: positiveDays(
      overrides.consentRequestDays ?? process.env.SWASTIK_RETENTION_CONSENT_REQUEST_DAYS,
      400,
    ),
    logDays: positiveDays(
      overrides.logDays ?? process.env.SWASTIK_RETENTION_LOG_DAYS,
      400,
    ),
    grievanceDays: positiveDays(
      overrides.grievanceDays ?? process.env.SWASTIK_RETENTION_GRIEVANCE_DAYS,
      1095,
    ),
  }
}

// No outbound email/SMS warning provider exists yet; keep auto-deletion of
// inactive or unverified accounts strictly disabled until warnings can be sent.
export function canSendInactivityWarning() {
  return false
}

export async function expireElapsedConsentRequests(nowMs = Date.now()) {
  const today = new Date(nowMs).toISOString().slice(0, 10)
  const res = await db
    .prepare(
      "UPDATE consent_requests SET status = 'Expired' WHERE status = 'Approved' AND expires_at IS NOT NULL AND expires_at < ?",
    )
    .run(today)
  return Number(res?.changes || 0)
}

export async function archiveDeletedUserAndPurgeLive({
  userId,
  nowMs = Date.now(),
  overrides = {},
}) {
  const cfg = getRetentionConfig(overrides)
  const nowIso = new Date(nowMs).toISOString()
  const purgeAfterIso = new Date(nowMs + cfg.deletedAccountDays * DAY_MS).toISOString()

  const user = await db
    .prepare('SELECT id, role, email, phone, created_at FROM users WHERE id = ?')
    .get(userId)
  if (!user) return { ok: false }

  const agnProfile =
    user.role === 'agniveer'
      ? await db
          .prepare('SELECT full_name, photo_storage_path FROM agniveer_profiles WHERE user_id = ?')
          .get(userId)
      : null

  const company =
    user.role === 'company'
      ? await db.prepare('SELECT * FROM companies WHERE owner_user_id = ?').get(userId)
      : null

  // 1. Archive minimal registration metadata (never readable by any API route)
  await db
    .prepare(`
      INSERT INTO deleted_account_retentions (
        id, original_user_id, role, identifier_summary, created_at, deleted_at, purge_after
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      generateId('retacc'),
      user.id,
      user.role,
      maskIdentifier(user.phone || user.email || ''),
      user.created_at,
      nowIso,
      purgeAfterIso,
    )

  // 2. Archive consent records for 400 days (never readable by any API route)
  const consents = await db.prepare('SELECT * FROM consent_ledger WHERE user_id = ?').all(userId)
  for (const c of consents) {
    await db
      .prepare(`
        INSERT INTO retained_consents (
          id, original_user_id, role, consent_type, consent_label, policy_version,
          status, accepted_at, withdrawn_at, deleted_at, purge_after
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        c.id,
        userId,
        c.role,
        c.consent_type,
        c.consent_label,
        c.policy_version,
        c.status,
        c.accepted_at,
        c.withdrawn_at || null,
        nowIso,
        purgeAfterIso,
      )
  }

  // 3. Move activity_log and audit_log rows for this user into access-restricted archive
  //    and delete them from live tables so no route (including Admin) can read retained rows.
  const actRows = await db.prepare('SELECT * FROM activity_log WHERE user_id = ?').all(userId)
  for (const a of actRows) {
    await db
      .prepare(`
        INSERT INTO retained_logs (
          id, log_source, original_user_id, actor, actor_role, action, details,
          created_at, deleted_at, purge_after
        ) VALUES (?, 'activity_log', ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        a.id,
        userId,
        a.actor,
        user.role,
        a.action,
        a.type,
        a.timestamp,
        nowIso,
        purgeAfterIso,
      )
  }
  await db.prepare('DELETE FROM activity_log WHERE user_id = ?').run(userId)

  const audRows = await db
    .prepare('SELECT * FROM audit_log WHERE actor_user_id = ? OR target_user_id = ?')
    .all(userId, userId)
  for (const ev of audRows) {
    await db
      .prepare(`
        INSERT INTO retained_logs (
          id, log_source, original_user_id, actor, actor_role, action, details,
          created_at, deleted_at, purge_after
        ) VALUES (?, 'audit_log', ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        ev.id,
        userId,
        ev.actor_label || '',
        ev.actor_role || '',
        ev.event_type || '',
        ev.details || '',
        ev.created_at,
        nowIso,
        purgeAfterIso,
      )
  }
  await db
    .prepare('DELETE FROM audit_log WHERE actor_user_id = ? OR target_user_id = ?')
    .run(userId, userId)

  // 4. Anonymize any grievances/job reports tied to the deleted user
  await db
    .prepare("UPDATE grievances SET user_id = NULL, name = 'Deleted user', contact = 'Withheld' WHERE user_id = ?")
    .run(userId)
  if (agnProfile?.full_name) {
    await db
      .prepare("UPDATE job_reports SET reported_by = 'Deleted user' WHERE reported_by = ?")
      .run(agnProfile.full_name)
  }

  // 5. Delete stored files immediately
  if (agnProfile?.photo_storage_path) {
    await deleteStoredFile(agnProfile.photo_storage_path)
  }
  const agnDocs = await db.prepare('SELECT storage_path FROM documents WHERE user_id = ?').all(userId)
  for (const d of agnDocs) {
    if (d.storage_path) await deleteStoredFile(d.storage_path)
  }

  if (company) {
    if (company.logo_storage_path) {
      await deleteStoredFile(company.logo_storage_path)
    }
    const officeImgs = await db
      .prepare('SELECT storage_path FROM company_images WHERE company_id = ?')
      .all(company.id)
    for (const img of officeImgs) {
      if (img.storage_path) await deleteStoredFile(img.storage_path)
    }
    const compDocs = await db
      .prepare('SELECT storage_path FROM company_compliance_docs WHERE company_id = ?')
      .all(company.id)
    for (const d of compDocs) {
      if (d.storage_path) await deleteStoredFile(d.storage_path)
    }
    await db.prepare('DELETE FROM companies WHERE id = ?').run(company.id)
  }

  // 6. Delete user row (cascades profile, docs, habits, abilities, requests, apps, live consent_ledger, sessions)
  await db.prepare('DELETE FROM users WHERE id = ?').run(userId)

  return { ok: true, purgeAfter: purgeAfterIso }
}

export async function runRetentionCleanup({ now = Date.now(), overrides = {} } = {}) {
  const cfg = getRetentionConfig(overrides)
  const nowIso = new Date(now).toISOString()

  const expiredRequestsMarked = await expireElapsedConsentRequests(now)

  const sessionCutoffMs = now - cfg.sessionDays * DAY_MS
  const sessionCutoffIso = new Date(sessionCutoffMs).toISOString()
  const sessionsRes = await db
    .prepare(
      'DELETE FROM sessions WHERE (revoked_at IS NOT NULL AND revoked_at <= ?) OR expires_at <= ?',
    )
    .run(sessionCutoffIso, sessionCutoffMs)

  const otpCutoffMs = now - cfg.otpDays * DAY_MS
  const otpCutoffIso = new Date(otpCutoffMs).toISOString()
  const otpsRes = await db
    .prepare(
      'DELETE FROM otp_codes WHERE (used = 1 AND created_at <= ?) OR expires_at <= ?',
    )
    .run(otpCutoffIso, otpCutoffMs)

  const reqCutoffIso = new Date(now - cfg.consentRequestDays * DAY_MS).toISOString()
  const reqCutoffDate = reqCutoffIso.slice(0, 10)
  const consentReqRes = await db
    .prepare(`
      DELETE FROM consent_requests
      WHERE (status = 'Expired' AND expires_at IS NOT NULL AND expires_at <= ?)
         OR (status = 'Expired' AND expires_at IS NULL AND COALESCE(responded_at, created_at) <= ?)
         OR (status IN ('Declined', 'Revoked', 'Cancelled') AND COALESCE(responded_at, created_at) <= ?)
    `)
    .run(reqCutoffDate, reqCutoffIso, reqCutoffIso)

  const logCutoffIso = new Date(now - cfg.logDays * DAY_MS).toISOString()
  const auditLogsRes = await db
    .prepare('DELETE FROM audit_log WHERE created_at <= ?')
    .run(logCutoffIso)
  const activityLogsRes = await db
    .prepare('DELETE FROM activity_log WHERE timestamp <= ?')
    .run(logCutoffIso)

  const grievanceCutoffIso = new Date(now - cfg.grievanceDays * DAY_MS).toISOString()
  const grievancesRes = await db
    .prepare(
      "DELETE FROM grievances WHERE status = 'Resolved' AND COALESCE(resolved_at, created_at) <= ?",
    )
    .run(grievanceCutoffIso)

  const retAccRes = await db
    .prepare('DELETE FROM deleted_account_retentions WHERE purge_after <= ?')
    .run(nowIso)
  const retConsRes = await db
    .prepare('DELETE FROM retained_consents WHERE purge_after <= ?')
    .run(nowIso)
  const retLogsRes = await db
    .prepare('DELETE FROM retained_logs WHERE purge_after <= ?')
    .run(nowIso)

  // Inactive / unverified accounts: DO NOT auto-delete until warnings can actually be sent.
  let inactiveAccountsDeleted = 0
  let inactivitySkippedReason = 'Warning notification provider not configured; auto-deletion disabled'
  if (canSendInactivityWarning()) {
    inactivitySkippedReason = ''
  }

  return {
    config: cfg,
    expiredRequestsMarked,
    sessionsDeleted: Number(sessionsRes?.changes || 0),
    otpsDeleted: Number(otpsRes?.changes || 0),
    consentRequestsDeleted: Number(consentReqRes?.changes || 0),
    auditLogsDeleted: Number(auditLogsRes?.changes || 0),
    activityLogsDeleted: Number(activityLogsRes?.changes || 0),
    grievancesDeleted: Number(grievancesRes?.changes || 0),
    deletedAccountRetentionsPurged: Number(retAccRes?.changes || 0),
    retainedConsentsPurged: Number(retConsRes?.changes || 0),
    retainedLogsPurged: Number(retLogsRes?.changes || 0),
    inactiveAccountsDeleted,
    inactivitySkippedReason,
  }
}
