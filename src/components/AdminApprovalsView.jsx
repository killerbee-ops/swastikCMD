import React, { useState } from 'react'
import { ArrowLeft, LogOut } from 'lucide-react'
import { StatusText, btnPrimary, btnSecondary, inputCls } from './UI'
import { formatRelativeTime } from '../utils/helpers'

export default function AdminApprovalsView({ state, actions, onBack, onLogout }) {
  const { agniveerDocs = [], companyDocs = [], reports = [], grievances = [], auditLog = [] } = state
  const [rejectTarget, setRejectTarget] = useState(null) // { kind: 'agniveer_doc' | 'company_doc', id, title }
  const [rejectReason, setRejectReason] = useState('')
  const [previewDoc, setPreviewDoc] = useState(null) // { title, url, isImage, fileName }
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' })
  const [pwOpen, setPwOpen] = useState(false)

  const isImageFile = (name = '') => /\.(png|jpe?g|webp|gif)$/i.test(name)

  const pendingAgnDocs = agniveerDocs.filter((d) => d.status === 'In review' || d.status === 'Pending').length
  const pendingCompDocs = companyDocs.filter((d) => d.status === 'Pending').length
  const pendingReports = reports.filter((r) => r.status === 'Pending').length
  const openGrievances = grievances.filter((g) => g.status !== 'Resolved').length

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f5f1] text-[#161816]">
      <header className="sticky top-0 z-30 border-b border-[#e2e0d8] bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onBack} className="flex items-center gap-2.5">
              <img
                src="/logo.png?v=3"
                alt="EX-SERVICEMEN RESETTLEMENT HUB"
                className="h-9 w-auto shrink-0 rounded-[4px] bg-white px-1 py-0.5 object-contain"
              />
              <span className="text-sm font-semibold tracking-[0.03em]">
                EX-SERVICEMEN RESETTLEMENT HUB
              </span>
            </button>
            <span className="rounded-[3px] border border-[#d6d3c9] bg-[#f6f5f1] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#2d3a2e]">
              Verification Desk
            </span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs text-stone-500 hover:text-[#161816]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Portals
            </button>
            <button
              type="button"
              onClick={() => setPwOpen((v) => !v)}
              className="text-xs text-stone-600 hover:text-[#161816]"
            >
              Change password
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-[#161816]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-10 px-5 py-8 sm:py-10">
        <div className="border-b border-[#e2e0d8] pb-4">
          <h1 className="font-mono text-2xl font-medium">Verification & Approvals</h1>
          <p className="mt-1 text-xs text-stone-500">
            Confirm or reject uploaded Ex-Serviceman credentials, employer compliance filings, and flagged job posts.
          </p>
        </div>

        {pwOpen && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              await actions.changePassword(pwForm)
              setPwForm({ currentPassword: '', newPassword: '' })
              setPwOpen(false)
            }}
            className="flex flex-wrap items-end gap-3 rounded-md border border-[#d6d3c9] bg-white p-4"
          >
            <div className="min-w-[180px] flex-1">
              <label className="mb-1 block text-xs font-medium text-stone-700">Current password</label>
              <input
                required
                type="password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div className="min-w-[180px] flex-1">
              <label className="mb-1 block text-xs font-medium text-stone-700">New strong password</label>
              <input
                required
                type="password"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                className={inputCls}
              />
            </div>
            <button type="submit" className={btnPrimary}>
              Update password
            </button>
          </form>
        )}

        {rejectTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (rejectTarget.kind === 'agniveer_doc') {
                await actions.verifyAgniveerDoc(rejectTarget.id, 'Rejected', rejectReason)
              } else {
                await actions.verifyCompanyDoc(rejectTarget.id, 'Rejected', rejectReason)
              }
              setRejectTarget(null)
              setRejectReason('')
            }}
            className="space-y-3 rounded-md border border-red-200 bg-white p-4"
          >
            <p className="text-xs font-semibold text-red-900">
              Rejection reason for: {rejectTarget.title}
            </p>
            <input
              autoFocus
              required
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Document scan unreadable or mismatched issuer details"
              className={inputCls}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null)
                  setRejectReason('')
                }}
                className={btnSecondary}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-red-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-800"
              >
                Confirm rejection
              </button>
            </div>
          </form>
        )}

        {previewDoc && (
          <div className="space-y-3 rounded-md border border-[#d6d3c9] bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#161816]">{previewDoc.title}</p>
                <p className="text-[11px] text-stone-500">{previewDoc.fileName}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noreferrer"
                  className={btnSecondary}
                >
                  Open in new tab
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className={btnSecondary}
                >
                  Close
                </button>
              </div>
            </div>
            {previewDoc.isImage ? (
              <div className="max-h-[480px] overflow-auto rounded border border-[#eceae2] bg-[#f6f5f1] p-2">
                <img
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  className="mx-auto max-h-[450px] rounded object-contain"
                />
              </div>
            ) : (
              <iframe
                src={previewDoc.url}
                title={previewDoc.title}
                className="h-[460px] w-full rounded border border-[#eceae2]"
              />
            )}
          </div>
        )}

        {/* 1. Agniveer Document Confirmation Queue */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Ex-Servicemen documents ({pendingAgnDocs} awaiting review · {agniveerDocs.length} total)
          </h2>
          <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
            {agniveerDocs.length === 0 ? (
              <p className="px-4 py-6 text-xs text-stone-500">No documents submitted.</p>
            ) : (
              agniveerDocs.map((doc) => {
                const pending = doc.status === 'In review' || doc.status === 'Pending'
                return (
                  <div
                    key={doc.id}
                    className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <p className="text-sm font-medium text-[#161816]">
                          {doc.ownerName} — {doc.title}
                        </p>
                        <StatusText status={doc.status} />
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {doc.meta} · Issuer: {doc.issuer} ·{' '}
                        <span className="font-mono">{doc.maskedNumber}</span>
                        {doc.hasFile ? (
                          <>
                            {' · '}
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: `${doc.ownerName} — ${doc.title}`,
                                  fileName: doc.fileName || 'uploaded_file',
                                  url: `/api/agniveer/documents/${doc.id}/file`,
                                  isImage: isImageFile(doc.fileName),
                                })
                              }
                              className="font-medium text-[#2d3a2e] underline underline-offset-4"
                            >
                              Preview photo / file ({doc.fileName || 'attachment'})
                            </button>
                          </>
                        ) : (
                          <span className="ml-2 font-medium text-red-700">
                            · No file uploaded (cannot verify)
                          </span>
                        )}
                      </p>
                      {doc.rejectionReason && (
                        <p className="mt-1 text-xs text-red-700">Reason: {doc.rejectionReason}</p>
                      )}
                    </div>
                    {pending && (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={!doc.hasFile}
                          onClick={() => actions.verifyAgniveerDoc(doc.id, 'Verified')}
                          className={btnPrimary}
                        >
                          Confirm & Verify
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRejectTarget({
                              kind: 'agniveer_doc',
                              id: doc.id,
                              title: `${doc.ownerName} — ${doc.title}`,
                            })
                          }
                          className={btnSecondary}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </section>

        {/* 2. Employer Compliance & PSARA Verification */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Employer compliance & PSARA ({pendingCompDocs} pending · {companyDocs.length} total)
          </h2>
          <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
            {companyDocs.length === 0 ? (
              <p className="px-4 py-6 text-xs text-stone-500">No compliance filings yet.</p>
            ) : (
              companyDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-sm font-medium text-[#161816]">
                        {doc.companyName} — {doc.title}
                      </p>
                      <StatusText status={doc.status} />
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-stone-500">
                      CIN: {doc.cin || '—'} · GSTIN: {doc.gstin || '—'} · PSARA: {doc.psaraNumber || '—'}
                      {doc.hasFile ? (
                        <>
                          {' · '}
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                title: `${doc.companyName} — ${doc.title}`,
                                fileName: doc.fileName || 'compliance_doc',
                                url: `/api/company/compliance-docs/${doc.id}/file`,
                                isImage: isImageFile(doc.fileName),
                              })
                            }
                            className="font-sans text-xs font-medium text-[#2d3a2e] underline underline-offset-4"
                          >
                            Preview photo / file ({doc.fileName || 'attachment'})
                          </button>
                        </>
                      ) : (
                        <span className="ml-2 font-sans text-xs font-medium text-red-700">
                          · No file uploaded (cannot verify)
                        </span>
                      )}
                    </p>
                    {doc.rejectionReason && (
                      <p className="mt-1 text-xs text-red-700">Reason: {doc.rejectionReason}</p>
                    )}
                  </div>
                  {doc.status === 'Pending' && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={!doc.hasFile}
                        onClick={() => actions.verifyCompanyDoc(doc.id, 'Verified')}
                        className={btnPrimary}
                      >
                        Confirm & Verify
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRejectTarget({
                            kind: 'company_doc',
                            id: doc.id,
                            title: `${doc.companyName} — ${doc.title}`,
                          })
                        }
                        className={btnSecondary}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* 3. Reported Job Posts */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Reported job posts ({pendingReports} pending)
          </h2>
          <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
            {reports.length === 0 ? (
              <p className="px-4 py-6 text-xs text-stone-500">No reported posts.</p>
            ) : (
              reports.map((rep) => (
                <div
                  key={rep.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-sm font-medium text-[#161816]">
                        {rep.roleTitle} · {rep.companyName}
                      </p>
                      <StatusText
                        status={
                          rep.status === 'Removed'
                            ? 'Approved'
                            : rep.status === 'Dismissed'
                              ? 'Closed'
                              : 'Pending'
                        }
                        label={rep.status}
                      />
                      <span className="text-xs text-stone-400">
                        {formatRelativeTime(rep.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-amber-800">{rep.reason}</p>
                    {rep.details && <p className="mt-0.5 text-xs text-stone-500">{rep.details}</p>}
                  </div>
                  {rep.status === 'Pending' && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => actions.resolveReport(rep.id, 'Removed')}
                        className={btnPrimary}
                      >
                        Remove post
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.resolveReport(rep.id, 'Dismissed')}
                        className={btnSecondary}
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* 4. DPDP & IT Rules Grievances */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            DPDP & IT Rules grievances ({openGrievances} open)
          </h2>
          <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
            {grievances.length === 0 ? (
              <p className="px-4 py-6 text-xs text-stone-500">No grievances logged.</p>
            ) : (
              grievances.map((grv) => (
                <div
                  key={grv.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="text-sm font-medium text-[#161816]">
                        {grv.name} · {grv.category}
                      </p>
                      <StatusText
                        status={grv.status === 'Resolved' ? 'Verified' : 'Pending'}
                        label={grv.status}
                      />
                      <span className="font-mono text-[11px] text-stone-400">
                        {grv.id} · {formatRelativeTime(grv.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">Contact: {grv.contact}</p>
                    <p className="mt-1 text-xs text-stone-700">{grv.description}</p>
                    {grv.resolutionNote && (
                      <p className="mt-1 text-xs text-emerald-800">
                        Resolution: {grv.resolutionNote}
                      </p>
                    )}
                  </div>
                  {grv.status !== 'Resolved' && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          actions.resolveGrievance(
                            grv.id,
                            'Resolved',
                            'Reviewed and resolved by Grievance Officer under DPDP Act 2023 / IT Rules 2021.',
                          )
                        }
                        className={btnPrimary}
                      >
                        Mark resolved
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* 5. Security Audit Log */}
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
            Security audit log — logins & document views ({auditLog.length})
          </h2>
          <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
            {auditLog.length === 0 ? (
              <p className="px-4 py-6 text-xs text-stone-500">No audit events recorded yet.</p>
            ) : (
              auditLog.slice(0, 25).map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col gap-1 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium text-[#161816]">{ev.details || ev.eventType}</p>
                    <p className="text-[11px] text-stone-500">
                      {ev.eventType} · Actor: {ev.actorLabel || ev.actorRole} · IP {ev.ipAddress || 'local'}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-stone-400">
                    {formatRelativeTime(ev.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
