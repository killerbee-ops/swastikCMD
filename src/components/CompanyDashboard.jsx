import React, { useMemo, useState } from 'react'
import { Search, Lock, Bookmark, Plus, Trash2, Upload } from 'lucide-react'
import { Drawer, Modal, StatusText } from './UI'
import {
  ACCESS_DURATIONS,
  ARMED_ROLE_OPTIONS,
  CITY_OPTIONS,
  COMPANY_DOC_CHECKLIST,
  DUTY_HOUR_OPTIONS,
  FACILITY_OPTIONS,
  JOB_TYPE_OPTIONS,
  SHIFT_OPTIONS,
  STANDARD_DOC_CHECKLIST,
  WEEKLY_OFF_OPTIONS,
  formatDate,
  formatRelativeTime,
  initials,
  isCompanyDocRequired,
} from '../utils/helpers'

const cBtnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-md bg-[#1f262c] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#14191e] disabled:cursor-not-allowed disabled:opacity-40'

const cBtnSecondary =
  'inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50'

const cInput =
  'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1f262c] focus:outline-none'

export default function CompanyDashboard({ state, actions, companyTab }) {
  const {
    companies,
    activeCompanyId,
    shortlists,
    applications = [],
    candidates = [],
    requests = [],
    consents = [],
    auditLog = [],
    consentActive = true,
  } = state

  const activeCompany =
    state.company || companies.find((c) => c.id === activeCompanyId) || companies[0]
  const shortlistedIds = shortlists?.[activeCompany?.id] || []

  const [search, setSearch] = useState('')
  const [wingFilter, setWingFilter] = useState('All')
  const [tenureFilter, setTenureFilter] = useState('All')
  const [shiftFilter, setShiftFilter] = useState('All')
  const [onlyShortlisted, setOnlyShortlisted] = useState(false)
  const [selectedCandidateId, setSelectedCandidateId] = useState(null)
  const [reqFilter, setReqFilter] = useState('All')

  // Request modal
  const [reqModalOpen, setReqModalOpen] = useState(false)
  const [reqDocs, setReqDocs] = useState([])
  const [reqChecklistKeys, setReqChecklistKeys] = useState(['discharge', 'gov_id'])
  const [reqPurpose, setReqPurpose] = useState('')
  const [reqDuration, setReqDuration] = useState('7 days')

  // Company profile editor & new rich job post form
  const [editCompanyOpen, setEditCompanyOpen] = useState(false)
  const [companyForm, setCompanyForm] = useState(activeCompany)
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [pwError, setPwError] = useState('')
  const [officeCaption, setOfficeCaption] = useState('')
  const [previewOfficeImage, setPreviewOfficeImage] = useState(null)
  const [addingRole, setAddingRole] = useState(false)
  const [roleForm, setRoleForm] = useState({
    title: '',
    openings: '5',
    location: 'Chandigarh',
    siteAddress: '',
    salaryFrom: '22000',
    salaryTo: '30000',
    shifts: ['Day'],
    dutyHours: '8 hours',
    weeklyOff: '1 a week',
    facilities: ['Food', 'PF', 'ESIC'],
    jobType: 'Permanent',
    armedRole: 'Unarmed',
    fitnessReq: '',
    joiningDate: '',
    tenurePref: '4 or 6 years',
  })

  const toggleArr = (arr = [], item) =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item]

  const companyRequests = useMemo(
    () => requests.filter((r) => r.companyId === activeCompany?.id),
    [requests, activeCompany?.id],
  )

  const companyApps = useMemo(
    () => applications.filter((a) => a.companyId === activeCompany?.id),
    [applications, activeCompany?.id],
  )

  const getApprovedDocIds = (personId) => {
    const todayIso = new Date().toISOString().slice(0, 10)
    const set = new Set()
    companyRequests
      .filter(
        (r) =>
          r.personId === personId &&
          r.status === 'Approved' &&
          (!r.expiresAt || r.expiresAt >= todayIso),
      )
      .forEach((r) => r.documentIds.forEach((id) => set.add(id)))
    return set
  }

  const getPendingDocIds = (personId) => {
    const set = new Set()
    companyRequests
      .filter((r) => r.personId === personId && r.status === 'Pending')
      .forEach((r) => r.documentIds.forEach((id) => set.add(id)))
    return set
  }

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (wingFilter !== 'All' && c.wing !== wingFilter) return false
      if (tenureFilter !== 'All' && c.tenure !== tenureFilter) return false
      if (onlyShortlisted && !shortlistedIds.includes(c.id)) return false
      if (shiftFilter !== 'All' && c.shifts && !c.shifts.includes(shiftFilter)) return false
      if (!search.trim()) return true
      const q = search.toLowerCase()
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.trade.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.wing.toLowerCase().includes(q) ||
        c.habits.some((h) => h.title.toLowerCase().includes(q)) ||
        c.abilities.some((a) => a.title.toLowerCase().includes(q))
      )
    })
  }, [candidates, search, wingFilter, tenureFilter, shiftFilter, onlyShortlisted, shortlistedIds])

  const selectedCandidate = candidates.find((c) => c.id === selectedCandidateId) || null
  const filteredRequests = companyRequests.filter(
    (r) => reqFilter === 'All' || r.status === reqFilter,
  )

  const getCandidateName = (id) => candidates.find((c) => c.id === id)?.fullName || 'Agniveer'
  const getDocTitle = (personId, docId) =>
    candidates.find((c) => c.id === personId)?.documents.find((d) => d.id === docId)?.title ||
    'Document'

  const openRequestModal = (cand) => {
    const approved = getApprovedDocIds(cand.id)
    setReqDocs(
      (cand.documents || [])
        .filter((d) => !approved.has(d.id))
        .slice(0, 2)
        .map((d) => d.id),
    )
    setReqChecklistKeys(['discharge', 'gov_id'])
    setReqPurpose('')
    setReqDuration('7 days')
    setReqModalOpen(true)
  }

  const saveCompany = (e) => {
    e.preventDefault()
    actions.updateCompanyProfile(activeCompany.id, {
      name: companyForm.name.trim() || activeCompany.name,
      industry: companyForm.industry.trim(),
      location: companyForm.location.trim(),
      employees: companyForm.employees.trim(),
      contactEmail: companyForm.contactEmail.trim(),
      cin: companyForm.cin?.trim() || '',
      gstin: companyForm.gstin?.trim() || '',
      psaraNumber: companyForm.psaraNumber?.trim() || '',
      psaraValidUntil: companyForm.psaraValidUntil || '',
      description: companyForm.description.trim(),
    })
    setEditCompanyOpen(false)
  }

  const submitRole = (e) => {
    e.preventDefault()
    if (!roleForm.title.trim()) return
    actions.addCompanyRole(activeCompany.id, roleForm)
    setRoleForm({
      title: '',
      openings: '5',
      location: 'Chandigarh',
      siteAddress: '',
      salaryFrom: '22000',
      salaryTo: '30000',
      shifts: ['Day'],
      dutyHours: '8 hours',
      weeklyOff: '1 a week',
      facilities: ['Food', 'PF', 'ESIC'],
      jobType: 'Permanent',
      armedRole: 'Unarmed',
      fitnessReq: '',
      joiningDate: '',
      tenurePref: '4 or 6 years',
    })
    setAddingRole(false)
  }

  return (
    <div className="space-y-6">
      {/* Compact Subheader */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-950">
            {companyTab === 'roster'
              ? 'Ex-Agniveer Roster'
              : companyTab === 'requests'
                ? 'Applicants & Requests'
                : 'Company Profile & Posts'}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {activeCompany.name} · {activeCompany.trustTier} · {activeCompany.location}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span>
            <span className="font-mono font-medium text-slate-900">{candidates.length}</span>{' '}
            profiles
          </span>
          <span>
            <span className="font-mono font-medium text-slate-900">{companyApps.length}</span>{' '}
            applicants
          </span>
          <span>
            <span className="font-mono font-medium text-slate-900">{shortlistedIds.length}</span>{' '}
            shortlisted
          </span>
        </div>
      </div>

      {/* TAB 1: EX-AGNIVEER ROSTER */}
      {companyTab === 'roster' && (
        <div className="space-y-4">
          {!consentActive && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-900">
              <span className="font-semibold">Consent Withdrawn:</span> You withdrew employer platform consent. Candidate roster discovery, document access, requests, and job posts are blocked until you give consent again under <span className="font-medium">Company & Posts</span>.
            </div>
          )}
          {activeCompany.trustTier === 'Pending review' && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
              <span className="font-semibold">Verification Pending:</span> Your company compliance filings are awaiting Verification Desk approval. Candidate profiles, document requests, and live job posts are locked/hidden until your company is verified. You can upload compliance docs and office photos in <span className="font-medium">Company & Posts</span>.
            </div>
          )}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-xs">
                {[
                  { id: 'All', label: 'All wings' },
                  { id: 'Indian Army', label: 'Army' },
                  { id: 'Indian Navy', label: 'Navy' },
                  { id: 'Indian Air Force', label: 'Air Force' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWingFilter(opt.id)}
                    className={`rounded-[4px] px-2.5 py-1 font-medium transition ${
                      wingFilter === opt.id
                        ? 'bg-[#1f262c] text-white'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-xs">
                {['All', '4 years', '6 years'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTenureFilter(t)}
                    className={`rounded-[4px] px-2.5 py-1 font-medium transition ${
                      tenureFilter === t
                        ? 'bg-[#1f262c] text-white'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {t === 'All' ? 'All tenure' : t === '4 years' ? '4 yr' : '6 yr'}
                  </button>
                ))}
              </div>

              <select
                value={shiftFilter}
                onChange={(e) => setShiftFilter(e.target.value)}
                aria-label="Filter by shift"
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="All">Any shift</option>
                {SHIFT_OPTIONS.map((s) => (
                  <option key={s} value={s}>{s} shift</option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setOnlyShortlisted((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                  onlyShortlisted
                    ? 'border-[#1f262c] bg-[#1f262c] text-white'
                    : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
                }`}
              >
                <Bookmark className="h-3 w-3" />
                Shortlisted ({shortlistedIds.length})
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search trade, skill, city..."
                className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1f262c] focus:outline-none lg:w-56"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 bg-white">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 pl-4 pr-3 font-medium">Ex-Agniveer</th>
                  <th className="px-3 py-2.5 font-medium">Wing & Tenure</th>
                  <th className="px-3 py-2.5 font-medium">Join / Medical</th>
                  <th className="px-3 py-2.5 font-medium">Location</th>
                  <th className="px-3 py-2.5 font-medium">Abilities</th>
                  <th className="px-3 py-2.5 font-medium">Documents</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCandidates.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                      No matching ex-Agniveers.
                    </td>
                  </tr>
                ) : (
                  filteredCandidates.map((cand) => {
                    const approvedCount = getApprovedDocIds(cand.id).size
                    const isShortlisted = shortlistedIds.includes(cand.id)
                    return (
                      <tr
                        key={cand.id}
                        onClick={() => setSelectedCandidateId(cand.id)}
                        className="cursor-pointer transition hover:bg-slate-50"
                      >
                        <td className="py-3 pl-4 pr-3">
                          <div className="flex items-center gap-3">
                            {cand.photoUrl ? (
                              <img
                                src={cand.photoUrl}
                                alt={cand.fullName}
                                className="h-8 w-8 shrink-0 rounded-[4px] border border-slate-200 object-cover"
                              />
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#1f262c] text-[11px] font-medium text-white">
                                {initials(cand.fullName)}
                              </div>
                            )}
                            <div>
                              <p className="font-medium text-slate-950">{cand.fullName}</p>
                              <p className="text-xs text-slate-500">{cand.trade}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-xs font-medium text-slate-900">
                            {cand.wing.replace('Indian ', '')}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">{cand.tenure}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-mono text-xs text-slate-800">
                            {cand.approved ? cand.medicalCategory || '—' : 'Hidden until approved'}
                          </p>
                          <p className="text-[11px] text-slate-500">{cand.availability}</p>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600">{cand.location}</td>
                        <td className="max-w-[200px] truncate px-3 py-3 text-xs text-slate-600">
                          {cand.abilities.length
                            ? cand.abilities.map((a) => a.title).join(', ')
                            : '—'}
                        </td>
                        <td className="tabular-nums px-3 py-3 text-xs text-slate-600">
                          {approvedCount > 0 ? (
                            <StatusText status="Approved" label={`${approvedCount} unlocked`} />
                          ) : (
                            <span className="text-slate-400">Hidden until approved</span>
                          )}
                        </td>
                        <td
                          className="py-3 pl-2 pr-4 text-right"
                          onClick={(e) => {
                            e.stopPropagation()
                            actions.toggleShortlist(activeCompany.id, cand.id)
                          }}
                        >
                          <button
                            type="button"
                            aria-label={isShortlisted ? 'Remove from shortlist' : 'Shortlist'}
                            className={`rounded p-1.5 transition ${
                              isShortlisted
                                ? 'bg-[#1f262c] text-white'
                                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800'
                            }`}
                          >
                            <Bookmark
                              className="h-3.5 w-3.5"
                              fill={isShortlisted ? 'currentColor' : 'none'}
                            />
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: APPLICANTS PIPELINE & VERIFICATION REQUESTS */}
      {companyTab === 'requests' && (
        <div className="space-y-8">
          {/* Hiring Pipeline */}
          <section className="space-y-3">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Applicants & hiring pipeline ({companyApps.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Move applicants through Interview, Offer accepted, and Confirm joined. The hiring fee is billed only after both sides confirm.
              </p>
            </div>
            <div className="divide-y divide-slate-200 border border-slate-200 bg-white">
              {companyApps.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-500">
                  No applicants yet for your open job posts.
                </p>
              ) : (
                companyApps.map((app) => (
                  <div
                    key={app.id}
                    className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCandidateId(app.personId)}
                          className="text-sm font-medium text-slate-950 hover:underline underline-offset-4"
                        >
                          {getCandidateName(app.personId)}
                        </button>
                        <StatusText status={app.status} />
                        {app.employerConfirmedJoin && !app.candidateConfirmedJoin && (
                          <span className="text-[11px] text-amber-700">
                            Waiting for candidate confirm
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {app.roleTitle} · {app.location} · {formatRelativeTime(app.appliedAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {app.status === 'Applied' && (
                        <button
                          type="button"
                          onClick={() => actions.updateApplicationStage(app.id, 'Interview')}
                          className={cBtnSecondary}
                        >
                          Move to Interview
                        </button>
                      )}
                      {app.status === 'Interview' && (
                        <button
                          type="button"
                          onClick={() => actions.updateApplicationStage(app.id, 'Offer accepted')}
                          className={cBtnSecondary}
                        >
                          Offer accepted
                        </button>
                      )}
                      {app.status === 'Offer accepted' && !app.employerConfirmedJoin && (
                        <button
                          type="button"
                          onClick={() =>
                            actions.updateApplicationStage(app.id, 'Offer accepted', 'employer')
                          }
                          className={cBtnPrimary}
                        >
                          Confirm joined
                        </button>
                      )}
                      {app.status !== 'Joined' && app.status !== 'Closed' && (
                        <button
                          type="button"
                          onClick={() => actions.updateApplicationStage(app.id, 'Closed')}
                          className="text-xs text-slate-400 hover:text-red-700"
                        >
                          Close
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Document Verification Requests */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Document verification requests ({companyRequests.length})
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {['All', 'Pending', 'Approved', 'Declined', 'Revoked', 'Cancelled'].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setReqFilter(status)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      reqFilter === status
                        ? 'bg-[#1f262c] text-white'
                        : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 bg-white">
              {filteredRequests.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-500">
                  No verification requests match this filter.
                </p>
              ) : (
                filteredRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedCandidateId(req.personId)}
                          className="text-sm font-medium text-slate-950 hover:underline underline-offset-4"
                        >
                          {getCandidateName(req.personId)}
                        </button>
                        <StatusText status={req.status} />
                        <span className="text-xs text-slate-400">
                          {formatRelativeTime(req.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{req.purpose}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {req.documentIds.length > 0
                          ? req.documentIds.map((id) => getDocTitle(req.personId, id)).join(', ')
                          : `${req.requestedCount || 1} requested document${(req.requestedCount || 1) === 1 ? '' : 's'}`}{' '}
                        · {req.requestedDuration}
                        {req.status === 'Approved' && req.expiresAt
                          ? ` · until ${formatDate(req.expiresAt)}`
                          : ''}
                      </p>
                    </div>
                    {req.status === 'Pending' && (
                      <button
                        type="button"
                        onClick={() => actions.cancelRequest(req.id)}
                        className={cBtnSecondary}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: COMPANY PROFILE, COMPLIANCE & JOB POSTS */}
      {companyTab === 'company' && (
        <div className="space-y-8">
          <section className="border border-slate-200 bg-white p-6">
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex shrink-0 flex-col items-center gap-1.5">
                  {activeCompany.logoUrl ? (
                    <img
                      src={activeCompany.logoUrl}
                      alt={activeCompany.name}
                      className="h-14 w-14 rounded-[4px] border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-[4px] bg-[#1f262c] text-sm font-semibold text-white">
                      {activeCompany.initials}
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-[11px]">
                    <label className="cursor-pointer font-medium text-[#1f262c] hover:underline underline-offset-2">
                      {activeCompany.logoUrl ? 'Change logo' : 'Add logo'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) actions.uploadCompanyLogo(file)
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {activeCompany.logoUrl && (
                      <button
                        type="button"
                        onClick={() => actions.deleteCompanyLogo()}
                        className="text-slate-400 hover:text-red-700"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-semibold text-slate-950">{activeCompany.name}</h2>
                    <StatusText
                      status={activeCompany.trustTier === 'Pending review' ? 'Pending' : 'Verified'}
                      label={activeCompany.trustTier}
                    />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {activeCompany.industry} · {activeCompany.location}
                  </p>
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
                    {activeCompany.description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCompanyForm({ ...activeCompany })
                  setEditCompanyOpen(true)
                }}
                className={cBtnSecondary}
              >
                Edit details
              </button>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-4 text-xs sm:grid-cols-3 lg:grid-cols-5">
              <div>
                <dt className="text-slate-400">CIN / Reg.</dt>
                <dd className="mt-0.5 truncate font-mono text-slate-800">
                  {activeCompany.cin || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">GSTIN</dt>
                <dd className="mt-0.5 truncate font-mono text-slate-800">
                  {activeCompany.gstin || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">PSARA licence</dt>
                <dd className="mt-0.5 truncate font-mono text-slate-800">
                  {activeCompany.psaraNumber || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Licence valid until</dt>
                <dd className="mt-0.5 font-mono text-slate-800">
                  {activeCompany.psaraValidUntil ? formatDate(activeCompany.psaraValidUntil) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Hiring email</dt>
                <dd className="mt-0.5 truncate font-mono text-slate-800">
                  {activeCompany.contactEmail || '—'}
                </dd>
              </div>
            </dl>
          </section>

          {/* Company Office & Site Images */}
          <section className="space-y-3 border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Company office & workplace photos ({(activeCompany.officeImages || []).length}/8)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Real photos of your office, warehouse, or guard command post visible to applying ex-Agniveers.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={officeCaption}
                  onChange={(e) => setOfficeCaption(e.target.value)}
                  placeholder="Optional caption (e.g., Jaipur HQ)"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1f262c] focus:outline-none sm:w-52"
                />
                <label className={`cursor-pointer ${cBtnPrimary}`}>
                  <Upload className="h-3.5 w-3.5" />
                  Add office photos
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const files = e.target.files
                      if (files && files.length > 0) {
                        actions.uploadCompanyOfficeImages(files, officeCaption)
                        setOfficeCaption('')
                      }
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
            </div>

            {(activeCompany.officeImages || []).length === 0 ? (
              <p className="rounded border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                No office or workplace photos uploaded yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(activeCompany.officeImages || []).map((img) => (
                  <div key={img.id} className="overflow-hidden rounded border border-slate-200 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setPreviewOfficeImage(img)}
                      className="block w-full text-left"
                    >
                      <img
                        src={img.url}
                        alt={img.caption || img.fileName || 'Office photo'}
                        className="h-32 w-full object-cover transition hover:opacity-90"
                      />
                    </button>
                    <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-[11px]">
                      <span className="truncate font-medium text-slate-700">
                        {img.caption || img.fileName || 'Office'}
                      </span>
                      <button
                        type="button"
                        onClick={() => actions.deleteCompanyOfficeImage(img.id)}
                        className="shrink-0 text-slate-400 hover:text-red-700"
                        aria-label="Delete office image"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {previewOfficeImage && (
              <Modal
                open={Boolean(previewOfficeImage)}
                onClose={() => setPreviewOfficeImage(null)}
                title={previewOfficeImage.caption || 'Company office photo'}
                subtitle={previewOfficeImage.fileName}
              >
                <img
                  src={previewOfficeImage.url}
                  alt={previewOfficeImage.caption || 'Office photo'}
                  className="max-h-[70vh] w-full rounded object-contain"
                />
              </Modal>
            )}
          </section>

          {/* Company Compliance Documents Checklist */}
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Company compliance documents
              </h2>
              <span className="text-[11px] text-slate-500">
                Verification leaves Pending review only once all required documents have uploaded files and are Verified. Any re-upload or rejection resets verification.
              </span>
            </div>
            <div className="divide-y divide-slate-200 border border-slate-200 bg-white">
              {COMPANY_DOC_CHECKLIST.map((doc) => {
                const st = activeCompany.docsStatus?.[doc.key]
                const record = (activeCompany.complianceDocs || []).find((d) => d.docKey === doc.key)
                const required = isCompanyDocRequired(doc.key, activeCompany)
                return (
                  <div
                    key={doc.key}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900">{doc.title}</span>
                        {required && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600">
                            Required
                          </span>
                        )}
                      </div>
                      {record?.fileName && (
                        <span className="mt-0.5 inline-block font-mono text-[11px] text-slate-400">
                          {record.hasFile ? (
                            <a
                              href={`/api/company/compliance-docs/${record.id}/file`}
                              target="_blank"
                              rel="noreferrer"
                              className="underline underline-offset-4 hover:text-slate-700"
                            >
                              {record.fileName}
                            </a>
                          ) : (
                            record.fileName
                          )}
                        </span>
                      )}
                      {st === 'Rejected' && record?.rejectionReason && (
                        <p className="mt-0.5 text-[11px] text-red-700">
                          Rejected: {record.rejectionReason}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {st && <StatusText status={st} />}
                      <label className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#1f262c] hover:underline underline-offset-4">
                        <Upload className="h-3 w-3" />
                        {st ? 'Re-upload' : 'Upload'}
                        <input
                          type="file"
                          className="hidden"
                          accept=".pdf,.png,.jpg,.jpeg,.webp"
                          onChange={(e) => {
                            const file = e.target.files?.[0] || null
                            if (file) actions.uploadCompanyDoc(activeCompany.id, doc.key, file)
                            e.target.value = ''
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Your Job Posts */}
          <section>
            <div className="flex items-end justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-950">
                  Your posts ({(activeCompany.openRoles || []).length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeCompany.trustTier === 'Pending review' || !consentActive
                    ? 'Posts are hidden from Agniveers while your company is Pending review or consent is withdrawn.'
                    : 'Published live inside the Agniveer Portal Jobs tab.'}
                </p>
              </div>
              {!addingRole && (
                <button
                  type="button"
                  disabled={activeCompany.trustTier === 'Pending review' || !consentActive}
                  onClick={() => setAddingRole(true)}
                  className={cBtnPrimary}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Post requirement
                </button>
              )}
            </div>

            {addingRole && (
              <form
                onSubmit={submitRole}
                className="space-y-4 border-x border-b border-slate-200 bg-white px-5 py-5"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-xs font-medium text-slate-700">Role *</label>
                    <input
                      autoFocus
                      required
                      type="text"
                      value={roleForm.title}
                      onChange={(e) => setRoleForm((r) => ({ ...r, title: e.target.value }))}
                      placeholder="e.g., Need 10 security guards"
                      className={cInput}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">People</label>
                    <input
                      type="number"
                      min="1"
                      value={roleForm.openings}
                      onChange={(e) => setRoleForm((r) => ({ ...r, openings: e.target.value }))}
                      className={cInput}
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-xs font-medium text-slate-700">Job city</label>
                    <select
                      value={roleForm.location}
                      onChange={(e) => setRoleForm((r) => ({ ...r, location: e.target.value }))}
                      className={cInput}
                    >
                      {CITY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-xs font-medium text-slate-700">Salary from (₹/mo)</label>
                    <input
                      type="number"
                      value={roleForm.salaryFrom}
                      onChange={(e) => setRoleForm((r) => ({ ...r, salaryFrom: e.target.value }))}
                      className={cInput}
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-xs font-medium text-slate-700">Salary to (₹/mo)</label>
                    <input
                      type="number"
                      value={roleForm.salaryTo}
                      onChange={(e) => setRoleForm((r) => ({ ...r, salaryTo: e.target.value }))}
                      className={cInput}
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="mb-1 block text-xs font-medium text-slate-700">Joining date</label>
                    <input
                      type="date"
                      value={roleForm.joiningDate}
                      onChange={(e) => setRoleForm((r) => ({ ...r, joiningDate: e.target.value }))}
                      className={cInput}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Work site address</label>
                  <input
                    type="text"
                    value={roleForm.siteAddress}
                    onChange={(e) => setRoleForm((r) => ({ ...r, siteAddress: e.target.value }))}
                    placeholder="Area and landmark"
                    className={cInput}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-slate-700">Shift</p>
                    <div className="flex flex-wrap gap-1.5">
                      {SHIFT_OPTIONS.map((sh) => (
                        <button
                          key={sh}
                          type="button"
                          onClick={() => setRoleForm((r) => ({ ...r, shifts: toggleArr(r.shifts, sh) }))}
                          className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                            roleForm.shifts.includes(sh)
                              ? 'border-[#1f262c] bg-[#1f262c] text-white'
                              : 'border-slate-300 bg-white text-slate-600'
                          }`}
                        >
                          {sh}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Duty hours</label>
                    <select
                      value={roleForm.dutyHours}
                      onChange={(e) => setRoleForm((r) => ({ ...r, dutyHours: e.target.value }))}
                      className={cInput}
                    >
                      {DUTY_HOUR_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Weekly off</label>
                    <select
                      value={roleForm.weeklyOff}
                      onChange={(e) => setRoleForm((r) => ({ ...r, weeklyOff: e.target.value }))}
                      className={cInput}
                    >
                      {WEEKLY_OFF_OPTIONS.map((w) => <option key={w} value={w}>{w}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-700">Facilities provided</p>
                  <div className="flex flex-wrap gap-1.5">
                    {FACILITY_OPTIONS.map((fac) => (
                      <button
                        key={fac}
                        type="button"
                        onClick={() =>
                          setRoleForm((r) => ({ ...r, facilities: toggleArr(r.facilities, fac) }))
                        }
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                          roleForm.facilities.includes(fac)
                            ? 'border-[#1f262c] bg-[#1f262c] text-white'
                            : 'border-slate-300 bg-white text-slate-600'
                        }`}
                      >
                        {fac}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Job type</label>
                    <select
                      value={roleForm.jobType}
                      onChange={(e) => setRoleForm((r) => ({ ...r, jobType: e.target.value }))}
                      className={cInput}
                    >
                      {JOB_TYPE_OPTIONS.map((jt) => <option key={jt} value={jt}>{jt}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Armed role</label>
                    <select
                      value={roleForm.armedRole}
                      onChange={(e) => setRoleForm((r) => ({ ...r, armedRole: e.target.value }))}
                      className={cInput}
                    >
                      {ARMED_ROLE_OPTIONS.map((ar) => <option key={ar} value={ar}>{ar}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Tenure</label>
                    <select
                      value={roleForm.tenurePref}
                      onChange={(e) => setRoleForm((r) => ({ ...r, tenurePref: e.target.value }))}
                      className={cInput}
                    >
                      <option value="4 or 6 years">4 or 6 years</option>
                      <option value="4 years+">4 years+</option>
                      <option value="6 years">6 years only</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Age, height and fitness needed (optional)
                  </label>
                  <input
                    type="text"
                    value={roleForm.fitnessReq}
                    onChange={(e) => setRoleForm((r) => ({ ...r, fitnessReq: e.target.value }))}
                    placeholder="Only if the job requires it"
                    className={cInput}
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setAddingRole(false)} className={cBtnSecondary}>
                    Cancel
                  </button>
                  <button type="submit" className={cBtnPrimary}>
                    Publish post
                  </button>
                </div>
              </form>
            )}

            <ul className="divide-y divide-slate-200 border-x border-b border-slate-200 bg-white">
              {(activeCompany.openRoles || []).length === 0 ? (
                <li className="px-4 py-8 text-center text-xs text-slate-500">
                  No open posts yet.
                </li>
              ) : (
                (activeCompany.openRoles || []).map((role) => (
                  <li
                    key={role.id}
                    className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-950">{role.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {role.location} · {(role.shifts || ['Day']).join(' & ')} shift
                        {role.salaryFrom && role.salaryTo
                          ? ` · ₹${role.salaryFrom}–₹${role.salaryTo}/mo`
                          : ''}
                        {' '}· {role.armedRole || 'Unarmed'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => actions.deleteCompanyRole(activeCompany.id, role.id)}
                      className="self-end rounded p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-red-700 sm:self-auto"
                      aria-label="Remove role"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </section>

          {/* Company Security, Password, Data Export & Account Deletion */}
          <section className="grid grid-cols-1 gap-6 border border-slate-200 bg-white p-5 lg:grid-cols-2">
            <div className="space-y-4">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Account password & DPDP data rights
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Update your account password (revokes other active sessions), export your company registry data, or permanently delete your company account.
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  setPwError('')
                  if (pwForm.newPassword !== pwForm.confirmPassword) {
                    setPwError('New password and confirmation do not match')
                    return
                  }
                  try {
                    await actions.changePassword({
                      currentPassword: pwForm.currentPassword,
                      newPassword: pwForm.newPassword,
                    })
                    setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
                  } catch (err) {
                    setPwError(err.message || 'Could not update password')
                  }
                }}
                className="space-y-2.5 border-t border-slate-100 pt-3"
              >
                {pwError && (
                  <p className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800">
                    {pwError}
                  </p>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    required
                    type="password"
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                    placeholder="Current password"
                    className={cInput}
                  />
                  <input
                    required
                    type="password"
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                    placeholder="New strong password"
                    className={cInput}
                  />
                  <input
                    required
                    type="password"
                    value={pwForm.confirmPassword}
                    onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                    placeholder="Confirm password"
                    className={cInput}
                  />
                </div>
                <button type="submit" className={cBtnSecondary}>
                  Update password
                </button>
              </form>

              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <a href="/api/company/export" target="_blank" rel="noreferrer" className={cBtnSecondary}>
                  Export company data (JSON)
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    if (
                      window.confirm(
                        'Delete your company account? Company profile, job posts, and uploaded compliance/office files are removed immediately. Minimum registration metadata, consent records, and logs are kept access-restricted for 400 days.',
                      )
                    ) {
                      await actions.deleteCompanyAccount()
                    }
                  }}
                  className="rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 transition hover:bg-red-50"
                >
                  Delete company account
                </button>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Employer consent record ({consents.length})
                </h3>
                <ul className="divide-y divide-slate-100 border-y border-slate-200">
                  {consents.map((c) => {
                    const latestForType = consents.find((item) => item.consentType === c.consentType)
                    const isLatest = latestForType?.id === c.id
                    return (
                      <li key={c.id} className="flex items-start justify-between gap-3 py-2 text-[11px]">
                        <div>
                          <p className="font-medium text-slate-900">{c.consentLabel}</p>
                          <p className="text-slate-500">
                            Policy {c.policyVersion} · {c.status === 'granted' ? `Granted ${formatDate(c.acceptedAt)}` : `Withdrawn ${formatDate(c.withdrawnAt)}`}
                          </p>
                        </div>
                        {isLatest && c.status === 'granted' ? (
                          <button
                            type="button"
                            onClick={() => actions.withdrawConsent(c.id)}
                            className="shrink-0 font-medium text-red-700 hover:underline underline-offset-2"
                          >
                            Withdraw
                          </button>
                        ) : isLatest && c.status === 'withdrawn' ? (
                          <button
                            type="button"
                            onClick={() => actions.regrantConsent(c.consentType)}
                            className="shrink-0 font-medium text-[#1f262c] hover:underline underline-offset-2"
                          >
                            Give consent again
                          </button>
                        ) : (
                          <span className="shrink-0 text-slate-400">History</span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Security audit log — logins & document views ({auditLog.length})
              </h2>
              {auditLog.length === 0 ? (
                <p className="text-xs text-slate-500">No login or document view events recorded yet.</p>
              ) : (
                <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto border-y border-slate-200">
                  {auditLog.slice(0, 15).map((ev) => (
                    <li key={ev.id} className="flex items-start justify-between gap-3 py-2 text-[11px]">
                      <div>
                        <p className="font-medium text-slate-900">{ev.details || ev.eventType}</p>
                        <p className="text-slate-500">
                          {ev.actorLabel || ev.actorRole} · IP {ev.ipAddress || 'local'}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-slate-400">
                        {formatRelativeTime(ev.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Agniveer Dossier Drawer */}
      <Drawer
        open={Boolean(selectedCandidate)}
        onClose={() => setSelectedCandidateId(null)}
        title={selectedCandidate?.fullName || ''}
        subtitle={
          selectedCandidate
            ? `${selectedCandidate.wing} · ${selectedCandidate.tenure} · ${selectedCandidate.trade}`
            : ''
        }
      >
        {selectedCandidate && (
          <div className="space-y-6">
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                {selectedCandidate.approved && selectedCandidate.photoUrl && (
                  <img
                    src={selectedCandidate.photoUrl}
                    alt={selectedCandidate.fullName}
                    className="h-14 w-14 shrink-0 rounded-[4px] border border-slate-200 object-cover"
                  />
                )}
                <p className="text-sm leading-relaxed text-slate-600">
                  {selectedCandidate.approved
                    ? selectedCandidate.bio || '—'
                    : 'Bio, date of birth, medical category, photo, and documents stay hidden until the candidate approves your request.'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => actions.toggleShortlist(activeCompany.id, selectedCandidate.id)}
                  className={
                    shortlistedIds.includes(selectedCandidate.id) ? cBtnPrimary : cBtnSecondary
                  }
                >
                  <Bookmark
                    className="h-3.5 w-3.5"
                    fill={shortlistedIds.includes(selectedCandidate.id) ? 'currentColor' : 'none'}
                  />
                  {shortlistedIds.includes(selectedCandidate.id) ? 'Shortlisted' : 'Shortlist'}
                </button>
                <button
                  type="button"
                  onClick={() => openRequestModal(selectedCandidate)}
                  className={cBtnPrimary}
                >
                  Request docs
                </button>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-y-3 border-b border-slate-200 pb-4 text-xs">
              <div>
                <dt className="text-slate-400">Service No.</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900">
                  {selectedCandidate.serviceCode || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Batch / Tenure</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900">
                  {selectedCandidate.tenure} ({selectedCandidate.batchYear || '—'})
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Medical</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900">
                  {selectedCandidate.approved
                    ? selectedCandidate.medicalCategory || '—'
                    : 'Hidden until approved'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Date of birth</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {selectedCandidate.approved
                    ? selectedCandidate.dateOfBirth || '—'
                    : 'Hidden until approved'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Availability</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {selectedCandidate.availability}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Profile status</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {selectedCandidate.identityLevel || 'Self-declared'}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-slate-400">Education & Credits</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {selectedCandidate.educationCredit}
                </dd>
              </div>
            </dl>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Habits & discipline
              </h3>
              {selectedCandidate.habits.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">None shared publicly.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 border-y border-slate-200">
                  {selectedCandidate.habits.map((h) => (
                    <li
                      key={h.id}
                      className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="text-slate-900">{h.title}</span>
                      <span className="shrink-0 text-xs text-slate-500">{h.frequency}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Abilities & service skills
              </h3>
              {selectedCandidate.abilities.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">None shared publicly.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 border-y border-slate-200">
                  {selectedCandidate.abilities.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="text-slate-900">{a.title}</span>
                      <span className="shrink-0 text-xs text-slate-500">{a.level}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Authentication documents
              </h3>
              {!selectedCandidate.approved || selectedCandidate.documents.length === 0 ? (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                  <Lock className="h-3.5 w-3.5" />
                  Documents stay hidden until the candidate approves a verification request.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 border-y border-slate-200">
                  {selectedCandidate.documents.map((doc) => {
                    const approved = getApprovedDocIds(selectedCandidate.id).has(doc.id)
                    return (
                      <li key={doc.id} className="py-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-sm font-medium text-slate-900">{doc.title}</span>
                          <StatusText status={doc.status} />
                        </div>
                        {approved && (
                          <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-xs text-slate-600">
                            <span>
                              {doc.issuer} · {doc.maskedNumber}
                            </span>
                            {doc.hasFile && (
                              <a
                                href={`/api/agniveer/documents/${doc.id}/file`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-slate-900 underline underline-offset-4"
                              >
                                View file
                              </a>
                            )}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Request Access Modal */}
      <Modal
        open={reqModalOpen}
        onClose={() => setReqModalOpen(false)}
        title={selectedCandidate ? `Request documents · ${selectedCandidate.fullName}` : ''}
        subtitle="The Agniveer can selectively approve or decline each record."
      >
        {selectedCandidate && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const useDocIds = selectedCandidate.approved && selectedCandidate.documents.length > 0 && reqDocs.length > 0
              if (!useDocIds && reqChecklistKeys.length === 0) return
              actions.createCompanyRequest({
                companyId: activeCompany.id,
                personId: selectedCandidate.id,
                ...(useDocIds ? { documentIds: reqDocs } : { checklistKeys: reqChecklistKeys }),
                purpose: reqPurpose,
                duration: reqDuration,
              })
              setReqModalOpen(false)
            }}
            className="space-y-4"
          >
            <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto border-y border-slate-200">
              {selectedCandidate.approved && selectedCandidate.documents.length > 0
                ? selectedCandidate.documents.map((doc) => (
                    <label
                      key={doc.id}
                      className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={reqDocs.includes(doc.id)}
                          onChange={() =>
                            setReqDocs((prev) =>
                              prev.includes(doc.id)
                                ? prev.filter((id) => id !== doc.id)
                                : [...prev, doc.id],
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 accent-[#1f262c]"
                        />
                        <span className="font-medium text-slate-900">{doc.title}</span>
                      </span>
                      <StatusText status={doc.status} />
                    </label>
                  ))
                : STANDARD_DOC_CHECKLIST.map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={reqChecklistKeys.includes(item.key)}
                          onChange={() =>
                            setReqChecklistKeys((prev) =>
                              prev.includes(item.key)
                                ? prev.filter((k) => k !== item.key)
                                : [...prev, item.key],
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 accent-[#1f262c]"
                        />
                        <span className="font-medium text-slate-900">{item.title}</span>
                      </span>
                      <span className="text-[11px] text-slate-400">{item.category}</span>
                    </label>
                  ))}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Purpose *</label>
              <input
                required
                type="text"
                value={reqPurpose}
                onChange={(e) => setReqPurpose(e.target.value)}
                placeholder="e.g., Verification for Fleet Supervisor shortlist"
                className={cInput}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Duration</label>
              <select
                value={reqDuration}
                onChange={(e) => setReqDuration(e.target.value)}
                className={cInput}
              >
                {ACCESS_DURATIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
              <span className="font-semibold text-slate-800">DPDP Act 2023 Purpose Limitation:</span>{' '}
              Shared credentials may be used solely to evaluate this candidate for your open role and must be deleted once hiring ends or access expires.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReqModalOpen(false)} className={cBtnSecondary}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  selectedCandidate.approved && selectedCandidate.documents.length > 0
                    ? reqDocs.length === 0
                    : reqChecklistKeys.length === 0
                }
                className={cBtnPrimary}
              >
                Send request (
                {selectedCandidate.approved && selectedCandidate.documents.length > 0
                  ? reqDocs.length
                  : reqChecklistKeys.length}
                )
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Company Profile Modal */}
      <Modal
        open={editCompanyOpen}
        onClose={() => setEditCompanyOpen(false)}
        title="Edit company profile"
        subtitle="Compliance details and hiring info."
        size="lg"
      >
        <form onSubmit={saveCompany} className="space-y-3.5">
          <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
            Changing Company name, CIN/Registration, GSTIN, or PSARA licence details resets company verification to <span className="font-semibold">Pending review</span> until documents are re-verified.
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Company name</label>
            <input
              required
              type="text"
              value={companyForm.name}
              onChange={(e) => setCompanyForm((f) => ({ ...f, name: e.target.value }))}
              className={cInput}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Industry</label>
              <input
                type="text"
                value={companyForm.industry}
                onChange={(e) => setCompanyForm((f) => ({ ...f, industry: e.target.value }))}
                className={cInput}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Office address</label>
              <input
                type="text"
                value={companyForm.location}
                onChange={(e) => setCompanyForm((f) => ({ ...f, location: e.target.value }))}
                className={cInput}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">CIN / firm registration</label>
              <input
                type="text"
                value={companyForm.cin || ''}
                onChange={(e) => setCompanyForm((f) => ({ ...f, cin: e.target.value }))}
                className={cInput}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">GSTIN</label>
              <input
                type="text"
                value={companyForm.gstin || ''}
                onChange={(e) => setCompanyForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
                className={cInput}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">PSARA licence number</label>
              <input
                type="text"
                value={companyForm.psaraNumber || ''}
                onChange={(e) => setCompanyForm((f) => ({ ...f, psaraNumber: e.target.value }))}
                className={cInput}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Licence valid until</label>
              <input
                type="date"
                value={companyForm.psaraValidUntil || ''}
                onChange={(e) => setCompanyForm((f) => ({ ...f, psaraValidUntil: e.target.value }))}
                className={cInput}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Hiring email</label>
              <input
                type="email"
                value={companyForm.contactEmail || ''}
                onChange={(e) => setCompanyForm((f) => ({ ...f, contactEmail: e.target.value }))}
                className={cInput}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Employees</label>
              <input
                type="text"
                value={companyForm.employees}
                onChange={(e) => setCompanyForm((f) => ({ ...f, employees: e.target.value }))}
                className={cInput}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">About</label>
            <textarea
              rows={3}
              value={companyForm.description}
              onChange={(e) => setCompanyForm((f) => ({ ...f, description: e.target.value }))}
              className={cInput}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditCompanyOpen(false)} className={cBtnSecondary}>
              Cancel
            </button>
            <button type="submit" className={cBtnPrimary}>
              Save profile
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
