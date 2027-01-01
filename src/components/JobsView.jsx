import React, { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Drawer, Modal, StatusText, btnPrimary, btnSecondary, inputCls } from './UI'
import { FACILITY_OPTIONS, REPORT_REASONS, SHIFT_OPTIONS, formatDate, formatRelativeTime } from '../utils/helpers'

export default function JobsView({ state, actions }) {
  const { companies, applications = [], profile } = state
  const [subTab, setSubTab] = useState('posts') // 'posts' | 'applications'
  const [search, setSearch] = useState('')
  const [cityFilter, setCityFilter] = useState('All')
  const [shiftFilter, setShiftFilter] = useState('All')
  const [facilityFilter, setFacilityFilter] = useState('All')
  const [minSalaryFilter, setMinSalaryFilter] = useState('')

  const [detailJob, setDetailJob] = useState(null)
  const [reportJob, setReportJob] = useState(null)
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0])
  const [reportDetails, setReportDetails] = useState('')

  const allPosts = useMemo(() => {
    const rows = []
    companies.forEach((company) => {
      ;(company.openRoles || []).forEach((role) => {
        rows.push({ company, role })
      })
    })
    return rows
  }, [companies])

  const cities = useMemo(
    () => Array.from(new Set(allPosts.map((p) => p.role.location).filter(Boolean))).sort(),
    [allPosts],
  )

  const filteredPosts = useMemo(() => {
    return allPosts.filter(({ company, role }) => {
      if (cityFilter !== 'All' && role.location !== cityFilter) return false
      if (shiftFilter !== 'All' && !(role.shifts || []).includes(shiftFilter)) return false
      if (facilityFilter !== 'All' && !(role.facilities || []).includes(facilityFilter)) return false
      if (minSalaryFilter && Number(role.salaryTo || 0) < Number(minSalaryFilter)) return false
      if (!search.trim()) return true
      const q = search.toLowerCase()
      return (
        role.title.toLowerCase().includes(q) ||
        company.name.toLowerCase().includes(q) ||
        role.location.toLowerCase().includes(q)
      )
    })
  }, [allPosts, search, cityFilter, shiftFilter, facilityFilter, minSalaryFilter])

  const myApps = applications.filter((a) => a.personId === profile.id)
  const appliedRoleIds = new Set(myApps.map((a) => a.roleId))
  const getCompany = (id) => companies.find((c) => c.id === id)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#e2e0d8] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#161816]">Job posts</h1>
          <p className="mt-1 text-xs text-stone-500">
            Verified employers hiring Ex-Servicemen. Free for Ex-Servicemen — never pay for a job.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-[#e2e0d8] bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setSubTab('posts')}
            className={`rounded-[4px] px-3 py-1 font-medium transition ${
              subTab === 'posts' ? 'bg-[#2d3a2e] text-white' : 'text-stone-500 hover:text-[#161816]'
            }`}
          >
            All jobs ({allPosts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('applications')}
            className={`rounded-[4px] px-3 py-1 font-medium transition ${
              subTab === 'applications'
                ? 'bg-[#2d3a2e] text-white'
                : 'text-stone-500 hover:text-[#161816]'
            }`}
          >
            My applications ({myApps.length})
          </button>
        </div>
      </div>

      {subTab === 'posts' ? (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search city, role, or company..."
                className="w-full rounded-md border border-[#d8d5cc] bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#2d3a2e] focus:outline-none"
              />
            </div>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="rounded-md border border-[#d8d5cc] bg-white px-2.5 py-1.5 text-xs"
              aria-label="Filter by city"
            >
              <option value="All">All cities</option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={minSalaryFilter}
              onChange={(e) => setMinSalaryFilter(e.target.value)}
              className="rounded-md border border-[#d8d5cc] bg-white px-2.5 py-1.5 text-xs"
              aria-label="Filter by salary"
            >
              <option value="">Any salary</option>
              <option value="25000">₹25,000+</option>
              <option value="30000">₹30,000+</option>
              <option value="35000">₹35,000+</option>
            </select>
            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              className="rounded-md border border-[#d8d5cc] bg-white px-2.5 py-1.5 text-xs"
              aria-label="Filter by shift"
            >
              <option value="All">All shifts</option>
              {SHIFT_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select
              value={facilityFilter}
              onChange={(e) => setFacilityFilter(e.target.value)}
              className="rounded-md border border-[#d8d5cc] bg-white px-2.5 py-1.5 text-xs"
              aria-label="Filter by facility"
            >
              <option value="All">All facilities</option>
              {FACILITY_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>

          <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
            {filteredPosts.length === 0 ? (
              <p className="px-4 py-10 text-center text-xs text-stone-500">
                No matching job posts.
              </p>
            ) : (
              filteredPosts.map(({ company, role }) => {
                const isApplied = appliedRoleIds.has(role.id)
                return (
                  <div
                    key={role.id}
                    className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                        {company.logoUrl ? (
                          <img
                            src={company.logoUrl}
                            alt={company.name}
                            className="h-5 w-5 rounded-[3px] border border-[#e2e0d8] object-cover"
                          />
                        ) : (
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] bg-[#2d3a2e] text-[9px] font-semibold text-white">
                            {company.initials}
                          </span>
                        )}
                        <span className="font-medium text-stone-700">{company.name}</span>
                        <span>·</span>
                        <span>{company.trustTier}</span>
                      </div>
                      <h2 className="mt-1 text-sm font-semibold text-[#161816]">{role.title}</h2>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {role.location} · {(role.shifts || ['Day']).join(' & ')} shift
                        {role.salaryFrom && role.salaryTo
                          ? ` · ₹${role.salaryFrom}–₹${role.salaryTo}/mo`
                          : ''}
                      </p>
                      {(role.facilities || []).length > 0 && (
                        <p className="mt-1 text-[11px] text-stone-400">
                          {role.facilities.join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setDetailJob({ company, role })}
                        className="text-xs font-medium text-[#2d3a2e] underline decoration-stone-300 underline-offset-4 hover:decoration-[#2d3a2e]"
                      >
                        Salary & details
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReportJob({ company, role })
                          setReportReason(REPORT_REASONS[0])
                          setReportDetails('')
                        }}
                        className="text-xs text-stone-400 hover:text-red-700"
                      >
                        Report
                      </button>
                      <button
                        type="button"
                        disabled={isApplied}
                        onClick={() => actions.applyToJob(company, role)}
                        className={isApplied ? btnSecondary : btnPrimary}
                      >
                        {isApplied ? 'Applied' : 'Apply'}
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] bg-white">
          {myApps.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-stone-500">
              You have not applied to any job posts yet.
            </p>
          ) : (
            myApps.map((app) => {
              const company = getCompany(app.companyId)
              return (
                <div
                  key={app.id}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-sm font-medium text-[#161816]">
                        {company?.name || 'Company'}
                      </h3>
                      <StatusText status={app.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {app.roleTitle} · {app.location} · {formatRelativeTime(app.appliedAt)}
                    </p>
                  </div>
                  {app.status === 'Offer accepted' && !app.candidateConfirmedJoin && (
                    <button
                      type="button"
                      onClick={() => actions.updateApplicationStage(app.id, 'Offer accepted', 'candidate')}
                      className={btnPrimary}
                    >
                      Confirm I joined
                    </button>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {/* Job Details Drawer */}
      <Drawer
        open={Boolean(detailJob)}
        onClose={() => setDetailJob(null)}
        title={detailJob?.role.title || ''}
        subtitle={
          detailJob ? `${detailJob.company.name} · ${detailJob.company.trustTier}` : ''
        }
      >
        {detailJob && (
          <div className="space-y-6">
            <dl className="divide-y divide-[#eceae2] border-y border-[#e2e0d8] text-xs">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Location</dt>
                <dd className="text-right font-medium text-[#161816]">
                  {detailJob.role.location}
                  {detailJob.role.siteAddress ? ` (${detailJob.role.siteAddress})` : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Salary</dt>
                <dd className="font-mono font-medium text-[#161816]">
                  {detailJob.role.salaryFrom && detailJob.role.salaryTo
                    ? `₹${detailJob.role.salaryFrom} to ₹${detailJob.role.salaryTo} / month`
                    : 'Discussed at interview'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Shift</dt>
                <dd className="font-medium text-[#161816]">
                  {(detailJob.role.shifts || ['Day']).join(' & ')}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Duty hours</dt>
                <dd className="font-medium text-[#161816]">{detailJob.role.dutyHours || '8 hours'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Weekly off</dt>
                <dd className="font-medium text-[#161816]">{detailJob.role.weeklyOff || '1 a week'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Facilities</dt>
                <dd className="text-right font-medium text-[#161816]">
                  {(detailJob.role.facilities || []).join(', ') || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Job type</dt>
                <dd className="font-medium text-[#161816]">{detailJob.role.jobType || 'Permanent'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Armed role</dt>
                <dd className="font-medium text-[#161816]">{detailJob.role.armedRole || 'Unarmed'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Openings</dt>
                <dd className="font-mono font-medium text-[#161816]">{detailJob.role.openings || 1}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Tenure preferred</dt>
                <dd className="font-medium text-[#161816]">{detailJob.role.tenurePref || 'Any tenure'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Requirements</dt>
                <dd className="text-right font-medium text-[#161816]">{detailJob.role.fitnessReq || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-stone-500">Joining</dt>
                <dd className="font-mono font-medium text-[#161816]">
                  {detailJob.role.joiningDate ? formatDate(detailJob.role.joiningDate) : 'Immediate'}
                </dd>
              </div>
            </dl>

            {(detailJob.company.officeImages || []).length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Employer office & workplace photos
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {detailJob.company.officeImages.map((img) => (
                    <a
                      key={img.id}
                      href={img.url}
                      target="_blank"
                      rel="noreferrer"
                      className="overflow-hidden rounded border border-[#e2e0d8] bg-[#faf9f6]"
                    >
                      <img
                        src={img.url}
                        alt={img.caption || detailJob.company.name}
                        className="h-20 w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setReportJob(detailJob)
                  setDetailJob(null)
                }}
                className="text-xs text-stone-500 hover:text-red-700"
              >
                Report this post
              </button>
              <button
                type="button"
                disabled={appliedRoleIds.has(detailJob.role.id)}
                onClick={() => {
                  actions.applyToJob(detailJob.company, detailJob.role)
                  setDetailJob(null)
                }}
                className={btnPrimary}
              >
                {appliedRoleIds.has(detailJob.role.id) ? 'Applied' : 'Apply now'}
              </button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Report Post Modal */}
      <Modal
        open={Boolean(reportJob)}
        onClose={() => setReportJob(null)}
        title="Report this post"
        subtitle={reportJob ? `${reportJob.role.title} · ${reportJob.company.name}` : ''}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            actions.reportJobPost({
              company: reportJob.company,
              role: reportJob.role,
              reason: reportReason,
              details: reportDetails,
            })
            setReportJob(null)
          }}
          className="space-y-4"
        >
          <div className="divide-y divide-[#eceae2] border-y border-[#e2e0d8]">
            {REPORT_REASONS.map((reason) => (
              <label
                key={reason}
                className="flex cursor-pointer items-center gap-3 py-3 text-sm text-[#161816]"
              >
                <input
                  type="radio"
                  name="report-reason"
                  checked={reportReason === reason}
                  onChange={() => setReportReason(reason)}
                  className="h-4 w-4 accent-[#2d3a2e]"
                />
                {reason}
              </label>
            ))}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-700">Details</label>
            <textarea
              rows={2}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="What happened"
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReportJob(null)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" className={btnPrimary}>
              Send report
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
