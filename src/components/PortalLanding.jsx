import React from 'react'
import { ArrowRight, RotateCcw } from 'lucide-react'

export default function PortalLanding({
  state,
  onEnterAgniveer,
  onRegisterAgniveer,
  onEnterCompany,
  onRegisterCompany,
  onOpenAdmin,
  onSelectCompany,
  onReset,
}) {
  const { profile, companies, activeCompanyId, documents, requests, otherCandidates, adminQueue = [], reports = [] } = state
  const totalAgniveers = 1 + otherCandidates.length
  const pendingForUser = requests.filter(
    (r) => r.personId === profile.id && r.status === 'Pending',
  ).length
  const pendingAdmin =
    adminQueue.filter((a) => a.status === 'Pending').length +
    reports.filter((r) => r.status === 'Pending').length

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f5f1] text-[#161816]">
      {/* Slim Header */}
      <header className="border-b border-[#e2e0d8] bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-[3px] bg-[#2d3a2e] text-[10px] font-bold tracking-tight text-[#f6f5f1]">
              SC
            </span>
            <span className="text-sm font-semibold tracking-[0.04em] text-[#161816]">
              SWASTIK CMD
            </span>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
            4 & 6 Yr Agniveer Registry
          </span>
        </div>
      </header>

      {/* Main Gateway */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-10 sm:py-14">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-widest text-stone-500">
            Join as
          </p>
          <h1 className="mt-2.5 text-3xl font-semibold tracking-tight text-[#161816] sm:text-4xl">
            Verified ex-Agniveers. Verified hiring companies.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-stone-600">
            Ex-Agniveers completing 4 or 6 years in the Indian Army, Navy, or Air Force keep their exit documents, personal habits, and skills in one place. Registered companies use a separate console to post jobs, shortlist candidates, and request consent-based checks.
          </p>
          <p className="mt-4 inline-block rounded-md border border-[#d6d3c9] bg-[#ebe9e0] px-3 py-1.5 text-xs font-medium text-[#2d3a2e]">
            Free for Agniveers. Never pay anyone for a job here.
          </p>
        </div>

        {/* Two Distinct Portals */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Agniveer Portal Card */}
          <section className="flex flex-col justify-between border border-[#d6d3c9] bg-white">
            <div className="border-b border-[#eceae2] bg-[#2d3a2e] px-6 py-4 text-[#f6f5f1]">
              <p className="font-mono text-[10px] uppercase tracking-widest text-stone-300">
                Portal 01 · #/agniveer
              </p>
              <h2 className="mt-1 text-lg font-semibold">I am an Agniveer looking for work</h2>
            </div>

            <div className="flex-1 space-y-5 p-6">
              <ul className="divide-y divide-[#eceae2] border-y border-[#eceae2] text-xs text-stone-700">
                <li className="flex items-center justify-between py-2.5">
                  <span>Service & exit document vault</span>
                  <span className="font-mono text-stone-400">{documents.length} docs</span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span>Personal details, habits & skills</span>
                  <span className="text-stone-400">Editable</span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span>Verified job posts & applications</span>
                  <span className="text-stone-400">Direct apply</span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span>Employer requests & privacy settings</span>
                  <span className={`font-mono ${pendingForUser > 0 ? 'font-semibold text-amber-700' : 'text-stone-400'}`}>
                    {pendingForUser} pending
                  </span>
                </li>
              </ul>

              <div className="text-xs text-stone-500">
                Demo account:{' '}
                <span className="font-medium text-[#161816]">{profile.fullName}</span> ·{' '}
                {profile.wing} ({profile.tenure})
              </div>
            </div>

            <div className="space-y-2 border-t border-[#eceae2] px-6 py-4">
              <button
                type="button"
                onClick={onEnterAgniveer}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#2d3a2e] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#222c23]"
              >
                Log in as Agniveer
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onRegisterAgniveer}
                className="w-full rounded-md border border-[#d8d5cc] bg-white px-4 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
              >
                New Agniveer? Create account (4 steps)
              </button>
            </div>
          </section>

          {/* Employer Portal Card */}
          <section className="flex flex-col justify-between border border-slate-300 bg-white">
            <div className="border-b border-slate-700 bg-[#1f262c] px-6 py-4 text-slate-100">
              <p className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                Portal 02 · #/company
              </p>
              <h2 className="mt-1 text-lg font-semibold">We are a company hiring staff</h2>
            </div>

            <div className="flex-1 space-y-5 p-6">
              <ul className="divide-y divide-slate-100 border-y border-slate-200 text-xs text-slate-700">
                <li className="flex items-center justify-between py-2.5">
                  <span>Ex-Agniveer roster (Army, Navy, Air Force)</span>
                  <span className="font-mono text-slate-400">{totalAgniveers} profiles</span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span>Post jobs with salary, shifts & facilities</span>
                  <span className="text-slate-400">Verified</span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span>Hiring pipeline & confirm joining</span>
                  <span className="text-slate-400">Tracked</span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span>GSTIN, CIN & PSARA compliance docs</span>
                  <span className="font-mono text-slate-400">{companies.length} companies</span>
                </li>
              </ul>

              <div>
                <label
                  htmlFor="landing-company-select"
                  className="mb-1 block text-[11px] font-medium text-slate-500"
                >
                  Registered company
                </label>
                <select
                  id="landing-company-select"
                  value={activeCompanyId}
                  onChange={(e) => onSelectCompany(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#1f262c] focus:outline-none"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.industry}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={onEnterCompany}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#1f262c] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#14191e]"
              >
                Log in as Employer
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onRegisterCompany}
                className="w-full rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                New company? Register (3 steps)
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#e2e0d8] bg-white">
        <div className="mx-auto flex max-w-5xl flex-col items-start justify-between gap-2 px-5 py-4 text-xs text-stone-500 sm:flex-row sm:items-center">
          <span>
            Local demo · Changes sync live between portals in your browser.
          </span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-stone-500 transition hover:text-[#161816]"
            >
              Admin approvals{pendingAdmin > 0 ? ` (${pendingAdmin})` : ''}
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex shrink-0 items-center gap-1.5 text-stone-500 transition hover:text-[#161816]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset demo data
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
