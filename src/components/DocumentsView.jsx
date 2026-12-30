import React, { useState, useMemo } from 'react'
import { Plus, Upload } from 'lucide-react'
import { Drawer, Modal, StatusText, btnPrimary, btnSecondary, inputCls } from './UI'
import { DOCUMENT_CATEGORIES, STANDARD_DOC_CHECKLIST, formatDate } from '../utils/helpers'

export default function DocumentsView({ state, actions, onNavigate }) {
  const [filter, setFilter] = useState('All')
  const [addOpen, setAddOpen] = useState(false)
  const [selectedDocId, setSelectedDocId] = useState(null)

  const [form, setForm] = useState({
    checklistKey: null,
    title: '',
    type: 'Service Record',
    category: 'From Service',
    issuer: '',
    idNumber: '',
    issuedAt: new Date().toISOString().slice(0, 10),
    expiresAt: '',
    fileName: '',
    file: null,
    notes: '',
    opsecConfirmed: false,
    maskedConfirmed: false,
  })

  const { documents, requests, companies, profile } = state
  const pendingReqCount = requests.filter(
    (r) => r.personId === profile.id && r.status === 'Pending',
  ).length

  const accessMap = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10)
    const map = {}
    requests
      .filter(
        (r) =>
          r.personId === profile.id &&
          r.status === 'Approved' &&
          (!r.expiresAt || r.expiresAt >= todayIso),
      )
      .forEach((req) => {
        const company = companies.find((c) => c.id === req.companyId)
        if (!company) return
        req.documentIds.forEach((docId) => {
          if (!map[docId]) map[docId] = []
          map[docId].push({
            requestId: req.id,
            company,
            expiresAt: req.expiresAt,
          })
        })
      })
    return map
  }, [requests, companies, profile.id])

  const selectedDoc = documents.find((d) => d.id === selectedDocId) || null
  const groups = DOCUMENT_CATEGORIES.filter((cat) => filter === 'All' || filter === cat)

  const openPrefilledAdd = (item) => {
    setForm({
      checklistKey: item?.key || null,
      title: item?.title || '',
      type: item?.type || 'Certificate',
      category: item?.category || 'From Service',
      issuer: '',
      idNumber: '',
      issuedAt: new Date().toISOString().slice(0, 10),
      expiresAt: '',
      fileName: '',
      file: null,
      notes: item?.subtitle || '',
      opsecConfirmed: false,
      maskedConfirmed: false,
    })
    setAddOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim() || !form.issuer.trim() || !form.opsecConfirmed || !form.maskedConfirmed) return
    await actions.addDocument(form)
    setAddOpen(false)
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#e2e0d8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#161816]">Documents</h1>
          <p className="mt-1 text-xs text-stone-500">
            Private until you approve a request. ID numbers remain masked.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex overflow-x-auto rounded-md border border-[#e2e0d8] bg-white p-0.5 text-xs">
            {[
              { id: 'All', label: 'All' },
              { id: 'From Service', label: 'Service' },
              { id: 'Identity & Education', label: 'Identity' },
              { id: 'For Security Jobs', label: 'Security' },
              { id: 'Clearance & Other Certificates', label: 'Clearance' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`shrink-0 rounded-[4px] px-2.5 py-1 font-medium transition ${
                  filter === opt.id
                    ? 'bg-[#2d3a2e] text-white'
                    : 'text-stone-500 hover:text-[#161816]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button type="button" onClick={() => openPrefilledAdd(null)} className={btnPrimary}>
            <Plus className="h-3.5 w-3.5" />
            Upload document
          </button>
        </div>
      </div>

      {/* Aadhaar Act & Defence OpSec Notice */}
      <div className="border border-[#d6d3c9] bg-[#ebe9e0]/60 px-4 py-3 text-xs leading-relaxed text-stone-700">
        <span className="font-semibold text-[#161816]">Indian Law & OpSec Notice:</span> Upload only unclassified exit/civilian records (no unit locations or deployment orders under the Official Secrets Act, 1923). For Aadhaar, upload a <span className="font-medium text-[#161816]">Masked Aadhaar</span> or use PAN/Driving Licence (Aadhaar Act, 2016).
      </div>

      {pendingReqCount > 0 && onNavigate && (
        <div className="flex items-center justify-between gap-4 border border-amber-300/70 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
          <span>
            {pendingReqCount} {pendingReqCount === 1 ? 'company is' : 'companies are'} asking for access to your documents.
          </span>
          <button
            type="button"
            onClick={() => onNavigate('companies')}
            className="shrink-0 font-medium underline underline-offset-4 hover:text-amber-900"
          >
            Review →
          </button>
        </div>
      )}

      {/* Grouped Tables + Missing Standard Checklist Rows */}
      <div className="space-y-8">
        {groups.map((cat) => {
          const uploadedRows = documents.filter((d) => d.category === cat)
          const missingChecklist = STANDARD_DOC_CHECKLIST.filter(
            (item) =>
              item.category === cat &&
              !uploadedRows.some(
                (d) =>
                  d.checklistKey === item.key ||
                  d.title.toLowerCase().includes(item.title.toLowerCase().split(' ')[0]),
              ),
          )
          return (
            <section key={cat}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  {cat}
                </h2>
                <span className="tabular-nums text-xs text-stone-400">
                  {uploadedRows.length} uploaded
                </span>
              </div>

              <div className="overflow-x-auto border-y border-[#e2e0d8] bg-white">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#eceae2] text-[11px] font-medium uppercase tracking-wide text-stone-400">
                      <th className="py-2.5 pl-4 pr-3 font-medium">Document</th>
                      <th className="px-3 py-2.5 font-medium">Issuer / note</th>
                      <th className="px-3 py-2.5 font-medium">Reference</th>
                      <th className="px-3 py-2.5 font-medium">Valid until</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="py-2.5 pl-3 pr-4 text-right font-medium">Access / action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eceae2]">
                    {uploadedRows.map((doc) => {
                      const shares = accessMap[doc.id] || []
                      return (
                        <tr
                          key={doc.id}
                          onClick={() => setSelectedDocId(doc.id)}
                          className="cursor-pointer transition hover:bg-[#faf9f6]"
                        >
                          <td className="py-3 pl-4 pr-3 font-medium text-[#161816]">
                            {doc.title}
                          </td>
                          <td className="px-3 py-3 text-xs text-stone-600">{doc.issuer}</td>
                          <td className="px-3 py-3 font-mono text-xs text-stone-500">
                            {doc.maskedNumber}
                          </td>
                          <td className="tabular-nums px-3 py-3 text-xs text-stone-500">
                            {doc.expiresAt ? formatDate(doc.expiresAt) : 'Lifetime'}
                          </td>
                          <td className="px-3 py-3">
                            <StatusText status={doc.status} />
                          </td>
                          <td className="py-3 pl-3 pr-4 text-right text-xs text-stone-500">
                            {shares.length === 0
                              ? 'Private'
                              : shares.map((s) => s.company.name).join(', ')}
                          </td>
                        </tr>
                      )
                    })}

                    {/* Checklist slots not uploaded yet */}
                    {missingChecklist.map((item) => (
                      <tr key={item.key} className="bg-[#fcfbf8]">
                        <td className="py-2.5 pl-4 pr-3 text-stone-600">{item.title}</td>
                        <td className="px-3 py-2.5 text-xs text-stone-400">{item.subtitle}</td>
                        <td className="px-3 py-2.5 font-mono text-xs text-stone-300">—</td>
                        <td className="px-3 py-2.5 text-xs text-stone-300">—</td>
                        <td className="px-3 py-2.5 text-xs text-stone-400">
                          {item.required ? 'Missing' : 'Optional'}
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right">
                          <button
                            type="button"
                            onClick={() => openPrefilledAdd(item)}
                            className="text-xs font-medium text-[#2d3a2e] hover:underline underline-offset-4"
                          >
                            + Add
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )
        })}
      </div>

      {/* Detail Drawer */}
      <Drawer
        open={Boolean(selectedDoc)}
        onClose={() => setSelectedDocId(null)}
        title={selectedDoc?.title || ''}
        subtitle={selectedDoc ? `${selectedDoc.category} · ${selectedDoc.issuer}` : ''}
      >
        {selectedDoc && (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-[#e2e0d8] pb-4">
              <StatusText status={selectedDoc.status} />
              <span className="font-mono text-xs text-stone-600">{selectedDoc.maskedNumber}</span>
            </div>

            <dl className="grid grid-cols-2 gap-y-4 text-xs">
              <div>
                <dt className="text-stone-400">Type</dt>
                <dd className="mt-0.5 font-medium text-[#161816]">{selectedDoc.type}</dd>
              </div>
              <div>
                <dt className="text-stone-400">File</dt>
                <dd className="mt-0.5 truncate font-mono text-stone-700">
                  {selectedDoc.hasFile ? (
                    <a
                      href={`/api/agniveer/documents/${selectedDoc.id}/file`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#2d3a2e] underline underline-offset-4"
                    >
                      {selectedDoc.fileName}
                    </a>
                  ) : (
                    selectedDoc.fileName
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-stone-400">Issued</dt>
                <dd className="tabular-nums mt-0.5 font-medium text-[#161816]">
                  {formatDate(selectedDoc.issuedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-stone-400">Valid until</dt>
                <dd className="tabular-nums mt-0.5 font-medium text-[#161816]">
                  {selectedDoc.expiresAt ? formatDate(selectedDoc.expiresAt) : 'Lifetime'}
                </dd>
              </div>
            </dl>

            {selectedDoc.status === 'Rejected' && selectedDoc.rejectionReason && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                Rejected: {selectedDoc.rejectionReason}
              </div>
            )}

            {selectedDoc.notes && (
              <div className="border-t border-[#e2e0d8] pt-4">
                <p className="text-xs text-stone-400">Notes</p>
                <p className="mt-1 text-sm text-stone-700">{selectedDoc.notes}</p>
              </div>
            )}

            <div className="border-t border-[#e2e0d8] pt-4">
              <p className="text-xs font-medium text-[#161816]">
                Active employer access ({(accessMap[selectedDoc.id] || []).length})
              </p>
              {(accessMap[selectedDoc.id] || []).length === 0 ? (
                <p className="mt-2 text-xs text-stone-500">Not shared with any company.</p>
              ) : (
                <ul className="mt-2 divide-y divide-[#eceae2] border-y border-[#eceae2]">
                  {(accessMap[selectedDoc.id] || []).map((entry) => (
                    <li
                      key={`${entry.requestId}_${selectedDoc.id}`}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#161816]">{entry.company.name}</p>
                        <p className="tabular-nums text-[11px] text-stone-500">
                          {entry.expiresAt
                            ? `Until ${formatDate(entry.expiresAt)}`
                            : 'Until revoked'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => actions.revokeCompanyAccess(entry.requestId, selectedDoc.id)}
                        className="text-xs font-medium text-red-700 hover:underline underline-offset-4"
                      >
                        Revoke
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#e2e0d8] pt-4">
              <button
                type="button"
                onClick={() => {
                  actions.deleteDocument(selectedDoc.id)
                  setSelectedDocId(null)
                }}
                className="text-xs font-medium text-red-700 hover:underline underline-offset-4"
              >
                Delete document
              </button>
              <button type="button" onClick={() => setSelectedDocId(null)} className={btnSecondary}>
                Close
              </button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Upload Document Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Upload document"
        subtitle="Only the last 4 characters of ID numbers are stored."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">Title *</label>
            <input
              required
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g., Police verification, Arms licence"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className={inputCls}
              >
                {DOCUMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Type</label>
              <input
                type="text"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Issuer *</label>
              <input
                required
                type="text"
                value={form.issuer}
                onChange={(e) => setForm((f) => ({ ...f, issuer: e.target.value }))}
                placeholder="e.g., Police dept., RTO, State board"
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Reference no.</label>
              <input
                type="text"
                value={form.idNumber}
                onChange={(e) => setForm((f) => ({ ...f, idNumber: e.target.value }))}
                placeholder="Auto-masked"
                className={inputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Issued</label>
              <input
                type="date"
                value={form.issuedAt}
                onChange={(e) => setForm((f) => ({ ...f, issuedAt: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-700">Valid until</label>
              <input
                type="date"
                value={form.expiresAt}
                onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">File</label>
            <label className="flex cursor-pointer items-center justify-between rounded-md border border-dashed border-stone-300 px-3 py-2.5 text-xs text-stone-600 hover:border-[#2d3a2e]">
              <span className="inline-flex items-center gap-2 truncate">
                <Upload className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                {form.fileName || 'Attach PDF or image (max 4 MB total)'}
              </span>
              <input
                type="file"
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null
                  setForm((f) => ({ ...f, file, fileName: file?.name || '' }))
                }}
              />
              <span className="font-medium text-[#2d3a2e]">Browse</span>
            </label>
          </div>
          <div className="space-y-2 border-t border-[#eceae2] pt-3">
            <label className="flex cursor-pointer items-start gap-2 text-xs text-stone-700">
              <input
                required
                type="checkbox"
                checked={form.opsecConfirmed}
                onChange={(e) => setForm((f) => ({ ...f, opsecConfirmed: e.target.checked }))}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#2d3a2e]"
              />
              I confirm this document contains no classified defence info, unit locations, or operational postings.
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-xs text-stone-700">
              <input
                required
                type="checkbox"
                checked={form.maskedConfirmed}
                onChange={(e) => setForm((f) => ({ ...f, maskedConfirmed: e.target.checked }))}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#2d3a2e]"
              />
              If uploading Aadhaar, I confirm it is Masked Aadhaar (last 4 digits only) and I did not enter a 12-digit Aadhaar number.
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={!form.opsecConfirmed || !form.maskedConfirmed}
              className={btnPrimary}
            >
              Upload
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
