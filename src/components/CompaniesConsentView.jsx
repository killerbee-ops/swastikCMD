import React, { useState } from 'react'
import { Modal, StatusText, btnPrimary, btnSecondary, inputCls } from './UI'
import { ACCESS_DURATIONS, STANDARD_DOC_CHECKLIST, formatDate, formatRelativeTime } from '../utils/helpers'

export default function CompaniesConsentView({ state, actions }) {
  const { companies, requests, documents, profile, activityLog } = state

  const [reviewReq, setReviewReq] = useState(null)
  const [selectedDocs, setSelectedDocs] = useState([])
  const [duration, setDuration] = useState('90 days')

  const [shareCompany, setShareCompany] = useState(null)
  const [shareDocs, setShareDocs] = useState([])
  const [shareDuration, setShareDuration] = useState('90 days')
  const [sharePurpose, setSharePurpose] = useState('')

  const todayIso = new Date().toISOString().slice(0, 10)
  const myRequests = requests.filter((r) => r.personId === profile.id)
  const pending = myRequests.filter((r) => r.status === 'Pending')
  const approved = myRequests.filter(
    (r) => r.status === 'Approved' && (!r.expiresAt || r.expiresAt >= todayIso),
  )

  const getCompany = (id) => companies.find((c) => c.id === id)
  const getDoc = (id) => documents.find((d) => d.id === id)
  const getDocLabel = (id) => {
    if (String(id).startsWith('checklist:')) {
      const key = id.slice('checklist:'.length)
      return STANDARD_DOC_CHECKLIST.find((d) => d.key === key)?.title || 'Requested document'
    }
    return getDoc(id)?.title || 'Document'
  }
  const connectedCompanyIds = new Set(approved.map((r) => r.companyId))

  const toggleDoc = (setter, docId) => {
    setter((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId],
    )
  }

  return (
    <div className="space-y-10">
      <div className="border-b border-[#e2e0d8] pb-5">
        <h1 className="text-xl font-semibold tracking-tight text-[#161816]">Companies</h1>
        <p className="mt-1 text-xs text-stone-500">
          Review verification requests from registered Indian employers, revoke shared documents anytime, or initiate a connection.
        </p>
      </div>

      {/* Pending Requests */}
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
          Pending requests ({pending.length})
        </h2>
        <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
          {pending.length === 0 ? (
            <p className="px-4 py-6 text-xs text-stone-500">No pending requests.</p>
          ) : (
            pending.map((req) => {
              const company = getCompany(req.companyId)
              if (!company) return null
              return (
                <div
                  key={req.id}
                  className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <h3 className="text-sm font-medium text-[#161816]">{company.name}</h3>
                      <span className="text-xs text-stone-400">
                        {company.industry} · {formatRelativeTime(req.createdAt)} ·{' '}
                        {req.requestedDuration}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-600">{req.purpose}</p>
                    <p className="mt-1.5 text-xs text-stone-500">
                      Requesting:{' '}
                      <span className="font-medium text-[#161816]">
                        {req.documentIds.map((id) => getDocLabel(id)).join(', ')}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => actions.declineRequest(req.id)}
                      className={btnSecondary}
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewReq(req)
                        const directDocs = req.documentIds.filter((id) => Boolean(getDoc(id)))
                        setSelectedDocs(
                          directDocs.length > 0 ? directDocs : documents.slice(0, 2).map((d) => d.id),
                        )
                        setDuration(req.requestedDuration || '90 days')
                      }}
                      className={btnPrimary}
                    >
                      Review
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </section>

      {/* Active Connections */}
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
          Connected employers ({approved.length})
        </h2>
        <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
          {approved.length === 0 ? (
            <p className="px-4 py-6 text-xs text-stone-500">No active connections yet.</p>
          ) : (
            approved.map((req) => {
              const company = getCompany(req.companyId)
              if (!company) return null
              return (
                <div key={req.id} className="px-4 py-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-sm font-medium text-[#161816]">{company.name}</h3>
                        <StatusText
                          status="Approved"
                          label={
                            req.expiresAt ? `Until ${formatDate(req.expiresAt)}` : 'Until revoked'
                          }
                        />
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">{req.purpose}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => actions.revokeCompanyAccess(req.id)}
                      className="self-start text-xs font-medium text-red-700 hover:underline underline-offset-4 sm:self-auto"
                    >
                      Revoke all
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-[#f0eee7] pt-2.5 text-xs">
                    {req.documentIds.map((docId) => {
                      const doc = getDoc(docId)
                      if (!doc) return null
                      return (
                        <span key={docId} className="inline-flex items-center gap-2 text-stone-700">
                          {doc.title}
                          <button
                            type="button"
                            onClick={() => actions.revokeCompanyAccess(req.id, docId)}
                            className="text-[11px] text-stone-400 hover:text-red-700"
                          >
                            Remove
                          </button>
                        </span>
                      )
                    })}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </section>

      {/* Registered Employers */}
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
          Registered employers hiring Ex-Servicemen
        </h2>
        <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
          {companies.map((company) => {
            const isConnected = connectedCompanyIds.has(company.id)
            return (
              <div
                key={company.id}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {company.logoUrl ? (
                      <img
                        src={company.logoUrl}
                        alt={company.name}
                        className="h-7 w-7 shrink-0 rounded-[3px] border border-[#e2e0d8] object-cover"
                      />
                    ) : null}
                    <h3 className="text-sm font-medium text-[#161816]">{company.name}</h3>
                    <span className="text-xs text-stone-500">
                      {company.industry} · {company.location}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">{company.description}</p>
                  <p className="mt-1 text-[11px] text-stone-400">
                    Seeking: {company.lookingFor.join(' · ')}
                  </p>
                  {(company.openRoles || []).length > 0 && (
                    <p className="mt-1 text-[11px] text-[#2d3a2e]">
                      Open roles:{' '}
                      {company.openRoles
                        .map((r) => `${r.title} (${r.location}, ${r.tenurePref})`)
                        .join(' · ')}
                    </p>
                  )}
                  {(company.officeImages || []).length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {company.officeImages.map((img) => (
                        <a
                          key={img.id}
                          href={img.url}
                          target="_blank"
                          rel="noreferrer"
                          className="group overflow-hidden rounded border border-[#e2e0d8] bg-[#faf9f6]"
                          title={img.caption || 'Office photo'}
                        >
                          <img
                            src={img.url}
                            alt={img.caption || company.name}
                            className="h-14 w-20 object-cover transition group-hover:opacity-85"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShareCompany(company)
                    setShareDocs(
                      documents
                        .filter((d) => d.status === 'Verified')
                        .slice(0, 2)
                        .map((d) => d.id),
                    )
                    setShareDuration('90 days')
                    setSharePurpose('')
                  }}
                  className={`shrink-0 ${isConnected ? btnSecondary : btnPrimary}`}
                >
                  {isConnected ? 'Share more' : 'Connect'}
                </button>
              </div>
            )
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
          Activity log
        </h2>
        <ul className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
          {activityLog.slice(0, 6).map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-0.5 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-stone-700">
                <span className="font-medium text-[#161816]">{item.actor}</span> — {item.action}
              </p>
              <span className="shrink-0 text-stone-400">{formatRelativeTime(item.timestamp)}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Approve Modal */}
      <Modal
        open={Boolean(reviewReq)}
        onClose={() => setReviewReq(null)}
        title={reviewReq ? `Approve request · ${getCompany(reviewReq.companyId)?.name}` : ''}
        subtitle={reviewReq?.purpose}
      >
        {reviewReq && (
          <div className="space-y-4">
            <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8]">
              {documents.length === 0 ? (
                <p className="py-4 text-xs text-stone-500">
                  No documents uploaded in your vault yet. Upload documents first before approving.
                </p>
              ) : (
                (reviewReq.documentIds.some((id) => Boolean(getDoc(id)))
                  ? reviewReq.documentIds.map((id) => getDoc(id)).filter(Boolean)
                  : documents
                ).map((doc) => (
                  <label
                    key={doc.id}
                    className="flex cursor-pointer items-center justify-between gap-3 py-3 text-sm"
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={selectedDocs.includes(doc.id)}
                        onChange={() => toggleDoc(setSelectedDocs, doc.id)}
                        className="h-4 w-4 rounded border-stone-300 accent-[#2d3a2e]"
                      />
                      <span>
                        <span className="block font-medium text-[#161816]">{doc.title}</span>
                        <span className="font-mono text-xs text-stone-500">{doc.maskedNumber}</span>
                      </span>
                    </span>
                    <StatusText status={doc.status} />
                  </label>
                ))
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Access duration</label>
              <select
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className={inputCls}
              >
                {ACCESS_DURATIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-stone-500">
                Free for you. Access ends after {duration}. You can cancel it sooner.
              </p>
            </div>

            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-950">
              <span className="font-semibold">What approving reveals:</span> Approving even one document reveals your selected document(s) and reference numbers <span className="font-medium">along with</span> your profile photo, date of birth, bio, medical category (if set), and verified service number (if set) to this employer until {duration === 'Until revoked' ? 'you revoke it' : `${duration} passes`}.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReviewReq(null)} className={btnSecondary}>
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedDocs.length === 0}
                onClick={() => {
                  actions.approveRequest(reviewReq.id, selectedDocs, duration)
                  setReviewReq(null)
                }}
                className={btnPrimary}
              >
                Approve ({selectedDocs.length})
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Connect & Share Modal */}
      <Modal
        open={Boolean(shareCompany)}
        onClose={() => setShareCompany(null)}
        title={shareCompany ? `Share with ${shareCompany.name}` : ''}
        subtitle="Select which masked records to share along with your visible habits and abilities."
      >
        {shareCompany && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (shareDocs.length === 0) return
              actions.shareWithCompany(shareCompany.id, shareDocs, shareDuration, sharePurpose)
              setShareCompany(null)
            }}
            className="space-y-4"
          >
            <div className="max-h-56 divide-y divide-[#eceae2] overflow-y-auto border-y border-[#e2e0d8]">
              {documents.map((doc) => (
                <label
                  key={doc.id}
                  className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={shareDocs.includes(doc.id)}
                      onChange={() => toggleDoc(setShareDocs, doc.id)}
                      className="h-4 w-4 rounded border-stone-300 accent-[#2d3a2e]"
                    />
                    <span>
                      <span className="block font-medium text-[#161816]">{doc.title}</span>
                      <span className="font-mono text-xs text-stone-500">{doc.maskedNumber}</span>
                    </span>
                  </span>
                  <StatusText status={doc.status} />
                </label>
              ))}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Duration</label>
              <select
                value={shareDuration}
                onChange={(e) => setShareDuration(e.target.value)}
                className={inputCls}
              >
                {ACCESS_DURATIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-950">
                <span className="font-semibold">What sharing reveals:</span> Sharing even one document also reveals your profile photo, date of birth, bio, medical category (if set), and verified service number (if set) to {shareCompany.name} until expiry or revocation.
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Note (optional)</label>
              <input
                type="text"
                value={sharePurpose}
                onChange={(e) => setSharePurpose(e.target.value)}
                placeholder="e.g., Sharing verified discharge & skill records for supervisor role"
                className={inputCls}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShareCompany(null)} className={btnSecondary}>
                Cancel
              </button>
              <button type="submit" disabled={shareDocs.length === 0} className={btnPrimary}>
                Share ({shareDocs.length})
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
